# Official Catalog Standby Adapters (Qwen / ZAI / MiniMax)

**Date:** 2026-11-29  
**Status:** Implementing standby (no model-config changes)

## Rule

Route only by `modelSelection.provider` catalog ids from DSH「添加模型供应商」.
Never invent aliases; never treat Magpie model prefixes (`zcode/…`, `zhipu/…`, `qoder/…`) as official routes.

## Catalog ids (from `@deepseek-ai/dsh-llm-pi-ai` provider-data)

| User label | Official provider id(s) | Default apiKeyEnv | Default baseURL |
|---|---|---|---|
| Qwen token plan | `qwen-token-plan`, `qwen-token-plan-cn`, `qwen-token-plan-individual` | `QWEN_TOKEN_PLAN_API_KEY` / `QWEN_TOKEN_PLAN_CN_API_KEY` | Aliyun MaaS token-plan compatible-mode |
| GLM / Zhipu Coding | `zai`, `zai-coding-cn` | `ZAI_API_KEY` / `ZAI_CODING_CN_API_KEY` | `https://api.z.ai/api/coding/paas/v4` / `https://open.bigmodel.cn/api/coding/paas/v4` |
| MiniMax | `minimax`, `minimax-cn` | `MINIMAX_API_KEY` / `MINIMAX_CN_API_KEY` | `https://api.minimax.io/anthropic` / `https://api.minimaxi.com/anthropic` |
| zcode | *(none in catalog)* | — | Magpie model prefix only |

## Balance API evidence (standby honesty)

- **Qwen / DashScope Token Plan (v1.6.13):** probe adapter wired.
  - Official `GetSubscriptionStats` (`GET …/tokenplan/subscription/stats`) is Alibaba Cloud OpenAPI and **requires AK/SK ACS3-HMAC-SHA256**; Bearer `sk-sp-` is rejected by docs.
  - Host probes a few Bearer candidates on regional maas/modelstudio hosts; if a recognizable Credits payload appears, project as `kind:quota`. Otherwise return `unsupported-api` / missing-key honestly (no fake balance).
  - Client: Qwen SVG icon added.
- **ZAI / bigmodel Coding Plan:** verified with Coding CN key: `GET https://open.bigmodel.cn/api/monitor/usage/quota/limit` (Bearer or raw Authorization). Returns TIME_LIMIT / TOKENS_LIMIT windows + `level`. Not a cash wallet.
  - Label mapping (v1.6.4, empirical on Pro): `usageDetails` with search-prime/web-reader/zread → **MCP**; `TOKENS_LIMIT` resetting within ~5h → **5h**; longer token window → **7d**. Do **not** map `TIME_LIMIT.unit=5` to 5h blindly.
- **MiniMax:** `GET {api-origin}/v1/token_plan/remains` with Bearer API key works (CN: api.minimaxi.com). Empirically: code `2062` = no active token plan; `2049` = invalid key; empty `model_remains` treated as no-plan. Implemented in v1.6.1.
  - **Wallet fallback (v1.6.12):** when remains returns no-plan, `GET {api-origin}/account/query_balance` (verified `available_amount`); CNY on minimaxi.com / minimax.cn, USD on minimax.io. Display cash wallet instead of bare 「无套餐」.
- Therefore non-MiniMax catalog routes still return `missing-key` or `unsupported-api` — **no fake numbers**.

## Behavior

1. Magpie providers → existing Magpie cards (unchanged).
2. Catalog official ids above → Host `/official?provider=<id>`.
3. Resolve key/base from llm-pi-ai `providers[id]` when present, else catalog defaults.
4. If no key → `missing-key`.
5. If key present but balance API not wired → `unsupported-api` with clear message.
6. DeepSeek routes remain as implemented.
