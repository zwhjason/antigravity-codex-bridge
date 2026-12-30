# Changelog

## 0.1.1

Renamed the repository and CLI to antigravity-codex-bridge. Generated definitions now use the antigravity_codex_bridge server key. Existing node bin/duet.js commands remain valid.

## 0.1.0

Derived from [RealFoye/codex-antigravity-duet 0.9.0](https://github.com/RealFoye/codex-antigravity-duet/tree/17adca6319bcaba3c04e6da278b790c1c6c78d80), copyright 2026 RealFoye, [MIT](LICENSE).

Adapted Duet's CLI protocol handling, token accounting, process watchdog, MCP tool conventions and privacy scanner. Replaced task storage, project handling and setup. Distribution includes only the selected and rewritten modules. The upstream desktop agent service, global installer and rule injection, shared inbox, config synchronization, Claude support, background updater, direct editing and acceptance-command runner are omitted. The two directions use local CLI workers; follow-ups transfer an excerpt of the previous exchange.

Added snapshot preview, commit-pinned configuration output, strict request schemas, per-process task expiry, cancellation and opt-in patch proposals. Updated Hono to 4.13.26. Added offline Windows tests with fake CLI workers and real Git plus MCP stdio.
