# Antigravity ↔ Codex 双向协作桥接器

在 Antigravity 中请 Codex 审查代码、生成补丁，或在 Codex 中请 Antigravity 分析问题、制定方案。

基于 [RealFoye/Duet 0.9.0](https://github.com/RealFoye/codex-antigravity-duet/tree/17adca6319bcaba3c04e6da278b790c1c6c78d80) 的非官方精简分支，沿用 [MIT 许可证](LICENSE)。默认只做审阅。服务端不读取 Antigravity 桌面服务令牌，不自动批准工具、不自动安装或修改全局配置。

| 你在哪边提问 | 需要的对端程序 | 能做什么 |
|---|---|---|
| Antigravity | Codex CLI | 审查代码、追问，可选返回修改补丁 |
| Codex | Antigravity CLI（agy） | 审查、规划和追问 |

**先配置第一行就能让 Antigravity 调用 Codex。** 两个方向分别启动独立的 MCP 服务。没有桌面聊天镜像、Claude、全局同步、自动验收命令和自动应用补丁功能。

## 1. 准备与预览

准备 Node.js 22.13 以上、npm、Git 和已登录的对端 CLI。用独立的普通用户账户和无敏感数据的 Git 仓库测试。以下命令用于 Windows PowerShell，先将示例路径替换为实际路径。

```powershell
git clone https://github.com/zwhjason/antigravity-codex-bridge.git
Set-Location antigravity-codex-bridge
npm ci --ignore-scripts
npm test
$project = 'D:\Projects\demo'
node bin/duet.js preview --root $project --include src
```

`--root` 必须指向 Git 仓库根目录。`--include` 可重复指定，例如 `--include src/main.js --include README.md`。只取当前提交中的文件，忽略本地尚未提交的改动。请逐项检查内容，尤其是源代码中的密钥和个人数据。被拒绝时缩小范围。不要选整个用户目录。

## 2. 生成配置

```powershell
# Antigravity 调用 Codex，输出 JSON
node bin/duet.js config --as antigravity --root $project --include src --bin (Get-Command codex.exe).Source

# Codex 调用 Antigravity，输出 TOML
node bin/duet.js config --as codex --root $project --include src --bin (Get-Command agy.exe).Source
```

命令只打印配置。把需要的 `antigravity_codex_bridge` 条目合并到对应客户端的项目级 MCP 配置，保留原有配置并开启逐次确认。若客户端只支持全局配置，请在独立用户或隔离环境中只打开这一项目。重新加载客户端。若找不到命令，可手动传入可信的绝对可执行文件路径。Windows 支持原生 exe 和受信任的 Node CLI 入口文件，不支持 cmd、bat 和 ps1 包装器。

生成的配置固定启动时要核对的提交号。项目换了提交，已启动的服务仍处理旧快照。需要重新预览、生成配置并重启服务。版本化程序路径变更后也需重新生成。

## 3. 试用

在 Antigravity 中说“请用 ask_codex 审阅选定代码的异常处理，列出最重要的两个问题和依据，不修改文件”。通过 `task_wait` 获取结果，`task_followup` 追问，`task_cancel` 取消。每次追问都用原提交的新副本，只附带上一轮问题和答复的部分文字。不会继承上一轮补丁或桌面聊天历史。

仅在需要生成补丁时，给第一条配置生成命令增加 `--patches`。此时 `ask_codex` 可以接收 `patch: true`。Codex 在副本中修改文件，返回差异。人工检查后把解码后的 `patch` 保存成 UTF-8 无 BOM 文件，在对应提交的干净测试副本中先运行 `git apply --check -p2 proposed.diff`。核对文件名、二进制变更及实际内容后，由人决定是否执行 `git apply -p2 proposed.diff`。杜绝自动执行模型回复里的命令。

## 4. 使用边界

- 临时副本用于避免误改原件，无法提供操作系统级隔离。CLI 仍可能通过本机账号访问其他数据或联网。尤其是 agy 的终端沙箱取决于系统支持。仅处理允许传给对端服务的数据。
- 每个服务进程最多同时运行 2 个任务，最多保留 32 个，完成 15 分钟后遗忘，追问最多 5 轮。客户端和模型供应商仍可能保留历史。进程异常退出可能留下临时文件。
- 模拟测试不调用模型。正式使用前需要核对实际 CLI 的版本、权限和返回格式。详见 [安全说明](SECURITY.md) 和 [安装与验证](docs/AGENT_START.md)。
- 停用时移除对应 MCP 条目并重启宿主。没有系统服务或开机自启项。
