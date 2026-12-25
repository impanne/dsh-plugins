# dsh-pure-quota-dock

DeepSeek Harness（DSH）插件：在输入框（composer）下方用一枚「药丸」显示**当前会话所选模型供应商**的额度 / 余额。

属于 `dsh-pure` 系列：只增强界面，不向智能体注入任何工具、skill、prompt 或预设。

## 功能

- 按会话的 `modelSelection.provider` 分流，只认 DSH「添加模型供应商」目录里的 provider id，不按模型名。
- Magpie 网关用量卡片优先（Cursor、Codex、Copilot 等订阅额度）。
- 官方直连路线：
  - DeepSeek：账号钱包 / API Key 余额
  - Z.AI：配额窗口（非现金余额）
  - MiniMax：Coding Plan 套餐用量；无套餐时显示钱包余额
  - Qwen Token Plan：探测适配器，拿不到官方数据时诚实显示「待命」，不编造余额
- 药丸预览自适应选档：`5h / 7d / 30d` 串联窗口永不跳过；资源池（credits、模型池、MCP 次数）枯竭才跳过。
- 设置弹窗：自动刷新间隔、本地 Magpie 回落。API Key 只存在于 DSH Host 侧，前端拿不到。

详细分流规则见 [docs/DETAIL.md](docs/DETAIL.md)。

## 安装

要求 DSH ≥ 0.3.0（`engines.dsh` 为 `^0.3.0-rc.5`）。

发布到 npm 后，在 DSH 插件管理中安装包 `dsh-pure-quota-dock`，或让 DSH 智能体执行
`plugin_manager install_bundle`（`target` 为包名或 `dsh-pure-quota-dock@<version>`）。

## 设置

- 点击药丸强制刷新；右键 / 菜单打开设置弹窗。
- 自动刷新：关闭或每 1 / 2 / 5 / 10 分钟。
- 未配置官方路线时自动回落到本地 Magpie 网关卡片。

## 图标与第三方声明

药丸里的供应商图标是各厂商的商标，仅用于标识供应商，来源与许可见
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)：Lobe Icons（MIT）、Simple Icons（CC0-1.0）、
ZCode 官网页头 logo（仅用于标识供应商）。`icons/SOURCES.json` 记录每个图标的上游包、版本与文件，`npm run verify` 可核验
内联数据与来源文件一致。

## 许可证

[Apache-2.0](LICENSE)

---

### English

A DSH plugin that shows the current session's provider quota as a pill under the composer.
Routes by DSH catalog provider id (never by model name): Magpie gateway cards first, then official
routes for DeepSeek, Z.AI, MiniMax and Qwen token plan. UI-only: it registers no tools, skills,
prompts or presets. Apache-2.0; brand marks are used for identification only and are documented in
`THIRD-PARTY-NOTICES.md`.
