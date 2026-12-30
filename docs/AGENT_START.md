# Operator checklist

1. Read [security boundaries](../SECURITY.md). Select one dedicated profile and a non-sensitive Git project. Use a separate location for the bridge. Never install the upstream global plugin alongside this test unless explicitly requested.
2. Run `npm ci --ignore-scripts`, `npm test`, `npm audit`, and `npm run clean-install`. The test workers are local substitutes. No model login is necessary for these checks.
3. Follow [the quick start](../README.md) or [中文说明](../README.zh-CN.md). Verify each real CLI's help and login separately. Confirm the target files and destination provider. Start with review only. The generated JSON or TOML is a snippet for inspection. Do not replace the whole existing configuration.
4. Verify the tool list contains only one ask tool, `task_wait`, `task_followup` and `task_cancel`. With permission to send data to the selected provider, try a non-secret sentinel in one committed test file. Check the returned commit, answer and original Git status. Repeat for the other direction if needed.
5. Before enabling proposals verify the copy is disposable and the user will review the patch. Text responses can contain misleading instructions. Do not run them. There is no automated apply path.
6. Remove the entry and restart the client to disconnect. Do not delete old Duet data or third-party access settings.
