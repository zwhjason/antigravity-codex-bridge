import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'antigravity-codex-bridge-clean-'));
try {
  for (const file of ['bin','src','scripts','test','package.json','package-lock.json','LICENSE']) {
    fs.cpSync(file, path.join(dir, file), { recursive: true });
  }
  for (const args of [['ci','--ignore-scripts','--no-audit','--no-fund'], ['test']]) {
    const r = spawnSync(process.execPath, [process.env.npm_execpath, ...args], { cwd: dir, stdio: 'inherit', timeout: 120000 });
    if (r.status !== 0) throw Error('Clean installation check failed.');
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
