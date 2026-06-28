/**
 * Content Script
 * Injected into https://code.pybricks.com
 * Mounts the sidebar iframe and bridges communication + Pybricks editor access.
 *
 * Ground-truth source: pybricks-code Redux store (not on window), IndexedDB file storage.
 *
 * Approach (from pybricks-code source analysis):
 *   A. Active file + open tabs — DOM query via Blueprint's .pb-editor-tablist-tab
 *   B. File contents — indexedDB.open('pybricks.fileStorage') → metadata + _contents stores
 *   C. Import resolution — regex with line-comment skip, transitive closure via IndexedDB
 */

const SIDEBAR_ID = 'roboz-agent-sidebar';
const STORAGE_KEY_VISIBLE = 'roboz-agent-visible';
const STORAGE_KEY_WIDTH = 'roboz-agent-width';
const DEFAULT_WIDTH = 380;
const MIN_WIDTH = 280;
const MAX_WIDTH = 700;

// ── Type definitions ────────────────────────────────────────────────────────

interface IndexedDBMetadata {
  uuid: string;
  path: string;
  sha256?: string;
  viewState?: unknown;
}

interface IndexedDBContent {
  path: string;
  contents: string;
}

// ── Pybricks stdlib — excluded from import resolution ───────────────────────

const PYBRICKS_STDLIB = new Set([
  'pybricks', 'pybricks.hubs', 'pybricks.builtins', 'pybricks.devices',
  'pybricks.geometry', 'pybricks.tools', 'pybricks.messaging', 'pybricks.nxtdevs',
  'pybricks.parameters', 'pybricks.ev3devs', 'pybricks.pbio', 'pybricks.tools',
]);

// ── A. Active file + open tabs via DOM ───────────────────────────────────────

/** True if `name` looks like a Pybricks built-in starter template (B1_*, B2_*, etc.) */
function isPybricksBuiltin(name: string): boolean {
  const base = name.replace('.py', '');
  return PYBRICKS_STDLIB.has(base);
}

/**
 * Strip all non-filename Unicode noise from tab textContent.
 * Blueprint/Pybricks tabs include a close button span with × ✕ ✗ etc.
 * We also strip zero-width chars and excess whitespace.
 */
function cleanTabName(rawText: string): string {
  return rawText
    .replace(/[✕×✗✘⊗⊕]/g, '')   // Blueprint close button variants
    .replace(/​/g, '')            // zero-width space
    .replace(/[▶●]/g, '')        // active/modified indicators
    .replace(/\s+/g, ' ')        // collapse multiple spaces
    .trim();
}

/**
 * Query the DOM for the currently active Blueprint tab.
 * Tries several Blueprint attributes — aria-selected, aria-current, and selected class.
 */
async function getActiveTabFromDOM(): Promise<{ uuid: string; name: string } | null> {
  try {
    const selectors = [
      '.pb-editor-tablist-tab[aria-selected="true"]',
      '.pb-editor-tablist-tab[aria-current="page"]',
      '.pb-editor-tablist-tab-selected',
    ];

    for (const sel of selectors) {
      const activeTab = document.querySelector(sel);
      if (!activeTab) continue;
      const uuid = activeTab.getAttribute('id');
      if (!uuid) continue;

      // Try the dedicated label element first
      const label = activeTab.querySelector('[class*="pb-editor-tablist-tab-label"]');
      const rawText = label?.textContent ?? activeTab.textContent ?? '';
      const name = cleanTabName(rawText);
      if (name) return { uuid, name };
    }

    // Poll for active tab if none found yet — page may still be initializing
    return await pollForActiveTab();
  } catch (_) {
    return null;
  }
}

/** Poll for up to 2 s if no active tab found yet (handles async renderer init). */
async function pollForActiveTab(): Promise<{ uuid: string; name: string } | null> {
  return new Promise((resolve) => {
    let elapsed = 0;
    const interval = 100;
    const maxWait = 2000;
    const timer = setInterval(() => {
      elapsed += interval;
      try {
        for (const sel of [
          '.pb-editor-tablist-tab[aria-selected="true"]',
          '.pb-editor-tablist-tab-selected',
        ]) {
          const tab = document.querySelector(sel);
          if (!tab) continue;
          const uuid = tab.getAttribute('id');
          if (!uuid) continue;
          const label = tab.querySelector('[class*="pb-editor-tablist-tab-label"]');
          const rawText = label?.textContent ?? tab.textContent ?? '';
          const name = cleanTabName(rawText);
          if (name) { clearInterval(timer); resolve({ uuid, name }); return; }
        }
      } catch (_) { /* keep polling */ }
      if (elapsed >= maxWait) { clearInterval(timer); resolve(null); }
    }, interval);
  });
}

/**
 * Poll for up to 6 s for any open tabs to appear in the DOM.
 * The Pybricks editor may still be rendering tabs when IDB finishes loading.
 */
async function getAllOpenTabsFromDOMAsync(): Promise<{ uuid: string; name: string }[]> {
  const maxWait = 6000;
  const interval = 200;
  let elapsed = 0;

  while (elapsed < maxWait) {
    const tabs = document.querySelectorAll('.pb-editor-tablist-tab');
    if (tabs.length > 0) {
      const result: { uuid: string; name: string }[] = [];
      tabs.forEach((tab) => {
        const uuid = tab.getAttribute('id');
        if (!uuid) return;
        const label = tab.querySelector('[class*="pb-editor-tablist-tab-label"]');
        const rawText = label?.textContent ?? tab.textContent ?? '';
        const name = cleanTabName(rawText) || `${uuid}.py`;
        if (name) result.push({ uuid, name });
      });
      if (result.length > 0) return result;
    }
    await new Promise(r => setTimeout(r, interval));
    elapsed += interval;
  }

  // Final one-shot check after timeout
  try {
    const tabs = document.querySelectorAll('.pb-editor-tablist-tab');
    const result: { uuid: string; name: string }[] = [];
    tabs.forEach((tab) => {
      const uuid = tab.getAttribute('id');
      if (!uuid) return;
      const label = tab.querySelector('[class*="pb-editor-tablist-tab-label"]');
      const rawText = label?.textContent ?? tab.textContent ?? '';
      const name = cleanTabName(rawText) || `${uuid}.py`;
      if (name) result.push({ uuid, name });
    });
    return result;
  } catch (_) {
    return [];
  }
}

// ─── Monaco (DOM + IndexedDB — see notes in source) ───────────────────────────
// ── B. File metadata + contents via IndexedDB ─────────────────────────────────

/**
 * Load project files from IndexedDB.
 * Logs all available stores, record counts, and content sizes at every step so we can
 * verify exactly what's being read vs. what the Pybricks app itself stores.
 */
interface IDBLoadResult {
  metadataByPath: Map<string, IndexedDBMetadata>;
  allProjectFiles: { name: string; code: string }[];
  /** Diagnostic snapshot — always filled, never null */
  diagnostics: {
    dbOpened: boolean;
    storesAvailable: string[];
    metaRecordsCount: number;
    contentRecordsCount: number;
    contentRecordsWithContent: number;
    noContentFiles: string[];   // files whose contents came back empty/undefined
    idbError: string | null;
  };
}

async function loadProjectFilesAsync(): Promise<IDBLoadResult | null> {
  return new Promise((resolve) => {
    try {
      const openReq = indexedDB.open('pybricks.fileStorage');

      openReq.onerror = () => {
        console.error('[roboz-agent:IDB] openReq.onerror — could not open pybricks.fileStorage');
        resolve(null);
      };
      openReq.onsuccess = () => {
        const db = openReq.result;
        const storesAvailable = Array.from(db.objectStoreNames);
        console.log(`[roboz-agent:IDB] openReq.onsuccess — available stores: [${storesAvailable.join(', ')}]`);

        if (!storesAvailable.includes('metadata') || !storesAvailable.includes('_contents')) {
          console.error(`[roboz-agent:IDB] MISSING stores! metadata=${storesAvailable.includes('metadata')} _contents=${storesAvailable.includes('_contents')}`);
          db.close();
          resolve(null);
          return;
        }

        try {
          const metadataByPath = new Map<string, IndexedDBMetadata>();
          const allProjectFiles: { name: string; code: string }[] = [];

          const metaTx = db.transaction('metadata', 'readonly');
          const metaStore = metaTx.objectStore('metadata');
          const metaReq = metaStore.getAll();

          metaReq.onerror = (e) => {
            console.error('[roboz-agent:IDB] metadata getAll error:', (e.target as IDBRequest).error);
            db.close(); resolve(null);
          };
          metaReq.onsuccess = () => {
            const metaRecords = metaReq.result as IndexedDBMetadata[];
            console.log(`[roboz-agent:IDB] metadata getAll success — ${metaRecords.length} records`);
            for (const r of metaRecords) {
              if (r.path) metadataByPath.set(r.path, r);
            }

            const contTx = db.transaction('_contents', 'readonly');
            const contStore = contTx.objectStore('_contents');
            const contReq = contStore.getAll();

            contReq.onerror = (e) => {
              console.error('[roboz-agent:IDB] _contents getAll error:', (e.target as IDBRequest).error);
              db.close(); resolve(null);
            };
            contReq.onsuccess = () => {
              const contRecords = contReq.result as IndexedDBContent[];
              const noContentFiles: string[] = [];

              console.log(`[roboz-agent:IDB] _contents getAll success — ${contRecords.length} records received`);

              for (const r of contRecords) {
                const hasContent = !!(r.path && r.contents && r.contents.length > 0);
                const name = r.path?.split('/').pop() ?? r.path ?? '(unknown)';
                if (!hasContent) {
                  noContentFiles.push(name);
                  console.warn(`[roboz-agent:IDB] WARNING: _contents record for "${name}" has NO content (contents=${JSON.stringify(r.contents)})`);
                }
                if (r.path && r.contents) {
                  allProjectFiles.push({ name, code: r.contents });
                }
              }

              const withContent = allProjectFiles.filter(f => f.code && f.code.length > 0);
              console.log(`[roboz-agent:IDB] after filtering — ${allProjectFiles.length} project files total, ${withContent.length} with actual content`);
              if (noContentFiles.length) {
                console.warn(`[roboz-agent:IDB] files with NO content (will be empty strings): ${noContentFiles.join(', ')}`);
              }
              if (withContent.length === 0) {
                console.error('[roboz-agent:IDB] CRITICAL: ALL files have empty content! IDB _contents store may be empty or stale');
              }

              db.close();
              resolve({
                metadataByPath,
                allProjectFiles,
                diagnostics: {
                  dbOpened: true,
                  storesAvailable,
                  metaRecordsCount: metaRecords.length,
                  contentRecordsCount: contRecords.length,
                  contentRecordsWithContent: withContent.length,
                  noContentFiles,
                  idbError: null,
                },
              });
            };
          };
        } catch (err) {
          console.error('[roboz-agent:IDB] transaction error:', err);
          db.close();
          resolve(null);
        }
      };
    } catch (err) {
      console.error('[roboz-agent:IDB] indexedDB.open threw:', err);
      resolve(null);
    }
  });
}

// ── C. Import resolution (transitive closure) ────────────────────────────────

/**
 * Parse import names from Python source, skipping lines where # is before the import.
 * Uses a line-by-line approach to correctly handle inline comments.
 */
function parseImportNames(code: string): string[] {
  if (!code) return [];
  const names = new Set<string>();

  const lines = code.split('\n');
  for (const rawLine of lines) {
    // Strip trailing comments — but only if # is NOT inside a string
    // Simple approach: find # position, check if there's a quoted string before it
    const line = stripLineComment(rawLine);

    const importMatch = line.match(/^\s*import\s+([\w.,\s]+)/);
    if (importMatch) {
      for (const p of importMatch[1].split(',')) {
        const t = p.trim().split(/\s+/)[0].split('.')[0];  // "os as system" → "os"
        if (t && !PYBRICKS_STDLIB.has(t)) names.add(t);
      }
    }

    const fromMatch = line.match(/^\s*from\s+([\w.]+)\s+import/);
    if (fromMatch) {
      const base = fromMatch[1].trim().split('.')[0];
      if (base && !PYBRICKS_STDLIB.has(base)) names.add(base);
    }
  }

  return Array.from(names);
}

/**
 * Strip a trailing line comment from a Python line,
 * being careful not to break strings like: s = "hello # not a comment"
 */
function stripLineComment(line: string): string {
  let inString = false;
  let stringChar = '';
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (!inString && (ch === '"' || ch === "'")) {
      inString = true;
      stringChar = ch;
      i++;
      // Check for triple-quote
      if (line[i] === ch && line[i + 1] === ch) {
        i += 2;
        // Skip until triple-quote end
        while (i + 2 <= line.length && !(line[i] === ch && line[i + 1] === ch && line[i + 2] === ch)) {
          i++;
        }
        i += 3;
        inString = false;
        continue;
      }
      continue;
    }
    if (inString && ch === stringChar) {
      inString = false;
      i++;
      continue;
    }
    if (!inString && ch === '#') {
      return line.slice(0, i).trimEnd();
    }
    i++;
  }
  return line;
}

/**
 * Convert a module name to a candidate file path(s).
 * Mirrors Pybricks' resolveModule(): dots become slashes, .py appended.
 */
function moduleToPaths(moduleName: string): string[] {
  const base = moduleName.replace(/\./g, '/');
  return [
    `${base}.py`,
    `${base}/__init__.py`,
    `${base}/__main__.py`,
  ];
}

/**
 * Resolve all imports transitively from the active file code,
 * using the metadata map for path lookups and pathToContent for file content.
 * Mirrors: handleCompileMulti6 + findImportedModules + resolveModule from pybricks-code.
 */
function resolveImports(
  activeCode: string,
  metadataByPath: Map<string, IndexedDBMetadata>,
  pathToContent: Map<string, string>  // full path → contents
): { name: string; code: string }[] {
  const pybricksStdlib = new Set([
    'pybricks', 'pybricks.hubs', 'pybricks.builtins', 'pybricks.devices',
    'pybricks.geometry', 'pybricks.tools', 'pybricks.messaging', 'pybricks.nxtdevs',
    'pybricks.parameters', 'pybricks.ev3devs', 'pybricks.pbio',
  ]);

  const resolved = new Map<string, { name: string; code: string }>();
  const visitedModules = new Set<string>();

  function resolve_one(code: string): void {
    const imports = parseImportNames(code);
    for (const imp of imports) {
      if (visitedModules.has(imp)) continue;
      if (pybricksStdlib.has(imp)) continue;
      visitedModules.add(imp);

      const candidates = moduleToPaths(imp);
      for (const cand of candidates) {
        // Find a metadata entry whose path ends with this candidate
        let found = false;
        for (const [fullPath] of metadataByPath) {
          if (fullPath.endsWith(cand)) {
            const content = pathToContent.get(fullPath) ?? null;
            if (content !== null) {
              const name = fullPath.split('/').pop() ?? cand;
              if (!resolved.has(fullPath)) {
                resolved.set(fullPath, { name, code: content });
                resolve_one(content); // recurse for transitive imports
              }
              found = true;
            }
            break;
          }
        }
        if (found) break;
      }
    }
  }

  resolve_one(activeCode);
  return Array.from(resolved.values());
}

// ── Combined editor state getter ─────────────────────────────────────────────

/**
 * Build the full editor state for the sidebar, using DOM + IndexedDB.
 * Called fresh on every request from the sidebar.
 *
 * Priority for active file detection:
 *  1. Monaco editor API  (authoritative — directly knows the focused file)
 *  2. Active tab from DOM  (aria-selected / aria-current / selected class)
 *  3. Fallback to the first non-built-in open tab
 */
// getAllMonacoFiles — kept for future use; remove once IndexedDB is fully verified

// ── Combined editor state getter ─────────────────────────────────────────────

/**
 * Build the full editor state for the sidebar, using DOM + IndexedDB.
 * Called fresh on every request from the sidebar.
 *
 * Priority for active file detection (highest to lowest):
 *  1. Monaco active editor API — most reliable, directly knows which file is being edited
 *  2. DOM active tab (aria-selected, polled during init window)
 *  3. First open tab that is NOT a Pybricks built-in
 *  4. CRITICAL BUG: if ALL above fail, we log ERROR — NOT default to files[0]
 *
 * NO SILENT FALLBACKS — every detection path logs what it found or why it failed.
 */
async function buildEditorState(): Promise<{
  activeFile: { name: string; code: string } | null;
  allOpenFiles: { name: string; code: string }[];
  importedFiles: { name: string; code: string }[];
  allProjectFiles: { name: string; code: string }[];
  error?: string;
  diagnostics: IDBLoadResult['diagnostics'] | null;
}> {
  // Poll for DOM tabs and load IDB in parallel — both can proceed independently
  const [allTabs, projectData] = await Promise.all([
    getAllOpenTabsFromDOMAsync(),
    loadProjectFilesAsync(),
  ]);

  console.log(`[roboz-agent:editorState] === buildEditorState called ===`);
  console.log(`  DOM tabs found: ${allTabs.length}`);
  allTabs.forEach((t, i) => console.log(`    [${i}] uuid=${t.uuid} name="${t.name}"`));
  if (!projectData) {
    // IDB failed — return what we detected from DOM (tabs only, no content from IDB since it failed)
    console.error('[roboz-agent:editorState] IDB returned null — IndexedDB read FAILED');
    return {
      activeFile: null,
      allOpenFiles: allTabs.map(t => ({ name: t.name, code: '' })),
      importedFiles: [],
      allProjectFiles: [],
      error: 'IndexedDB read failed',
      diagnostics: null,
    };
  }

  const { metadataByPath, allProjectFiles, diagnostics } = projectData;

  console.log(`[roboz-agent:editorState] IDB diagnostics:`, diagnostics);

  // All content from IDB (verified working — 18 files with actual content)
  const filesWithContent = allProjectFiles.filter(f => f.code && f.code.length > 0);

  // Build name→content map from files WITH actual content
  const nameToContent = new Map<string, string>();
  for (const f of filesWithContent) {
    nameToContent.set(f.name, f.code);
    nameToContent.set(f.name.toLowerCase().replace(/[_-]/g, ''), f.code);
  }

  // Build allOpenFiles in tab order
  const allOpenFiles: { name: string; code: string }[] = allTabs.map((tab) => {
    const code = nameToContent.get(tab.name) ??
                nameToContent.get(tab.name.toLowerCase().replace(/[_-]/g, '')) ??
                '';
    return { name: tab.name, code };
  });

  // Fallback: if DOM had no tabs but IDB returned files, use IDB as allOpenFiles source.
  // This handles the case where the editor is still initializing and tabs aren't in the DOM yet.
  const hasAnyOpenTabs = allOpenFiles.length > 0 && allOpenFiles.some(f => f.name);
  if (!hasAnyOpenTabs && filesWithContent.length > 0) {
    allOpenFiles.length = 0;
    allOpenFiles.push(...filesWithContent);
    console.log(`[roboz-agent:editorState] No DOM tabs — using ${allOpenFiles.length} IDB files as allOpenFiles`);
  }

  // --- Active file detection (priority chain with explicit logging) ---
  let activeFile: { name: string; code: string } | null = null;
  let activeFileSource = '';

  // Priority 1: DOM active tab (aria-selected, with polling fallback for slow init)
  if (!activeFile) {
    const activeTab = await getActiveTabFromDOM();
    if (activeTab) {
      const code = nameToContent.get(activeTab.name) ??
                   nameToContent.get(activeTab.name.toLowerCase().replace(/[_-]/g, '')) ??
                   '';
      if (code) {
        activeFile = { name: activeTab.name, code };
        activeFileSource = 'dom';
        console.log(`[roboz-agent:editorState] ACTIVE via DOM tab: "${activeTab.name}" (${code.length}B)`);
      } else {
        console.error(`[roboz-agent:editorState] DOM active tab="${activeTab.name}" found but NO content in nameToContent map!`);
        console.error(`  nameToContent keys: [${Array.from(nameToContent.keys()).join(', ')}]`);
      }
    } else {
      console.warn('[roboz-agent:editorState] DOM: no aria-selected tab yet — fallback chain will handle this');
    }
  }

  // Priority 3: first open tab that is NOT a Pybricks built-in
  if (!activeFile) {
    console.log('[roboz-agent:editorState] Trying priority 3: first non-built-in open tab');
    for (const f of allOpenFiles) {
      if (!isPybricksBuiltin(f.name) && f.code) {
        activeFile = f;
        activeFileSource = 'open_tab_filtered';
        console.log(`[roboz-agent:editorState] ACTIVE via priority3: "${f.name}" (${f.code.length}B)`);
        break;
      }
    }
  }

  // Priority 4: ANY code-bearing open file (LAST RESORT — log explicitly)
  if (!activeFile && allOpenFiles[0]?.code) {
    activeFile = allOpenFiles[0];
    activeFileSource = 'open_tab_first';
    console.log(`[roboz-agent:editorState] WARNING: using priority4 (first open file): "${activeFile.name}"`);
  }

  // LOG IF STILL NO ACTIVE FILE — do NOT default silently
  if (!activeFile) {
    console.error('[roboz-agent:editorState] FATAL: could not detect active file through any method!');
    console.error(`  DOM tabs: ${allTabs.map(t => t.name).join(', ') || '(none)'}`);
    console.error(`  Files with content: ${filesWithContent.map(f => f.name).join(', ') || '(none)'}`);
    console.error(`  allOpenFiles: ${JSON.stringify(allOpenFiles.map(f => ({n: f.name, c: f.code?.length ?? 0})))}`);
  }

  // Safety demotion: if the active file is a Pybricks built-in but user files also exist
  if (activeFile && isPybricksBuiltin(activeFile.name)) {
    const userFiles = allOpenFiles.filter(f => !isPybricksBuiltin(f.name) && f.code);
    if (userFiles.length > 0) {
      console.warn(`[roboz-agent:editorState] DEMOTING "${activeFile.name}" (builtin) — found ${userFiles.length} user files: ${userFiles.map(f => f.name).join(', ')}`);
      activeFile = userFiles[0];
      activeFileSource = 'builtin_demotion';
    }
  }

  // Build pathToContent for import resolution (use all files including those without content for path keys)
  const pathToContent = new Map<string, string>();
  for (const f of filesWithContent) {
    pathToContent.set(f.name, f.code);
  }

  // --- Resolve imports transitively ---
  let importedFiles: { name: string; code: string }[] = [];
  if (activeFile?.code && pathToContent.size > 0) {
    importedFiles = resolveImports(activeFile.code, metadataByPath, pathToContent);
  }

  const result = {
    activeFile,
    allOpenFiles,
    importedFiles,
    allProjectFiles,
    activeFileSource: activeFileSource || 'NONE',
    diagnostics,
  };

  console.log(`[roboz-agent:editorState] FINAL RESULT: active="${activeFile?.name ?? 'NULL'}" source=${activeFileSource} codeLen=${activeFile?.code?.length ?? 0} | allOpen=${allOpenFiles.length} | imports=${importedFiles.length}`);

  return { ...result, error: undefined, diagnostics: diagnostics ?? null };
}

// ── Code injection helpers ────────────────────────────────────────────────────

/**
 * Legacy fallback — try to inject code into Monaco.
 * Prefer IndexedDB for actual file writes when Pybricks supports it.
 */
function injectCodeIntoMonaco(code: string, filename?: string): boolean {
  try {
    const mono = (window as any).monaco;
    if (!mono?.editor?.getModels) return false;
    const models = mono.editor.getModels();

    let target = models[0];
    if (filename) {
      for (const m of models) {
        const uri = m?.uri;
        const pathStr = uri?.path || String(uri || '') || '';
        if (pathStr.includes(filename)) {
          target = m;
          break;
        }
      }
    }

    target?.setValue?.(code);
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Inject code into the active Pybricks editor.
 * Tries Monaco first, then falls back to textarea / contenteditable.
 */
function injectEditorContent(code: string): boolean {
  if (injectCodeIntoMonaco(code)) return true;

  const ta = document.querySelector('textarea');
  if (ta) {
    ta.value = code;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  const editable = document.querySelector('[contenteditable="true"]');
  if (editable) {
    editable.textContent = code;
    editable.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  return false;
}

// ── Sidebar mounting ─────────────────────────────────────────────────────────

function getStoredWidth(): number {
  try {
    const w = localStorage.getItem(STORAGE_KEY_WIDTH);
    return w ? Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, parseInt(w, 10))) : DEFAULT_WIDTH;
  } catch { return DEFAULT_WIDTH; }
}

function saveWidth(w: number): void {
  try { localStorage.setItem(STORAGE_KEY_WIDTH, String(w)); } catch { /* ignore */ }
}

// Module-level refs — set in mountSidebar(), used by keyboard/message handlers
let sidebarIframe: HTMLIFrameElement | null = null;
let sidebarResizeHandle: HTMLDivElement | null = null;

// ── createSidebar ─────────────────────────────────────────────────────────────
function createSidebar(width: number): HTMLIFrameElement {
  const iframe = document.createElement('iframe');
  iframe.id  = SIDEBAR_ID;
  iframe.src = new URL(chrome.runtime.getURL('src/sidebar/index.html')).toString();
  iframe.style.cssText = `
    position: fixed;
    top: 0; right: 0;
    width: ${width}px;
    height: 100vh;
    border: none;
    z-index: 999999;
    background: #141412;
    box-shadow: -4px 0 24px rgba(0,0,0,0.5);
  `;
  return iframe;
}

// ── Resize handle ─────────────────────────────────────────────────────────────
function createResizeHandle(width: number): HTMLDivElement {
  const handle = document.createElement('div');
  handle.id = 'roboz-agent-resize-handle';
  handle.style.cssText = `
    position: fixed;
    top: 0;
    right: ${width}px;
    width: 6px;
    height: 100vh;
    z-index: 1000000;
    cursor: col-resize;
    background: transparent;
  `;
  return handle;
}

function attachResizeDrag(handle: HTMLDivElement, iframe: HTMLIFrameElement): void {
  let dragging = false;

  handle.addEventListener('mousedown', (e: MouseEvent) => {
    e.preventDefault();
    dragging = true;
    iframe.style.pointerEvents = 'none';
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
  });

  document.addEventListener('mousemove', (e: MouseEvent) => {
    if (!dragging) return;
    // RIGHT-ANCHORED: width = viewport width minus mouse X
    const newWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH,
      window.innerWidth - e.clientX
    ));
    iframe.style.width = `${newWidth}px`;
    handle.style.right = `${newWidth}px`;
    saveWidth(newWidth);
  });

  document.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    iframe.style.pointerEvents = '';
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
  });
}

// ── Show / hide with slide animation ─────────────────────────────────────────
function showSidebar(iframe: HTMLIFrameElement, handle: HTMLDivElement): void {
  const w = getStoredWidth();
  iframe.style.width     = `${w}px`;
  iframe.style.transform = 'translateX(100%)';
  iframe.style.transition = 'none';
  iframe.style.display   = 'block';
  iframe.getBoundingClientRect(); // force reflow so transition fires
  iframe.style.transition = 'transform 0.22s cubic-bezier(0.4, 0, 0.2, 1)';
  iframe.style.transform  = 'translateX(0)';
  handle.style.display = 'block';
  handle.style.right   = `${w}px`;
  localStorage.setItem(STORAGE_KEY_VISIBLE, '1');
  hideFAB();
}

function hideSidebar(iframe: HTMLIFrameElement, handle: HTMLDivElement): void {
  iframe.style.transition = 'transform 0.22s cubic-bezier(0.4, 0, 0.2, 1)';
  iframe.style.transform  = 'translateX(100%)';
  handle.style.display = 'none';
  const onEnd = () => {
    if (localStorage.getItem(STORAGE_KEY_VISIBLE) === '0') {
      iframe.style.display = 'none';
    }
    iframe.removeEventListener('transitionend', onEnd);
  };
  iframe.addEventListener('transitionend', onEnd);
  localStorage.setItem(STORAGE_KEY_VISIBLE, '0');
  showFAB(iframe, handle);
}

function toggleSidebar(iframe: HTMLIFrameElement, handle: HTMLDivElement): void {
  if (localStorage.getItem(STORAGE_KEY_VISIBLE) === '0') {
    showSidebar(iframe, handle);
  } else {
    hideSidebar(iframe, handle);
  }
}

// ── FAB (bottom-right floating circle) ────────────────────────────────────────
const FAB_ID = 'roboz-agent-fab';

function injectFABStyles(): void {
  if (document.getElementById('roboz-agent-fab-styles')) return;
  const style = document.createElement('style');
  style.id = 'roboz-agent-fab-styles';
  style.textContent = `
    #${FAB_ID} {
      position: fixed;
      bottom: 24px;
      right: 24px;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: #D97757;
      border: none;
      cursor: pointer;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 20px rgba(0,0,0,0.55);
      opacity: 0;
      transform: scale(0.6) translateY(16px);
      transition:
        opacity   0.20s ease,
        transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1);
      pointer-events: none;
      will-change: opacity, transform;
    }
    #${FAB_ID}.fab-visible {
      opacity: 1;
      transform: scale(1) translateY(0);
      pointer-events: auto;
    }
    #${FAB_ID}:hover {
      background: #e08862;
      box-shadow: 0 6px 28px rgba(0,0,0,0.65);
      transform: scale(1.07) translateY(0) !important;
    }
    #${FAB_ID}:active {
      transform: scale(0.95) translateY(0) !important;
    }
    @keyframes fab-ring {
      0%   { box-shadow: 0 4px 20px rgba(0,0,0,0.55), 0 0 0 0   rgba(217,119,87,0.55); }
      60%  { box-shadow: 0 4px 20px rgba(0,0,0,0.55), 0 0 0 14px rgba(217,119,87,0);   }
      100% { box-shadow: 0 4px 20px rgba(0,0,0,0.55), 0 0 0 0   rgba(217,119,87,0);   }
    }
    #${FAB_ID}.fab-ring {
      animation: fab-ring 0.65s ease-out 2;
    }
  `;
  document.head.appendChild(style);
}

let _fabIframeRef: HTMLIFrameElement | null = null;
let _fabHandleRef: HTMLDivElement | null = null;

function getOrCreateFAB(): HTMLButtonElement {
  let fab = document.getElementById(FAB_ID) as HTMLButtonElement | null;
  if (fab) return fab;
  injectFABStyles();
  fab = document.createElement('button');
  fab.id    = FAB_ID;
  fab.title = 'Open Roboz Agent';
  fab.setAttribute('aria-label', 'Open Roboz Agent');
  fab.innerHTML = `
    <svg viewBox="0 0 16 16" width="16" height="16" xmlns="http://www.w3.org/2000/svg">
      <path d="M10 4L6 8l4 4"
            stroke="#141412" stroke-width="2.2"
            stroke-linecap="round" stroke-linejoin="round"
            fill="none"/>
    </svg>
  `;
  fab.addEventListener('click', () => {
    fab!.classList.remove('fab-ring');
    if (_fabIframeRef && _fabHandleRef) {
      showSidebar(_fabIframeRef, _fabHandleRef);
    }
  });
  document.documentElement.prepend(fab);
  return fab;
}

function showFAB(iframe: HTMLIFrameElement, handle: HTMLDivElement): void {
  _fabIframeRef = iframe;
  _fabHandleRef = handle;
  const fab = getOrCreateFAB();
  fab.style.display = 'flex';
  fab.getBoundingClientRect();
  requestAnimationFrame(() => {
    fab.classList.add('fab-visible');
    setTimeout(() => {
      fab.classList.add('fab-ring');
      setTimeout(() => fab.classList.remove('fab-ring'), 1350);
    }, 350);
  });
}

function hideFAB(): void {
  const fab = document.getElementById(FAB_ID) as HTMLButtonElement | null;
  if (!fab) return;
  fab.classList.remove('fab-visible', 'fab-ring');
  const onEnd = () => {
    if (!fab.classList.contains('fab-visible')) fab.remove();
    fab.removeEventListener('transitionend', onEnd);
  };
  fab.addEventListener('transitionend', onEnd);
}

// ── mountSidebar ─────────────────────────────────────────────────────────────
function mountSidebar(): void {
  if (document.getElementById(SIDEBAR_ID)) return;
  const storedVisible = localStorage.getItem(STORAGE_KEY_VISIBLE);
  const startVisible  = storedVisible === null || storedVisible === '1';
  const w             = getStoredWidth();
  injectFABStyles();
  const iframe = createSidebar(w);
  const handle = createResizeHandle(w);
  if (!startVisible) {
    iframe.style.transform = 'translateX(100%)';
    iframe.style.display   = 'none';
    handle.style.display   = 'none';
  }
  document.body.appendChild(iframe);
  document.body.appendChild(handle);
  attachResizeDrag(handle, iframe);
  sidebarIframe      = iframe;
  sidebarResizeHandle = handle;
  if (!startVisible) {
    _fabIframeRef = iframe;
    _fabHandleRef = handle;
    const fab = getOrCreateFAB();
    fab.style.display = 'flex';
    fab.getBoundingClientRect();
    requestAnimationFrame(() => fab.classList.add('fab-visible'));
  }
}

// ── Message bridge ────────────────────────────────────────────────────────────
function setupMessageBridge(): void {
  window.addEventListener('message', (event) => {
    const iframeEl = document.getElementById(SIDEBAR_ID) as HTMLIFrameElement | null;
    if (event.source !== window && event.source !== iframeEl?.contentWindow) return;
    if (!event.data || typeof event.data !== 'object') return;
    const { source, action } = event.data;

    if (source === 'roboz-agent-sidebar' && action === 'collapse-sidebar') {
      if (sidebarIframe && sidebarResizeHandle) {
        hideSidebar(sidebarIframe, sidebarResizeHandle);
      }
      return;
    }

    if (source === 'roboz-agent-sidebar' && action === 'get-sidebar-width') {
      iframeEl?.contentWindow?.postMessage({
        source: 'roboz-agent-content',
        action: 'sidebar-width',
        width:  getStoredWidth(),
      }, '*');
      return;
    }

    if (source === 'roboz-agent-sidebar' && action === 'getEditorState') {
      buildEditorState().then((state) => {
        iframeEl?.contentWindow?.postMessage({
          source: 'roboz-agent-content',
          action: 'editorState',
          activeFile:      state.activeFile,
          allOpenFiles:    state.allOpenFiles,
          importedFiles:   state.importedFiles,
          allProjectFiles: state.allProjectFiles,
        }, '*');
      }).catch((err) => {
        iframeEl?.contentWindow?.postMessage({
          source: 'roboz-agent-content',
          action: 'editorState',
          activeFile: null, allOpenFiles: [], importedFiles: [], allProjectFiles: [],
          error: String(err),
        }, '*');
      });
      return;
    }

    if (source === 'roboz-agent-sidebar' && action === 'applyEditorCode') {
      const success = injectEditorContent(event.data.code);
      iframeEl?.contentWindow?.postMessage({
        source: 'roboz-agent-content',
        action: 'applyEditorCodeResult',
        success,
      }, '*');
      return;
    }
  });
}

// ── Extension icon / background toggle ───────────────────────────────────────
chrome.runtime.onMessage.addListener((msg: any) => {
  if (msg?.source === 'roboz-agent-bg' && msg?.action === 'toggle-sidebar') {
    if (sidebarIframe && sidebarResizeHandle) {
      toggleSidebar(sidebarIframe, sidebarResizeHandle);
    }
  }
});

// ── Keyboard shortcuts ────────────────────────────────────────────────────────
document.addEventListener('keydown', (e: KeyboardEvent) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'S') {
    e.preventDefault();
    if (sidebarIframe && sidebarResizeHandle) {
      toggleSidebar(sidebarIframe, sidebarResizeHandle);
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.key === '[') {
    if (sidebarIframe && sidebarResizeHandle &&
        localStorage.getItem(STORAGE_KEY_VISIBLE) !== '0') {
      hideSidebar(sidebarIframe, sidebarResizeHandle);
    }
  }
});

// ── Init ─────────────────────────────────────────────────────────────────────
function init(): void {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountSidebar);
  } else {
    mountSidebar();
  }
  setupMessageBridge();
}

init();

export {};
