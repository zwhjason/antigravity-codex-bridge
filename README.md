# Antigravity ↔ Codex Bridge

Delegate tasks in either direction over MCP. Ask Codex for a code review or a proposed patch from Antigravity, or ask Antigravity for a plan from Codex.

[中文快速上手](README.zh-CN.md) · [Security model](SECURITY.md) · [Setup notes](docs/AGENT_START.md)

A focused derivative of [RealFoye/Duet 0.9.0](https://github.com/RealFoye/codex-antigravity-duet/tree/17adca6319bcaba3c04e6da278b790c1c6c78d80) under the [MIT license](LICENSE). Unofficial. A local stdio MCP bridge for handing a selected Git snapshot to another CLI. Designed for review first.

| Host | Worker | Default | Optional |
|---|---|---|---|
| Antigravity | Codex CLI | Review | Propose a patch in a throwaway copy |
| Codex | Antigravity CLI (`agy`) | Plan and review | Follow-up questions |

One server process owns one repository snapshot. The host supplies a question. It cannot select the worker executable or the project through tool arguments. No desktop service token access, global installer, config sync, automatic patch application or shared task database. The two applications can each host a separate connection.

## Quick start

Use **Node.js 22.13+**, npm, Git and a signed-in, compatible worker CLI. The commands below are PowerShell examples. Use the actual absolute Git project root, a clean dedicated test account, and trusted programs. Keep the bridge outside the project. Only the selected, committed files are provided to a worker.

```powershell
git clone https://github.com/zwhjason/antigravity-codex-bridge.git
Set-Location antigravity-codex-bridge
npm ci --ignore-scripts
npm test
$project = 'D:\Projects\demo'
node bin/duet.js preview --root $project --include src
```

Inspect the **contents** of those files for private information. Repeat `--include` for additional files or directories. Narrow the selection if a path is rejected. Generate one definition per host, only for the directions you want.

```powershell
# In Antigravity, ask Codex for a review
node bin/duet.js config --as antigravity --root $project --include src --bin (Get-Command codex.exe).Source

# In Codex, ask Antigravity for a plan
node bin/duet.js config --as codex --root $project --include src --bin (Get-Command agy.exe).Source
```

`config` prints JSON for Antigravity or TOML for Codex. It does not install or edit anything. Merge just the server entry into a **project-specific** MCP configuration. If the client only supports global configuration, use a dedicated account/profile with only that project open. Keep tool approval enabled. Reload the host and inspect the tools. Generated definitions include `--expect` so a new process refuses a changed HEAD. A running process stays pinned. Preview, regenerate and restart after changing commits.

Try “Ask Codex to review input validation in the selected source files. Report the two most important findings without editing.” The first tool returns a task ID. Use `task_wait` to poll, `task_followup` for a new review, and `task_cancel` to stop. Follow-ups send a bounded excerpt of the previous question and answer on a new snapshot, not the previous edited copy. Up to five rounds, two concurrent tasks and 32 retained tasks per process. Completed tasks expire after 15 minutes. Restarting loses task state.

## Optional patch review

Add `--patches` only to the **Antigravity host** config command to expose a `patch: true` option to `ask_codex`. This permits Codex to edit its copy. No MCP tool applies patches. Review the exact returned patch, including file names and any binary changes. Save the decoded `patch` string as UTF-8 without BOM. From a **clean disposable checkout** of the returned commit, check with `git apply --check -p2 proposed.diff`. Only after human review should a person run `git apply -p2 proposed.diff` and inspect `git diff`. Never automatically run commands in the response.

## Compatibility and verification

- Codex needs `exec --json --ephemeral --ignore-user-config --ignore-rules` and the requested sandbox mode. User-defined provider settings can be unavailable. Antigravity needs [headless streaming](https://antigravity.google/docs/cli/headless/), plan mode, `--disable-slash-commands` and `--sandbox`. Desktop login alone does not ensure that a worker CLI is available.
- `npm test` runs offline fixture CLIs with real MCP stdio and Git. `npm run clean-install` reinstalls from the lockfile in a temporary directory and runs the suite. `npm audit` checks known dependency advisories. Live-provider compatibility and sandbox enforcement require separate verification.
- See [SECURITY.md](SECURITY.md) for the boundaries of the snapshot and the risks of client-wide registrations. Remove the entry and restart the host to disconnect.
