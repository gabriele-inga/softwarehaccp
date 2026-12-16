/** F-270: schermata di caricamento all'apertura e dopo l'accesso. */
import './i18n/index.js';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { chiaviQuery } from './api/query.js';
import { creaRouter } from './router.js';
import { mostraSchermataAvvio, preparaSchermataAvvio } from './schermata-avvio.js';

const leggi = (percorso: string) =>
  readFileSync(resolve(import.meta.dirname, '..', percorso), 'utf8');
const html = leggi('index.html');
const script = leggi('public/avvio-iniziale.js');

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.removeAttribute('data-avvio');
});

describe('disegno', () => {
  it('sfumatura e luci restano quelle del banner di benvenuto, nei due temi', () => {
    const valori = (css: string, nome: string) =>
      [...css.matchAll(new RegExp(`--${nome}:\\s*([^;]+);`, 'g'))]
        .map((m) => m[1]?.replace(/\s+/g, ' '))
        .sort();
    const avvio = leggi('public/avvio.css');
    const tema = leggi('../../packages/ui/src/tema.css');
    for (const [qui, la] of [
      ['avvio-sfumatura', 'sfumatura-banner'],
      ['avvio-luce', 'luce-banner'],
      ['avvio-luce-tenue', 'luce-banner-tenue'],
    ] as const) {
      expect(valori(avvio, qui)).toHaveLength(2);
      expect(valori(avvio, qui)).toEqual(valori(tema, la));
    }
  });
});

describe('quando si vede all’apertura (public/avvio-iniziale.js)', () => {
  function apri(pathname: string, { gia = false, fermo = false } = {}) {
    const memoria = new Map(gia ? [['haccp.aperto', '1']] : []);
    const attributi = new Set<string>();
    runInNewContext(script, {
      window: { location: { pathname }, matchMedia: () => ({ matches: fermo }) },
      document: { documentElement: { setAttribute: (nome: string) => attributi.add(nome) } },
      sessionStorage: {
        getItem: (k: string) => memoria.get(k) ?? null,
        setItem: (k: string, v: string) => memoria.set(k, v),
      },
    });
    return attributi.has('data-avvio');
  }

  it('sulla pagina iniziale, una volta per scheda del browser', () => {
    expect(apri('/')).toBe(true);
    expect(apri('/t/3f0c1d2e')).toBe(true);
    expect(apri('/', { gia: true })).toBe(false);
  });

  it('mai su una pagina interna, da un codice QR o con meno movimento', () => {
    expect(apri('/t/3f0c1d2e/nc')).toBe(false);
    expect(apri('/q/abc')).toBe(false);
    expect(apri('/', { fermo: true })).toBe(false);
  });
});

describe('come si chiude', () => {
  const schermata = () => document.getElementById('avvio');
  function prepara(percorso: string, inVista = true) {
    const corpo = new DOMParser().parseFromString(html, 'text/html').getElementById('avvio');
    if (!corpo) throw new Error('#avvio mancante in index.html');
    document.body.append(document.importNode(corpo, true));
    if (inVista) document.documentElement.setAttribute('data-avvio', '');
    const queryClient = new QueryClient();
    const router = creaRouter(createMemoryHistory({ initialEntries: [percorso] }));
    preparaSchermataAvvio(router, queryClient);
    return { queryClient, router };
  }

  it('spunta le tre righe, saluta per nome e poi lascia la pagina', async () => {
    const { queryClient } = prepara('/t/3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f');
    const righe = [...(schermata()?.querySelectorAll('li') ?? [])];
    expect(righe).toHaveLength(3);
    expect(righe.every((r) => r.textContent?.trim())).toBe(true);
    queryClient.setQueryData(chiaviQuery.sessione, {
      utente: {
        id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
        email: 'a@b.it',
        nome: 'Rosa',
        cognome: null,
        emailVerificata: true,
      },
      membership: [],
    });
    await waitFor(() => {
      expect(schermata()?.querySelector('.avvio-nome')?.textContent).toContain('Rosa');
    });
    await waitFor(
      () => {
        expect(schermata()).toBeNull();
      },
      { timeout: 4000 },
    );
    expect(righe.every((r) => r.dataset['stato'] === 'fatto')).toBe(true);
    expect(document.documentElement.hasAttribute('data-avvio')).toBe(false);
  });

  it('un tocco la chiude subito', async () => {
    prepara('/');
    schermata()?.dispatchEvent(new Event('pointerdown'));
    await waitFor(() => {
      expect(schermata()).toBeNull();
    });
  });

  it('con una finestra nell’indirizzo non resta sotto la finestra', async () => {
    const { router } = prepara('/t/3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f?finestra=profilo');
    const inizio = performance.now();
    expect(router.state.location.search).toEqual({ finestra: 'profilo' });
    await waitFor(() => {
      expect(schermata()).toBeNull();
    });
    expect(performance.now() - inizio).toBeLessThan(800);
  });

  it('se non deve vedersi sparisce, e con meno movimento non torna dopo l’accesso', async () => {
    prepara('/accedi', false);
    expect(schermata()).toBeNull();
    // In jsdom manca `matchMedia`: vale come «meno movimento».
    await mostraSchermataAvvio();
    expect(schermata()).toBeNull();
  });
});
