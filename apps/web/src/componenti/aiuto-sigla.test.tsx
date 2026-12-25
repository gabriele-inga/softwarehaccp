/** F-438: il «?» accanto a una sigla e il glossario della guida. */
import '../i18n/index.js';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { GUIDA } from '../i18n/it/guida/indice.js';
import { testiSigle } from '../i18n/it/sigle.js';
import { AiutoSigla, argomentoSigla, type SiglaGlossario } from './AiutoSigla.js';

afterEach(cleanup);

function monta(sigla: SiglaGlossario) {
  const radice = createRootRoute({
    component: () => (
      <main>
        <h1>
          Archivio {sigla} <AiutoSigla sigla={sigla} />
        </h1>
      </main>
    ),
  });
  const router = createRouter({
    routeTree: radice,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={router} />);
  return router;
}

const SIGLE = Object.keys(testiSigle.sigle.voci) as SiglaGlossario[];
const glossario = GUIDA.find((a) => a.id === 'glossario');

describe('AiutoSigla', () => {
  it('apre la definizione, porta alla voce del glossario e non ha errori di accessibilità', async () => {
    monta('CCP');
    const pulsante = await screen.findByRole('button', { name: 'Che cosa vuol dire CCP?' });
    expect(pulsante.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Archivio CCP');

    fireEvent.click(pulsante);
    expect(pulsante.getAttribute('aria-expanded')).toBe('true');
    const pannello = screen.getByRole('group', { name: 'Che cosa vuol dire CCP?' });
    expect(pannello.textContent).toContain('CCP: punto critico di controllo');
    expect(pannello.textContent).toContain(testiSigle.sigle.voci.CCP.definizione);
    const leggi = screen.getByRole('link', { name: 'Leggi nel glossario' });
    expect(leggi.getAttribute('href')).toContain('argomento=glossario-ccp');
    expect(leggi.getAttribute('href')).toContain('finestra=guida');

    const esito = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // Esc chiude e riporta il focus sul «?».
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('group')).toBeNull();
    });
    expect(document.activeElement).toBe(pulsante);
  });
});

describe('glossario', () => {
  it('contiene almeno le sigle trovate nel collaudo, in ordine alfabetico', () => {
    for (const s of ['NC', 'CCP', 'DDT', 'SCIA', 'PIN', 'QR', 'MOCA'] as const) {
      expect(SIGLE).toContain(s);
    }
    expect(SIGLE).toEqual([...SIGLE].sort());
  });

  it('ha una voce nella guida per ogni sigla, con la forma estesa nel titolo', () => {
    expect(glossario).toBeDefined();
    const voci = new Map(glossario?.articoli.map((a) => [a.id, a]));
    for (const sigla of SIGLE) {
      const voce = voci.get(argomentoSigla(sigla));
      expect(voce?.titolo, sigla).toBe(`${sigla}: ${testiSigle.sigle.voci[sigla].estesa}`);
      expect(voce?.intro, sigla).toBe(testiSigle.sigle.voci[sigla].definizione);
    }
    expect(voci.size).toBe(SIGLE.length);
  });

  it('le sigle di legge citano la loro fonte', () => {
    const voci = testiSigle.sigle.voci as Record<string, { fonte?: string }>;
    for (const sigla of ['HACCP', 'CCP', 'OSA', 'MOCA', 'SCIA', 'SUAP', 'TMC', 'QUID', 'PEC']) {
      expect(voci[sigla]?.fonte, sigla).toMatch(/\d/);
    }
    const ccp = glossario?.articoli.find((a) => a.id === 'glossario-ccp');
    expect(ccp?.daSapere).toEqual([
      'Riferimento: Reg. (CE) n. 852/2004, art. 5, paragrafo 2, lettera b).',
    ]);
  });
});
