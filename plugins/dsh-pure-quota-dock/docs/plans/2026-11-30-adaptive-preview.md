# pill 预览自适应选档（设计稿 · 未实现）

日期：2026-11-30 · 状态：**待确认**（本文件只记录设计与口径，尚未改动实现）

## 1. 问题

常驻 pill 只有一行预览，却面对多窗口额度（ZAI 的 MCP / 5h / 7d，MiniMax 的多模型条目，
Magpie 网关的 models / chat / cr 分类）。当前表现：

- 出现 `100%` 或「额度用完」式预览，但账号实际仍可用（另一窗口有余量）；
- 三个地方各自选档，口径不一致。

## 2. 现状取证（代码位置）

| 位置 | 规则 | 缺陷 |
| --- | --- | --- |
| `index.js` `projectMinimaxRemains`（L544） | 取第一个 `usedPercent != null` 且非 unlimited 的窗口，显示**剩余** | 按数组顺序，与「当前在用模型」无关；无可用性判断 |
| `index.js` `projectZaiQuota`（L830） | 硬编码 `5h → 7d → 非MCP → MCP` | 5h 满仍选 5h；MCP 恒排最后 |
| `client.js` `primaryWindows`（L905） | 打分排序 `5h=0, 7d=1, MCP/30d=2, models=3, cr=4`，取首个 `used != null` | `used != null` 只表示「有数值」，不等于「可用」 |

结论：`used != null` 被误当成「可用」。枯竭窗口照样被选中，于是预览停在 100%。

## 3. 已确认口径

1. **枯竭判定（严格）**：`usedPercent >= 100`，或（`remaining == 0` 且 `unlimited !== true`）即视为枯竭，跳过。
   99% 不跳。
2. **全部枯竭**：正常显示（按优先级取最靠前的一个），**不加任何「已用尽」标记或告警色**。
3. **按厂商分别定制**优先级，不做全厂商统一套用；输出结构与字段保持共用。

## 4. 选档算法

```
候选 = 该 provider 的窗口列表
可用 = 候选.filter(w => !depleted(w))        // 严格口径
池   = 可用.length ? 可用 : 候选              // 全枯竭则回到全部
选中 = 池 按 该厂商优先级 排序后的第一个
```

`depleted(w)`：

```js
function depleted(w) {
  if (w.unlimited === true) return false;
  const pct = usedPercentOf(w);              // 复用 windowUsed 的归一化
  if (pct != null) return pct >= 100;
  return w.remaining === 0;                  // 有总数时才可信
}
```

注意：`windowUsed` 现在的分支 `used <= 100` 会把「已用数」误认成百分比，实现时须先判
`usedPercent` 字段是否存在，再退化为 `used/total`。

## 5. 各厂商优先级（定制）

### 5.1 ZAI（`zai` / `zai-coding-cn`）

窗口语义：`MCP`（工具调用次数，含 `remaining/total`）、`5h`（token，常只有百分比）、`7d`。

优先级（**先约束强度，名字只作同级次序**）：

1. `5h` —— 滚动窗口，最先撞墙，当前会话直接消耗它；
2. `7d` —— 周总量，5h 之外的第二道闸；
3. `MCP` —— 工具调用配额，不阻塞对话主流程；
4. 其余（`day` / `tokens` / `time` 等）。

即：`5h 满 100% → 跳过 → 若 7d 有量则显示 7d`；两者都满才显示 MCP。

### 5.2 MiniMax（`minimax` / `minimax-cn`）

窗口语义：每个 `model_remains[]` 条目是**单个模型**的区间额度，不是时间窗。

优先级：

1. 与当前会话正在使用的模型同名条目（若 Host 能取到当前模型）；
2. 否则取**剩余比例最低但未枯竭**的条目（最紧的那个先告诉你）；
3. 仍无则取数组第一个。

同一模型条目内若同时有百分比与绝对数，预览优先显示**绝对剩余**（如 `M2 320/500`），
因为 MiniMax 的 `current_interval_usage_count` 语义在 `/v1/token_plan/remains` 上是「已用」，
在旧 `/coding_plan/remains` 上是「剩余」，必须以端点判定后再展示。

### 5.3 Qwen Token Plan（`qwen-token-plan*`）

单池 Credits（月度席位），通常只有一个 `credits` 窗口，无多窗优先级问题。
若未来出现 `per5Hour / perWeek / perBillMonth` 三档，按 `5h → week → month` 排列
（与 ZAI 同理：先撞墙的优先）。

### 5.4 DeepSeek（`deepseek-official` / `deepseek-account`）

只有钱包余额，不进入本算法；维持现有金额展示。

### 5.5 Magpie 网关（`cursor` / `codex` / `copilot` / `zcode` / `workbuddy` / `qoder` / `qoder-cn`）

**Magpie 并非单一供应商**，而是一个网关，卡片按真实厂商分组（已由 2026-11-30T13:27Z 实探证实）。
每张卡片的窗口结构、单位、语义都不同，**不能套用同一个优先级表**。

实测到的卡片形态：

| provider | 窗口 | `used` | 其它字段 |
| --- | --- | --- | --- |
| cursor | Cursor Models / Other Models / Grok Bot / Free usage / Total | 45.7 / 30.0 / 0.14 / 0 / 45.3 | `display: "+$189.04 on us"`、`text: true`、`resetsAt` |
| codex | 5 hours / 7 days / Image generation | 7 / 6 / 0 | `display: "Unknown"`、`text: true`、`lane: images` |
| copilot | Chat requests / Completions | 9 / 12.6 | `display: "18 / 200"`、`"252 / 2000"` |
| zcode | 5 hours / MCP · Month | 77 / 0 | `display: "0 / 1000"`、`limit: 1000` |
| workbuddy | Credits / Extra credits / Total credits | 100 / 87.9 / 89.8 | `display: "500 / 500"`、`amount`、`limit`、`unit: credits` |
| qoder | Add-on credits | 0 | `display: "0 / 900 credits"`、`limit`、`unit` |
| qoder-cn | Shared credits | 96.8 | `display: "2904 / 3000 credits"`、`amount`、`limit` |

#### 5.5.1 `used` 语义必须按字段组合判定（已确认）

同一个 `used` 字段在不同卡片含义不同，**不能统一当百分比**：

1. `display` 存在且形如 `"A / B"` → **A 是已用量，B 是总量**；`used` 与 `A/B*100` 应一致
   （校验：`qoder-cn` 的 `96.8` vs `2904/3000 = 96.8%` 一致）。
2. `amount` + `limit` 同时存在 → 同样按 `amount/limit` 算，`used` 仅作交叉校验。
3. `limit` 存在但无 `amount` → `used` 为百分比，`display` 是给用户看的文本。
4. 只有 `used` → 百分比。

实现时 `windowUsed()` 需按上述顺序判定，并新增一个 `windowDisplay()` 从 `display`/`amount/limit`
取“已用/总量”文本；两者冲突时**以 `display` 为准**（它才是渲染给用户的原文）。

#### 5.5.2 `aside` 窗口作兜底候选（已确认）

`card.routing[]` 里 `aside: true` 的窗口（如 cursor 的 `Free usage`/`Grok Bot`，zcode 的 `MCP · Month`）
**不参与主优先级**，仅当主窗口全部枯竭时才作为兜底候选。

另：`text: true` 的窗口（cursor `Free usage`、codex `Image generation`）本来就不是数值额度，
直接从候选池排除。

#### 5.5.3 时间窗识别：继续按窗口名解析（已确认）

不采用 `routing[].span`。理由：`span` 数组与 `windows` 数组是按索引对齐的，
一旦网关增减窗口就会错位，风险高于收益；现有 `windowLabel()` 正则（`/5\s*h|5\s*hour/` 等）
已能覆盖 `"5 hours"` / `"5h"` / `"7 days"` / `"MCP · Month"` 等实测形态。

#### 5.5.4 各卡片优先级

- **cursor**：`Cursor Models → Other Models → Total`（前两者是实际配额池，`Total` 是汇总）
- **codex**：`5 hours → 7 days`（`Image generation` 排除）
- **copilot**：`Chat requests → Completions`
- **zcode**：`5 hours → MCP · Month`
- **workbuddy**：`Credits → Extra credits → Total credits`
- **qoder / qoder-cn**：`Shared credits` / `Add-on credits`（单窗口）

缺省回落到现有打分表（`models → other → chat → cmp → cr`）。
`unlimited` 一律显示 `∞`，不参与枯竭判定。

## 6. 需要动的位置（实现时）

1. `client.js` `primaryWindows`：把纯打分改成「严格枯竭过滤 + 厂商定制的排序表」。
   - 厂商排序表按 `card.provider` / `card.official.route` 选择，缺省回落到现有打分表。
2. `index.js` `projectZaiQuota`（L830）：选档前先过滤枯竭窗口；`summaryLabel` 用同一规则，
   避免 Host 侧 label 与 Client 侧排序打架（当前 Client 优先用 Host 的 `summaryLabel`，
   所以 Host 改对了 Client 才看得见）。
3. `index.js` `projectMinimaxRemains`（L544）：按剩余比例最低者选档；确认端点语义后再定
   `current_interval_usage_count` 的展示方向。

**风险点**：ZAI 的 pill 文字此前因共享布局改动出现过全局回归，本改动只碰「选哪个窗口」
与 `summaryLabel` 取值，**不碰布局与 DOM 顺序**。

## 7. 验收口径

- ZAI 5h=100% 且 7d 有余量 → pill 显示 `7d xx%`（不再显示 `5h 100%`）。
- ZAI 5h/7d 均 100% → 正常显示（按口径 2 不加标记），预期为 5h 的 100%。
- MiniMax 多模型条目 → 显示最紧且未枯竭的那条，并带模型名。
- 99% 不跳档：ZAI 5h=99%、7d 有余 → 仍显示 5h 99%。
- Magpie `workbuddy`：`Credits` 已 100%（实测 `500 / 500`）→ 跳到 `Extra credits`（`2284.68 / 2600`）。
- Magpie `zcode`：`5 hours` 已 77% → 仍显示 5h 77%，不跳。
- Magpie `qoder-cn`：`used: 96.8` 与 `display: "2904 / 3000"` 必须解析出同一个 96.8%，不得出现 96.8% 与 2904 两种口径混用。
- Magpie `cursor`：`Free usage`（`text: true`）永远不进候选池。
- 其他厂商（DeepSeek 余额）行为不变。

## 9. 修正（2026-12-02，v1.7.1）

使用后发现两处选档错误，已修正：

### 9.1 时间窗是串联（AND），不能跳过枯竭档

原实现把所有窗口当同一类候选，统一执行「枯竭跳过」，导致 5h 到 100% 后跳到 7d
（实测 codex `5h=100 / 7d=16`、zcode `5h=100`），让人误以为还能用。

修正：窗口分两类，规则不同。

- **串联组 `5h / 7d / 30d`**：同一份额度上的滚动时间窗，**任一到 100% 即当前不可用**。
  取 used 最高的那个，**永不跳过**。5h 满就显示 5h 100%。
- **资源池组**（credits、模型池、MCP 次数）：彼此独立的额度，**可替代**，
  枯竭则跳过，显示仍有余量的那个。

所以只有 workbuddy 那种 `Credits` 满、`Extra credits` 有余的情形才跳档；
codex/zcode 的 5h 满则如实显示 5h 100%。

### 9.2 Cursor 两个模型池要按当前模型选择

Cursor 把额度拆成 `Cursor Models`（自研模型池）与 `Other Models`（第三方模型池）。
原先固定优先 `Cursor Models`，与当前会话实际使用的模型无关。

修正：按 `selection.model` 判定——命中第三方模型（claude/gpt/gemini/deepseek/grok/
sonnet/opus/haiku/kimi/glm/qwen/minimax）时优先 `Other Models`，否则优先 `Cursor Models`。

**已验证（2026-12-02，用户实机确认）**：DSH 内通过 Magpie 使用的 `cursor/*` 模型均为第三方模型，
pill 正确显示 `Other Models`（86%），而非 `Cursor Models`（99%）。该映射成立。

## 10. 未决

- MiniMax「当前会话正在使用的模型」Host 侧能否稳定取到，需在实现前验证；
  取不到就退化为「剩余比例最低」。
- Qwen 尚未有真实 Key，三档结构属前瞻设计，不作验证依据。
- 悬停详情里 Cursor 两个池的标签仍为归一化的 `models` / `other`，未显示 `Cursor Models` /
  `Other Models` 原名；按「只改选档不碰布局」暂未处理，需要时单独改。

## 11. 验证结果

2026-12-02 用户实机确认，v1.7.1 两项修复均生效：

- Cursor pill 显示 `Other Models` 用量（第三方模型池），不再是 `Cursor Models`。
- 串联窗口不再跳档：5h 到 100% 时显示 5h 100%，不会显示 7d。

---

## 修订附记（2026-12-29）

本文保留当日设计原文。串联组选窗规则已按用户拍板改为**方案 B（最短窗常驻 + 越线升格）**：
最短时间窗（5h）常驻主显；更长窗 ≥70% 越线并列进 pill（`5h 1% · 7d 80%`）；
更长窗**耗尽接管**主窗位。本文「取 used 最高者，永不跳过」一段与验收示例属历史口径，
现行规则以 `docs/DETAIL.md`「pill 预览自适应选档」为准。实现位置：
`client.js` `primaryWindows`/`summaryLabelOf`（`SERIES_ESCALATE_AT = 70`）、
`index.js` `projectZaiQuota`（`ZAI_ESCALATE_AT = 70`），两端口径一致。
