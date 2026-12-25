# Changelog

本插件的版本号在首次公开发布时重置为 0.3.0，跟随 DeepSeek Harness（DSH）0.3.x 版本线；
此前的 1.x 版本号只用于本地链接安装的私有构建，未对外发布。

## 0.3.0 — 2026-12-25

首次公开发布。

- 输入框下方的供应商额度药丸，按 DSH 目录 provider id 分流（不按模型名）。
- Magpie 网关卡片优先；官方路线：DeepSeek（账号钱包 / API Key 余额）、Z.AI（配额窗口）、
  MiniMax（套餐用量，无套餐时显示钱包余额）、Qwen Token Plan（探测适配，取不到数据时诚实待命）。
- 药丸预览自适应选档：`5h / 7d / 30d` 串联窗口永不跳过，资源池枯竭才跳过。
- 设置弹窗：自动刷新间隔、本地 Magpie 回落。
- 每个内联的厂商图标都有来源记录与许可声明（`THIRD-PARTY-NOTICES.md`、`icons/SOURCES.json`），
  `npm run verify` 可核验。
