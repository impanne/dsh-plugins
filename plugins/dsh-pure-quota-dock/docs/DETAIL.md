![Composer dock quota pill with ring progress](preview.svg)

按会话 `modelSelection.provider` 分流（不按模型名；以 DSH「添加模型供应商」目录 id 为准）：

- `magpie` / `magpie-*` → Magpie 网关额度卡
- `deepseek-account` → DeepSeek 账号钱包
- `deepseek-official` → DeepSeek API Key `/user/balance`
- `minimax` / `minimax-cn` → 先查 `token_plan/remains`；无套餐（2062）再查 `/account/query_balance` 钱包余额（如 ¥2.00）
- `zai` / `zai-coding-cn` → `GET /api/monitor/usage/quota/limit`（配额窗口，非现金余额）
- `qwen-token-plan*` → 探测适配器：有 Key 时探测 Bearer 候选；官方 GetSubscriptionStats 需阿里云 AK/SK，单靠 sk-sp- 则诚实「待命」（不编造余额）

## pill 预览自适应选档

窗口分两类，规则不同：

- **串联组 `5h / 7d / 30d`**：同一额度上的滚动时间窗，任一到 100% 即当前不可用。
  取 used 最高者，**永不跳过**（5h 满就显示 5h 100%）。
- **资源池组**（credits / 模型池 / MCP 次数）：彼此可替代，枯竭则跳过。

`used` 语义按字段组合判定：`display` 的 `A / B` → `amount/limit` → 裸 `used` 当百分比；
显示文本优先回显 `display` 原文。Cursor 的 `Cursor Models` / `Other Models` 按当前模型
选池（第三方模型 → Other Models）。详见 `docs/plans/2026-11-30-adaptive-preview.md`。

设置仍是独立弹窗（自动刷新、本地 Magpie 回落）。
