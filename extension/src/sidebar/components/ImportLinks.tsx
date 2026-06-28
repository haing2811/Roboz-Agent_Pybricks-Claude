import React, { useMemo } from 'react';
import type { EditorFile } from '@/types';

interface ImportLinksProps {
  activeFile: EditorFile | null | undefined;
  allFiles: EditorFile[];
}

const PYBRICKS_STDLIB = new Set([
  'pybricks', 'pybricks.hubs', 'pybricks.pupdevices', 'pybricks.parameters',
  'pybricks.robotics', 'pybricks.tools', 'pybricks.media', 'pybricks.iodevices',
  'pybricks.versiones', 'pybricks.build', 'pybricks.reports',
]);

function extractImportNames(code: string): string[] {
  if (!code) return [];
  // Strip comments and strings so we don't catch keywords inside them
  const cleaned = code
    .replace(/#.*$/gm, '')
    .replace(/""".*?"""/gs, '')
    .replace(/'''.*?'''/gs, '');

  const names = new Set<string>();

  // "from foo.bar import x, y"  → captures "foo.bar"
  const fromRe = /^from\s+([\w.]+)\s+import\s/im;
  let m: RegExpExecArray | null;
  const fromReCopy = new RegExp(fromRe.source, 'gm');
  while ((m = fromReCopy.exec(cleaned)) !== null) {
    const base = m[1].trim();
    if (!PYBRICKS_STDLIB.has(base)) names.add(base.split('.')[0]);
  }

  // "import foo, foo.bar"  → captures "foo"
  const importRe = /^import\s+([\w.,\s]+)/gm;
  let n: RegExpExecArray | null;
  while ((n = importRe.exec(cleaned)) !== null) {
    const parts = n[1].split(',');
    for (const p of parts) {
      const t = p.trim().split('.')[0];
      if (t && !PYBRICKS_STDLIB.has(t)) names.add(t);
    }
  }

  return Array.from(names);
}

function nameMatches(name: string, fileName: string): boolean {
  const base = fileName.replace(/[_-]/g, '').replace('.py', '');
  const imp = name.replace(/[_-]/g, '');
  return base === imp || base === name || name === base;
}

export const ImportLinks: React.FC<ImportLinksProps> = ({ activeFile, allFiles }) => {
  const imports = useMemo(() => {
    if (!activeFile?.code || allFiles.length === 0) return [];
    const importNames = extractImportNames(activeFile.code);
    const result: { name: string; displayName: string }[] = [];

    for (const imp of importNames) {
      const matchedFile = allFiles.find(f => nameMatches(imp, f.name));
      if (matchedFile && matchedFile.name !== activeFile.name) {
        result.push({ name: matchedFile.name, displayName: imp });
      }
    }
    return result;
  }, [activeFile, allFiles]);

  if (imports.length === 0) return null;

  return (
    <div className="import-links">
      {imports.map(({ name, displayName }) => (
        <span key={name} className="import-link-item">
          <span className="import-link-arrow">→</span>
          <span className="import-link-name" title={`Imported from ${name}`}>
            {displayName}
          </span>
        </span>
      ))}
    </div>
  );
};