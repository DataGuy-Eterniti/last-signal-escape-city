/**
 * Base44 Backend Function: Short-Lived Ephemeral TURN Credentials
 *
 * Fetches time-limited (1-hour) WebRTC ICE server credentials from Metered
 * using a privileged backend secret (`METERED_API_KEY`) so no long-lived
 * secrets or API keys are ever shipped in the frontend Vite bundle.
 *
 * Includes per-IP rate limiting and short-window response caching to protect
 * Metered free-tier relay quotas.
 */

interface CacheEntry {
  iceServers: RTCIceServer[];
  expiresAt: number;
}

const RATE_WINDOW_MS = 60_000;
const MAX_REQ_PER_IP = 10;
const CACHE_TTL_MS = 10 * 60_000; // Reuse ephemeral credentials for 10m (1h TTL on Metered)

const ipHits = new Map<string, { count: number; resetAt: number }>();
let cached: CacheEntry | null = null;

function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('cf-connecting-ip') || 'unknown';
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

export default async function (req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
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

  const apiKey = Deno.env.get('METERED_API_KEY')?.trim();
  const domain = Deno.env.get('METERED_APP_DOMAIN')?.trim();

  if (!apiKey || !domain) {
    return Response.json({ iceServers: [], configured: false }, { status: 200 });
  }

  try {
    const endpoint = `https://${domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(apiKey)}&expiryInSeconds=3600`;
    const res = await fetch(endpoint, { method: 'GET' });
    if (!res.ok) {
      return Response.json({ iceServers: [], error: 'TURN provider unavailable' }, { status: 502 });
    }
    const data = await res.json();
    const iceServers = Array.isArray(data) ? data : [];
    if (iceServers.length > 0) {
      cached = { iceServers, expiresAt: now + CACHE_TTL_MS };
    }
    return Response.json(
      { iceServers, configured: true },
      { headers: { 'Cache-Control': 'private, max-age=300' } }
    );
  } catch {
    return Response.json({ iceServers: [], error: 'TURN fetch failed' }, { status: 502 });
  }
}
