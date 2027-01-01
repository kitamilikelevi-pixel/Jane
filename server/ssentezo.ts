import crypto from 'node:crypto';
import net from 'node:net';
import { ProxyAgent, fetch as undiciFetch } from 'undici';
import type { PaymentNetwork, PaymentStatus } from '../shared/types.ts';

/**
 * Official Ssentezo Wallet API Integration (Uganda MTN & Airtel Mobile Money)
 * Base URL: https://wallet.ssentezo.com/api (no /v1 prefix)
 * Auth: HTTP Basic base64(SSENTEZO_API_USER:SSENTEZO_API_KEY)
 *
 * Security rule: Never hardcode API credentials or fabricate payment approvals.
 * All verification goes directly through POST /api/get_status/{externalReference}.
 */

export interface SsentezoConfig {
  baseUrl: string;
  environment: 'sandbox' | 'live';
  apiUser: string;
  apiKey: string;
  webhookSecret: string;
  configured: boolean;
  webhookConfigured: boolean;
  proxyConfigured: boolean;
}

let cachedProxyUrl: string | null = null;
let cachedProxyAgent: ProxyAgent | null = null;

function resolveValidProxyUrl(): string | null {
  const raw = (process.env.SSENTEZO_PROXY_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

function getSsentezoProxyAgent(): ProxyAgent | null {
  const proxyUrl = resolveValidProxyUrl();
  if (!proxyUrl) {
    cachedProxyUrl = null;
    cachedProxyAgent = null;
    return null;
  }
  if (cachedProxyUrl !== proxyUrl || !cachedProxyAgent) {
    cachedProxyUrl = proxyUrl;
    cachedProxyAgent = new ProxyAgent(proxyUrl);
  }
  return cachedProxyAgent;
}

async function ssentezoFetch(
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) {
  const dispatcher = getSsentezoProxyAgent();
  if (dispatcher) {
    return undiciFetch(url, {
      ...init,
      dispatcher,
    });
  }
  return fetch(url, init);
}

export function getSsentezoConfig(): SsentezoConfig {
  const baseUrl = (process.env.SSENTEZO_BASE_URL || 'https://wallet.ssentezo.com/api')
    .trim()
    .replace(/\/+$/, '');
  const environment: 'sandbox' | 'live' = baseUrl.toLowerCase().includes('devwallet')
    ? 'sandbox'
    : 'live';
  const apiUser = (process.env.SSENTEZO_API_USER || '').trim();
  const apiKey = (process.env.SSENTEZO_API_KEY || '').trim();
  const webhookSecret = (process.env.SSENTEZO_WEBHOOK_SECRET || '').trim();
  const proxyConfigured = Boolean(resolveValidProxyUrl());
  return {
    baseUrl,
    environment,
    apiUser,
    apiKey,
    webhookSecret,
    configured: Boolean(apiUser && apiKey),
    webhookConfigured: Boolean(webhookSecret),
    proxyConfigured,
  };
}

function buildAuthHeader(cfg: SsentezoConfig): string {
  const token = Buffer.from(`${cfg.apiUser}:${cfg.apiKey}`, 'utf8').toString('base64');
  return `Basic ${token}`;
}

function formatSsentezoApiError(
  json: Record<string, unknown>,
  fallback: string,
): string {
  const code = typeof json.errorCode === 'string' ? json.errorCode.trim() : '';
  const detail = typeof json.error === 'string' ? json.error.trim() : '';
  const msg = typeof json.message === 'string' ? json.message.trim() : '';

  if (code === 'INVALID_IP_ADDRESS') {
    return 'Ssentezo rejected this server IP address (INVALID_IP_ADDRESS). Published cloud apps use dynamic outbound IPs that change automatically. Use Admin -> Payments -> Check Server IP to inspect the current IP, and whitelist it in Ssentezo or route Ssentezo API calls through a static-IP server/proxy.';
  }

  if (msg && detail && detail.toLowerCase() !== msg.toLowerCase()) {
    return code ? `${msg}: ${detail} (${code})` : `${msg}: ${detail}`;
  }
  if (detail) {
    return code ? `${detail} (${code})` : detail;
  }
  if (msg) {
    return code ? `${msg} (${code})` : msg;
  }
  return fallback;
}

/**
 * Normalizes Ugandan MSISDN phone numbers into 256XXXXXXXXX format.
 * Accepts 07..., 2567..., +2567... where the 9-digit local number begins with 2, 3, or 7.
 */
export function normalizeUgMsisdn(rawInput: string): string | null {
  const cleaned = String(rawInput || '').replace(/[\s\-()]/g, '');
  let normalized = cleaned;
  if (normalized.startsWith('+256')) {
    normalized = normalized.slice(1);
  } else if (normalized.startsWith('0')) {
    normalized = `256${normalized.slice(1)}`;
  }
  if (!/^256[237]\d{8}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

/**
 * Detects Ugandan Mobile Money network from normalized 256XXXXXXXXX number.
 */
export function detectUgandaNetwork(msisdn: string): PaymentNetwork {
  const norm = normalizeUgMsisdn(msisdn);
  if (!norm) return 'UNKNOWN';
  const prefix = norm.slice(3, 5);
  if (['77', '78', '76', '39', '31'].includes(prefix)) return 'MTN';
  if (['70', '75', '74', '20'].includes(prefix)) return 'AIRTEL';
  return 'UNKNOWN';
}

export interface SsentezoDepositParams {
  externalReference: string;
  msisdn: string;
  amount: number;
  reason: string;
}

export interface SsentezoDepositResult {
  ok: boolean;
  httpStatus: number;
  configured: boolean;
  status: PaymentStatus;
  ssentezoWalletReference: string | null;
  message: string;
  raw?: Record<string, unknown>;
}

export async function initiateSsentezoDeposit(
  params: SsentezoDepositParams,
): Promise<SsentezoDepositResult> {
  const cfg = getSsentezoConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      configured: false,
      status: 'FAILED',
      ssentezoWalletReference: null,
      message:
        'Live Ssentezo payment credentials are not configured on this server yet. Add SSENTEZO_API_USER and SSENTEZO_API_KEY in server environment variables to process real MTN and Airtel Mobile Money payments.',
    };
  }

  const msisdn = normalizeUgMsisdn(params.msisdn);
  if (!msisdn) {
    return {
      ok: false,
      httpStatus: 400,
      configured: true,
      status: 'FAILED',
      ssentezoWalletReference: null,
      message: 'Please enter a valid Ugandan MTN or Airtel phone number (e.g. 0772123456 or 256701123456).',
    };
  }

  const amount = Math.round(Number(params.amount));
  if (!Number.isFinite(amount) || amount < 500) {
    return {
      ok: false,
      httpStatus: 400,
      configured: true,
      status: 'FAILED',
      ssentezoWalletReference: null,
      message: 'Ssentezo Mobile Money collections require a minimum amount of UGX 500.',
    };
  }

  const endpoint = `${cfg.baseUrl}/deposit`;
  try {
    const response = await ssentezoFetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: buildAuthHeader(cfg),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        externalReference: params.externalReference,
        msisdn,
        amount,
        currency: 'UGX',
        reason: params.reason.slice(0, 120),
      }),
      signal: AbortSignal.timeout(25000),
    });

    const rawText = await response.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      json = { rawText: rawText.slice(0, 500) };
    }

    if (!response.ok) {
      const apiMsg = formatSsentezoApiError(
        json,
        `Ssentezo rejected the deposit request (HTTP ${response.status}).`,
      );
      return {
        ok: false,
        httpStatus: response.status >= 400 && response.status < 600 ? response.status : 502,
        configured: true,
        status: 'FAILED',
        ssentezoWalletReference: null,
        message: apiMsg,
        raw: json,
      };
    }

    const data = (json.data && typeof json.data === 'object' ? json.data : json) as Record<string, unknown>;
    const walletRef =
      typeof data.ssentezoWalletReference === 'string'
        ? data.ssentezoWalletReference
        : typeof data.reference === 'string'
          ? data.reference
          : null;
    const rawTxStatus = String(data.transactionStatus || data.status || 'PENDING').toUpperCase();
    const mappedStatus: PaymentStatus =
      rawTxStatus === 'SUCCEEDED'
        ? 'SUCCEEDED'
        : rawTxStatus === 'FAILED'
          ? 'FAILED'
          : 'PENDING';

    return {
      ok: true,
      httpStatus: 200,
      configured: true,
      status: mappedStatus,
      ssentezoWalletReference: walletRef,
      message:
        typeof json.message === 'string'
          ? json.message
          : 'Mobile Money payment prompt sent. Please approve the prompt on your phone and enter your PIN.',
      raw: json,
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 502,
      configured: true,
      status: 'PENDING',
      ssentezoWalletReference: null,
      message:
        err instanceof Error
          ? `Could not reach Ssentezo API: ${err.message}`
          : 'Could not reach Ssentezo API.',
    };
  }
}

export interface SsentezoStatusResult {
  ok: boolean;
  httpStatus: number;
  configured: boolean;
  transactionStatus: PaymentStatus | 'UNKNOWN';
  ssentezoWalletReference: string | null;
  externalId: string | null;
  financialTransactionId: string | null;
  amount: number | null;
  currency: string | null;
  msisdn: string | null;
  transactionTime: string | null;
  message: string;
  raw?: Record<string, unknown>;
}

export async function checkSsentezoStatus(
  externalReference: string,
): Promise<SsentezoStatusResult> {
  const cfg = getSsentezoConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      configured: false,
      transactionStatus: 'UNKNOWN',
      ssentezoWalletReference: null,
      externalId: null,
      financialTransactionId: null,
      amount: null,
      currency: null,
      msisdn: null,
      transactionTime: null,
      message: 'Ssentezo API credentials are not configured on this server.',
    };
  }

  const safeRef = encodeURIComponent(externalReference.trim());
  const endpoint = `${cfg.baseUrl}/get_status/${safeRef}`;
  try {
    const response = await ssentezoFetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: buildAuthHeader(cfg),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(20000),
    });

    const rawText = await response.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      json = { rawText: rawText.slice(0, 500) };
    }

    if (!response.ok) {
      return {
        ok: false,
        httpStatus: response.status >= 400 && response.status < 600 ? response.status : 502,
        configured: true,
        transactionStatus: 'UNKNOWN',
        ssentezoWalletReference: null,
        externalId: null,
        financialTransactionId: null,
        amount: null,
        currency: null,
        msisdn: null,
        transactionTime: null,
        message: formatSsentezoApiError(
          json,
          `Unable to verify transaction status (HTTP ${response.status}).`,
        ),
        raw: json,
      };
    }

    const data = (json.data && typeof json.data === 'object' ? json.data : {}) as Record<string, unknown>;
    const rawState = String(data.transactionStatus || '').toUpperCase();
    const transactionStatus: PaymentStatus | 'UNKNOWN' =
      rawState === 'SUCCEEDED'
        ? 'SUCCEEDED'
        : rawState === 'FAILED'
          ? 'FAILED'
          : rawState === 'PENDING'
            ? 'PENDING'
            : 'UNKNOWN';

    return {
      ok: true,
      httpStatus: 200,
      configured: true,
      transactionStatus,
      ssentezoWalletReference:
        typeof data.ssentezoWalletReference === 'string' ? data.ssentezoWalletReference : null,
      externalId: typeof data.externalId === 'string' ? data.externalId : null,
      financialTransactionId:
        typeof data.financialTransactionId === 'string' ? data.financialTransactionId : null,
      amount: typeof data.amount === 'number' ? data.amount : Number(data.amount) || null,
      currency: typeof data.currency === 'string' ? data.currency : null,
      msisdn: typeof data.msisdn === 'string' ? data.msisdn : null,
      transactionTime: typeof data.transactionTime === 'string' ? data.transactionTime : null,
      message:
        transactionStatus === 'SUCCEEDED'
          ? 'Payment verified as SUCCEEDED by Ssentezo.'
          : transactionStatus === 'FAILED'
            ? 'Payment reported as FAILED by Ssentezo.'
            : 'Payment is still PENDING approval on the customer mobile handset.',
      raw: json,
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 502,
      configured: true,
      transactionStatus: 'UNKNOWN',
      ssentezoWalletReference: null,
      externalId: null,
      financialTransactionId: null,
      amount: null,
      currency: null,
      msisdn: null,
      transactionTime: null,
      message:
        err instanceof Error
          ? `Failed to verify status with Ssentezo: ${err.message}`
          : 'Failed to verify status with Ssentezo.',
    };
  }
}

export async function verifySsentezoMsisdn(rawMsisdn: string): Promise<{
  ok: boolean;
  httpStatus: number;
  msisdn: string | null;
  network: PaymentNetwork;
  accountName: string | null;
  message: string;
}> {
  const msisdn = normalizeUgMsisdn(rawMsisdn);
  if (!msisdn) {
    return {
      ok: false,
      httpStatus: 400,
      msisdn: null,
      network: 'UNKNOWN',
      accountName: null,
      message: 'Enter a valid Ugandan phone number (e.g. 0772123456 or 0701123456).',
    };
  }
  const network = detectUgandaNetwork(msisdn);
  const cfg = getSsentezoConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      msisdn,
      network,
      accountName: null,
      message:
        'Live Mobile Money name lookup requires SSENTEZO_API_USER and SSENTEZO_API_KEY on the server.',
    };
  }

  try {
    const response = await ssentezoFetch(`${cfg.baseUrl}/msisdn-verification`, {
      method: 'POST',
      headers: {
        Authorization: buildAuthHeader(cfg),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ msisdn }),
      signal: AbortSignal.timeout(15000),
    });
    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      return {
        ok: false,
        httpStatus: response.status,
        msisdn,
        network,
        accountName: null,
        message: formatSsentezoApiError(
          json,
          `MSISDN verification failed (HTTP ${response.status}).`,
        ),
      };
    }
    const data = (json.data && typeof json.data === 'object' ? json.data : json) as Record<string, unknown>;
    const name =
      (typeof data.name === 'string' && data.name) ||
      (typeof data.accountName === 'string' && data.accountName) ||
      (typeof data.fullName === 'string' && data.fullName) ||
      null;
    return {
      ok: true,
      httpStatus: 200,
      msisdn,
      network,
      accountName: name,
      message: name ? 'Registered Mobile Money name retrieved.' : 'Phone number checked.',
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 502,
      msisdn,
      network,
      accountName: null,
      message: err instanceof Error ? err.message : 'Unable to reach Ssentezo verification API.',
    };
  }
}

export async function getSsentezoBalance(): Promise<{
  ok: boolean;
  httpStatus: number;
  configured: boolean;
  balanceUgx: number | null;
  raw?: Record<string, unknown>;
  message: string;
}> {
  const cfg = getSsentezoConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      configured: false,
      balanceUgx: null,
      message: 'Ssentezo API credentials are not configured.',
    };
  }
  try {
    const response = await ssentezoFetch(`${cfg.baseUrl}/acc_balance`, {
      method: 'POST',
      headers: {
        Authorization: buildAuthHeader(cfg),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(15000),
    });
    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      return {
        ok: false,
        httpStatus: response.status,
        configured: true,
        balanceUgx: null,
        message: formatSsentezoApiError(
          json,
          `Unable to retrieve Ssentezo balance (HTTP ${response.status}).`,
        ),
        raw: json,
      };
    }
    const data = (json.data && typeof json.data === 'object' ? json.data : json) as Record<string, unknown>;
    const rawBal = data.balance ?? data.availableBalance ?? data.amount ?? null;
    const numeric = rawBal !== null ? Number(rawBal) : NaN;
    return {
      ok: true,
      httpStatus: 200,
      configured: true,
      balanceUgx: Number.isFinite(numeric) ? numeric : null,
      raw: json,
      message: 'Balance retrieved from Ssentezo.',
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 502,
      configured: true,
      balanceUgx: null,
      message: err instanceof Error ? err.message : 'Unable to reach Ssentezo API.',
    };
  }
}

/**
 * Verifies Ssentezo webhook HMAC-SHA256 signature per official documentation:
 * Header: Ssentezo-Signature = v1=<lowercase hex HMAC-SHA256 of `${timestamp}.${event_id}.${rawBody}`>
 */
export function verifySsentezoWebhookSignature(params: {
  rawBody: Buffer;
  eventId: string;
  timestamp: string;
  signature: string;
}): { valid: boolean; reason?: string } {
  const cfg = getSsentezoConfig();
  if (!cfg.webhookSecret) {
    return { valid: false, reason: 'SSENTEZO_WEBHOOK_SECRET is not configured on the server.' };
  }
  const { rawBody, eventId, timestamp, signature } = params;
  if (!eventId || !timestamp || !signature) {
    return { valid: false, reason: 'Missing required Ssentezo signature headers.' };
  }

  // Reject stale timestamps (> 5 minutes skew) to prevent replay attacks
  const tsNum = Number(timestamp);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > 300) {
    return { valid: false, reason: 'Webhook timestamp outside 5-minute tolerance window.' };
  }

  const normalizedSig = signature.trim();
  if (!normalizedSig.startsWith('v1=')) {
    return { valid: false, reason: 'Unsupported Ssentezo signature version.' };
  }
  const providedHex = normalizedSig.slice(3).toLowerCase();
  const payloadToSign = `${timestamp}.${eventId}.${rawBody.toString('utf8')}`;
  const expectedHex = crypto
    .createHmac('sha256', cfg.webhookSecret)
    .update(payloadToSign, 'utf8')
    .digest('hex')
    .toLowerCase();

  const bufProvided = Buffer.from(providedHex, 'hex');
  const bufExpected = Buffer.from(expectedHex, 'hex');
  if (bufProvided.length !== bufExpected.length || bufExpected.length === 0) {
    return { valid: false, reason: 'Signature length mismatch.' };
  }
  if (!crypto.timingSafeEqual(bufProvided, bufExpected)) {
    return { valid: false, reason: 'Signature verification failed.' };
  }
  return { valid: true };
}

export interface SsentezoWithdrawParams {
  externalReference: string;
  msisdn: string;
  amount: number;
  reason?: string;
  name?: string;
}

export interface SsentezoWithdrawResult {
  ok: boolean;
  httpStatus: number;
  configured: boolean;
  status: PaymentStatus;
  ssentezoWalletReference: string | null;
  message: string;
  raw?: Record<string, unknown>;
}

/**
 * Initiates a Mobile Money disbursement/payout via official Ssentezo POST /api/withdraw.
 */
export async function initiateSsentezoWithdraw(
  params: SsentezoWithdrawParams,
): Promise<SsentezoWithdrawResult> {
  const cfg = getSsentezoConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      configured: false,
      status: 'FAILED',
      ssentezoWalletReference: null,
      message:
        'Live Ssentezo credentials are not configured on this server. Add SSENTEZO_API_USER and SSENTEZO_API_KEY to send payouts.',
    };
  }

  const msisdn = normalizeUgMsisdn(params.msisdn);
  if (!msisdn) {
    return {
      ok: false,
      httpStatus: 400,
      configured: true,
      status: 'FAILED',
      ssentezoWalletReference: null,
      message: 'Enter a valid Ugandan MTN or Airtel recipient phone number.',
    };
  }

  const amount = Math.round(Number(params.amount));
  if (!Number.isFinite(amount) || amount < 500) {
    return {
      ok: false,
      httpStatus: 400,
      configured: true,
      status: 'FAILED',
      ssentezoWalletReference: null,
      message: 'Minimum Ssentezo payout amount is UGX 500.',
    };
  }

  try {
    const response = await ssentezoFetch(`${cfg.baseUrl}/withdraw`, {
      method: 'POST',
      headers: {
        Authorization: buildAuthHeader(cfg),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        externalReference: params.externalReference,
        msisdn,
        amount,
        currency: 'UGX',
        reason: (params.reason || 'Kisakye seller payout').slice(0, 150),
        name: params.name ? params.name.slice(0, 100) : undefined,
      }),
      signal: AbortSignal.timeout(25000),
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      return {
        ok: false,
        httpStatus: response.status >= 400 && response.status < 600 ? response.status : 502,
        configured: true,
        status: 'FAILED',
        ssentezoWalletReference: null,
        message: formatSsentezoApiError(
          json,
          `Ssentezo rejected payout request (HTTP ${response.status}).`,
        ),
        raw: json,
      };
    }

    const data = (json.data && typeof json.data === 'object' ? json.data : json) as Record<string, unknown>;
    const rawTxStatus = String(data.transactionStatus || data.status || 'PENDING').toUpperCase();
    const status: PaymentStatus =
      rawTxStatus === 'SUCCEEDED'
        ? 'SUCCEEDED'
        : rawTxStatus === 'FAILED'
          ? 'FAILED'
          : 'PENDING';
    const walletRef =
      typeof data.ssentezoWalletReference === 'string'
        ? data.ssentezoWalletReference
        : typeof data.reference === 'string'
          ? data.reference
          : null;

    return {
      ok: true,
      httpStatus: 200,
      configured: true,
      status,
      ssentezoWalletReference: walletRef,
      message:
        (typeof json.message === 'string' && json.message) ||
        'Mobile Money payout submitted to Ssentezo.',
      raw: json,
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 502,
      configured: true,
      status: 'PENDING',
      ssentezoWalletReference: null,
      message: err instanceof Error ? err.message : 'Unable to reach Ssentezo withdraw API.',
    };
  }
}

export interface SsentezoHistoryParams {
  date?: string;
  startDate?: string;
  endDate?: string;
  transactionStatus?: 'SUCCEEDED' | 'FAILED' | 'PENDING';
  transactionType?: 'COLLECTION' | 'DISBURSEMENT';
  primaryOnly?: boolean;
  search?: string;
  page?: number;
  perPage?: number;
}

/**
 * Fetches live transaction records from official Ssentezo POST /api/transaction-history.
 */
export async function fetchSsentezoTransactionHistory(
  params: SsentezoHistoryParams,
): Promise<{
  ok: boolean;
  httpStatus: number;
  configured: boolean;
  records: Record<string, unknown>[];
  message: string;
}> {
  const cfg = getSsentezoConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      configured: false,
      records: [],
      message: 'Ssentezo API credentials are not configured on this server.',
    };
  }

  const body: Record<string, unknown> = {
    primaryOnly: params.primaryOnly !== false,
    page: Math.max(1, Number(params.page || 1)),
    perPage: Math.min(100, Math.max(1, Number(params.perPage || 25))),
  };

  if (params.startDate && params.endDate) {
    body.startDate = params.startDate;
    body.endDate = params.endDate;
  } else if (params.date) {
    body.date = params.date;
  } else {
    body.date = new Date().toISOString().slice(0, 10);
  }
  if (params.transactionStatus) body.transactionStatus = params.transactionStatus;
  if (params.transactionType) body.transactionType = params.transactionType;
  if (params.search && params.search.trim()) body.search = params.search.trim().slice(0, 120);

  try {
    const response = await ssentezoFetch(`${cfg.baseUrl}/transaction-history`, {
      method: 'POST',
      headers: {
        Authorization: buildAuthHeader(cfg),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      return {
        ok: false,
        httpStatus: response.status >= 400 && response.status < 600 ? response.status : 502,
        configured: true,
        records: [],
        message: formatSsentezoApiError(
          json,
          `Unable to fetch Ssentezo history (HTTP ${response.status}).`,
        ),
      };
    }

    const dataNode = json.data;
    let records: Record<string, unknown>[] = [];
    if (Array.isArray(dataNode)) {
      records = dataNode as Record<string, unknown>[];
    } else if (dataNode && typeof dataNode === 'object') {
      const inner = dataNode as Record<string, unknown>;
      if (Array.isArray(inner.transactions)) {
        records = inner.transactions as Record<string, unknown>[];
      } else if (Array.isArray(inner.data)) {
        records = inner.data as Record<string, unknown>[];
      } else if (Array.isArray(inner.items)) {
        records = inner.items as Record<string, unknown>[];
      }
    }

    return {
      ok: true,
      httpStatus: 200,
      configured: true,
      records,
      message: `Loaded ${records.length} transaction record(s) from Ssentezo.`,
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 502,
      configured: true,
      records: [],
      message: err instanceof Error ? err.message : 'Unable to reach Ssentezo history API.',
    };
  }
}

/**
 * Queries fixed HTTPS IP-echo services to report this server's current outbound IP
 * for Ssentezo IP whitelist diagnostics. Uses hardcoded URLs and validates IP format.
 */
export async function getServerOutboundIp(): Promise<{
  ok: boolean;
  ipv4: string | null;
  ipv6: string | null;
  ip: string | null;
  proxyConfigured: boolean;
  message: string;
}> {
  const proxyConfigured = Boolean(resolveValidProxyUrl());
  const fetchIp = async (url: string): Promise<string | null> => {
    try {
      const response = await ssentezoFetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return null;
      const json = (await response.json().catch(() => ({}))) as { ip?: unknown };
      const candidate = typeof json.ip === 'string' ? json.ip.trim() : '';
      return net.isIP(candidate) > 0 ? candidate : null;
    } catch {
      return null;
    }
  };

  const [ipv4, ipv6OrAuto] = await Promise.all([
    fetchIp('https://api.ipify.org?format=json'),
    fetchIp('https://api64.ipify.org?format=json'),
  ]);

  const ipv6 = ipv6OrAuto && net.isIP(ipv6OrAuto) === 6 ? ipv6OrAuto : null;
  const primaryIp = ipv4 || ipv6;

  if (!primaryIp) {
    return {
      ok: false,
      ipv4: null,
      ipv6: null,
      ip: null,
      proxyConfigured,
      message: proxyConfigured
        ? 'Could not reach IP lookup through SSENTEZO_PROXY_URL. Please verify your proxy URL.'
        : 'Could not detect the server outbound IP address right now.',
    };
  }

  return {
    ok: true,
    ipv4,
    ipv6,
    ip: primaryIp,
    proxyConfigured,
    message: proxyConfigured
      ? 'Detected static proxy outbound IP. Whitelist this IP in your Ssentezo Wallet dashboard.'
      : 'Detected current outbound IP. Published cloud apps can rotate outbound IPs; add SSENTEZO_PROXY_URL (static IP proxy) for a permanent Ssentezo whitelist IP.',
  };
}


