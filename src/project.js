// An immutable handoff uses only explicitly selected blobs from a single commit.
// No checkout, Git metadata, local hooks, untracked files or symlinks are copied.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { childEnv } from './runner.js';

const MAX_BYTES = 16 * 1024 * 1024;
const MAX_FILES = 1000;
const blocked = /^(?:\.|node_modules$|credentials(?:[._-]|$)|secrets?(?:[._-]|$)|id_(?:rsa|ed25519|ecdsa)|.*\.(?:key|pem|pfx|p12|kdbx|jks|env|sqlite|db)$)/i;
function valid(name) {
  return name.split('/').every(s => s && !blocked.test(s) &&
    !/[\\:*?"<>|\x00-\x1f]|[. ]$/.test(s) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s));
}
function git(cwd, args, input, diff = false) {
  const r = spawnSync('git', ['--no-pager', '--no-replace-objects', ...args], {
    cwd, input, env: { ...childEnv(), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : os.devNull,
      GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0' },
    windowsHide: true, maxBuffer: MAX_BYTES * 2, timeout: 20000,
  });
  if (r.error || (r.status !== 0 && !(diff && r.status === 1))) {
    throw Error('Git operation failed or exceeded limits. Check Git, root and HEAD.');
  }
  return r.stdout;
}
export function bind(root, include) {
  if (!path.isAbsolute(root) || !include.length || !include.every(valid)) throw Error('Use an absolute Git root and explicit safe relative paths.');
  const real = fs.realpathSync.native(root);
  if (path.parse(real).root === real || real === fs.realpathSync.native(os.homedir()) ||
      git(real, ['rev-parse', '--show-prefix']).toString().trim() !== '' ||
      git(real, ['rev-parse', '--is-inside-work-tree']).toString().trim() !== 'true') throw Error('Select a Git repository root.');
  const commit = git(real, ['rev-parse', '--verify', 'HEAD^{commit}']).toString().trim();
  const rows = git(real, ['ls-tree', '-rlz', '--full-tree', commit]).toString('utf8').split('\0').filter(Boolean);
  const selected = [];
  let bytes = 0;
  for (const row of rows) {
    const [meta, ...rest] = row.split('\t');
    const file = rest.join('\t');
    if (!include.some(p => file === p || file.startsWith(p + '/'))) continue;
    const [mode, type, oid, size] = meta.split(/\s+/);
    if (!valid(file) || file.includes('\ufffd') || type !== 'blob' || !/^100(644|755)$/.test(mode)) throw Error('Selection contains hidden, sensitive or unsupported entries. Narrow --include.');
    bytes += Number(size);
    if (bytes > MAX_BYTES || selected.length >= MAX_FILES) throw Error('Snapshot exceeds 16 MiB or 1000 files.');
    selected.push({ file, oid, size: Number(size), executable: mode === '100755' });
  }
  if (!include.every(p => selected.some(f => f.file === p || f.file.startsWith(p + '/')))) throw Error('Every --include must match committed files.');
  return { root: real, commit, selected, include };
}

function materialize(project, base, task) {
  if (fs.realpathSync.native(project.root) !== project.root) throw Error('Project root changed.');
  const data = git(project.root, ['cat-file', '--batch'], project.selected.map(x => x.oid).join('\n') + '\n');
  let offset = 0;
  for (const { file, oid, size, executable } of project.selected) {
    const end = data.indexOf(10, offset);
    if (data.toString('utf8', offset, end) !== oid + ' blob ' + size || end + size + 1 >= data.length) throw Error('Invalid Git object.');
    const body = data.subarray(end + 1, end + 1 + size);
    offset = end + size + 2;
    for (const dir of [base, task]) {
      const dest = path.join(dir, file);
      fs.mkdirSync(path.dirname(dest), { recursive: true, mode: 0o700 });
      fs.writeFileSync(dest, body, { flag: 'wx', mode: executable ? 0o700 : 0o600 });
    }
  }
}
function verifyTree(root, include) {
  let count = 0, size = 0;
  function visit(dir, prefix) {
    for (const file of fs.readdirSync(dir)) {
      const rel = prefix + file;
      const full = path.join(dir, file);
      const st = fs.lstatSync(full);
      if (++count > 4000 || !valid(rel) || st.isSymbolicLink()) throw Error('Unsafe output tree.');
      if (st.isDirectory()) { visit(full, rel + '/'); continue; }
      if (!st.isFile() || st.nlink !== 1 || (size += st.size) > MAX_BYTES ||
          !include.some(p => rel === p || rel.startsWith(p + '/'))) throw Error('Output outside selection or above limit.');
    }
  }
  visit(root, '');
}
export async function inSnapshot(project, patch, run) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'antigravity-codex-bridge-'));
  try {
    const base = path.join(tmp, 'base'), task = path.join(tmp, 'task');
    for (const dir of [base, task]) fs.mkdirSync(dir, { mode: 0o700 });
    materialize(project, base, task);
    const result = await run(task);
    for (const dir of [base, task]) {
      if (!fs.lstatSync(dir).isDirectory()) throw Error('Invalid task folder.');
      verifyTree(dir, project.include);
    }
    const delta = git(tmp, ['-c', 'core.autocrlf=false', 'diff', '--no-index', '--no-ext-diff', '--no-textconv', '--binary', '--', 'base', 'task'], undefined, true);
    if (delta.length && !patch) throw Error('Review modified its copy. Changes discarded.');
    if (delta.length > 128 * 1024) throw Error('Patch exceeds 128 KiB.');
    return { ...result, commit: project.commit, ...(patch ? { patch: delta.toString('utf8') } : {}) };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  }
}
