/**
 * Base44 Backend Function: Short-Lived Ephemeral TURN Credentials
 *
 * Security & Quota Protections:
 * 1. Origin allowlist: rejects third-party cross-origin abuse.
 * 2. Per-IP rate limit (10 req/min) + global hourly/daily circuit breaker
 *    to protect Metered balance and free-tier quota from distributed abuse.
 * 3. Ephemeral 1-hour credentials via Metered's 2-step credential API when
 *    `METERED_SECRET_KEY` is configured, cached for 15 minutes per instance.
 * 4. Secrets (`METERED_SECRET_KEY`, `METERED_API_KEY`, `METERED_APP_DOMAIN`)
 *    live only in Base44 backend secrets and are never exposed to the client.
 */

interface CacheEntry {
  iceServers: RTCIceServer[];
  expiresAt: number;
}

const RATE_WINDOW_MS = 60_000;
const MAX_REQ_PER_IP = 10;
const CACHE_TTL_MS = 15 * 60_000; // 15m cache for 1h ephemeral credentials
const MAX_UPSTREAM_PER_HOUR = 40;
const MAX_UPSTREAM_PER_DAY = 200;

const ipHits = new Map<string, { count: number; resetAt: number }>();
let cached: CacheEntry | null = null;
let hourWindow = { count: 0, resetAt: 0 };
let dayWindow = { count: 0, resetAt: 0 };

function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('cf-connecting-ip') || 'unknown';
}

function isAllowedOrigin(req: Request): boolean {
  const origin = req.headers.get('origin') || req.headers.get('referer') || '';
  if (!origin) return true; // Same-origin fetch or server check
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.base44.app') ||
      host === 'base44.app'
    );
  } catch {
    return false;
  }
}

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

export default async function (req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }
  if (!isAllowedOrigin(req)) {
    return Response.json({ error: 'Forbidden origin' }, { status: 403 });
  }

  const now = Date.now();
  const ip = clientIp(req);
  if (isRateLimited(ip, now)) {
    return Response.json({ error: 'Rate limit exceeded. Try again shortly.' }, { status: 429 });
  }

  if (cached && cached.expiresAt > now) {
    return Response.json(
      { iceServers: cached.iceServers, cached: true },
      { headers: { 'Cache-Control': 'private, max-age=300' } }
    );
  }

  const secretKey = Deno.env.get('METERED_SECRET_KEY')?.trim();
  const apiKey = Deno.env.get('METERED_API_KEY')?.trim();
  const domain = Deno.env.get('METERED_APP_DOMAIN')?.trim();

  if (!domain || (!secretKey && !apiKey)) {
    return Response.json({ iceServers: [], configured: false }, { status: 200 });
  }

  if (!allowUpstreamCall(now)) {
    return Response.json({ iceServers: [], error: 'Quota circuit breaker active' }, { status: 429 });
  }

  try {
    let credentialApiKey = apiKey;

    // Prefer 2-step ephemeral credential creation (1h TTL) when METERED_SECRET_KEY is configured
    if (secretKey) {
      const createRes = await fetch(
        `https://${domain}/api/v1/turn/credential?secretKey=${encodeURIComponent(secretKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expiryInSeconds: 3600, label: 'last-signal-session' })
        }
      );
      if (createRes.ok) {
        const created = (await createRes.json()) as { apiKey?: string };
        if (created?.apiKey) credentialApiKey = created.apiKey;
      }
    }

    if (!credentialApiKey) {
      return Response.json({ iceServers: [], error: 'Credential issuance failed' }, { status: 502 });
    }

    const res = await fetch(
      `https://${domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(credentialApiKey)}`,
      { method: 'GET' }
    );
    if (!res.ok) {
      return Response.json({ iceServers: [], error: 'TURN provider unavailable' }, { status: 502 });
    }
    const data = await res.json();
    const iceServers = Array.isArray(data) ? data : [];
    if (iceServers.length > 0) {
      cached = { iceServers, expiresAt: now + CACHE_TTL_MS };
    }
    return Response.json(
      { iceServers, configured: true, ephemeral: Boolean(secretKey) },
      { headers: { 'Cache-Control': 'private, max-age=300' } }
    );
  } catch {
    return Response.json({ iceServers: [], error: 'TURN fetch failed' }, { status: 502 });
  }
}
