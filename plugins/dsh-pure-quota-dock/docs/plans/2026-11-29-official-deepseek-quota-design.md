# Official DeepSeek Quota Adapter — Design

**Date:** 2026-11-29  
**Plugin:** `dsh-pure-quota-dock`  
**Status:** Approved for implementation

## Problem

The dock currently only understands Magpie gateway cards. When the session uses a local DeepSeek official provider route, the pill shows unsupported even though balance APIs exist.

## Non-negotiable rule

Route by **`modelSelection.provider` (provider route key)**, never by model id / model family.

Examples:
- `provider: magpie`, model `deepseek-v4-flash` → Magpie
- `provider: deepseek-account`, model anything → account wallet
- `provider: deepseek-official`, model anything → API key `/user/balance`

## Routing table

| provider | Source | Display |
|---|---|---|
| `magpie` / `magpie-*` | Existing Magpie gateway cards | Unchanged |
| `deepseek-account` | `ctx.deepseekAccount.getBalance` | Recharge + bonus wallets |
| `deepseek-official` | Host `GET {baseURL}/user/balance` with resolved API key | total / granted / topped_up |
| other | — | `unsupported` |

## Evidence

- DSH model selection is `{ provider, model, reasoningEffort? }`; provider is the adapter route key (`dsh-llm`, `dsh-agent` modelSelection).
- Official DeepSeek routes: `deepseek-account`, `deepseek-official` (`dsh-llm-deepseek`, selector order in `dsh-client-ui-model-selection`).
- Account balance: Host/Remote `deepseekAccount.getBalance` → Platform wallets.
- API key balance: official docs `GET https://api.deepseek.com/user/balance` with `Authorization: Bearer <API_KEY>`. No public usage/detail API.

## Architecture

1. Client reads session `modelSelection.provider` and chooses source family: magpie | deepseek-account | deepseek-official | unsupported.
2. Magpie path unchanged (`/cards`).
3. Official path uses a same-origin Host API; secrets stay on Host (credentials / deepseekAccount).
4. Normalize official results into a small view the pill already understands (label, detail rows, status, refreshedAt).
5. Auto-refresh / settings continue to apply to both families.

## Out of scope (YAGNI)

- Fake usage charts / token spend APIs (none published for API key).
- OpenAI / Anthropic / Zhipu adapters in this slice.
- Settings sidebar registration.
- Parallel Magpie URL/key settings.
