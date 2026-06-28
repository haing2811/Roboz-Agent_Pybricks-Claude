/**
 * WorkspaceManager
 * Handles file system access, project tree generation,
 * file watching, and safe I/O operations.
 */

import fs from 'fs/promises';
import path from 'path';
import { createReadStream } from 'fs';
import { watch as chokidarWatch } from 'chokidar';
import type { ProjectNode, FileDiff } from '../types/index.js';

const IGNORED_PATTERNS = [
  '.git',
  'node_modules',
  '.DS_Store',
  '__pycache__',
  '*.pyc',
  'Thumbs.db',
  '.vscode',
  '.idea',
  '*.egg-info',
  'build',
  'dist',
];

export class WorkspaceManager {
  private root: string | null = null;

  /** Set the workspace root path */
  setRoot(rootPath: string): void {
    this.root = path.resolve(rootPath);
  }

  /** Get the current workspace root */
  getRoot(): string | null {
    return this.root;
  }

  /** Safely resolve a path relative to the workspace root */
  private resolve(subPath: string): string {
    if (!this.root) throw new Error('Workspace root not set');
    const resolved = path.resolve(this.root, subPath);
    if (!resolved.startsWith(this.root)) {
      throw new Error('Path traversal attempt blocked');
    }
    return resolved;
  }

  async readFile(subPath: string): Promise<string> {
    const target = this.resolve(subPath);
    return fs.readFile(target, 'utf-8');
  }

  async writeFile(subPath: string, content: string): Promise<void> {
    const target = this.resolve(subPath);
    // Ensure parent directory exists
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, 'utf-8');
  }

  async createDirectory(subPath: string): Promise<void> {
    const target = this.resolve(subPath);
    await fs.mkdir(target, { recursive: true });
  }

  async deleteFile(subPath: string): Promise<void> {
    const target = this.resolve(subPath);
    const stat = await fs.stat(target);
    if (stat.isDirectory()) {
      await fs.rmdir(target, { recursive: true });
    } else {
      await fs.unlink(target);
    }
  }

  async listFiles(subPath = ''): Promise<ProjectNode[]> {
    const target = this.resolve(subPath);
    const entries = await fs.readdir(target, { withFileTypes: true });
    const nodes: ProjectNode[] = [];

    for (const entry of entries) {
      if (IGNORED_PATTERNS.includes(entry.name)) continue;

      const entryPath = path.join(subPath, entry.name);
      if (entry.isDirectory()) {
        const children = await this.listFiles(entryPath);
        nodes.push({
          name: entry.name,
          path: entryPath,
          type: 'directory',
          children,
        });
      } else {
        nodes.push({
          name: entry.name,
          path: entryPath,
          type: 'file',
        });
      }
    }
    return nodes;
  }

  /** Build a flat list of file paths for context gathering */
  async getProjectTree(): Promise<ProjectNode[]> {
    return this.listFiles();
  }

  /** Estimate tokens in a file without loading the entire buffer into memory */
  async estimateFileTokens(subPath: string): Promise<number> {
    const target = this.resolve(subPath);
    return new Promise((resolve) => {
      let chars = 0;
      createReadStream(target, { encoding: 'utf-8' })
        .on('data', (chunk: Buffer | string) => {
          chars += (typeof chunk === 'string' ? chunk : chunk.toString()).length;
        })
        .on('end', () => {
          resolve(Math.ceil(chars / 4)); // rough heuristic
        })
        .on('error', () => resolve(0));
    });
  }

  /** Watch the workspace for changes */
  watch(callback: (event: 'add' | 'change' | 'unlink', path: string) => void): { stop: () => Promise<void> } {
    if (!this.root) throw new Error('Workspace root not set');
    const watcher = chokidarWatch(this.root, {
      cwd: this.root,
      ignored: IGNORED_PATTERNS,
      ignoreInitial: true,
    });

    watcher
      .on('add', (p) => callback('add', p))
      .on('change', (p) => callback('change', p))
      .on('unlink', (p) => callback('unlink', p));

    return {
      stop: async () => {
        await watcher.close();
      },
    };
  }

  /** Extract imported local module names from Python source
   * Handles: import x, from x import y, from .x import y, import x as y
   * Multi-line imports and complex from statements with parentheses
   */
  static getImportedModules(code: string): string[] {
    const modules = new Set<string>();

    // Remove comments and multi-line strings to avoid false matches
    const cleaned = code
      .replace(/#.*$/gm, '')                           // remove line comments
      .replace(/""".*?"""/gs, '')                       // remove triple-double-quote strings
      .replace(/'''.*?'''/gs, '');                      // remove triple-single-quote strings

    // Match: import module1, module2, from module import x, from .module import x
    // Handles single and multi-line from-imports with parentheses
    const importPatterns = [
      // from x.y import ...  (absolute imports)
      /^from\s+([\w.]+)\s+import/m,
      // from .x import ... (relative imports - captures the full dotted path)
      /^from\s+(\.[\w.]*)\s+import/m,
      // import x, import x.y
      /^import\s+([\w.,\s]+)/m,
    ];

    for (const pattern of importPatterns) {
      let match;
      // Use global flag by making pattern global within the cleaned string
      const regex = new RegExp(pattern.source, 'gm');
      while ((match = regex.exec(cleaned)) !== null) {
        const captured = match[1].trim();
        // Split comma-separated imports: "os, sys, re" -> ["os", "sys", "re"]
        const parts = captured.split(',').map(s => s.trim()).filter(Boolean);
        for (const part of parts) {
          // Skip keywords that aren't module names
          if (part && !['as'].includes(part)) {
            modules.add(part);
          }
        }
      }
    }

    // Also handle multi-line from-imports with parentheses
    // from x import (\n  a,\n  b,\n)
    const multilineFromRegex = /from\s+([\w.]+)\s+import\s*\([^)]+\)/g;
    let match;
    while ((match = multilineFromRegex.exec(cleaned)) !== null) {
      modules.add(match[1]);
    }

    return Array.from(modules);
  }

  /** Read local .py files whose names match the given module names
   * Searches for: module.py, module/__init__.py, and handles relative imports (.module)
   */
  async readImportedFiles(moduleNames: string[]): Promise<{ name: string; content: string }[]> {
    if (!this.root) throw new Error('Workspace root not set');
    const result: { name: string; content: string }[] = [];

    for (const mod of moduleNames) {
      // Skip stdlib and builtin modules - we read local files only
      // These would be handled by the pybricks framework if available
      if (this.isStdlibModule(mod)) continue;

      // Strip leading dots for relative imports
      const cleanMod = mod.replace(/^\.+/, '').replace(/\.\w+$/, ''); // .module -> module, .utils -> utils
      if (!cleanMod) continue;

      const candidates = [
        `${cleanMod}.py`,
        `${cleanMod}/__init__.py`,
        `${cleanMod}/__main__.py`,
      ];

      // Also try parent-relative for nested modules like .submodule
      const parts = mod.split('.');
      if (parts.length > 1) {
        const parentPath = parts.slice(0, -1).join('/');
        candidates.push(`${parentPath}.py`);
        candidates.push(`${parentPath}/__init__.py`);
      }

      for (const cand of candidates) {
        try {
          const fullPath = path.join(this.root, cand);
          const stat = await fs.stat(fullPath);
          if (stat.isFile()) {
            const content = await fs.readFile(fullPath, 'utf-8');
            result.push({ name: cand, content });
            break;
          }
        } catch {
          // file not found, skip
        }
      }
    }
    return result;
  }

  /** Check if a module name is a Python stdlib module */
  private isStdlibModule(name: string): boolean {
    const stdlibModules = new Set([
      'os', 'sys', 're', 'json', 'math', 'time', 'datetime', 'random', 'collections',
      'itertools', 'functools', 'operator', 'string', 'io', 'collections.abc',
      'typing', 'pathlib', 'traceback', 'warnings', 'sysconfig', 'copy', 'pprint',
      'argparse', 'unicodedata', 'locale', 'gettext', 'hashlib', 'hmac', 'pickle',
      'base64', 'binascii', 'struct', 'codecs', 'encodings', 'platform', 'errno',
      'ctypes', 'signal', 'mmap', 'asyncio', 'concurrent', 'threading', 'multiprocessing',
      'subprocess', 'socket', 'ssl', 'select', 'selectors', 'tempfile', 'shutil',
      'glob', 'fnmatch', 'linecache', 'tokenize', 'ast', 'dis', 'inspect',
      'atexit', 'gc', 'sysconfig', 'faulthandler', 'tracemalloc', 'difflib',
      'textwrap', 'unicodedata', 'formatter', 'html', 'xml', 'csv', 'configparser',
      'mailcap', 'mailbox', 'mimetypes', 'ipaddress', 'uuid', 'enum', 'types',
      'weakref', 'gc', 'abc', 'atexit', 'contextlib', 'dataclasses', 'copyreg',
      'pdb', 'wave', 'sndhdr', '色彩', 'aifc', 'sunau', 'chunk', 'audioop',
    ]);
    return stdlibModules.has(name);
  }

  /** Gather full environment context: project tree + imported files + all .py files
   * This gives the AI a comprehensive view of the codebase
   */
  async getEnvironmentContext(code: string): Promise<{
    projectTree: ProjectNode[];
    importedFiles: { name: string; content: string }[];
    allPyFiles: { name: string; content: string }[];
    currentFileImports: { name: string; content: string }[];
  }> {
    const tree = await this.getProjectTree();
    const modules = WorkspaceManager.getImportedModules(code);

    // Files directly imported by the current code
    const importedFiles = await this.readImportedFiles(modules);

    // Also read files that the imported files themselves import (recursive depth 1)
    const currentFileImports: { name: string; content: string }[] = [];
    for (const importedFile of importedFiles) {
      const subModules = WorkspaceManager.getImportedModules(importedFile.content);
      const subFiles = await this.readImportedFiles(subModules);
      for (const sf of subFiles) {
        if (!currentFileImports.some(f => f.name === sf.name)) {
          currentFileImports.push(sf);
        }
      }
    }

    // Gather all .py files in project (increased limit for comprehensive context)
    const allPyFiles: { name: string; content: string }[] = [];
    await this.findPyFiles('', allPyFiles, { maxDepth: 8, maxFiles: 100 });
    return { projectTree: tree, importedFiles, allPyFiles, currentFileImports };
  }

  private async findPyFiles(dir: string, out: { name: string; content: string }[], opts: { maxDepth: number; maxFiles: number }): Promise<void> {
    if (opts.maxFiles <= 0 || opts.maxDepth <= 0) return;
    try {
      const entries = await fs.readdir(this.resolve(dir), { withFileTypes: true });
      for (const entry of entries) {
        if (IGNORED_PATTERNS.includes(entry.name)) continue;
        const rel = dir ? `${dir}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          await this.findPyFiles(rel, out, { maxDepth: opts.maxDepth - 1, maxFiles: opts.maxFiles - out.length });
        } else if (entry.name.endsWith('.py') && out.length < opts.maxFiles) {
          try {
            const content = await fs.readFile(this.resolve(rel), 'utf-8');
            out.push({ name: rel, content });
          } catch {
            // ignore unreadable
          }
        }
      }
    } catch {
      // ignore directory access errors
    }
  }

  async applyDiff(diff: FileDiff): Promise<void> {
    switch (diff.type) {
      case 'create':
      case 'update': {
        if (diff.newContent === undefined) {
          throw new Error(`Diff of type ${diff.type} requires newContent`);
        }
        await this.writeFile(diff.path, diff.newContent);
        break;
      }
      case 'delete': {
        await this.deleteFile(diff.path);
        break;
      }
      case 'rename': {
        if (!diff.oldPath) {
          throw new Error('Rename diff requires oldPath');
        }
        const oldResolved = this.resolve(diff.oldPath);
        const newResolved = this.resolve(diff.path);
        await fs.mkdir(path.dirname(newResolved), { recursive: true });
        await fs.rename(oldResolved, newResolved);
        break;
      }
      default:
        throw new Error(`Unsupported diff type: ${diff.type}`);
    }
  }
}
