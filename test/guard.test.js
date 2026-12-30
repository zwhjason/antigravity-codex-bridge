import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { bind, inSnapshot } from '../src/project.js';
import { taskHub } from '../src/tasks.js';
import { childEnv } from '../src/runner.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'duet 中文 '));
const file = path.join(root, 'src', 'ex.js');
const bin = fileURLToPath(new URL('./worker.mjs', import.meta.url));
const cli = fileURLToPath(new URL('../bin/duet.js', import.meta.url));
let project;
function git(args, input) {
  return execFileSync('git', ['-c','core.autocrlf=false','-c','core.hooksPath=disabled',...args],
    { cwd: root, input, env: { ...childEnv(), GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : os.devNull, GIT_CONFIG_NOSYSTEM: '1' } });
}
before(() => {
  process.env.TEST_PRIVATE = 'fixture';
  git(['init','-q']);
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file,'original\n');
  fs.writeFileSync(path.join(root,'.env'),'fixture');
  fs.writeFileSync(path.join(root,'other.txt'),'omitted');
  git(['add','.']);
  git(['-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','fixture']);
  project = bind(root, ['src']);
  fs.writeFileSync(file,'uncommitted\n');
  fs.writeFileSync(path.join(root,'src','draft'),'untracked');
});
after(() => { fs.rmSync(root,{ recursive: true, force: true, maxRetries: 5 }); });

test('scope rejects traversal, hidden files, unknown paths and subdirectory roots', () => {
  for (const p of ['../src','.', '.env','src/../other.txt','src\\ex.js','x','/','x:stream']) {
    assert.throws(() => bind(root,[p]));
  }
  assert.throws(() => bind(path.dirname(file), ['ex.js']));
});
test('config only prints a pinned definition, without changing the host', () => {
  const args = [cli,'config','--root',root,'--include','src','--bin',bin,'--as'];
  const rendered = as => execFileSync(process.execPath,[...args,as],{ encoding:'utf8' });
  const def = JSON.parse(rendered('antigravity')).mcpServers.antigravity_codex_bridge;
  assert.ok(def.args.includes(project.commit));
  assert.ok(!def.args.includes('--patches'));
  assert.match(rendered('codex'),/default_tools_approval_mode = "prompt"/);
  assert.throws(() => execFileSync(process.execPath, [...args,'codex','--expect','wrong'], {stdio:'pipe'}));
});
test('only selected committed data reaches the disposable copy, then the copy disappears', async () => {
  let folder;
  await inSnapshot(project,false, async dir => {
    folder = dir;
    assert.deepEqual(fs.readdirSync(dir), ['src']);
    assert.deepEqual(fs.readdirSync(path.join(dir,'src')), ['ex.js']);
    assert.equal(fs.readFileSync(path.join(dir,'src','ex.js'),'utf8'),'original\n');
  });
  assert.ok(!fs.existsSync(folder));
});
test('review mutation and out-of-scope patch are rejected', async () => {
  await assert.rejects(inSnapshot(project,false, async dir => fs.writeFileSync(path.join(dir,'src','ex.js'),'changed')), /modified/);
  await assert.rejects(inSnapshot(project,true, async dir => fs.writeFileSync(path.join(dir,'other.txt'),'changed')), /outside/);
  assert.equal(fs.readFileSync(file,'utf8'),'uncommitted\n');
});
test('linked output is rejected and does not delete the link target', async () => {
  await assert.rejects(inSnapshot(project,true, async dir =>
    fs.symlinkSync(root,path.join(dir,'src','linked'),process.platform === 'win32' ? 'junction' : 'dir')), /Unsafe/);
  assert.ok(fs.existsSync(file));
});
test('project-scoped tasks, no recursive handoff, no credentials, automatic expiry', async () => {
  const a = taskHub({project,bin,peer:'codex',ttl:90});
  const b = taskHub({project,bin,peer:'codex'});
  try {
    assert.equal(childEnv().TEST_PRIVATE, undefined);
    process.env.DUET_DELEGATED = '1';
    try { assert.throws(()=>a.start({prompt:'review'}), /Nested/); } finally { delete process.env.DUET_DELEGATED; }
    assert.throws(()=>a.start({prompt:'write',patch:true}), /disabled/);
    const task = a.start({prompt:'review'});
    await assert.rejects(b.wait(task), /Unknown/);
    assert.equal((await a.wait(task)).answer, 'read-only:original');
    await new Promise(resolve=>setTimeout(resolve,160));
    await assert.rejects(a.wait(task), /expired/);
  } finally { await Promise.all([a.close(),b.close()]); }
});
test('cancel stops a running worker and suppresses results', async () => {
  const h = taskHub({ project,bin,peer:'codex' });
  const task = h.start({prompt:'delay'});
  assert.equal((await h.cancel(task)).status, 'cancelled');
  assert.equal((await h.wait(task)).answer, undefined);
  await h.close();
});
test('provider diagnostics and partial writes are withheld on failure', async () => {
  const h = taskHub({project,bin,peer:'antigravity'});
  for (const prompt of ['leaky failure','misbehave']) {
    const value = await h.wait(h.start({prompt}));
    assert.equal(value.status,'failed');
    assert.ok(!JSON.stringify(value).includes('sensitive-diagnostic'));
  }
  await h.close();
});

async function connect(as, patches = false) {
  const client = new Client({name:'guard-test',version:'1'});
  await client.connect(new StdioClientTransport({command:process.execPath,
    args:[cli,'mcp','--root',root,'--include','src','--bin',bin,'--as',as,...(patches ? ['--patches'] : [])],
    env: { ...childEnv(), DUET_DELEGATED:'', TEST_PRIVATE:'fixture' } }));
  return client;
}
const call = (client,name,args) => client.callTool({ name, arguments: args });
async function ok(client,name,args) {
  const response = await call(client,name,args);
  assert.ok(!response.isError, response.content[0].text);
  return JSON.parse(response.content[0].text);
}
for (const [as, peer, mode] of [['codex','antigravity','plan'],['antigravity','codex','read-only']]) {
  test('MCP stdio ' + as + ' to ' + peer + ': strict scope, review and follow-up', async () => {
    const client = await connect(as);
    try {
      const ask = 'ask_' + peer;
      assert.deepEqual((await client.listTools()).tools.map(t => t.name).sort(), [ask,'task_cancel','task_followup','task_wait']);
      for (const extra of [{cwd:root},{check:'npm test'},{patch:true},{allow_edits:true},{user_approval:'yes'}]) {
        assert.equal((await call(client,ask,{prompt:'review',...extra})).isError,true);
      }
      const t = await ok(client,ask,{prompt:'review'});
      const result = await ok(client,'task_wait',{task_id:t.task_id});
      assert.equal(result.answer,mode + ':original');
      const next = await ok(client,'task_followup',{task_id:t.task_id,prompt:'continue'});
      assert.equal((await ok(client,'task_wait',{task_id:next.task_id})).answer, mode + ':original:continued');
    } finally { await client.close(); }
  });
}
test('patch opt-in returns a valid diff against HEAD without changing local work', async () => {
  const client = await connect('antigravity',true);
  try {
    const t = await ok(client,'ask_codex',{prompt:'change',patch:true});
    const {patch} = await ok(client,'task_wait',{task_id:t.task_id});
    assert.match(patch,/\+changed/);
    git(['apply','--cached','--check','-p2','-'],patch);
    assert.equal(fs.readFileSync(file,'utf8'),'uncommitted\n');
  } finally { await client.close(); }
});
