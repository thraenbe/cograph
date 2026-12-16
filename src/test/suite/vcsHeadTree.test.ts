import * as assert from 'assert';
import * as cp from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { defaultExec } from '../../vcs/ghCliSource';
import type { Exec, ExecResult } from '../../vcs/ghCliSource';
import {
  DEFAULT_BUDGET, HeadTreeError, analyzerKeepsPath, branchRef, branchRefs, clearRepoRefs, clearTrees, evictTrees, fetchBranch,
  fetchPullRequestHead, githubRemote, listTrees, lockTree, materializeCommit, mergeBase, pullRequestRef, pullRequestRefs, repoKey, treeDir,
  treeHeldBy, unlockTree,
  fingerprintTree,
} from '../../vcs/engine/headTree';
import type { HeadTreeDeps, TreeMarker } from '../../vcs/engine/headTree';
import { analyzeTreeCached, relPath } from '../../vcs/engine/treeAnalysis';
import { isAnalyzablePath, scanStructure } from '../../structureScanner';
import { DECLARED_TRACKED, gitLsFiles, setDeclarationErrorHandler } from '../../projectScope';

/* eslint-disable @typescript-eslint/no-explicit-any */

const SCRIPTS = path.join(__dirname, '..', '..', '..', 'scripts');

function sh(cwd: string, args: string[], env: Record<string, string> = {}): string {
  return cp.execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...env, GIT_TERMINAL_PROMPT: '0' } }).trim();
}
const GIT_ID = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@x' };

/** Source files in four languages, plus files the graph never shows. */
const BASE_FILES: Record<string, string> = {
  'src/app.ts': 'import { helper } from "./util";\nexport function main() { helper(); other(); }\nexport function other() {}\n',
  'src/util.ts': 'export function helper() { return 1; }\n',
  'src/entry.mts': 'import { load } from "./loader.cjs";\nexport function entry() { load(); }\n',
  'src/loader.cts': 'export function load() {}\n',
  'web/page.js': 'function render() { paint(); }\nfunction paint() {}\nmodule.exports = { render };\n',
  'py/tool.py': 'def run():\n    step()\n\ndef step():\n    pass\n',
  'java/App.java': 'public class App {\n  public void start() { work(); }\n  void work() {}\n}\n',
  'cpp/main.cpp': '#include "lib.h"\nint helper() { return 1; }\nint main() { return helper(); }\n',
  'cpp/lib.h': 'int helper();\n',
  'README.md': '# demo\n',
  'package.json': '{ "name": "demo", "workspaces": ["packages/*"] }\n',
  'tsconfig.json': '{ "compilerOptions": { "paths": { "@u/*": ["src/*"] } } }\n',
  'types/api.d.ts': 'export declare function x(): void;\n',
  'types/api.d.mts': 'export declare function x(): void;\n',
  'types/api.d.cts': 'export declare function x(): void;\n',
  'build/gen.ts': 'export function generated() {}\n',
};

/** A bare "origin" with main, a PR branch exposed as refs/pull/1/head, and a clone to work in. */
function makeRepos(root: string) {
  const origin = path.join(root, 'origin.git');
  const work = path.join(root, 'work');
  fs.mkdirSync(origin, { recursive: true });
  sh(origin, ['init', '--bare', '--quiet', '-b', 'main']);
  const seed = path.join(root, 'seed');
  fs.mkdirSync(seed);
  sh(seed, ['init', '--quiet', '-b', 'main']);
  for (const [rel, text] of Object.entries(BASE_FILES)) {
    fs.mkdirSync(path.dirname(path.join(seed, rel)), { recursive: true });
    fs.writeFileSync(path.join(seed, rel), text);
  }
  sh(seed, ['add', '-A']);
  sh(seed, ['commit', '--quiet', '-m', 'base'], GIT_ID);
  const baseSha = sh(seed, ['rev-parse', 'HEAD']);
  // The pull request: a new function in util.ts, a new file, a deleted file, a doc change.
  sh(seed, ['checkout', '--quiet', '-b', 'feature']);
  fs.writeFileSync(path.join(seed, 'src/util.ts'), 'export function helper() { return extra(); }\nexport function extra() { return 2; }\n');
  fs.writeFileSync(path.join(seed, 'src/new.ts'), 'export function fresh() {}\n');
  fs.rmSync(path.join(seed, 'web/page.js'));
  fs.writeFileSync(path.join(seed, 'README.md'), '# demo, changed\n');
  sh(seed, ['add', '-A']);
  sh(seed, ['commit', '--quiet', '-m', 'feature'], GIT_ID);
  const headSha = sh(seed, ['rev-parse', 'HEAD']);
  // main moves on after the branch point, so the merge base differs from main's tip.
  sh(seed, ['checkout', '--quiet', 'main']);
  fs.writeFileSync(path.join(seed, 'src/later.ts'), 'export function later() {}\n');
  sh(seed, ['add', '-A']);
  sh(seed, ['commit', '--quiet', '-m', 'later'], GIT_ID);
  const mainSha = sh(seed, ['rev-parse', 'HEAD']);
  sh(seed, ['push', '--quiet', origin, 'main', 'feature:refs/pull/1/head']);
  sh(root, ['clone', '--quiet', origin, work]);
  sh(work, ['remote', 'set-url', 'origin', origin]);
  return { origin, work, baseSha, headSha, mainSha };
}

/** Node ids and edges of a graph with paths made relative to `root`, so two trees compare. */
function shape(root: string, graph: { nodes: any[]; edges: any[] }) {
  const key = (n: any) => (n.isLibrary ? `lib:${n.libraryName}:${n.name}` : `${relPath(root, n.file)}::${n.name}::${n.line}`);
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  const nodes = graph.nodes.map(key).sort();
  const edges = graph.edges
    .map(e => { const s = byId.get(e.source), t = byId.get(e.target); return s && t ? `${key(s)} -> ${key(t)}` : null; })
    .filter((x): x is string => !!x).sort();
  return { nodes, edges };
}

/** The real analyzer scripts, run on a directory (python only when a python3 exists). */
function runAnalyzers(dir: string): { nodes: any[]; edges: any[]; languages: string[] } {
  const nodes: any[] = []; const edges: any[] = []; const languages: string[] = [];
  const runs: Array<[string, string[]]> = [
    [process.execPath, [path.join(SCRIPTS, 'analyze_ts.js'), dir]],
    [process.execPath, [path.join(SCRIPTS, 'analyze_js.js'), dir]],
    [process.execPath, [path.join(SCRIPTS, 'analyze_java.js'), dir]],
    [process.execPath, [path.join(SCRIPTS, 'analyze_cpp.js'), dir]],
    ['python3', [path.join(SCRIPTS, 'analyze.py'), dir]],
  ];
  for (const [bin, args] of runs) {
    let out: string;
    try { out = cp.execFileSync(bin, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }); } catch { continue; }
    try {
      const g = JSON.parse(out);
      nodes.push(...g.nodes); edges.push(...g.edges);
      languages.push(path.basename(args[0]));
    } catch { /* an analyzer that printed nothing usable */ }
  }
  return { nodes, edges, languages };
}

suite('vcs engine — headTree on a real repository (no network)', () => {
  let root: string;
  let repos: ReturnType<typeof makeRepos>;
  let storage: string;
  let deps: HeadTreeDeps;
  const log: string[] = [];

  suiteSetup(function () {
    this.timeout(60_000);
    try { sh(os.tmpdir(), ['--version']); } catch { this.skip(); }
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'cograph-head-'));
    repos = makeRepos(root);
  });
  suiteTeardown(() => { if (root) { fs.rmSync(root, { recursive: true, force: true }); } });

  setup(() => {
    storage = fs.mkdtempSync(path.join(root, 'storage-'));
    log.length = 0;
    deps = { repoRoot: repos.work, storageDir: storage, exec: defaultExec, log: (l) => log.push(l) };
  });

  test('fetching a pull request head lands in a namespaced ref and changes nothing of the user\'s', async () => {
    const before = [sh(repos.work, ['rev-parse', 'HEAD']), sh(repos.work, ['status', '--porcelain']), sh(repos.work, ['branch', '--show-current'])];
    const sha = await fetchPullRequestHead(deps, 1);
    assert.strictEqual(sha, repos.headSha);
    assert.strictEqual(sh(repos.work, ['rev-parse', pullRequestRef(1)]), repos.headSha);
    const after = [sh(repos.work, ['rev-parse', 'HEAD']), sh(repos.work, ['status', '--porcelain']), sh(repos.work, ['branch', '--show-current'])];
    assert.deepStrictEqual(after, before);
    assert.ok(!sh(repos.work, ['branch', '--list']).includes('feature'), 'no local branch was created');
  });

  test('fetching a branch and finding the merge base', async () => {
    const main = await fetchBranch(deps, 'main');
    assert.strictEqual(main, repos.mainSha);
    assert.strictEqual(sh(repos.work, ['rev-parse', branchRef('main')]), repos.mainSha);
    const head = await fetchPullRequestHead(deps, 1);
    assert.strictEqual(await mergeBase(deps, head, main), repos.baseSha, 'the branch point, not main\'s tip');
    assert.strictEqual(await githubRemote(deps), 'origin');
  });

  test('a pull request that does not exist, and a branch name that is not one', async () => {
    await assert.rejects(fetchPullRequestHead(deps, 99), (e: HeadTreeError) => e.kind === 'no-such-ref');
    await assert.rejects(fetchBranch(deps, '--upload-pack=x'), (e: HeadTreeError) => e.kind === 'error');
    await assert.rejects(fetchBranch(deps, 'nope'), (e: HeadTreeError) => e.kind === 'no-such-ref');
  });

  test('a remote\'s name is data: spelled as an option it runs nothing', async function () {
    if (process.platform === 'win32') { this.skip(); } // the planted command is a POSIX one
    const canary = path.join(root, 'upload-pack-ran');
    await assert.rejects(fetchPullRequestHead(deps, 1, `--upload-pack=touch ${canary};false`), HeadTreeError);
    assert.ok(!fs.existsSync(canary), 'git took the name for a repository, not for --upload-pack');
  });

  test('materialising copies only the files the graph shows, without touching the real index', async () => {
    const indexBefore = fs.statSync(path.join(repos.work, '.git', 'index')).mtimeMs;
    const sha = await fetchPullRequestHead(deps, 1);
    const tree = await materializeCommit(deps, sha);
    assert.strictEqual(tree.dir, treeDir(deps, sha));
    assert.strictEqual(tree.reused, false);
    const copied: string[] = [];
    const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { walk(p); } else { copied.push(relPath(tree.dir, p) as string); } } };
    walk(tree.dir);
    assert.deepStrictEqual(copied.filter(p => !p.startsWith('.')).sort(),
      ['build/gen.ts', 'cpp/lib.h', 'cpp/main.cpp', 'java/App.java', 'py/tool.py', 'src/app.ts', 'src/entry.mts', 'src/loader.cts', 'src/new.ts', 'src/util.ts'],
      'the PR head includes source files and tracked build/gen.ts; declarations stay out');
    assert.strictEqual(tree.files, 10);
    assert.ok(tree.bytes > 0);
    assert.strictEqual(fs.readFileSync(path.join(tree.dir, 'src/util.ts'), 'utf8').includes('extra()'), true, 'the head\'s content, not the checkout\'s');
    assert.strictEqual(fs.statSync(path.join(repos.work, '.git', 'index')).mtimeMs, indexBefore, 'the user\'s index was not written');
    assert.strictEqual(sh(repos.work, ['status', '--porcelain']), '');
    assert.strictEqual(fs.readdirSync(path.dirname(tree.dir)).filter(n => n.startsWith('.index-')).length, 0, 'the temporary index is gone');
  });

  test('a copy that was written to is never reused: an editor save into the tree discards it', async () => {
    const sha = await fetchPullRequestHead(deps, 1);
    const first = await materializeCommit({ ...deps, now: () => 1000 }, sha);
    // The analysis cache the panel writes under the copy is not a modification.
    fs.mkdirSync(path.join(first.dir, '.cograph'), { recursive: true });
    fs.writeFileSync(path.join(first.dir, '.cograph', 'cache.json'), '{}');
    assert.strictEqual((await materializeCommit(deps, sha)).reused, true);
    // Someone saved into the copy, as if it were their file.
    const edited = path.join(first.dir, 'src', 'util.ts');
    fs.writeFileSync(edited, fs.readFileSync(edited, 'utf8') + '\nexport function sneaked() {}\n');
    const again = await materializeCommit({ ...deps, now: () => 3000 }, sha);
    assert.strictEqual(again.reused, false, 'discarded and copied afresh');
    assert.ok(!fs.readFileSync(edited, 'utf8').includes('sneaked'), 'the edit is gone from the copy');
    assert.ok(!fs.existsSync(path.join(first.dir, '.cograph')), 'and so is the cache built on it');
    assert.ok(log.some(l => l.includes('was modified since it was copied')));
    // A marker from before fingerprints never passes either.
    const marker = JSON.parse(fs.readFileSync(path.join(first.dir, '.cograph-tree.json'), 'utf8'));
    delete marker.fingerprint;
    fs.writeFileSync(path.join(first.dir, '.cograph-tree.json'), JSON.stringify(marker));
    assert.strictEqual((await materializeCommit(deps, sha)).reused, false);
  });

  test('a second request reuses the copy; a copy without its marker is made again', async () => {
    const sha = await fetchPullRequestHead(deps, 1);
    const first = await materializeCommit({ ...deps, now: () => 1000 }, sha);
    const again = await materializeCommit({ ...deps, now: () => 2000 }, sha);
    assert.deepStrictEqual([again.reused, again.dir, again.files], [true, first.dir, first.files]);
    const marker = JSON.parse(fs.readFileSync(path.join(first.dir, '.cograph-tree.json'), 'utf8')) as TreeMarker;
    assert.deepStrictEqual([marker.createdAt, marker.lastUsedAt, marker.sha], [1000, 2000, sha]);
    fs.rmSync(path.join(first.dir, '.cograph-tree.json'));
    fs.writeFileSync(path.join(first.dir, 'src', 'util.ts'), 'garbage');
    const remade = await materializeCommit(deps, sha);
    assert.strictEqual(remade.reused, false);
    assert.ok(fs.readFileSync(path.join(first.dir, 'src', 'util.ts'), 'utf8').includes('extra()'));
  });

  test('REGRESSION: the copy analyses exactly like a full checkout of the same commit, in every language', async function () {
    this.timeout(60_000);
    const sha = await fetchPullRequestHead(deps, 1);
    const tree = await materializeCommit(deps, sha);
    // A full checkout of the same commit, with every non-source file in place.
    const full = path.join(root, 'full-checkout');
    sh(root, ['clone', '--quiet', repos.origin, full]);
    sh(full, ['checkout', '--quiet', sha]);
    // The product path first: the structure scan (git-aware since F30) feeds the analyzers. The checkout
    // is a repository; the copy is not, and declares the commit's files instead - the two must agree.
    const scanRel = (root: string) => scanStructure(root).files.map(f => relPath(root, f.path)).sort();
    assert.deepStrictEqual(scanRel(tree.dir), scanRel(full), 'the scanner sees the copy exactly as a checkout of that commit');
    assert.ok(scanRel(tree.dir).includes('build/gen.ts'), 'tracked build output is part of the project on both sides');
    const fromCopy = runAnalyzers(tree.dir);
    const fromFull = runAnalyzers(full);
    assert.ok(fromCopy.languages.length >= 4, `analyzers ran: ${fromCopy.languages.join(', ')}`);
    assert.deepStrictEqual(fromCopy.languages, fromFull.languages);
    const a = shape(tree.dir, fromCopy);
    const b = shape(full, fromFull);
    assert.ok(a.nodes.length >= 10, `enough nodes to mean something: ${a.nodes.length}`);
    assert.deepStrictEqual(a.nodes, b.nodes, 'every function of the full checkout, and no other');
    assert.deepStrictEqual(a.edges, b.edges, 'every call edge of the full checkout, and no other');
    assert.ok(a.edges.some(e => e.includes('src/util.ts::helper') && e.includes('::extra')), 'the head\'s new call is there');
    assert.ok(a.edges.some(e => e.includes('src/entry.mts::entry') && e.includes('src/loader.cts::load')), 'the copied tree resolves the .cjs import');
    assert.strictEqual(a.nodes.some(n => n.startsWith('build/gen.ts')), b.nodes.some(n => n.startsWith('build/gen.ts')), 'a standalone analyzer walk treats build/ the same on both sides');
  });

  test('a tree remembers the refs that brought it; eviction deletes a ref only while it still points at that commit', async () => {
    const head = await fetchPullRequestHead(deps, 1);
    const tip = await fetchBranch(deps, 'main');
    const base = await mergeBase(deps, head, tip);
    await materializeCommit({ ...deps, now: () => 1 }, head, pullRequestRefs(1, head));
    await materializeCommit({ ...deps, now: () => 2 }, base, branchRefs('main', tip));
    assert.strictEqual(sh(repos.work, ['rev-parse', pullRequestRef(1)]), head);
    assert.strictEqual(sh(repos.work, ['rev-parse', branchRef('main')]), tip);
    // Budget 0: everything goes, and so do both refs — nothing keeps the fetched objects alive.
    const removed = await evictTrees(storage, { maxTrees: 0, maxBytes: 0 }, [], defaultExec);
    assert.deepStrictEqual(removed.map(t => t.marker.sha).sort(), [base, head].sort());
    assert.strictEqual(sh(repos.work, ['for-each-ref', 'refs/cograph/']), '', 'no refs/cograph/* left');
    assert.strictEqual(sh(repos.work, ['status', '--porcelain']), '');
    assert.strictEqual(sh(repos.work, ['branch', '--show-current']), 'main', 'the user\'s checkout is as it was');
  });

  test('a ref re-pointed by a newer fetch survives the eviction of the old tree', async () => {
    const head = await fetchPullRequestHead(deps, 1);
    await materializeCommit({ ...deps, now: () => 1 }, head, pullRequestRefs(1, head));
    // The PR was re-pushed: the same ref now points elsewhere (here: at main's tip).
    sh(repos.work, ['update-ref', pullRequestRef(1), repos.mainSha]);
    const removed = await evictTrees(storage, { maxTrees: 0, maxBytes: 0 }, [], defaultExec);
    assert.strictEqual(removed.length, 1);
    assert.strictEqual(sh(repos.work, ['rev-parse', pullRequestRef(1)]), repos.mainSha, 'the ref of the NEWER head was not touched');
    assert.deepStrictEqual(await clearRepoRefs(repos.work, defaultExec), [pullRequestRef(1)]);
    assert.strictEqual(sh(repos.work, ['for-each-ref', 'refs/cograph/']), '');
    assert.deepStrictEqual(await clearRepoRefs(repos.work, defaultExec), []);
  });

  test('clearing the store deletes the trees and the refs they were fetched through', async () => {
    const head = await fetchPullRequestHead(deps, 1);
    await materializeCommit(deps, head, pullRequestRefs(1, head));
    const cleared = await clearTrees(storage, defaultExec);
    assert.ok(cleared.trees === 1 && cleared.bytes > 0 && cleared.kept === 0 && !fs.existsSync(storage));
    assert.strictEqual(sh(repos.work, ['for-each-ref', 'refs/cograph/']), '');
  });

  test('a copy inside a repository that DISAGREES with its declaration: the declaration wins, both ways', async () => {
    // An outer repository with the copy inside it (global storage under a dotfiles repo, a tmp dir in a checkout).
    const outer = path.join(root, 'outer-repo');
    fs.mkdirSync(outer, { recursive: true });
    sh(outer, ['init', '--quiet', '-b', 'main']);
    const copyDeps = { ...deps, storageDir: path.join(outer, 'storage') };
    const sha = await fetchPullRequestHead(copyDeps, 1);
    const tree = await materializeCommit(copyDeps, sha);
    assert.ok(fs.existsSync(path.join(tree.dir, DECLARED_TRACKED)));
    assert.ok(!fs.existsSync(path.join(tree.dir, `${DECLARED_TRACKED}.tmp`)), 'written whole: tmp renamed away');
    // Direction 1: the outer repo tracks NOTHING of the copy, the declaration lists build/gen.ts → kept.
    assert.strictEqual(sh(outer, ['ls-files']), '', 'the outer repository tracks nothing');
    const rel = (r: string) => scanStructure(r).files.map(f => relPath(r, f.path)).sort();
    assert.ok(rel(tree.dir).includes('build/gen.ts'), 'declared, so kept, although git would say untracked');
    // Direction 2: the outer repo tracks a file in the copy's build/ that the declaration does not list → dropped.
    fs.writeFileSync(path.join(tree.dir, 'build', 'x.ts'), 'export function x() {}\n');
    sh(outer, ['add', '-f', path.relative(outer, path.join(tree.dir, 'build', 'x.ts'))]);
    sh(outer, ['commit', '--quiet', '-m', 'track a stray file'], GIT_ID);
    assert.ok(sh(outer, ['ls-files']).includes('build/x.ts'), 'git now tracks it');
    assert.ok(!rel(tree.dir).includes('build/x.ts'), 'not declared, so dropped, although git tracks it');
    assert.ok(rel(tree.dir).includes('build/gen.ts'));
    // The lister itself: declaration, not the outer repo's answer.
    assert.deepStrictEqual(gitLsFiles(tree.dir)?.includes('build/gen.ts'), true);
    assert.deepStrictEqual(gitLsFiles(tree.dir)?.includes('build/x.ts'), false);
  });

  test('a declaration that exists but cannot be read means "no git" - never the outer repository', async () => {
    const outer = path.join(root, 'outer-repo-2');
    fs.mkdirSync(path.join(outer, 'copy', 'build'), { recursive: true });
    sh(outer, ['init', '--quiet', '-b', 'main']);
    fs.writeFileSync(path.join(outer, 'copy', 'build', 'y.ts'), 'export function y() {}\n');
    fs.writeFileSync(path.join(outer, 'copy', 'src.ts'), 'export function s() {}\n');
    sh(outer, ['add', '-A']);
    sh(outer, ['commit', '--quiet', '-m', 'tracked'], GIT_ID);
    const copy = path.join(outer, 'copy');
    assert.ok(gitLsFiles(copy)?.includes('build/y.ts'), 'no declaration: git answers');
    fs.mkdirSync(path.join(copy, DECLARED_TRACKED));                 // exists, unreadable (EISDIR)
    const errors: string[] = [];
    setDeclarationErrorHandler((r, err) => errors.push(`${path.basename(r)}:${err.code}`));
    try {
      assert.strictEqual(gitLsFiles(copy), null, 'not git\'s answer: the no-git rule');
      assert.deepStrictEqual(errors, ['copy:EISDIR']);
      const rel = scanStructure(copy).files.map(f => relPath(copy, f.path)).sort();
      assert.deepStrictEqual(rel, ['src.ts'], 'without git, build output is skipped');
    } finally { setDeclarationErrorHandler(() => undefined); }
  });

  test('a cancel mid-copy leaves no directory, no marker and no temporary index; the next open copies afresh', async () => {
    const sha = await fetchPullRequestHead(deps, 1);
    const ac = new AbortController();
    // Cancel while the blobs are read: the real git is used, the signal flips during the call.
    const exec: Exec = (cmd, args, cwd, opts) => {
      if (args[0] === 'cat-file') { ac.abort(); }
      return defaultExec(cmd, args, cwd, opts);
    };
    await assert.rejects(materializeCommit({ ...deps, exec, signal: ac.signal }, sha), (e: HeadTreeError) => e.kind === 'cancelled');
    const dir = treeDir(deps, sha);
    assert.ok(!fs.existsSync(dir), 'the half copy is gone');
    assert.deepStrictEqual(listTrees(storage), [], 'nothing counts against the budget');
    assert.strictEqual(fs.readdirSync(path.dirname(dir)).filter(n => n.startsWith('.index-')).length, 0);
    const whole = await materializeCommit(deps, sha);
    assert.deepStrictEqual([whole.reused, whole.files], [false, 10], 'made again, from scratch');
  });

  test('a git failure mid-copy is cleaned up the same way and named', async () => {
    const sha = await fetchPullRequestHead(deps, 1);
    const exec: Exec = async (cmd, args, cwd, opts) => args[0] === 'cat-file'
      ? { code: 128, stdout: '', stderr: 'fatal: disk full', notFound: false }
      : defaultExec(cmd, args, cwd, opts);
    await assert.rejects(materializeCommit({ ...deps, exec }, sha), (e: HeadTreeError) => e.kind === 'fetch-failed' && e.detail === 'fatal: disk full');
    assert.ok(!fs.existsSync(treeDir(deps, sha)));
    assert.deepStrictEqual(listTrees(storage), []);
  });

  test('a cancel is never reported as a git failure, and git is not started after it', async () => {
    const ac = new AbortController();
    const started: string[] = [];
    const exec: Exec = async (_c, args) => { started.push(args[0]); ac.abort(); return { code: 128, stdout: '', stderr: 'fatal: killed', notFound: false }; };
    await assert.rejects(fetchPullRequestHead({ ...deps, exec, signal: ac.signal }, 1), (e: HeadTreeError) => e.kind === 'cancelled');
    assert.deepStrictEqual(started, ['fetch'], 'rev-parse never ran');
  });

  test('analyzeTreeCached analyses a directory once through the injected analyzer, then from the cache it wrote', async () => {
    const sha = await fetchPullRequestHead(deps, 1);
    const tree = await materializeCommit(deps, sha);
    const seen: string[] = [];
    const analyzer = async (dir: string) => { seen.push(dir); return { nodes: [{ id: 'x', name: 'x', file: path.join(dir, 'src', 'app.ts'), line: 1 }], edges: [] }; };
    const analyzed = await analyzeTreeCached(tree.dir, analyzer, sha);
    assert.deepStrictEqual([seen, analyzed.cached], [[tree.dir], false]);
    assert.deepStrictEqual([analyzed.root, analyzed.sha, analyzed.tree.totalFiles, analyzed.graph.nodes.length], [tree.dir, sha, 10, 1],
      'the structure tree of the copy counts tracked build/ output, as a checkout\'s would');
    const again = await analyzeTreeCached(tree.dir, analyzer, sha);
    assert.deepStrictEqual([seen.length, again.cached, again.graph.nodes.length], [1, true, 1], 'the second time is a read');
    assert.strictEqual(relPath(tree.dir, path.join(tree.dir, 'src', 'a.ts')), 'src/a.ts');
    assert.strictEqual(relPath(tree.dir, path.join(root, 'elsewhere')), null);
  });
});

const LINK = '120000';
const GITLINK = '160000';

/** A commit built in git alone, so no platform needs symlink rights: text, or a raw [mode, content] entry (a gitlink's content is its commit). */
function commitOf(repo: string, entries: Record<string, string | [mode: string, content: string]>): string {
  const blob = (text: string) => cp.execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: repo, input: text, encoding: 'utf8' }).trim();
  for (const [rel, entry] of Object.entries(entries)) {
    const [mode, content] = typeof entry === 'string' ? ['100644', entry] : entry;
    sh(repo, ['update-index', '--add', '--cacheinfo', `${mode},${mode === GITLINK ? content : blob(content)},${rel}`]);
  }
  sh(repo, ['commit', '--quiet', '-m', 'entries'], GIT_ID);
  return sh(repo, ['rev-parse', 'HEAD']);
}

/** Every path in the copy, links and folders included, none followed; the copy's own dotfiles left out. */
function entriesOf(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      out.push(relPath(dir, p) as string);
      if (e.isDirectory()) { walk(p); }
    }
  };
  walk(dir);
  return out.filter(p => !p.startsWith('.')).sort();
}

suite('vcs engine — headTree keeps symlinks and gitlinks out of the copy', () => {
  const PLANTED_NAME = 'PLANTED_OUTSIDE_THE_TREE';
  /** From `<root>/storage/<repo key>/<sha>/src`, where the copy would hold the link, to `<root>/planted.py`. */
  const UP_TO_PLANTED = '../../../../planted.py';
  let root: string;
  let repo: string;
  let deps: HeadTreeDeps;

  suiteSetup(function () { try { sh(os.tmpdir(), ['--version']); } catch { this.skip(); } });
  setup(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'cograph-links-'));
    repo = path.join(root, 'repo');
    fs.mkdirSync(repo);
    sh(repo, ['init', '--quiet', '-b', 'main']);
    deps = { repoRoot: repo, storageDir: path.join(root, 'storage'), exec: defaultExec };
  });
  teardown(() => fs.rmSync(root, { recursive: true, force: true }));

  /** A real file outside any tree, and a commit whose source-looking names link to it, or back into the tree. */
  function commitLinkingOutside(): string {
    const planted = path.join(root, 'planted.py');
    fs.writeFileSync(planted, `def ${PLANTED_NAME}():\n    pass\n`);
    return commitOf(repo, {
      'src/app.py': 'def real():\n    pass\n',
      'evil.py': [LINK, planted],
      'src/up.py': [LINK, UP_TO_PLANTED],
      'src/alias.py': [LINK, 'app.py'],
    });
  }

  test('a link is absent from the copy, whatever its target, and no walk finds the file it points at', async function () {
    this.timeout(60_000);
    const tree = await materializeCommit(deps, commitLinkingOutside());
    assert.strictEqual(path.resolve(tree.dir, 'src', UP_TO_PLANTED), path.join(root, 'planted.py'), 'in the copy, the relative link would reach the planted file');
    assert.deepStrictEqual(entriesOf(tree.dir), ['src', 'src/app.py'], 'the regular file and nothing else');
    assert.strictEqual(tree.files, 1);
    assert.strictEqual(fs.readFileSync(path.join(tree.dir, DECLARED_TRACKED), 'utf8'), 'src/app.py', 'the copy declares no link either');
    assert.ok(!JSON.stringify(runAnalyzers(tree.dir).nodes).includes(PLANTED_NAME), 'the analyzers\' own walk, used when no file list can be written');
  });

  test('a copy from before the filter is discarded even when its fingerprint matches', async () => {
    // With core.symlinks off an earlier version wrote a link as a text file, which no fingerprint can tell apart.
    const sha = commitLinkingOutside();
    const first = await materializeCommit(deps, sha);
    const stale = path.join(first.dir, 'written-by-an-earlier-version.py');
    fs.writeFileSync(stale, '/etc/hostname');
    const file = path.join(first.dir, '.cograph-tree.json');
    const marker = JSON.parse(fs.readFileSync(file, 'utf8'));
    delete marker.format;
    marker.fingerprint = fingerprintTree(first.dir);
    fs.writeFileSync(file, JSON.stringify(marker));
    const again = await materializeCommit(deps, sha);
    assert.strictEqual(again.reused, false, 'a marker without today\'s format is not reused');
    assert.ok(!fs.existsSync(path.join(again.dir, 'written-by-an-earlier-version.py')));
  });

  test('a copy from before the filter, with a link on disk, is discarded and copied afresh', async function () {
    const sha = commitLinkingOutside();
    const tree = await materializeCommit(deps, sha);
    assert.strictEqual((await materializeCommit(deps, sha)).reused, true, 'a clean copy is reused: its fingerprint is what it was');
    // What an earlier version left: the same marker and fingerprint, plus the link.
    const link = path.join(tree.dir, 'evil.py');
    try { fs.symlinkSync(path.join(root, 'planted.py'), link); } catch (err) {
      if (process.platform === 'win32') { this.skip(); } // no symlink rights
      throw err;
    }
    const again = await materializeCommit(deps, sha);
    assert.strictEqual(again.reused, false);
    assert.deepStrictEqual(entriesOf(again.dir), ['src', 'src/app.py']);
  });

  test('a gitlink with a source-looking name leaves no folder and is not counted', async () => {
    const sha = commitOf(repo, { 'src/app.ts': 'export function a() {}\n', 'libs/three.js': [GITLINK, 'a'.repeat(40)] });
    assert.ok(analyzerKeepsPath('libs/three.js'), 'by name it would be copied: only its mode keeps it out');
    const tree = await materializeCommit(deps, sha);
    assert.deepStrictEqual(entriesOf(tree.dir), ['src', 'src/app.ts']);
    assert.strictEqual(tree.files, 1);
  });

  test('with core.symlinks off a link does not turn into a text file holding its target', async () => {
    sh(repo, ['config', 'core.symlinks', 'false']);
    const tree = await materializeCommit(deps, commitOf(repo, { 'a.py': 'def a():\n    pass\n', 'b.py': [LINK, 'c/target.py'] }));
    assert.deepStrictEqual(entriesOf(tree.dir), ['a.py']);
    assert.deepStrictEqual(scanStructure(tree.dir).files.map(f => relPath(tree.dir, f.path)), ['a.py']);
  });

  test('the copy scans like a checkout of a commit that holds links and a gitlink', async function () {
    if (process.platform === 'win32') { this.skip(); } // a checkout there may write a link as a text file
    const withLinks = commitLinkingOutside();
    commitOf(repo, { 'libs/three.js': [GITLINK, withLinks] });
    const full = path.join(root, 'full-checkout');
    sh(root, ['clone', '--quiet', repo, full]);
    const tree = await materializeCommit(deps, sh(full, ['rev-parse', 'HEAD']));
    const scanRel = (r: string) => scanStructure(r).files.map(f => relPath(r, f.path)).sort();
    assert.ok(fs.lstatSync(path.join(full, 'evil.py')).isSymbolicLink(), 'the checkout does hold the link');
    assert.deepStrictEqual(scanRel(tree.dir), ['src/app.py']);
    assert.deepStrictEqual(scanRel(full), scanRel(tree.dir));
  });

  test('regular files stay, executable ones and names with spaces or tabs included', async () => {
    const names = ['with space.py', ...(process.platform === 'win32' ? [] : ['tab\there.py', 'a b\tc\td.py'])]; // NTFS refuses a tab
    const text = 'def a():\n    pass\n';
    const tree = await materializeCommit(deps, commitOf(repo, { ...Object.fromEntries(names.map(n => [n, text])), 'run.py': ['100755', text] }));
    assert.deepStrictEqual(entriesOf(tree.dir), [...names, 'run.py'].sort());
  });
});

suite('vcs engine — headTree budget and failures', () => {
  let storage: string;
  const key = repoKey('/some/repo');

  function fakeTree(sha: string, bytes: number, lastUsedAt: number): string {
    const dir = path.join(storage, key, sha);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'a.ts'), 'x'.repeat(bytes));
    const marker: TreeMarker = { sha, repoRoot: '/some/repo', files: 1, bytes, createdAt: lastUsedAt, lastUsedAt };
    fs.writeFileSync(path.join(dir, '.cograph-tree.json'), JSON.stringify(marker));
    return dir;
  }

  setup(() => { storage = fs.mkdtempSync(path.join(os.tmpdir(), 'cograph-budget-')); });
  teardown(() => fs.rmSync(storage, { recursive: true, force: true }));

  test('the copy rule is the project\'s own (F30): git tracks every file of a commit, so build output in it counts', () => {
    assert.strictEqual(analyzerKeepsPath('src/a.ts'), true);
    for (const tracked of ['build/gen.ts', 'build/App.java', 'target/x.py', 'CMakeFiles/a.cpp', 'cmake-build-debug/a.cpp', 'pkg/__pycache__/a.py']) {
      assert.strictEqual(analyzerKeepsPath(tracked), true, `${tracked}: an artefact dir the commit tracks files in`);
    }
    for (const never of ['dist/bundle.js', 'out/a.cpp', 'node_modules/x/a.js', '.github/a.py', 'types/a.d.ts', 'README.md', '']) {
      assert.strictEqual(analyzerKeepsPath(never), false, `${never}: never part of a project`);
    }
    assert.strictEqual(analyzerKeepsPath, isAnalyzablePath, 'one rule, not a copy of it');
  });

  test('repository keys are stable across separators and case, and short', () => {
    assert.strictEqual(repoKey('/a/b/'), repoKey('/a/b'));
    assert.strictEqual(repoKey('C:\\Repo\\X'), repoKey('c:/repo/x'));
    assert.notStrictEqual(repoKey('/a/b'), repoKey('/a/c'));
    assert.strictEqual(repoKey('/a/b').length, 12);
  });

  test('eviction drops the least recently used until count and bytes fit, keeps protected trees, sweeps leftovers', async () => {
    const dirs = ['a', 'b', 'c', 'd'].map((n, i) => fakeTree(n.repeat(40), 100, i + 1)); // a is the oldest
    const old = new Date(Date.now() - 60 * 60 * 1000);                              // an hour old: a leftover, not a copy in progress
    fs.mkdirSync(path.join(storage, key, 'e'.repeat(40)));                          // half-written: no marker
    fs.utimesSync(path.join(storage, key, 'e'.repeat(40)), old, old);
    fs.writeFileSync(path.join(storage, key, '.index-stale'), '');
    fs.utimesSync(path.join(storage, key, '.index-stale'), old, old);
    fs.mkdirSync(path.join(storage, key, 'f'.repeat(40)));                          // marker-less but fresh: a copy in progress
    const removed = await evictTrees(storage, { maxTrees: 2, maxBytes: 1000 }, [dirs[0]]);
    assert.deepStrictEqual(removed.map(t => t.marker.sha[0]), ['b', 'c'], 'oldest first, the protected one skipped');
    assert.deepStrictEqual(listTrees(storage).map(t => t.marker.sha[0]).sort(), ['a', 'd']);
    assert.ok(!fs.existsSync(path.join(storage, key, 'e'.repeat(40))));
    assert.ok(!fs.existsSync(path.join(storage, key, '.index-stale')));
    assert.ok(fs.existsSync(path.join(storage, key, 'f'.repeat(40))), 'a copy that may be in progress is left alone');
    const byBytes = await evictTrees(storage, { maxTrees: 10, maxBytes: 150 });
    assert.deepStrictEqual(byBytes.map(t => t.marker.sha[0]), ['a'], 'now the byte limit bites');
  });

  test('defaults, listing an empty store, clearing', async () => {
    assert.deepStrictEqual(DEFAULT_BUDGET, { maxTrees: 6, maxBytes: 400 * 1024 * 1024 });
    assert.deepStrictEqual(listTrees(path.join(storage, 'nope')), []);
    assert.deepStrictEqual(await evictTrees(path.join(storage, 'nope')), []);
    fakeTree('f'.repeat(40), 50, 1);
    assert.deepStrictEqual(await clearTrees(storage), { trees: 1, bytes: 50, kept: 0 });
    assert.ok(!fs.existsSync(storage));
  });

  test('a tree shown by a live window is held: neither eviction nor clear touches it', async () => {
    const shown = fakeTree('a'.repeat(40), 100, 1);     // the oldest: first to go, normally
    fakeTree('b'.repeat(40), 100, 2);
    lockTree(shown);
    assert.strictEqual(treeHeldBy(shown), null, 'our own lock is not "another window"');
    // Another window: a live process that is not us (the test runner's parent).
    fs.writeFileSync(path.join(shown, '.cograph-tree.lock'), JSON.stringify({ pid: process.ppid, at: Date.now() }));
    assert.strictEqual(treeHeldBy(shown), process.ppid);
    const removed = await evictTrees(storage, { maxTrees: 1, maxBytes: 1000 });
    assert.deepStrictEqual(removed.map(t => t.marker.sha[0]), ['b'], 'the held tree is skipped although it is the oldest');
    assert.ok(fs.existsSync(shown));
    const cleared = await clearTrees(storage);
    assert.deepStrictEqual([cleared.trees, cleared.kept], [0, 1], 'clear reports what it had to leave');
    assert.ok(fs.existsSync(shown) && fs.existsSync(storage));
    unlockTree(shown, process.pid);
    assert.strictEqual(treeHeldBy(shown), process.ppid, 'released only by its holder');
    unlockTree(shown, process.ppid);
    assert.strictEqual(treeHeldBy(shown), null);
    assert.deepStrictEqual((await clearTrees(storage)).trees, 1);
  });

  test('a lock left by a dead window is ignored', async () => {
    const dir = fakeTree('d'.repeat(40), 100, 1);
    fs.writeFileSync(path.join(dir, '.cograph-tree.lock'), JSON.stringify({ pid: 123456789, at: Date.now() }));
    assert.strictEqual(treeHeldBy(dir, () => false), null);
    const removed = await evictTrees(storage, { maxTrees: 0, maxBytes: 0 });
    assert.strictEqual(removed.length, 1);
  });

  test('git failures become named problems', async () => {
    const answer = (res: Partial<ExecResult>): Exec => async () => ({ code: 128, stdout: '', stderr: '', notFound: false, ...res });
    const deps = (exec: Exec): HeadTreeDeps => ({ repoRoot: '/r', storageDir: storage, exec });
    const kind = async (p: Promise<unknown>) => { try { await p; return 'ok'; } catch (e) { return (e as HeadTreeError).kind; } };
    assert.strictEqual(await kind(fetchPullRequestHead(deps(answer({ notFound: true })), 1)), 'git-missing');
    assert.strictEqual(await kind(fetchPullRequestHead(deps(answer({ stderr: 'fatal: not a git repository' })), 1)), 'not-a-repo');
    assert.strictEqual(await kind(fetchPullRequestHead(deps(answer({ stderr: "fatal: 'origin' does not appear to be a git repository" })), 1)), 'no-remote');
    assert.strictEqual(await kind(fetchPullRequestHead(deps(answer({ stderr: 'fatal: unable to access: Could not resolve host: github.com' })), 1)), 'offline');
    assert.strictEqual(await kind(fetchPullRequestHead(deps(answer({ stderr: "fatal: couldn't find remote ref refs/pull/1/head" })), 1)), 'no-such-ref');
    assert.strictEqual(await kind(fetchPullRequestHead(deps(answer({ stderr: 'ERROR: Repository not found.' })), 1)), 'fetch-failed');
    assert.strictEqual(await kind(fetchPullRequestHead(deps(answer({ stderr: 'something else' })), 1)), 'fetch-failed');
    assert.strictEqual(await kind(fetchPullRequestHead(deps(answer({})), 0)), 'error');
    assert.strictEqual(await kind(materializeCommit(deps(answer({})), 'not-a-sha')), 'error');
    const aborted = new AbortController(); aborted.abort();
    assert.strictEqual(await kind(fetchPullRequestHead({ ...deps(answer({})), signal: aborted.signal }, 1)), 'cancelled');
  });
});
