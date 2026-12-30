// Token usage and quota, as Codex and Antigravity report them (nothing is estimated).
// Usage is kept as {input, cached, output}: `input` counts every input token, cached ones
// included; `cached` is the part of input served from the cache (cheaper, and it counts less
// toward limits); `output` includes reasoning.

const num = (v) => Number(v) || 0;

/** Codex app-server ({inputTokens, cachedInputTokens, outputTokens}) or codex exec (snake_case). */
export const fromCodex = (u) => u && ({
  input: num(u.inputTokens ?? u.input_tokens),
  cached: num(u.cachedInputTokens ?? u.cached_input_tokens),
  output: num(u.outputTokens ?? u.output_tokens),
});

/** The Antigravity app (modelUsage) and the agy CLI (usage): input there excludes cache reads. */
export const fromAntigravity = (u) => u && ({
  input: num(u.inputTokens ?? u.input_tokens) + num(u.cacheReadTokens ?? u.cache_read_tokens),
  cached: num(u.cacheReadTokens ?? u.cache_read_tokens),
  output: num(u.outputTokens ?? u.output_tokens),
});

/** Stored usage, including the raw agy CLI form older tasks kept. */
export const normalizeUsage = (u) => (!u ? null : 'input' in u ? u : fromAntigravity(u));

const fmt = (n) => Math.round(n).toLocaleString('en-US');
export function formatUsage(u) {
  u = normalizeUsage(u);
  if (!u) return null;
  return `${fmt(u.input + u.output)} (in ${fmt(u.input)}, of which cached ${fmt(u.cached)}; out ${fmt(u.output)})`;
}
