import { describe, it, expect, beforeEach } from 'vitest';
import { getControllerUrl } from '../utils/url';

declare const __LAN_IP__: string;

describe('Controller URL Utility', () => {
  beforeEach(() => {
    // Reset window.location mock
    Object.defineProperty(globalThis, 'window', {
      value: {
        location: {
          protocol: 'http:',
          hostname: 'localhost',
          port: '5173',
          origin: 'http://localhost:5173',
          search: ''
        }
      },
      writable: true
    });
  });

  it('substitutes the detected LAN IP (never a hard-coded one) when accessed on localhost', () => {
    const url = getControllerUrl('QLNS');
    expect(url).toBe(`http://${__LAN_IP__ || 'localhost'}:5173/controller?room=QLNS`);
    expect(url).not.toContain('10.211.24.122');
  });

  it('preserves production Base44 origin when running on *.base44.app', () => {
    Object.defineProperty(globalThis, 'window', {
      value: {
        location: {
          protocol: 'https:',
          hostname: 'last-signal.base44.app',
          port: '',
          origin: 'https://last-signal.base44.app',
          search: ''
        }
      },
      writable: true
    });

    const url = getControllerUrl('K7R9');
    expect(url).toBe('https://last-signal.base44.app/controller?room=K7R9');
  });

  it('respects explicit query parameter origin override', () => {
    Object.defineProperty(globalThis, 'window', {
      value: {
        location: {
          protocol: 'http:',
          hostname: 'localhost',
          port: '5173',
          origin: 'http://localhost:5173',
          search: '?origin=http://192.168.1.50:5173'
        }
      },
      writable: true
    });

    const url = getControllerUrl('AB12');
    expect(url).toBe('http://192.168.1.50:5173/controller?room=AB12');
  });

  it('ignores private LAN overrides in production QR codes', () => {
    Object.assign(window.location, {
      origin: 'https://last-signal.base44.app',
      hostname: 'last-signal.base44.app',
      protocol: 'https:',
      search: '?controllerOrigin=http://192.168.1.50:5173'
    });
    expect(getControllerUrl(' ab12 ', true)).toBe('https://last-signal.base44.app/controller?room=AB12');
  });
});
