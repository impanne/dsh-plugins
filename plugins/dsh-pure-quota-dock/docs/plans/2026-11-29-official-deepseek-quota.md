# Official DeepSeek Quota Adapter Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** When session `modelSelection.provider` is `deepseek-account` or `deepseek-official`, the composer-dock quota pill shows that route’s official balance; Magpie routes keep using Magpie cards.

**Architecture:** Client branches strictly on provider route. Host adds an official balance endpoint that never sends secrets to the browser: account via optional `deepseekAccount.getBalance`, API-key via credentials-resolved `GET {baseURL}/user/balance`. Normalize both into one Client view shape.

**Tech Stack:** DSH Host plugin (`index.js`), Client plugin (`client.js`), Cordis optional services (`deepseekAccount`, `credentials` / configEditor), existing settings auto-refresh.

**Design:** `docs/plans/2026-11-29-official-deepseek-quota-design.md`

---

### Task 1: Provider family helper (pure)

**Files:**
- Modify: `dsh-pure-quota-dock/client.js` (near `vendorKeyFromSelection`)
- Optional extract later; keep inline for now

**Step 1: Add classifier**

```js
function providerFamily(provider) {
  const id = String(provider || '');
  if (!id) return 'none';
  if (id === 'magpie' || id.startsWith('magpie') || /dsh-magpie-connector/i.test(id)) return 'magpie';
  if (id === 'deepseek-account') return 'deepseek-account';
  if (id === 'deepseek-official') return 'deepseek-official';
  return 'unsupported';
}
```

**Step 2: Smoke in Node**

Run (Electron-as-node):
```js
// paste providerFamily; assert:
providerFamily('magpie') === 'magpie'
providerFamily('magpie-responses') === 'magpie'
providerFamily('deepseek-account') === 'deepseek-account'
providerFamily('deepseek-official') === 'deepseek-official'
providerFamily('openai') === 'unsupported'
```
Expected: all true.

**Step 3: Wire QuotaPill to use `providerFamily(selection.provider)` instead of model-name guessing for source selection.** Keep Magpie *card* matching helpers for Magpie-only path.

---

### Task 2: Host — resolve DeepSeek official API key deployment

**Files:**
- Modify: `dsh-pure-quota-dock/index.js`

**Step 1: Read llm-deepseek / llm-deepseek-api-key config**

Reuse the existing `configEditor` optional pattern from Magpie:
- Find entry id matching `@deepseek-ai/dsh-llm-deepseek-api-key` or product id `llm-deepseek` / `llm-deepseek-api-key`
- Read `apiKeyEnv` (default `DEEPSEEK_API_KEY`) and `baseURL` (default `https://api.deepseek.com`)
- Normalize baseURL: strip trailing slash; do **not** force `/v1` onto `/user/balance` (official path is `/user/balance` at API root)

**Step 2: Resolve key via credentials**

```js
// Prefer ctx.credentials.resolve / resolveCredentialRef pattern already used in DSH.
// Never log the key. Missing → { status: 'missing-key' }
```

**Step 3: Fetch balance**

```http
GET {baseURL}/user/balance
Authorization: Bearer {apiKey}
```

Map 200 → `{ status:'ok', currency, total, granted, toppedUp, isAvailable, readAt }`  
401/403 → `auth`  
other → `error` with safe message

---

### Task 3: Host — deepseek-account balance

**Files:**
- Modify: `dsh-pure-quota-dock/index.js`

**Step 1: Optional service**

```js
const account = ctx.get('deepseekAccount');
if (!account) return { status: 'unavailable' };
```

**Step 2: Call getBalance**

Use Host-facing API with minimal `AccountClientMetadata` (locale from ctx if available; otherwise web defaults).  
`null` / signed out → `{ status: 'signed-out' }`  
Map wallet strings into the same normalized view as Task 2 (sum or primary currency).

Inspect live `getBalance` return shape via cordis_inspect / types before coding the mapper.

---

### Task 4: Host HTTP route

**Files:**
- Modify: `dsh-pure-quota-dock/index.js`

**Step 1: Register**

```js
// GET|POST /api/dsh-pure-quota-dock/official?provider=deepseek-official|deepseek-account
// POST force refresh; GET may use short in-memory cache (≤ settings autoRefresh)
```

**Step 2: Auth**
Same session cookie / Host API auth as `/cards` (expect 401 from external probes).

**Step 3: Branch on `provider` query/body exactly; reject others with 400.**

---

### Task 5: Client fetch + UI

**Files:**
- Modify: `dsh-pure-quota-dock/client.js`
- Modify: `dsh-pure-quota-dock/locale/zh.json`
- Modify: `dsh-pure-quota-dock/locale/en.json`

**Step 1: `fetchOfficial(provider, { force })`** parallel to `refreshCards`.

**Step 2: QuotaPill**
- `family === 'magpie'` → existing cards path
- `family === 'deepseek-account'|'deepseek-official'` → official path; show DeepSeek mark
- else unsupported

**Step 3: Summary**
Pill label like `¥110.00` or `110.00 CNY` from `total`; tip rows for topped-up / granted / available / source route id.

**Step 4: Locales** for signed-out, missing-key, auth, unavailable, refreshed.

---

### Task 6: Settings placeholder + version

**Files:**
- Modify: `client.js` SettingsModal (enable/remove disabled “official adapters” placeholder or mark DeepSeek as active)
- Modify: `package.json` → `1.5.0`
- Modify: `docs/DETAIL.md` short note

---

### Task 7: Verify

**Step 1:** `new Function(client.js)` + `new Function(index.js)` parse OK.

**Step 2:** Toggle plugin off/on; hard refresh GUI `http://127.0.0.1:51862`.

**Step 3: User checks**
1. Magpie provider → Magpie card still works
2. Switch to `deepseek-account` (if logged in) → wallet balance
3. Switch to `deepseek-official` (if key configured) → `/user/balance` totals
4. Signed out / missing key → clear status, not crash

**Step 4:** Do not use external unauthenticated curl of Host APIs as health check (401 expected).

---

## Commit policy

This linked workspace plugin may not be a git repo; skip commits unless user asks. Prefer version bump + plugin reload.
