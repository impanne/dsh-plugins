/** Host: proxy Magpie gateway quota cards and DeepSeek official balances
 *  to the Web GUI. Magpie endpoint + key prefer llm-pi-ai Magpie profiles;
 *  DeepSeek routes branch strictly on provider id (never model name).
 *  Lightweight plugin settings live in a profile-local JSON file
 *  (not the DSH Settings sidebar).
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, resolve } from 'node:path'

const DEFAULT_BASE = 'http://127.0.0.1:3425/v1'
const DEFAULT_KEY_REFS = ['MAGPIE_GATEWAY_KEY', 'env:MAGPIE_GATEWAY_KEY']
const MAGPIE_ROUTE_PREFERENCE = ['magpie', 'magpie-responses', 'magpie-anthropic']
const DEEPSEEK_API_DEFAULT_BASE = 'https://api.deepseek.com'
const DEEPSEEK_API_DEFAULT_KEY_REFS = ['DEEPSEEK_API_KEY', 'env:DEEPSEEK_API_KEY']

// DSH「添加模型供应商」catalog ids from @deepseek-ai/dsh-llm-pi-ai provider-data.
// Magpie model prefixes (zcode/…, zhipu/…) are NOT official routes.
const CATALOG_OFFICIAL = Object.freeze({
  'qwen-token-plan': {
    family: 'qwen',
    apiKeyEnv: 'QWEN_TOKEN_PLAN_API_KEY',
    baseURL: 'https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1',
  },
  'qwen-token-plan-cn': {
    family: 'qwen',
    apiKeyEnv: 'QWEN_TOKEN_PLAN_CN_API_KEY',
    baseURL: 'https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1',
  },
  'qwen-token-plan-individual': {
    family: 'qwen',
    apiKeyEnv: 'QWEN_TOKEN_PLAN_API_KEY',
    baseURL: 'https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1',
  },
  zai: {
    family: 'zai',
    apiKeyEnv: 'ZAI_API_KEY',
    baseURL: 'https://api.z.ai/api/coding/paas/v4',
  },
  'zai-coding-cn': {
    family: 'zai',
    apiKeyEnv: 'ZAI_CODING_CN_API_KEY',
    baseURL: 'https://open.bigmodel.cn/api/coding/paas/v4',
  },
  minimax: {
    family: 'minimax',
    apiKeyEnv: 'MINIMAX_API_KEY',
    baseURL: 'https://api.minimax.io/anthropic',
  },
  'minimax-cn': {
    family: 'minimax',
    apiKeyEnv: 'MINIMAX_CN_API_KEY',
    baseURL: 'https://api.minimaxi.com/anthropic',
  },
})

const DEFAULT_SETTINGS = Object.freeze({
  autoRefreshMinutes: 5,
  allowLocalGatewayFallback: true,
})

function isRecord(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function pick(raw, fields) {
  const result = {}
  for (const key of fields) {
    const value = raw[key]
    if (typeof value === 'string') result[key] = value
    else if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) result[key] = value
  }
  return result
}

function projectCards(body) {
  if (!isRecord(body) || !Array.isArray(body.data)) throw new Error('Invalid Magpie cards response')
  return body.data.flatMap((raw) => {
    if (!isRecord(raw) || typeof raw.provider !== 'string' || !raw.provider) return []
    const card = pick(raw, ['provider', 'name', 'icon', 'user', 'plan', 'until', 'renew', 'balance', 'readAt', 'asOf', 'error'])
    if (Array.isArray(raw.windows)) {
      card.windows = raw.windows.filter(isRecord).map((window) => pick(window, ['name', 'used', 'resetsAt', 'unlimited', 'display']))
    }
    return [card]
  })
}

function normalizeMagpieBase(url) {
  let value = String(url || '').trim().replace(/\/+$/, '')
  if (!value) return ''
  // Quota APIs live under /v1; Anthropic Magpie routes may omit it.
  if (!/\/v\d+$/i.test(value)) value = `${value}/v1`
  return value
}

function normalizeDeepseekApiBase(url) {
  // Official balance is at {root}/user/balance — do not force /v1.
  return String(url || '').trim().replace(/\/+$/, '') || DEEPSEEK_API_DEFAULT_BASE
}

function entryLooksLikeLlmPiAi(entry) {
  if (!isRecord(entry)) return false
  const name = entry.name || entry.options?.name
  const id = entry.id || entry.options?.id || entry.patchId
  return name === '@deepseek-ai/dsh-llm-pi-ai'
    || id === 'llm-pi-ai'
    || id === 'include:llm-pi-ai'
}

function entryLooksLikeLlmDeepseekApiKey(entry) {
  if (!isRecord(entry)) return false
  const name = entry.name || entry.options?.name
  const id = entry.id || entry.options?.id || entry.patchId
  return name === '@deepseek-ai/dsh-llm-deepseek-api-key'
    || name === '@deepseek-ai/dsh-llm-deepseek'
    || id === 'llm-deepseek'
    || id === 'llm-deepseek-api-key'
    || id === 'include:llm-deepseek'
    || id === 'include:llm-deepseek-api-key'
}

function readConfigProviders(configEditor, matcher) {
  if (!configEditor || typeof configEditor.configuration !== 'function') return null
  try {
    const rows = configEditor.configuration()
    if (!Array.isArray(rows)) return null
    for (const row of rows) {
      if (!isRecord(row) || !matcher(row.entry)) continue
      const inherited = isRecord(row.inherited) ? row.inherited : {}
      const override = isRecord(row.override) ? row.override : {}
      return { inherited, override }
    }
  } catch {
    /* ignore and fall back */
  }
  return null
}

function readLlmPiAiProviders(configEditor) {
  const layers = readConfigProviders(configEditor, entryLooksLikeLlmPiAi)
  if (!layers) return null
  if (isRecord(layers.override.providers)) return layers.override.providers
  if (isRecord(layers.inherited.providers)) return layers.inherited.providers
  return null
}

function readDeepseekOfficialDeployment(configEditor) {
  const layers = readConfigProviders(configEditor, entryLooksLikeLlmDeepseekApiKey)
  const inherited = layers?.inherited || {}
  const override = layers?.override || {}
  const apiKeyEnv = typeof override.apiKeyEnv === 'string' && override.apiKeyEnv.trim()
    ? override.apiKeyEnv.trim()
    : (typeof inherited.apiKeyEnv === 'string' && inherited.apiKeyEnv.trim()
      ? inherited.apiKeyEnv.trim()
      : 'DEEPSEEK_API_KEY')
  const rawBase = typeof override.baseURL === 'string' && override.baseURL.trim()
    ? override.baseURL.trim()
    : (typeof inherited.baseURL === 'string' && inherited.baseURL.trim()
      ? inherited.baseURL.trim()
      : DEEPSEEK_API_DEFAULT_BASE)
  return {
    apiKeyEnv,
    baseURL: normalizeDeepseekApiBase(rawBase),
    found: Boolean(layers),
  }
}

function pickMagpieProfile(providers) {
  if (!isRecord(providers)) return null
  for (const id of MAGPIE_ROUTE_PREFERENCE) {
    if (isRecord(providers[id])) return { id, profile: providers[id] }
  }
  for (const [id, profile] of Object.entries(providers)) {
    if (/^magpie($|[-_])/i.test(id) && isRecord(profile)) return { id, profile }
  }
  for (const [id, profile] of Object.entries(providers)) {
    if (!isRecord(profile)) continue
    const base = typeof profile.baseURL === 'string' ? profile.baseURL : ''
    if (/127\.0\.0\.1:3425|localhost:3425/i.test(base)) return { id, profile }
  }
  return null
}

async function resolveGatewayKey(credentials, refs) {
  if (!credentials || typeof credentials.resolve !== 'function') return ''
  for (const ref of refs) {
    try {
      const resolved = await credentials.resolve(ref)
      if (!resolved) continue
      const value = typeof resolved === 'string'
        ? resolved
        : (isRecord(resolved) && typeof resolved.value === 'string' ? resolved.value : '')
      if (value) return value
    } catch {
      /* try next */
    }
  }
  return ''
}

function clampRefreshMinutes(value) {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.autoRefreshMinutes
  if (n <= 0) return 0
  return Math.min(60, Math.max(1, Math.round(n)))
}

function normalizeSettings(raw) {
  const source = isRecord(raw) ? raw : {}
  return {
    autoRefreshMinutes: clampRefreshMinutes(source.autoRefreshMinutes),
    allowLocalGatewayFallback: source.allowLocalGatewayFallback === false ? false : true,
  }
}

function settingsPath() {
  const home = process.env.DSH_HOME || resolve(homedir(), '.dsh')
  return resolve(home, 'plugins/dsh-pure-quota-dock/settings.json')
}

function loadSettingsFile() {
  const path = settingsPath()
  if (!existsSync(path)) return { ...DEFAULT_SETTINGS }
  try {
    return normalizeSettings(JSON.parse(readFileSync(path, 'utf8')))
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

function saveSettingsFile(next) {
  const path = settingsPath()
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 })
  renameSync(tmp, path)
}

async function resolveGateway(ctx, settings) {
  const providers = readLlmPiAiProviders(ctx.get('configEditor'))
  const picked = pickMagpieProfile(providers)

  let baseUrl = DEFAULT_BASE
  let keyRefs = [...DEFAULT_KEY_REFS]
  let source = 'fallback-default'
  let route = null

  if (picked) {
    route = picked.id
    const rawBase = typeof picked.profile.baseURL === 'string' ? picked.profile.baseURL.trim() : ''
    if (rawBase) {
      baseUrl = normalizeMagpieBase(rawBase) || DEFAULT_BASE
      source = `llm-pi-ai:${picked.id}`
    } else {
      source = `llm-pi-ai:${picked.id}:default-base`
    }
    const apiKeyEnv = typeof picked.profile.apiKeyEnv === 'string' ? picked.profile.apiKeyEnv.trim() : ''
    if (apiKeyEnv) {
      keyRefs = [apiKeyEnv, `env:${apiKeyEnv}`, ...DEFAULT_KEY_REFS]
    }
  } else if (!settings.allowLocalGatewayFallback) {
    return {
      unavailable: true,
      baseUrl: '',
      key: '',
      source: 'fallback-disabled',
      route: null,
      keyConfigured: false,
    }
  }

  const key = await resolveGatewayKey(ctx.credentials, keyRefs)
  return { unavailable: false, baseUrl, key, source, route, keyConfigured: Boolean(key) }
}

async function readBody(response) {
  const text = await response.text()
  if (!text) return null
  try { return JSON.parse(text) } catch { return { raw: text.slice(0, 240) } }
}

async function callMagpie({ baseUrl, key, refresh }) {
  const root = String(baseUrl || DEFAULT_BASE).replace(/\/+$/, '')
  const url = refresh ? `${root}/magpie/quotas/refresh` : `${root}/magpie/quotas/cards`
  const headers = { accept: 'application/json' }
  if (key) headers.authorization = `Bearer ${key}`
  const init = {
    method: refresh ? 'POST' : 'GET',
    headers,
    cache: 'no-store',
  }
  if (refresh) {
    headers['content-type'] = 'application/json'
    init.body = JSON.stringify({})
  }
  const response = await fetch(url, init)
  const body = await readBody(response)
  return { status: response.status, ok: response.ok, body, url }
}

async function readRequestJson(request) {
  try {
    if (typeof request.json === 'function') return await request.json()
  } catch {
    /* fall through */
  }
  try {
    const text = typeof request.text === 'function' ? await request.text() : ''
    if (!text) return null
    return JSON.parse(text)
  } catch {
    return null
  }
}

function accountClientMetadata(ctx) {
  let locale = 'en'
  try {
    const snap = ctx.get('locale')?.getSnapshot?.()
    if (isRecord(snap) && typeof snap.active === 'string' && snap.active) locale = snap.active
  } catch {
    /* ignore */
  }
  return {
    version: 'dsh-pure-quota-dock/0.3.0',
    locale,
    timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
  }
}

function moneyText(n) {
  if (!Number.isFinite(n)) return '0'
  // Keep two decimal places for wallet sums; avoid long Platform decimals.
  return (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.[0-9])0$/, '$1')
}

function sumWalletBalances(wallets) {
  if (!Array.isArray(wallets)) return null
  let total = 0
  let currency = null
  let any = false
  for (const wallet of wallets) {
    if (!isRecord(wallet) || typeof wallet.balance !== 'string') continue
    const n = Number(wallet.balance)
    if (!Number.isFinite(n)) continue
    any = true
    total += n
    if (!currency && (wallet.currency === 'CNY' || wallet.currency === 'USD')) currency = wallet.currency
  }
  if (!any) return null
  return { total: moneyText(total), currency: currency || 'CNY' }
}

function projectAccountBalance(detail) {
  if (!isRecord(detail)) return { status: 'signed-out' }
  if (detail.status === 'failed') return { status: 'failed', error: 'account balance query failed' }
  if (detail.status !== 'ready') return { status: 'error', error: `unexpected account balance status: ${detail.status}` }
  const normals = Array.isArray(detail.value) ? detail.value : []
  const bonuses = Array.isArray(detail.bonusWallets) ? detail.bonusWallets : []
  const topped = sumWalletBalances(normals)
  const granted = sumWalletBalances(bonuses)
  const currency = topped?.currency || granted?.currency || 'CNY'
  const toppedN = topped ? Number(topped.total) : 0
  const grantedN = granted ? Number(granted.total) : 0
  const total = moneyText((Number.isFinite(toppedN) ? toppedN : 0) + (Number.isFinite(grantedN) ? grantedN : 0))
  return {
    status: 'ok',
    provider: 'deepseek-account',
    source: 'deepseekAccount.getBalance',
    currency,
    totalBalance: total,
    grantedBalance: granted?.total || '0',
    toppedUpBalance: topped?.total || '0',
    isAvailable: Number(total) > 0,
    wallets: [
      ...normals.map((w) => ({ currency: w.currency, balance: w.balance, kind: 'normal' })),
      ...bonuses.map((w) => ({ currency: w.currency, balance: w.balance, kind: 'bonus' })),
    ],
    readAt: new Date().toISOString(),
  }
}

function projectApiKeyBalance(body) {
  if (!isRecord(body)) return { status: 'error', error: 'invalid balance response' }
  const infos = Array.isArray(body.balance_infos) ? body.balance_infos : []
  const preferred = infos.find((row) => isRecord(row) && row.currency === 'CNY')
    || infos.find((row) => isRecord(row) && row.currency === 'USD')
    || infos.find((row) => isRecord(row))
  if (!preferred) return { status: 'error', error: 'balance_infos missing' }
  return {
    status: 'ok',
    provider: 'deepseek-official',
    source: 'api.deepseek.com/user/balance',
    currency: preferred.currency === 'USD' ? 'USD' : 'CNY',
    totalBalance: typeof preferred.total_balance === 'string' ? preferred.total_balance : String(preferred.total_balance ?? ''),
    grantedBalance: typeof preferred.granted_balance === 'string' ? preferred.granted_balance : String(preferred.granted_balance ?? ''),
    toppedUpBalance: typeof preferred.topped_up_balance === 'string' ? preferred.topped_up_balance : String(preferred.topped_up_balance ?? ''),
    isAvailable: body.is_available === true,
    readAt: new Date().toISOString(),
  }
}

async function fetchDeepseekAccountBalance(ctx) {
  const account = ctx.get('deepseekAccount')
  if (!account || typeof account.getBalance !== 'function') {
    return { status: 'unavailable', provider: 'deepseek-account', error: 'deepseekAccount service not mounted' }
  }
  try {
    const detail = await account.getBalance(accountClientMetadata(ctx))
    if (detail == null) return { status: 'signed-out', provider: 'deepseek-account' }
    return projectAccountBalance(detail)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { status: 'error', provider: 'deepseek-account', error: message }
  }
}

function readLlmPiAiProviderProfile(configEditor, providerId) {
  const providers = readLlmPiAiProviders(configEditor)
  if (!isRecord(providers) || !isRecord(providers[providerId])) return null
  return providers[providerId]
}

function resolveCatalogDeployment(ctx, providerId) {
  const defaults = CATALOG_OFFICIAL[providerId]
  if (!defaults) return null
  const profile = readLlmPiAiProviderProfile(ctx.get('configEditor'), providerId)
  const apiKeyEnv = profile && typeof profile.apiKeyEnv === 'string' && profile.apiKeyEnv.trim()
    ? profile.apiKeyEnv.trim()
    : defaults.apiKeyEnv
  const rawBase = profile && typeof profile.baseURL === 'string' && profile.baseURL.trim()
    ? profile.baseURL.trim()
    : defaults.baseURL
  return {
    provider: providerId,
    family: defaults.family,
    apiKeyEnv,
    baseURL: String(rawBase).replace(/\/+$/, ''),
    fromConfig: Boolean(profile),
  }
}

function catalogApiOrigin(baseURL, providerId) {
  const raw = String(baseURL || '').replace(/\/+$/, '')
  if (!raw) {
    if (providerId === 'minimax-cn') return 'https://api.minimaxi.com'
    if (providerId === 'minimax') return 'https://api.minimax.io'
    return ''
  }
  try {
    const u = new URL(raw)
    // Catalog chat base often ends with /anthropic; remains live on API origin root.
    return `${u.protocol}//${u.host}`
  } catch {
    return raw.replace(/\/anthropic$/i, '')
  }
}

function groupIdFromJwt(token) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length < 2) return null
  try {
    const padded = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const pad = padded + '='.repeat((4 - (padded.length % 4)) % 4)
    const json = Buffer.from(pad, 'base64').toString('utf8')
    const payload = JSON.parse(json)
    const id = payload.GroupID || payload.GroupId || payload.groupId || payload.group_id
    return id == null ? null : String(id)
  } catch {
    return null
  }
}

function projectMinimaxRemains(body, providerId, source) {
  const base = isRecord(body?.base_resp) ? body.base_resp : null
  const code = base && typeof base.status_code === 'number' ? base.status_code : null
  const msg = base && typeof base.status_msg === 'string' ? base.status_msg : ''
  if (code === 2049 || /invalid api key/i.test(msg)) {
    return { status: 'auth', provider: providerId, family: 'minimax', source, error: msg || 'invalid api key' }
  }
  if (code === 2062 || /no active token plan/i.test(msg)) {
    return {
      status: 'no-plan',
      provider: providerId,
      family: 'minimax',
      source,
      error: msg || 'no active token plan subscription',
      readAt: new Date().toISOString(),
    }
  }
  if (code === 2057 || /not token plan token/i.test(msg)) {
    return {
      status: 'error',
      provider: providerId,
      family: 'minimax',
      source,
      error: msg || 'token is not a token-plan key',
    }
  }
  if (code != null && code !== 0) {
    return { status: 'error', provider: providerId, family: 'minimax', source, error: msg || `status_code ${code}` }
  }

  const remains = Array.isArray(body?.model_remains) ? body.model_remains : []
  const windows = []
  for (const item of remains) {
    if (!isRecord(item)) continue
    const name = typeof item.model_name === 'string' && item.model_name
      ? item.model_name
      : (typeof item.modelName === 'string' ? item.modelName : 'model')
    const total = Number(item.current_interval_total_count ?? item.currentIntervalTotalCount)
    // On /v1/token_plan/remains this field is used count, not remaining.
    const used = Number(item.current_interval_usage_count ?? item.currentIntervalUsageCount)
    const remainPct = Number(item.current_interval_remaining_percent ?? item.currentIntervalRemainingPercent)
    let remaining = null
    if (Number.isFinite(total) && Number.isFinite(used)) remaining = Math.max(0, total - used)
    else if (Number.isFinite(remainPct) && Number.isFinite(total)) remaining = Math.round(total * remainPct / 100)
    const usedPct = Number.isFinite(remainPct)
      ? Math.min(100, Math.max(0, 100 - remainPct))
      : (Number.isFinite(total) && total > 0 && Number.isFinite(used) ? Math.min(100, Math.max(0, used / total * 100)) : null)
    windows.push({
      name,
      total: Number.isFinite(total) ? total : null,
      used: Number.isFinite(used) ? used : null,
      remaining,
      usedPercent: usedPct,
      unlimited: item.current_interval_status === 3 && (total === 0 || !Number.isFinite(total)),
    })
  }

  if (!windows.length) {
    return {
      status: 'no-plan',
      provider: providerId,
      family: 'minimax',
      source,
      error: 'token plan remains returned empty model_remains',
      readAt: new Date().toISOString(),
    }
  }

  // Windows here are per-model, not time windows. Prefer the tightest model
  // that is not fully spent so the pill reflects upcoming pressure.
  const minimaxDepleted = (w) => {
    if (!w || w.unlimited === true) return false
    if (w.usedPercent != null && Number.isFinite(w.usedPercent)) return w.usedPercent >= 99.999
    if (w.remaining != null && Number.isFinite(w.remaining)) return w.remaining <= 0
    return false
  }
  const minimaxAlive = windows.filter((w) => !minimaxDepleted(w))
  const minimaxPool = minimaxAlive.length ? minimaxAlive : windows
  const tightness = (w) => {
    if (w.usedPercent != null && Number.isFinite(w.usedPercent)) return w.usedPercent
    if (w.total != null && w.total > 0 && w.remaining != null) return 100 - (w.remaining / w.total * 100)
    return -1
  }
  const primary = minimaxPool.slice().sort((a, b) => tightness(b) - tightness(a))[0] || windows[0]
  const summaryLabel = primary.unlimited
    ? '∞'
    : (primary.remaining != null && primary.total != null
      ? `${primary.remaining}/${primary.total}`
      : (primary.usedPercent != null ? `${Math.round(100 - primary.usedPercent)}%` : 'ok'))

  return {
    status: 'ok',
    provider: providerId,
    family: 'minimax',
    kind: 'quota',
    summaryLabel,
    windows,
    planName: typeof body.current_subscribe_title === 'string' ? body.current_subscribe_title
      : (typeof body.plan_name === 'string' ? body.plan_name : null),
    source,
    readAt: new Date().toISOString(),
  }
}

function projectMinimaxBalance(body, providerId, source, currencyHint) {
  const base = isRecord(body?.base_resp) ? body.base_resp : null
  const code = base && typeof base.status_code === 'number' ? base.status_code : null
  const msg = base && typeof base.status_msg === 'string' ? base.status_msg : ''
  if (code === 2049 || /invalid api key/i.test(msg)) {
    return { status: 'auth', provider: providerId, family: 'minimax', source, error: msg || 'invalid api key' }
  }
  if (code != null && code !== 0) {
    return { status: 'error', provider: providerId, family: 'minimax', source, error: msg || `status_code ${code}` }
  }
  const available = body?.available_amount
  const cash = body?.cash_balance
  const voucher = body?.voucher_balance
  const total = typeof available === 'string' || typeof available === 'number'
    ? String(available)
    : (typeof cash === 'string' || typeof cash === 'number' ? String(cash) : null)
  if (total == null) {
    return {
      status: 'no-plan',
      provider: providerId,
      family: 'minimax',
      source,
      error: 'balance fields missing',
      readAt: new Date().toISOString(),
    }
  }
  const currency = currencyHint === 'USD' ? 'USD' : 'CNY'
  return {
    status: 'ok',
    provider: providerId,
    family: 'minimax',
    currency,
    totalBalance: total,
    toppedUpBalance: typeof cash === 'string' || typeof cash === 'number' ? String(cash) : null,
    grantedBalance: typeof voucher === 'string' || typeof voucher === 'number' ? String(voucher) : null,
    isAvailable: true,
    source,
    readAt: new Date().toISOString(),
  }
}

async function fetchMinimaxBalance(origin, key, providerId) {
  const url = `${origin}/account/query_balance`
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
      'mm-api-source': 'dsh-pure-quota-dock',
    },
    cache: 'no-store',
    redirect: 'error',
  })
  const body = await readBody(response)
  if (response.status === 401 || response.status === 403) {
    return { status: 'auth', provider: providerId, family: 'minimax', source: url, error: `HTTP ${response.status}` }
  }
  if (!response.ok) {
    return {
      status: 'error',
      provider: providerId,
      family: 'minimax',
      source: url,
      error: isRecord(body) ? String(body.error || body.message || `HTTP ${response.status}`) : `HTTP ${response.status}`,
    }
  }
  const currencyHint = /minimax\.io$/i.test(String(origin || '')) ? 'USD' : 'CNY'
  return projectMinimaxBalance(body, providerId, url, currencyHint)
}

async function fetchMinimaxOfficial(ctx, providerId) {
  const deployment = resolveCatalogDeployment(ctx, providerId)
  if (!deployment) {
    return { status: 'error', provider: providerId, error: `unknown catalog provider: ${providerId}` }
  }
  const keyRefs = [deployment.apiKeyEnv, `env:${deployment.apiKeyEnv}`]
  const key = await resolveGatewayKey(ctx.credentials, keyRefs)
  if (!key) {
    return {
      status: 'missing-key',
      provider: providerId,
      family: 'minimax',
      source: deployment.fromConfig ? `config:${deployment.apiKeyEnv}` : `catalog:${deployment.apiKeyEnv}`,
      error: `API key not configured for ${providerId} (${deployment.apiKeyEnv})`,
    }
  }

  const origin = catalogApiOrigin(deployment.baseURL, providerId)
  const groupId = groupIdFromJwt(key)
  const urls = [
    `${origin}/v1/token_plan/remains`,
    `${origin}/v1/coding_plan/remains`,
  ].map((u) => (groupId ? `${u}?GroupId=${encodeURIComponent(groupId)}` : u))

  let last = null
  for (const url of urls) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          accept: 'application/json',
          authorization: `Bearer ${key}`,
          'content-type': 'application/json',
          'mm-api-source': 'dsh-pure-quota-dock',
        },
        cache: 'no-store',
        redirect: 'error',
      })
      const body = await readBody(response)
      if (response.status === 401 || response.status === 403) {
        return { status: 'auth', provider: providerId, family: 'minimax', source: url, error: `HTTP ${response.status}` }
      }
      if (!response.ok) {
        last = {
          status: 'error',
          provider: providerId,
          family: 'minimax',
          source: url,
          error: isRecord(body) ? String(body.error || body.message || `HTTP ${response.status}`) : `HTTP ${response.status}`,
        }
        continue
      }
      const projected = projectMinimaxRemains(body, providerId, url)
      // coding_plan endpoint may reject token-plan keys with 2057; try next.
      if (projected.status === 'error' && /not token plan token/i.test(String(projected.error || ''))) {
        last = projected
        continue
      }
      // No active token plan → fall back to wallet cash balance (PAYG).
      if (projected.status === 'no-plan') {
        try {
          const balance = await fetchMinimaxBalance(origin, key, providerId)
          if (balance.status === 'ok') return balance
          last = balance.status === 'auth' ? balance : projected
          if (balance.status === 'auth') return balance
        } catch (error) {
          last = projected
        }
        return projected
      }
      return projected
    } catch (error) {
      last = {
        status: 'error',
        provider: providerId,
        family: 'minimax',
        source: url,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  }
  // Remains failed entirely — still try wallet balance before giving up.
  try {
    const balance = await fetchMinimaxBalance(origin, key, providerId)
    if (balance.status === 'ok' || balance.status === 'auth') return balance
  } catch {}
  return last || { status: 'error', provider: providerId, family: 'minimax', error: 'minimax remains unavailable' }
}

function zaiMonitorOrigin(baseURL, providerId) {
  const raw = String(baseURL || '')
  try {
    const u = new URL(raw)
    return `${u.protocol}//${u.host}`
  } catch {
    if (providerId === 'zai') return 'https://api.z.ai'
    return 'https://open.bigmodel.cn'
  }
}

function zaiLooksMcp(limit) {
  const details = Array.isArray(limit?.usageDetails) ? limit.usageDetails : []
  return details.some((d) => isRecord(d) && /search-prime|web-reader|zread|mcp/i.test(String(d.modelCode || '')))
}

function zaiHoursToReset(limit, nowMs = Date.now()) {
  const reset = Number(limit?.nextResetTime)
  if (!Number.isFinite(reset)) return null
  return (reset - nowMs) / 3_600_000
}

function zaiWindowName(limit, nowMs = Date.now()) {
  const type = String(limit?.type || '')
  const unit = Number(limit?.unit)
  const hours = zaiHoursToReset(limit, nowMs)

  // Empirically on Coding CN Pro:
  // - TIME_LIMIT + MCP tool codes (search-prime/web-reader/zread) = MCP call quota
  // - TOKENS_LIMIT resetting within ~5h = 5-hour token window (percentage used)
  // - longer token/time windows map to weekly
  if (zaiLooksMcp(limit)) return 'MCP'

  if (type === 'TOKENS_LIMIT') {
    if (hours != null && hours > 0 && hours <= 6) return '5h'
    if (hours != null && hours <= 24 * 8) return '7d'
    if (unit === 3) return '7d'
    if (unit === 1) return 'day'
    return 'tokens'
  }

  if (type === 'TIME_LIMIT') {
    if (hours != null && hours > 0 && hours <= 6) return '5h'
    if (hours != null && hours <= 24 * 8) return '7d'
    if (unit === 5) return '5h'
    if (unit === 1) return '1h'
    return Number.isFinite(unit) ? `${unit}u` : 'time'
  }
  return type || 'quota'
}

function projectZaiQuota(body, providerId, source) {
  const code = typeof body?.code === 'number' ? body.code : null
  const msg = typeof body?.msg === 'string' ? body.msg : (typeof body?.message === 'string' ? body.message : '')
  if (code === 401 || code === 1001 || /invalid|未授权|鉴权|unauthorized/i.test(msg)) {
    return { status: 'auth', provider: providerId, family: 'zai', source, error: msg || `code ${code}` }
  }
  if (code != null && code !== 200) {
    return { status: 'error', provider: providerId, family: 'zai', source, error: msg || `code ${code}` }
  }
  const data = isRecord(body?.data) ? body.data : null
  const limits = data && Array.isArray(data.limits) ? data.limits : []
  if (!limits.length) {
    return {
      status: 'no-plan',
      provider: providerId,
      family: 'zai',
      source,
      error: 'quota limit list empty',
      readAt: new Date().toISOString(),
    }
  }

  const nowMs = Date.now()
  const windows = []
  for (const limit of limits) {
    if (!isRecord(limit)) continue
    const name = zaiWindowName(limit, nowMs)
    const percentage = Number(limit.percentage)
    const remaining = Number(limit.remaining)
    const currentValue = Number(limit.currentValue)
    // MCP TIME_LIMIT: usage=total cap, currentValue=used, remaining=left
    // TOKENS_LIMIT 5h: often only percentage (+ number), no absolute remaining
    const totalFromUsage = Number(limit.usage)
    const total = Number.isFinite(totalFromUsage) && totalFromUsage > 0
      ? totalFromUsage
      : (Number.isFinite(remaining) && Number.isFinite(currentValue) ? remaining + currentValue : null)
    const used = Number.isFinite(currentValue)
      ? currentValue
      : (Number.isFinite(total) && Number.isFinite(remaining) ? Math.max(0, total - remaining) : null)
    const usedPercent = Number.isFinite(percentage)
      ? Math.min(100, Math.max(0, percentage))
      : (Number.isFinite(total) && total > 0 && Number.isFinite(used) ? Math.min(100, Math.max(0, used / total * 100)) : null)
    windows.push({
      name,
      total: Number.isFinite(total) ? total : null,
      used: Number.isFinite(used) ? used : null,
      remaining: Number.isFinite(remaining) ? remaining : null,
      usedPercent,
      resetsAt: Number.isFinite(Number(limit.nextResetTime)) ? Number(limit.nextResetTime) : null,
      unlimited: false,
    })
  }

  // 5h and 7d are rolling windows over the SAME allowance (AND-ed): the
  // shortest window is the most direct current-usage gauge, so it is the
  // standing lead. A longer window joins the label once it crosses the warn
  // line (>= 70%), and a spent longer window takes the lead outright —
  // jumping to a roomier window would imply the plan still works when it
  // does not. MCP is a separate pool, so it is only used when there is no
  // time window at all.
  const ZAI_SERIES_HOURS = { '5h': 5, '7d': 24 * 7 }
  const ZAI_ESCALATE_AT = 70
  const zaiSeries = windows.filter((w) => w.name === '5h' || w.name === '7d')
  const zaiPools = windows.filter((w) => w.name !== '5h' && w.name !== '7d')
  const zaiUsedOf = (w) => (w.usedPercent != null && Number.isFinite(w.usedPercent) ? w.usedPercent : -1)
  const zaiSpent = (w) => (w.usedPercent != null && w.usedPercent >= 100)
    || (w.remaining != null && w.remaining <= 0)
  const zaiSeriesRanked = zaiSeries.slice().sort((a, b) =>
    ((ZAI_SERIES_HOURS[a.name] || 1e9) - (ZAI_SERIES_HOURS[b.name] || 1e9)))
  const zaiLeadAt = zaiSeriesRanked.findIndex((w) => zaiSpent(w))
  const zaiLeadStart = zaiLeadAt >= 0 ? zaiLeadAt : 0
  const primary = zaiSeriesRanked[zaiLeadStart]
    || zaiPools.slice().sort((a, b) => zaiUsedOf(b) - zaiUsedOf(a))[0]
    || windows[0]
  const zaiLabelOf = (w) => {
    if (w.name === 'MCP' && w.remaining != null && w.total != null) return `MCP ${w.remaining}/${w.total}`
    if (w.usedPercent != null) return `${w.name} ${Math.round(w.usedPercent)}%`
    if (w.remaining != null && w.total != null) return `${w.name} ${w.remaining}/${w.total}`
    return w.name || 'ok'
  }
  const zaiEscalated = zaiSeriesRanked
    .filter((w) => w !== primary && w.usedPercent != null && w.usedPercent >= ZAI_ESCALATE_AT)
  let summaryLabel = zaiLabelOf(primary)
  if (zaiEscalated.length && zaiSeriesRanked[zaiLeadStart] === primary) {
    const parts = [zaiLabelOf(primary)].concat(zaiEscalated.map((w) => zaiLabelOf(w)))
    const joined = parts.filter((part, at) => part && parts.indexOf(part) === at).join(' · ')
    if (joined) summaryLabel = joined
  }

  return {
    status: 'ok',
    provider: providerId,
    family: 'zai',
    kind: 'quota',
    summaryLabel,
    windows,
    planName: typeof data.level === 'string' ? data.level : null,
    source,
    readAt: new Date().toISOString(),
  }
}

async function fetchZaiOfficial(ctx, providerId) {
  const deployment = resolveCatalogDeployment(ctx, providerId)
  if (!deployment) {
    return { status: 'error', provider: providerId, error: `unknown catalog provider: ${providerId}` }
  }
  const keyRefs = [deployment.apiKeyEnv, `env:${deployment.apiKeyEnv}`]
  const key = await resolveGatewayKey(ctx.credentials, keyRefs)
  if (!key) {
    return {
      status: 'missing-key',
      provider: providerId,
      family: 'zai',
      source: deployment.fromConfig ? `config:${deployment.apiKeyEnv}` : `catalog:${deployment.apiKeyEnv}`,
      error: `API key not configured for ${providerId} (${deployment.apiKeyEnv})`,
    }
  }

  const origin = zaiMonitorOrigin(deployment.baseURL, providerId)
  const url = `${origin}/api/monitor/usage/quota/limit`
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${key}`,
      },
      cache: 'no-store',
      redirect: 'error',
    })
    const body = await readBody(response)
    if (response.status === 401 || response.status === 403) {
      return { status: 'auth', provider: providerId, family: 'zai', source: url, error: `HTTP ${response.status}` }
    }
    if (!response.ok) {
      const message = isRecord(body) ? String(body.msg || body.message || body.error || `HTTP ${response.status}`) : `HTTP ${response.status}`
      return { status: 'error', provider: providerId, family: 'zai', source: url, error: message }
    }
    return projectZaiQuota(body, providerId, url)
  } catch (error) {
    return {
      status: 'error',
      provider: providerId,
      family: 'zai',
      source: url,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

function qwenRegionHosts(providerId, baseURL) {
  const raw = String(baseURL || '')
  let host = ''
  try { host = new URL(raw).host } catch { host = '' }
  const isCn = providerId === 'qwen-token-plan-cn'
    || /cn-beijing/i.test(host)
    || /cn-beijing/i.test(raw)
  if (isCn) {
    return {
      maas: 'https://token-plan.cn-beijing.maas.aliyuncs.com',
      studio: 'https://modelstudio.cn-beijing.aliyuncs.com',
      region: 'cn',
    }
  }
  return {
    maas: 'https://token-plan.ap-southeast-1.maas.aliyuncs.com',
    studio: 'https://modelstudio.ap-southeast-1.aliyuncs.com',
    region: 'intl',
  }
}

function projectQwenQuota(body, providerId, source) {
  // Official GetSubscriptionStats shape (AK/SK OpenAPI). Also accept a few
  // loose Bearer-friendly shapes if a future endpoint appears.
  const data = isRecord(body?.Data) ? body.Data
    : (isRecord(body?.data) ? body.data : (isRecord(body) ? body : null))
  if (!data) return null

  const items = Array.isArray(data.Items) ? data.Items
    : (Array.isArray(data.items) ? data.items : null)

  const windows = []
  if (items) {
    for (const item of items) {
      if (!isRecord(item)) continue
      const name = String(item.SeatType || item.seatType || item.specType || 'seat')
      const total = Number(item.SeatCredits ?? item.seatCredits ?? item.TotalQuota ?? item.total)
      const remaining = Number(item.SeatRemainingCredits ?? item.seatRemainingCredits ?? item.RemainingQuota ?? item.remaining)
      const used = Number.isFinite(total) && Number.isFinite(remaining) ? Math.max(0, total - remaining) : null
      const usedPercent = Number.isFinite(total) && total > 0 && Number.isFinite(used)
        ? Math.min(100, Math.max(0, used / total * 100))
        : null
      const resetsAt = Number(item.SeatRefreshTime ?? item.seatRefreshTime ?? item.QuotaNextRefreshTime)
      windows.push({
        name,
        total: Number.isFinite(total) ? total : null,
        used: Number.isFinite(used) ? used : null,
        remaining: Number.isFinite(remaining) ? remaining : null,
        usedPercent,
        resetsAt: Number.isFinite(resetsAt) ? resetsAt : null,
        unlimited: false,
      })
    }
  }

  // Loose single-balance shapes (only if clearly numeric credits).
  if (!windows.length) {
    const total = Number(data.total ?? data.TotalCredits ?? data.credits)
    const remaining = Number(data.remaining ?? data.RemainingCredits ?? data.available)
    if (Number.isFinite(total) || Number.isFinite(remaining)) {
      const used = Number.isFinite(total) && Number.isFinite(remaining) ? Math.max(0, total - remaining) : null
      windows.push({
        name: 'credits',
        total: Number.isFinite(total) ? total : null,
        used: Number.isFinite(used) ? used : null,
        remaining: Number.isFinite(remaining) ? remaining : null,
        usedPercent: Number.isFinite(total) && total > 0 && Number.isFinite(used)
          ? Math.min(100, Math.max(0, used / total * 100))
          : null,
        unlimited: false,
      })
    }
  }

  if (!windows.length) return null

  const primary = windows.find((w) => w.remaining != null && w.total != null) || windows[0]
  let summaryLabel = primary?.name || 'ok'
  if (primary) {
    if (primary.remaining != null && primary.total != null) {
      summaryLabel = `${primary.remaining}/${primary.total}`
    } else if (primary.usedPercent != null) {
      summaryLabel = `${primary.name} ${Math.round(primary.usedPercent)}%`
    }
  }

  return {
    status: 'ok',
    provider: providerId,
    family: 'qwen',
    kind: 'quota',
    summaryLabel,
    windows,
    planName: typeof data.planName === 'string' ? data.planName : null,
    source,
    readAt: new Date().toISOString(),
  }
}

function qwenLooksLikeNeedsAccessKey(body, httpStatus) {
  const text = JSON.stringify(body || {})
  if (httpStatus === 401 || httpStatus === 403) return true
  return /SignatureDoesNotMatch|InvalidAccessKey|IncompleteSignature|ACS3-HMAC|AccessKey|Unauthorized|not authorized|InvalidSecurityToken|Forbidden/i.test(text)
}

async function fetchQwenOfficial(ctx, providerId) {
  const deployment = resolveCatalogDeployment(ctx, providerId)
  if (!deployment) {
    return { status: 'error', provider: providerId, error: `unknown catalog provider: ${providerId}` }
  }
  const keyRefs = [deployment.apiKeyEnv, `env:${deployment.apiKeyEnv}`]
  const key = await resolveGatewayKey(ctx.credentials, keyRefs)
  if (!key) {
    return {
      status: 'missing-key',
      provider: providerId,
      family: 'qwen',
      source: deployment.fromConfig ? `config:${deployment.apiKeyEnv}` : `catalog:${deployment.apiKeyEnv}`,
      error: `API key not configured for ${providerId} (${deployment.apiKeyEnv})`,
    }
  }

  const hosts = qwenRegionHosts(providerId, deployment.baseURL)
  // Best-effort Bearer probes. Official GetSubscriptionStats requires Aliyun
  // AK/SK (ACS3-HMAC-SHA256) and rejects Bearer sk-sp- keys — documented.
  const urls = [
    `${hosts.studio}/tokenplan/subscription/stats`,
    `${hosts.maas}/tokenplan/subscription/stats`,
    `${hosts.maas}/v1/usage`,
    `${hosts.maas}/compatible-mode/v1/usage`,
  ]

  let sawAuthBarrier = false
  let last = null
  for (const url of urls) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          accept: 'application/json',
          authorization: `Bearer ${key}`,
        },
        cache: 'no-store',
        redirect: 'error',
      })
      const body = await readBody(response)
      if (qwenLooksLikeNeedsAccessKey(body, response.status)) {
        sawAuthBarrier = true
        last = {
          status: 'unsupported-api',
          provider: providerId,
          family: 'qwen',
          source: url,
          keyConfigured: true,
          error: 'Standby: Token Plan quota OpenAPI needs Aliyun AccessKey (AK/SK), not sk-sp- Bearer',
        }
        continue
      }
      if (!response.ok) {
        last = {
          status: 'error',
          provider: providerId,
          family: 'qwen',
          source: url,
          error: isRecord(body) ? String(body.Message || body.message || body.error || `HTTP ${response.status}`) : `HTTP ${response.status}`,
        }
        continue
      }
      const projected = projectQwenQuota(body, providerId, url)
      if (projected) return projected
      last = {
        status: 'unsupported-api',
        provider: providerId,
        family: 'qwen',
        source: url,
        keyConfigured: true,
        error: 'Standby: response not a recognized Token Plan quota payload',
      }
    } catch (error) {
      last = {
        status: 'error',
        provider: providerId,
        family: 'qwen',
        source: url,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  }

  if (sawAuthBarrier) {
    return {
      status: 'unsupported-api',
      provider: providerId,
      family: 'qwen',
      source: hosts.studio,
      keyConfigured: true,
      error: 'Standby: official GetSubscriptionStats requires Aliyun AK/SK signature; sk-sp- inference key alone cannot read Credits',
    }
  }
  return last || {
    status: 'unsupported-api',
    provider: providerId,
    family: 'qwen',
    source: deployment.baseURL,
    keyConfigured: true,
    error: `Standby only: no verified Bearer balance API for ${providerId} yet (key is configured)`,
  }
}

async function fetchCatalogOfficial(ctx, providerId) {
  const deployment = resolveCatalogDeployment(ctx, providerId)
  if (!deployment) {
    return { status: 'error', provider: providerId, error: `unknown catalog provider: ${providerId}` }
  }
  if (deployment.family === 'minimax') {
    return fetchMinimaxOfficial(ctx, providerId)
  }
  if (deployment.family === 'zai') {
    return fetchZaiOfficial(ctx, providerId)
  }
  if (deployment.family === 'qwen') {
    return fetchQwenOfficial(ctx, providerId)
  }

  const keyRefs = [deployment.apiKeyEnv, `env:${deployment.apiKeyEnv}`]
  const key = await resolveGatewayKey(ctx.credentials, keyRefs)
  if (!key) {
    return {
      status: 'missing-key',
      provider: providerId,
      family: deployment.family,
      source: deployment.fromConfig ? `config:${deployment.apiKeyEnv}` : `catalog:${deployment.apiKeyEnv}`,
      error: `API key not configured for ${providerId} (${deployment.apiKeyEnv})`,
    }
  }
  // Honesty: no verified public balance/quota API wired yet for these catalog routes.
  return {
    status: 'unsupported-api',
    provider: providerId,
    family: deployment.family,
    source: deployment.baseURL,
    keyConfigured: true,
    error: `Standby only: no verified public balance API for ${providerId} yet (key is configured)`,
  }
}

async function fetchDeepseekOfficialBalance(ctx) {
  const deployment = readDeepseekOfficialDeployment(ctx.get('configEditor'))
  const auth = ctx.get('deepseekAuth')

  // Prefer the shared DeepSeek auth seam when present.
  if (auth && typeof auth.authorize === 'function') {
    try {
      const authorization = await auth.authorize({
        consumer: 'dsh-pure-quota-dock',
        accepts: ['api-key'],
        billing: 'api-key',
        route: 'deepseek-official',
        destination: { path: '/user/balance' },
        apiKeyHeaders: ['authorization'],
        connections: {
          'api-key': {
            baseURL: deployment.baseURL,
            reference: deployment.apiKeyEnv,
            owner: 'dsh-pure-quota-dock',
          },
        },
      })
      if (!authorization) {
        return { status: 'missing-key', provider: 'deepseek-official', source: 'deepseekAuth', error: 'no API key for deepseek-official' }
      }
      const response = await fetch(authorization.endpoint, {
        method: 'GET',
        headers: { ...authorization.headers, accept: 'application/json' },
        cache: 'no-store',
        redirect: 'error',
      })
      const body = await readBody(response)
      if (response.status === 401 || response.status === 403) {
        if (typeof authorization.reject === 'function') {
          try { await authorization.reject() } catch { /* ignore */ }
        }
        return { status: 'auth', provider: 'deepseek-official', source: 'deepseekAuth', error: `HTTP ${response.status}` }
      }
      if (!response.ok) {
        const message = isRecord(body) ? String(body.error || body.message || `HTTP ${response.status}`) : `HTTP ${response.status}`
        return { status: 'error', provider: 'deepseek-official', source: 'deepseekAuth', error: message }
      }
      return { ...projectApiKeyBalance(body), source: 'deepseekAuth:/user/balance' }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (/MISSING_CREDENTIAL|no API key|credential/i.test(message)) {
        return { status: 'missing-key', provider: 'deepseek-official', source: 'deepseekAuth', error: message }
      }
      return { status: 'error', provider: 'deepseek-official', source: 'deepseekAuth', error: message }
    }
  }

  // Fallback: resolve credential refs directly (works without deepseekAuth).
  const keyRefs = [deployment.apiKeyEnv, `env:${deployment.apiKeyEnv}`, ...DEEPSEEK_API_DEFAULT_KEY_REFS]
  const key = await resolveGatewayKey(ctx.credentials, keyRefs)
  if (!key) {
    return {
      status: 'missing-key',
      provider: 'deepseek-official',
      source: deployment.found ? `config:${deployment.apiKeyEnv}` : 'default:DEEPSEEK_API_KEY',
      error: 'DeepSeek API key not configured',
    }
  }
  const url = `${deployment.baseURL}/user/balance`
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${key}`,
      },
      cache: 'no-store',
      redirect: 'error',
    })
    const body = await readBody(response)
    if (response.status === 401 || response.status === 403) {
      return { status: 'auth', provider: 'deepseek-official', source: url, error: `HTTP ${response.status}` }
    }
    if (!response.ok) {
      const message = isRecord(body) ? String(body.error || body.message || `HTTP ${response.status}`) : `HTTP ${response.status}`
      return { status: 'error', provider: 'deepseek-official', source: url, error: message }
    }
    return { ...projectApiKeyBalance(body), source: url }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { status: 'error', provider: 'deepseek-official', source: url, error: message }
  }
}

export const inject = ['connection', 'credentials']

export function apply(ctx) {
  let cache = { at: 0, cards: [], gateway: null }
  let officialCache = new Map()
  let settings = loadSettingsFile()
  const TTL_MS = 30_000

  const handleCards = async (request) => {
    const refresh = request.method === 'POST'
    try {
      const gateway = await resolveGateway(ctx, settings)
      if (gateway.unavailable) {
        return Response.json({
          status: 'unconfigured',
          cards: cache.cards,
          error: 'Local Magpie gateway fallback is disabled and no llm-pi-ai Magpie route was found',
          gateway: {
            source: gateway.source,
            route: gateway.route,
            baseUrl: gateway.baseUrl,
            keyConfigured: gateway.keyConfigured,
          },
          settings,
        })
      }
      if (!refresh && cache.cards.length && Date.now() - cache.at < TTL_MS) {
        return Response.json({
          status: 'ok',
          cards: cache.cards,
          source: 'cache',
          gateway: cache.gateway || {
            source: gateway.source,
            route: gateway.route,
            baseUrl: gateway.baseUrl,
            keyConfigured: gateway.keyConfigured,
          },
          settings,
        })
      }
      const upstream = await callMagpie({
        baseUrl: gateway.baseUrl,
        key: gateway.key,
        refresh,
      })
      const gatewayMeta = {
        source: gateway.source,
        route: gateway.route,
        baseUrl: gateway.baseUrl,
        keyConfigured: gateway.keyConfigured,
      }
      if (!upstream.ok) {
        const message = isRecord(upstream.body)
          ? String(upstream.body.error || upstream.body.message || `HTTP ${upstream.status}`)
          : `HTTP ${upstream.status}`
        const status = upstream.status === 403 || upstream.status === 401 ? 'forbidden' : 'error'
        return Response.json({
          status,
          cards: cache.cards,
          error: message,
          gateway: gatewayMeta,
          settings,
        }, { status: upstream.status === 401 || upstream.status === 403 ? upstream.status : 502 })
      }
      const cards = projectCards(upstream.body)
      cache = { at: Date.now(), cards, gateway: gatewayMeta }
      return Response.json({
        status: 'ok',
        cards,
        source: refresh ? 'refresh' : 'live',
        gateway: gatewayMeta,
        settings,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (/fetch failed|ECONNREFUSED|ENOTFOUND|AbortError/i.test(message)) {
        return Response.json({ status: 'unconfigured', cards: cache.cards, error: message, gateway: cache.gateway, settings })
      }
      return Response.json({ status: 'error', cards: cache.cards, error: message, gateway: cache.gateway, settings }, { status: 502 })
    }
  }

  const handleSettings = async (request) => {
    if (request.method === 'GET') {
      return Response.json({ status: 'ok', settings })
    }
    const body = await readRequestJson(request)
    const next = normalizeSettings({
      ...settings,
      ...(isRecord(body) ? body : {}),
    })
    try {
      saveSettingsFile(next)
      settings = next
      return Response.json({ status: 'ok', settings })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return Response.json({ status: 'error', error: message, settings }, { status: 500 })
    }
  }

  const handleOfficial = async (request) => {
    const refresh = request.method === 'POST'
    let provider = ''
    try {
      const url = new URL(request.url, 'http://dsh.local')
      provider = String(url.searchParams.get('provider') || '').trim()
    } catch {
      provider = ''
    }
    if (!provider) {
      const body = await readRequestJson(request)
      if (isRecord(body) && typeof body.provider === 'string') provider = body.provider.trim()
    }
    const knownOfficial = provider === 'deepseek-account'
      || provider === 'deepseek-official'
      || Object.prototype.hasOwnProperty.call(CATALOG_OFFICIAL, provider)
    if (!knownOfficial) {
      return Response.json({
        status: 'error',
        error: 'unsupported official provider id',
        settings,
      }, { status: 400 })
    }

    if (!refresh) {
      const hit = officialCache.get(provider)
      if (hit && Date.now() - hit.at < TTL_MS) {
        return Response.json({ ...hit.view, source: hit.view.source || 'cache', cached: true, settings })
      }
    }

    let view
    if (provider === 'deepseek-account') view = await fetchDeepseekAccountBalance(ctx)
    else if (provider === 'deepseek-official') view = await fetchDeepseekOfficialBalance(ctx)
    else view = await fetchCatalogOfficial(ctx, provider)

    if (view.status === 'ok') {
      officialCache.set(provider, { at: Date.now(), view })
    }
    const http = view.status === 'auth' ? 401
      : view.status === 'missing-key'
        || view.status === 'signed-out'
        || view.status === 'unavailable'
        || view.status === 'unsupported-api'
        || view.status === 'no-plan' ? 200
        : view.status === 'error' || view.status === 'failed' ? 502
          : 200
    return Response.json({ ...view, settings }, { status: http === 401 ? 401 : http === 502 ? 502 : 200 })
  }

  ctx.effect(() => {
    const dispose = ctx.connection.fetch.register({
      path: '/api/dsh-pure-quota-dock/cards',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: handleCards,
    })
    return () => { void Promise.resolve(dispose()).catch(() => {}) }
  }, 'dsh-pure-quota-dock:cards')

  ctx.effect(() => {
    const dispose = ctx.connection.fetch.register({
      path: '/api/dsh-pure-quota-dock/settings',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: handleSettings,
    })
    return () => { void Promise.resolve(dispose()).catch(() => {}) }
  }, 'dsh-pure-quota-dock:settings')

  ctx.effect(() => {
    const dispose = ctx.connection.fetch.register({
      path: '/api/dsh-pure-quota-dock/official',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: handleOfficial,
    })
    return () => { void Promise.resolve(dispose()).catch(() => {}) }
  }, 'dsh-pure-quota-dock:official')
}
