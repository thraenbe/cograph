import { walkProjectFiles, gitLsFiles, isAlwaysSkippedDir, type GitLister } from './projectScope';

/**
 * Cheap, parse-free directory scan that powers the instant file-cluster skeleton.
 *
 * The folder/file *structure* of a repo is cheap to compute (one `fs` walk, no
 * parsing); extracting call graphs is what costs minutes on large repos. This
 * module produces the structure synchronously in the extension host so the graph
 * view can paint a collapsed folder tree immediately, before any analyzer runs.
 *
 * Pure TypeScript + `fs`, no native modules (see the packaging note about
 * snap/GLIBCXX); the only subprocess is a lazy `git ls-files`, and only when the
 * tree contains a build-output directory. What counts as part of the project is decided
 * once, in projectScope.ts; full analyses hand this file list to every analyzer.
 */

export type StructureLanguage = 'python' | 'typescript' | 'javascript' | 'java' | 'cpp' | 'c';

export interface StructureFile {
  path: string;
  language: StructureLanguage;
}

export interface StructureFolder {
  path: string;
  /** Depth below the common root (root = 0). */
  depth: number;
  parent: string | null;
  childFolders: string[];
  /** Source files directly inside this folder (not descendants). */
  files: string[];
  /** Recursive count of source files under this folder (for sizing/labels). */
  fileCount: number;
}

export interface StructureTree {
  /** The single common-root folder — the level-0 node of the skeleton. */
  root: string;
  folders: Record<string, StructureFolder>;
  files: StructureFile[];
  totalFiles: number;
}

const EXT_LANGUAGE: Record<string, StructureLanguage> = {
  '.py': 'python',
  '.ts': 'typescript', '.tsx': 'typescript', '.mts': 'typescript', '.cts': 'typescript',
  '.js': 'javascript', '.jsx': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript',
  '.java': 'java',
  '.c': 'c',
  '.cpp': 'cpp', '.cc': 'cpp', '.cxx': 'cpp', '.c++': 'cpp',
  '.hpp': 'cpp', '.hh': 'cpp', '.hxx': 'cpp', '.h++': 'cpp', '.h': 'cpp',
  '.vue': 'typescript', '.svelte': 'typescript', // parse-free guess; the analyzer sets the node's real language
};

function splitSegments(p: string): string[] {
  return p.split(/[\\/]+/).filter(Boolean);
}

/** Like path.dirname but stable across separators; returns '' at the filesystem root. */
function dirOf(p: string): string {
  const idx = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
  return idx >= 0 ? p.substring(0, idx) : '';
}

const SFC_EXTS = new Set(['.vue', '.svelte']);

/**
 * Is this a .vue / .svelte file, in any case (App.VUE)? The same rule as the analyzers'
 * isSfcPath (scripts/sfcScript.js); every host-side discovery path asks this one.
 */
export function isSfcFileName(name: string): boolean {
  const dot = name.lastIndexOf('.');
  return dot >= 0 && SFC_EXTS.has(name.slice(dot).toLowerCase());
}

export function sourceLanguage(name: string): StructureLanguage | null {
  if (/\.d\.[mc]?ts$/.test(name)) { return null; } // declaration files aren't analyzed
  const dot = name.lastIndexOf('.');
  if (dot < 0) { return null; }
  const ext = name.slice(dot);
  const exact = EXT_LANGUAGE[ext];
  if (exact) { return exact; }
  // The C++ analyzer and the component check match extensions case-insensitively
  // (.CPP, .H, .VUE); the others do not.
  const folded = EXT_LANGUAGE[ext.toLowerCase()];
  return folded === 'cpp' || isSfcFileName(name) ? folded : null;
}

/**
 * Would a file at this root-relative path be part of the project if git tracked it there?
 * The same rule as the walk (projectScope, F30): a supported source extension and no
 * always-skipped directory on the way. A build-output directory counts, because the
 * question is asked about files git tracks — a pull request's files, or a commit's.
 */
export function isAnalyzablePath(relPath: string): boolean {
  const segs = splitSegments(relPath);
  if (segs.length === 0) { return false; }
  const name = segs[segs.length - 1];
  return sourceLanguage(name) !== null && !segs.slice(0, -1).some(isAlwaysSkippedDir);
}

/** Every supported source file of the project under `root` (parse-free), by projectScope's rule. */
export function listProjectSourceFiles(root: string, list: GitLister = gitLsFiles): StructureFile[] {
  const files: StructureFile[] = [];
  walkProjectFiles(root, (file, name) => {
    const language = sourceLanguage(name);
    if (language) { files.push({ path: file, language }); }
  }, list);
  return files;
}

/** Deepest directory that is an ancestor of every file dir (the single skeleton root). */
function commonRoot(fileDirs: string[]): string {
  let common = splitSegments(fileDirs[0]);
  for (const d of fileDirs) {
    const segs = splitSegments(d);
    let i = 0;
    while (i < common.length && i < segs.length && common[i] === segs[i]) { i++; }
    common.length = i;
  }
  // Walk dirs[0] up to `common.length` segments so the original separators/leading
  // slash/drive are preserved (rather than re-joining the split segments).
  let root = fileDirs[0];
  while (splitSegments(root).length > common.length) { root = dirOf(root); }
  return root;
}

/**
 * Scan a workspace into a folder hierarchy with a single common root. Empty tree
 * (root '', no folders/files) when nothing supported is found.
 */
export function scanStructure(workspaceRoot: string, list: GitLister = gitLsFiles): StructureTree {
  const files = listProjectSourceFiles(workspaceRoot, list);
  if (files.length === 0) {
    return { root: '', folders: {}, files: [], totalFiles: 0 };
  }

  const fileDirs = [...new Set(files.map(f => dirOf(f.path)))];
  const root = commonRoot(fileDirs);
  const rootDepth = splitSegments(root).length;

  const folders: Record<string, StructureFolder> = {};
  // parent → children already linked (was childFolders.includes(): O(n²) in wide folders)
  const linked = new Map<string, Set<string>>();
  const ensureFolder = (p: string): StructureFolder => {
    let folder = folders[p];
    if (!folder) {
      folder = { path: p, depth: splitSegments(p).length - rootDepth, parent: null, childFolders: [], files: [], fileCount: 0 };
      folders[p] = folder;
    }
    return folder;
  };
  ensureFolder(root);

  for (const file of files) {
    const dir = dirOf(file.path);
    ensureFolder(dir).files.push(file.path);
    // Walk dir → root, creating ancestors, linking children, counting files.
    let current = dir;
    while (true) {
      ensureFolder(current).fileCount++;
      if (current === root) { break; }
      const parent = dirOf(current);
      if (!parent || parent === current) { break; } // safety: never escape above root
      const parentFolder = ensureFolder(parent);
      let kids = linked.get(parent);
      if (!kids) { kids = new Set(); linked.set(parent, kids); }
      if (!kids.has(current)) { kids.add(current); parentFolder.childFolders.push(current); }
      folders[current].parent = parent;
      current = parent;
    }
  }

  return { root, folders, files, totalFiles: files.length };
}
