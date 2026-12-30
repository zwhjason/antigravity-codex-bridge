// Offline stand-in for the two CLI protocols. Only operates on a test fixture.
import fs from 'node:fs';
import process from 'node:process';
const args = process.argv.slice(2);
const codex = args[0] === 'exec';
if (fs.existsSync('.git') || !fs.existsSync('src/ex.js') || process.env.TEST_PRIVATE || !process.env.DUET_DELEGATED) process.exit(3);
const input = fs.readFileSync(0, 'utf8');
if (!codex && (!args.includes('--input-format') || !args.includes('--sandbox') || args.includes('-p'))) process.exit(5);
const prompt = codex ? input : JSON.parse(input).message.content;
if (prompt.includes('delay')) await new Promise(resolve => setTimeout(resolve, 5000));
if (prompt.includes('leaky failure')) { console.error('sensitive-diagnostic'); process.exit(2); }
const mode = codex ? args[args.indexOf('-s') + 1] : args[args.indexOf('--mode') + 1];
if (mode === 'workspace-write' || prompt.includes('misbehave')) fs.writeFileSync('src/ex.js','changed\n');
if (prompt.includes('outside')) fs.writeFileSync('other.txt','out\n');
const answer = mode + ':' + fs.readFileSync('src/ex.js','utf8').trim() + (prompt.includes('Previous request') ? ':continued' : '');
const emit = o => console.log(JSON.stringify(o));
if (codex) {
  if (!args.includes('--ignore-user-config') || !args.includes('--ephemeral')) process.exit(4);
  emit({ type: 'item.completed', item: { type: 'agent_message', text: answer } });
  emit({ type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 2 } });
} else emit({ event: 'result', result: { status: 'SUCCESS', response: answer } });
