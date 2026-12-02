import { describe, expect, it, vi } from 'vitest';
import { createIceServersHandler, isAllowedOrigin } from '../../base44/functions/ice-servers/entry';

describe('ice-servers security & ephemeral TURN lifecycle', () => {
  it('restricts origins to exact deployed domain, localhost, or same-origin fetch', () => {
    expect(isAllowedOrigin(new Request('https://x/fn', { headers: { origin: 'https://last-signal-drive.base44.app' } }))).toBe(true);
    expect(isAllowedOrigin(new Request('https://x/fn', { headers: { origin: 'https://localhost:5173' } }))).toBe(true);
    expect(isAllowedOrigin(new Request('https://x/fn', { headers: { 'sec-fetch-site': 'same-origin' } }))).toBe(true);

    // Rejects arbitrary base44 subdomains, third-party origins, and unauthenticated empty-origin scripts
    expect(isAllowedOrigin(new Request('https://x/fn', { headers: { origin: 'https://other-app.base44.app' } }))).toBe(false);
    expect(isAllowedOrigin(new Request('https://x/fn', { headers: { origin: 'https://evil.example.com' } }))).toBe(false);
    expect(isAllowedOrigin(new Request('https://x/fn'))).toBe(false);
  });

  it('issues 1-hour ephemeral credentials via 2-step Metered API when METERED_SECRET_KEY is set', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ apiKey: 'eph_key_123' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ urls: 'turn:global.relay.metered.ca:80', username: '1790000000:abc', credential: 'xyz' }]), { status: 200 }));

    const handler = createIceServersHandler({
      getEnv: (k) => ({ METERED_SECRET_KEY: 'sec_secret', METERED_APP_DOMAIN: 'app.metered.live' }[k]),
      fetchImpl: fetchMock as unknown as typeof fetch,
      now: () => 1000
    });

    const res = await handler(new Request('https://last-signal-drive.base44.app/api/functions/ice-servers', {
      headers: { origin: 'https://last-signal-drive.base44.app' }
    }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ephemeral).toBe(true);
    expect(body.iceServers).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toContain('/api/v1/turn/credential?secretKey=sec_secret');
    expect(fetchMock.mock.calls[1][0]).toContain('/api/v1/turn/credentials?apiKey=eph_key_123');

    // Subsequent call within 15m uses cache without hitting Metered upstream
    const res2 = await handler(new Request('https://last-signal-drive.base44.app/api/functions/ice-servers', {
      headers: { origin: 'https://last-signal-drive.base44.app' }
    }));
    const body2 = await res2.json();
    expect(body2.cached).toBe(true);
    expect(body2.ephemeral).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fails closed without falling back to static API key when ephemeral creation fails', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }));
    const handler = createIceServersHandler({
      getEnv: (k) => ({ METERED_SECRET_KEY: 'bad_sec', METERED_API_KEY: 'static_api', METERED_APP_DOMAIN: 'app.metered.live' }[k]),
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    const res = await handler(new Request('https://last-signal-drive.base44.app/api/functions/ice-servers', {
      headers: { origin: 'https://last-signal-drive.base44.app' }
    }));
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(text).not.toContain('bad_sec');
    expect(text).not.toContain('static_api');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('enforces per-IP rate limiting', async () => {
    const handler = createIceServersHandler({
      getEnv: () => undefined,
      now: () => 5000
    });
    for (let i = 0; i < 10; i++) {
      const r = await handler(new Request('https://last-signal-drive.base44.app/api/functions/ice-servers', {
        headers: { origin: 'https://last-signal-drive.base44.app', 'x-forwarded-for': '1.2.3.4' }
      }));
      expect(r.status).toBe(200);
    }
    const blocked = await handler(new Request('https://last-signal-drive.base44.app/api/functions/ice-servers', {
      headers: { origin: 'https://last-signal-drive.base44.app', 'x-forwarded-for': '1.2.3.4' }
    }));
    expect(blocked.status).toBe(429);
  });
});
