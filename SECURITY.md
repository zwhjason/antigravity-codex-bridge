# Trust boundaries

This branch targets accidental cross-project sharing, persistent logging, accidental edits, and unsafe handoff defaults. It assumes a trustworthy operator, CLI binaries, Git installation, operating system, host client, local filesystem and user account. It does not defend against arbitrary code running as that user.

## Enforced by the bridge

- One server binds one Git root, commit and explicit path selection. The generated config pins the expected commit on restart. Manual `mcp` invocations without `--expect` bind the current HEAD. No new working directory, check command, CLI path, approval string or shell fragment can be supplied as an MCP control parameter.
- The bridge reads only the selected Git blobs into a new temporary folder, up to 1,000 files and 16 MiB. No checkout hooks or Git worktrees. It refuses dot-prefixed components, common credential filenames, submodules, symlink inputs, unsupported names and linked output. It checks for changed review copies and rejects unexpected output paths before returning a diff. Filename checks do not detect secrets in ordinary files.
- Codex starts with an ephemeral run, ignored user config and rules, and a read-only sandbox unless the operator enabled proposals **and** the request asks for one. Antigravity runs in plan mode with a sandbox request. Questions travel over stdin. Child environment variables use an allowlist. No inherited provider API keys by default.
- No bridge database, event logs, telemetry, update command, sync or patch application. Task IDs are random and meaningful only inside the originating server process. Expiry is in memory. Only the CLI's final answer, usage and an optional proposed patch are released on success. Errors do not relay raw CLI stderr. Output and execution are bounded. Jobs stop after 10 minutes overall or 3 minutes without stdout.
- The bridge asks spawned workers not to delegate further, marks their environment and declines nested startup if that marker is preserved.

## Residual risks

- Anyone with access to the same configured MCP process can request that project's data. A **global registration** can expose this ability across client projects. Keep registrations project-local or use a separate host profile and account. Do not grant background approval for untrusted content.
- The worker may read the filesystem outside its copy according to its real permissions. Home, configuration directories, network, model sessions, ancillary processes and already running servers are outside bridge control. A sandbox flag may have no effect on unsupported systems. For sensitive work use a dedicated VM or OS policy limiting read/write access and network. Do not mount confidential material. Never treat an answer, diff, provider-supplied command or file as trusted.
- The temporary copy and in-memory answers may contain confidential data. Cleanup is attempted on normal completion and cancellation. Check for leftover `antigravity-codex-bridge-*` folders after forced termination. File deletion is not secure erasure. This project does not govern provider retention or host transcripts.
- The Git diff compares two local directories. It is a review aid, not a proof of content integrity. Check the pinned revision and all affected paths before applying it. A worker can produce malicious or misleading code. Uncommitted changes are not included.
- Pin the release you reviewed. Check changes and the lockfile before upgrading. Review client behavior and actual sandbox support again after CLI upgrades.

Report issues privately to the repository owner with the version, expected behavior and a minimal synthetic fixture. Omit live secrets, conversations and private project files.
