/** Notifiche Web Push (F-094): supporto del browser, iscrizione dal profilo, dispositivi. */
import '../../i18n/index.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotifichePush } from './NotifichePush.js';
import { base64urlInByte, descriviDispositivo, supportoPush } from './push-browser.js';

const fetchFinto = vi.fn<typeof fetch>();
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const CHIAVE = 'B' + 'A'.repeat(86); // 87 caratteri base64url = 65 byte
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';
const dispositivo = (endpoint: string, nome: string | null) => ({
  id:
    endpoint === ENDPOINT
      ? '1a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f'
      : '2a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  endpoint,
  dispositivo: nome,
  creataIl: '2026-12-01T10:00:00.000Z',
  ultimoInvioIl: null,
});

let iscrizione: { endpoint: string } | null;
const subscribe = vi.fn();
const unsubscribe = vi.fn();
function iscrizioneFinta() {
  return {
    endpoint: ENDPOINT,
    options: { applicationServerKey: base64urlInByte(CHIAVE).buffer },
    toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'P'.repeat(87), auth: 'A'.repeat(22) } }),
    unsubscribe: async () => {
      unsubscribe();
      iscrizione = null;
      return true;
    },
  };
}

beforeEach(() => {
  iscrizione = null;
  vi.stubGlobal('fetch', fetchFinto);
  vi.stubGlobal('PushManager', {});
  vi.stubGlobal('Notification', {
    permission: 'default',
    requestPermission: vi.fn(() => Promise.resolve('granted')),
  });
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      getRegistration: () =>
        Promise.resolve({
          pushManager: {
            getSubscription: () => Promise.resolve(iscrizione ? iscrizioneFinta() : null),
            subscribe: (o: unknown) => {
              subscribe(o);
              iscrizione = { endpoint: ENDPOINT };
              return Promise.resolve(iscrizioneFinta());
            },
          },
        }),
    },
  });
});
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  subscribe.mockReset();
  unsubscribe.mockReset();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

function monta() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NotifichePush />
    </QueryClientProvider>,
  );
}

describe('funzioni del browser', () => {
  it('converte la chiave VAPID base64url in byte', () => {
    expect(Array.from(base64urlInByte('AQID_-8'))).toEqual([1, 2, 3, 255, 239]);
    expect(base64urlInByte(CHIAVE)).toHaveLength(65);
  });

  it('descrive il dispositivo dal browser', () => {
    expect(
      descriviDispositivo(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
      ),
    ).toBe('Android · Chrome');
    expect(
      descriviDispositivo(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('iPhone · Safari');
    expect(
      descriviDispositivo(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
      ),
    ).toBe('Windows · Edge');
    expect(descriviDispositivo('sconosciuto')).toBe('');
  });

  it('su iPhone chiede di installare l’app, altrove guarda le API', () => {
    const nav = (userAgent: string, sw = true) =>
      ({
        userAgent,
        maxTouchPoints: 5,
        ...(sw ? { serviceWorker: {} } : {}),
      }) as unknown as Navigator;
    const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)';
    const no = () => ({ matches: false });
    const si = () => ({ matches: true });
    expect(supportoPush({ navigator: nav(ios), matchMedia: no })).toBe('installa_ios');
    expect(
      supportoPush({ navigator: nav(ios), matchMedia: si, PushManager: {}, Notification: {} }),
    ).toBe('si');
    expect(supportoPush({ navigator: nav('Android'), PushManager: {}, Notification: {} })).toBe(
      'si',
    );
    expect(supportoPush({ navigator: nav('Android', false), PushManager: {} })).toBe('no');
  });
});

describe('sezione del profilo', () => {
  it('senza chiave sul server lo dice e non offre l’attivazione', async () => {
    fetchFinto.mockResolvedValue(json({ chiavePubblica: null, dispositivi: [] }));
    monta();
    expect(await screen.findByText(/non sono attive su questo server/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Attiva su questo dispositivo' })).toBeNull();
  });

  it('senza service worker (sviluppo) dice che non è disponibile', async () => {
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration: () => Promise.resolve(undefined) },
    });
    fetchFinto.mockResolvedValue(json({ chiavePubblica: CHIAVE, dispositivi: [] }));
    monta();
    expect(await screen.findByText(/non può ricevere notifiche push qui/)).toBeTruthy();
  });

  it('attiva le push su questo dispositivo e poi le disattiva', async () => {
    fetchFinto
      .mockResolvedValueOnce(json({ chiavePubblica: CHIAVE, dispositivi: [] }))
      .mockResolvedValueOnce(
        json({ chiavePubblica: CHIAVE, dispositivi: [dispositivo(ENDPOINT, 'Linux · Chrome')] }),
      )
      .mockResolvedValueOnce(json({ chiavePubblica: CHIAVE, dispositivi: [] }));
    monta();
    fireEvent.click(await screen.findByRole('button', { name: 'Attiva su questo dispositivo' }));
    expect(await screen.findByText(/sono attive su questo dispositivo/)).toBeTruthy();
    expect(screen.getByText('Linux · Chrome (questo)')).toBeTruthy();
    expect(subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true }) as unknown,
    );
    const [url, init] = fetchFinto.mock.calls[1] ?? [];
    expect(url).toBe('/api/v1/me/push/iscrizioni');
    expect(JSON.parse(String(init?.body))).toMatchObject({
      endpoint: ENDPOINT,
      keys: { auth: 'A'.repeat(22) },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Disattiva su questo dispositivo' }));
    expect(
      await screen.findByRole('button', { name: 'Attiva su questo dispositivo' }),
    ).toBeTruthy();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(fetchFinto.mock.calls[2]?.[0]).toBe('/api/v1/me/push/disiscrizione');
    expect(screen.queryByText('Dispositivi con le notifiche attive')).toBeNull();
  });

  it('con le notifiche bloccate spiega come riattivarle e mostra gli altri dispositivi', async () => {
    vi.stubGlobal('Notification', { permission: 'denied', requestPermission: vi.fn() });
    const altro = 'https://updates.push.services.mozilla.com/wpush/v2/x';
    fetchFinto
      .mockResolvedValueOnce(
        json({ chiavePubblica: CHIAVE, dispositivi: [dispositivo(altro, null)] }),
      )
      .mockResolvedValueOnce(json({ chiavePubblica: CHIAVE, dispositivi: [] }));
    monta();
    expect(await screen.findByText(/bloccate per questo sito/)).toBeTruthy();
    expect(screen.getByText('Dispositivo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Rimuovi' }));
    await waitFor(() => {
      expect(screen.queryByText('Dispositivo')).toBeNull();
    });
    expect(JSON.parse(String(fetchFinto.mock.calls[1]?.[1]?.body))).toEqual({ endpoint: altro });
  });
});
