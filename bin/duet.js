#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { bind } from '../src/project.js';
import { binary } from '../src/runner.js';
import { buildServer } from '../src/mcp.js';

const help = 'antigravity-codex-bridge <preview|config|mcp> --root ABSOLUTE_GIT_ROOT --include src [--include FILE] [--as antigravity|codex --bin ABSOLUTE_PEER_CLI] [--patches] [--expect COMMIT]';
async function main() {
  const { positionals, values: v } = parseArgs({ allowPositionals: true, options: {
    root: { type: 'string' }, include: { type: 'string', multiple: true }, expect: { type: 'string' },
    as: { type: 'string' }, bin: { type: 'string' }, patches: { type: 'boolean' }, help: { type: 'boolean' },
  } });
  if (v.help) { console.log(help); return; }
  if (process.env.DUET_DELEGATED) throw Error('Nested bridge disabled.');
  const [cmd] = positionals;
  if (positionals.length !== 1 || !['preview','config','mcp'].includes(cmd) || !v.root || !v.include) throw Error(help);
  const project = bind(v.root, v.include);
  if (v.expect !== undefined && v.expect !== project.commit) throw Error('HEAD changed. Recheck the preview and regenerate config.');
  if (cmd === 'preview') {
    console.log(JSON.stringify({ commit: project.commit, files: project.selected.map(x => x.file) }, null, 2));
    return;
  }
  if (!['codex','antigravity'].includes(v.as) || !v.bin) throw Error(help);
  const peer = v.as === 'codex' ? 'antigravity' : 'codex';
  if (v.patches && peer !== 'codex') throw Error('--patches is only available for a Codex worker.');
  const bin = binary(v.bin);
  if (cmd === 'config') {
    const args = [fileURLToPath(import.meta.url), 'mcp', '--root', project.root,
      ...v.include.map(p => '--include=' + p), '--expect', project.commit,
      '--as', v.as, '--bin', bin, ...(v.patches ? ['--patches'] : [])];
    if (v.as === 'antigravity') {
      console.log(JSON.stringify({ mcpServers: { antigravity_codex_bridge: { command: process.execPath, args } } }, null, 2));
    } else {
      console.log(['[mcp_servers.antigravity_codex_bridge]', 'command = ' + JSON.stringify(process.execPath),
        'args = ' + JSON.stringify(args), 'default_tools_approval_mode = "prompt"'].join('\n'));
    }
    return;
  }
  const { server, hub } = buildServer({ project, peer, bin, patches: !!v.patches });
  const shutdown = async () => { await hub.close(); await server.close(); };
  for (const sig of ['SIGINT','SIGTERM','SIGHUP']) process.once(sig, shutdown);
  server.server.onclose = () => { void hub.close(); };
  await server.connect(new StdioServerTransport());
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
