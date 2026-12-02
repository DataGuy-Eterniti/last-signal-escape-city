/**
 * Base44 Backend Function: Short-Lived Ephemeral TURN Credentials
 *
 * Security & Quota Protections:
 * 1. Strict Origin allowlist: allows only `last-signal-drive.base44.app`
 *    (plus localhost/127.0.0.1 for local dev) or browser same-origin requests.
 * 2. Per-IP rate limit (10 req/min) + global hourly/daily upstream circuit breaker.
 *    Note: Request rate limiting caps credential issuance, NOT relay bandwidth;
 *    relay data usage (500 MB trial + $30 top-up) must be capped in Metered.
 * 3. Ephemeral 1-hour credentials via Metered's 2-step credential API when
 *    `METERED_SECRET_KEY` is configured (fails closed if creation fails).
 * 4. Secrets (`METERED_SECRET_KEY`, `METERED_API_KEY`, `METERED_APP_DOMAIN`)
 *    live only in Base44 backend secrets and are never exposed to the client.
 */

interface CacheEntry {
  iceServers: unknown[];
  expiresAt: number;
  ephemeral: boolean;
}

export interface HandlerDeps {
  getEnv?: (key: string) => string | undefined;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

const RATE_WINDOW_MS = 60_000;
const MAX_REQ_PER_IP = 10;
const CACHE_TTL_MS = 15 * 60_000; // 15m cache for 1h ephemeral credentials
const MAX_UPSTREAM_PER_HOUR = 40;
const MAX_UPSTREAM_PER_DAY = 200;
const DEPLOYED_HOST = 'last-signal-drive.base44.app';

function defaultGetEnv(key: string): string | undefined {
  const denoEnv = (globalThis as { Deno?: { env?: { get?: (k: string) => string | undefined } } }).Deno?.env;
  return denoEnv?.get?.(key);
}

export function isAllowedOrigin(req: Request, allowedHost = DEPLOYED_HOST): boolean {
  const origin = req.headers.get('origin') || req.headers.get('referer') || '';
  if (!origin) {
    return req.headers.get('sec-fetch-site') === 'same-origin';
  }
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === allowedHost.toLowerCase() || host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('cf-connecting-ip') || 'unknown';
}

export function createIceServersHandler(deps: HandlerDeps = {}) {
  const getEnv = deps.getEnv ?? defaultGetEnv;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const getNow = deps.now ?? (() => Date.now());

  const ipHits = new Map<string, { count: number; resetAt: number }>();
  let cached: CacheEntry | null = null;
  let hourWindow = { count: 0, resetAt: 0 };
  let dayWindow = { count: 0, resetAt: 0 };

  function isRateLimited(ip: string, now: number): boolean {
    if (ipHits.size > 500) {
      for (const [k, v] of ipHits) {
        if (v.resetAt <= now) ipHits.delete(k);
      }
    }
    const entry = ipHits.get(ip);
    if (!entry || entry.resetAt <= now) {
      ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
      return false;
    }
    entry.count += 1;
    return entry.count > MAX_REQ_PER_IP;
  }

  function allowUpstreamCall(now: number): boolean {
    if (now >= hourWindow.resetAt) hourWindow = { count: 0, resetAt: now + 3_600_000 };
    if (now >= dayWindow.resetAt) dayWindow = { count: 0, resetAt: now + 86_400_000 };
    if (hourWindow.count >= MAX_UPSTREAM_PER_HOUR || dayWindow.count >= MAX_UPSTREAM_PER_DAY) {
      return false;
    }
    hourWindow.count += 1;
    dayWindow.count += 1;
    return true;
  }

  return async function handleRequest(req: Request): Promise<Response> {
    if (req.method !== 'GET' && req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }
    const allowedHost = getEnv('ALLOWED_ORIGIN_HOST')?.trim() || DEPLOYED_HOST;
    if (!isAllowedOrigin(req, allowedHost)) {
      return Response.json({ error: 'Forbidden origin' }, { status: 403 });
    }

    const now = getNow();
    const ip = clientIp(req);
    if (isRateLimited(ip, now)) {
      return Response.json({ error: 'Rate limit exceeded. Try again shortly.' }, { status: 429 });
    }

    if (cached && cached.expiresAt > now) {
      return Response.json(
        { iceServers: cached.iceServers, cached: true, ephemeral: cached.ephemeral },
        { headers: { 'Cache-Control': 'private, max-age=300' } }
      );
    }

    const secretKey = getEnv('METERED_SECRET_KEY')?.trim();
    const apiKey = getEnv('METERED_API_KEY')?.trim();
    const domain = getEnv('METERED_APP_DOMAIN')?.trim();

    if (!domain || (!secretKey && !apiKey)) {
      return Response.json({ iceServers: [], configured: false }, { status: 200 });
    }

    if (!allowUpstreamCall(now)) {
      return Response.json({ iceServers: [], error: 'Quota circuit breaker active' }, { status: 429 });
    }

    try {
      let credentialApiKey = apiKey;
      let isEphemeral = false;

      // Strict 2-step ephemeral credential creation (1h TTL) when METERED_SECRET_KEY is configured
      if (secretKey) {
        const createRes = await fetchImpl(
          `https://${domain}/api/v1/turn/credential?secretKey=${encodeURIComponent(secretKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ expiryInSeconds: 3600, label: 'last-signal-session' })
          }
        );
        if (!createRes.ok) {
          return Response.json({ iceServers: [], error: 'Ephemeral credential issuance failed' }, { status: 502 });
        }
        const created = (await createRes.json()) as { apiKey?: string };
        if (!created?.apiKey) {
          return Response.json({ iceServers: [], error: 'Ephemeral credential missing key' }, { status: 502 });
        }
        credentialApiKey = created.apiKey;
        isEphemeral = true;
      }

      if (!credentialApiKey) {
        return Response.json({ iceServers: [], error: 'Credential issuance failed' }, { status: 502 });
      }

      const res = await fetchImpl(
        `https://${domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(credentialApiKey)}`,
        { method: 'GET' }
      );
      if (!res.ok) {
        return Response.json({ iceServers: [], error: 'TURN provider unavailable' }, { status: 502 });
      }
      const data = await res.json();
      const iceServers = Array.isArray(data) ? data : [];
      if (iceServers.length > 0) {
        cached = { iceServers, expiresAt: now + CACHE_TTL_MS, ephemeral: isEphemeral };
      }
      return Response.json(
        { iceServers, configured: true, ephemeral: isEphemeral },
        { headers: { 'Cache-Control': 'private, max-age=300' } }
      );
    } catch {
      return Response.json({ iceServers: [], error: 'TURN fetch failed' }, { status: 502 });
    }
  };
}

export default createIceServersHandler();
