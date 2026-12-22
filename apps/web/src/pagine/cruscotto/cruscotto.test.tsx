/** F-262: logica del cruscotto (saluto, frase, azioni, suggerimenti, serie) e illustrazioni. */
import { FUNZIONALITA, type Funzionalita } from '@haccp/shared';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  IllustrazioneCalendario,
  IllustrazioneControlli,
  IllustrazioneDocumenti,
  IllustrazioneEtichetta,
  IllustrazioneModelli,
  IllustrazionePersone,
  IllustrazionePiano,
  IllustrazioneScrittura,
  IllustrazioneStampa,
  IllustrazioneTermometro,
} from '../../componenti/illustrazioni/index.js';
import { i18next } from '../../i18n/index.js';
import type { ContestoMenu } from '../../menu.js';
import { AZIONI_RAPIDE, azioniConsentite } from './azioni.js';
import { suggerimentiDaiDati } from './regole-suggerimenti.js';
import { dataEstesa, fasciaOraria, fraseDelGiorno } from './saluto.js';
import {
  indiciEtichette,
  massimoScala,
  totaleMetrica,
  tracciatoMini,
  type VoceAndamento,
} from './serie.js';

afterEach(cleanup);

const t = i18next.getFixedT('it', 'dashboard');

function contesto(
  livelli: Partial<Record<Funzionalita, string>>,
  funzioni: string[] = [],
): ContestoMenu {
  return {
    permessi: Object.fromEntries(
      FUNZIONALITA.map((f) => [f, { livello: livelli[f] ?? 'nessuno' }]),
    ) as ContestoMenu['permessi'],
    capacita: [],
    funzioni,
  };
}
const ids = (c: ContestoMenu | undefined, escluse?: Parameters<typeof azioniConsentite>[1]) =>
  azioniConsentite(c, escluse).map((a) => a.id);

describe('saluto e frase del giorno', () => {
  it('la fascia oraria segue l’ora del dispositivo', () => {
    const alle = (ora: number) => fasciaOraria(new Date(2026, 11, 15, ora, 30));
    expect([5, 8, 11].map(alle)).toEqual(['mattina', 'mattina', 'mattina']);
    expect([12, 15, 17].map(alle)).toEqual(['pomeriggio', 'pomeriggio', 'pomeriggio']);
    expect([18, 23, 0, 4].map(alle)).toEqual(['sera', 'sera', 'sera', 'sera']);
  });

  it('la data è scritta per esteso nel fuso dell’app', () => {
    expect(dataEstesa(new Date('2026-12-14T22:30:00Z'))).toBe('lunedì 14 dicembre 2026');
    // Le 23:30 UTC sono già il giorno dopo in Italia.
    expect(dataEstesa(new Date('2026-12-14T23:30:00Z'))).toBe('martedì 15 dicembre 2026');
  });

  it('la frase usa solo i numeri già arrivati, con singolare e plurale', () => {
    expect(fraseDelGiorno(t, {})).toBeNull();
    expect(fraseDelGiorno(t, { daFare: 7, mancati: 0, nc: 3 })).toBe(
      'Oggi restano 7 controlli da fare e ci sono 3 non conformità aperte.',
    );
    expect(fraseDelGiorno(t, { daFare: 1, mancati: 2, nc: 1 })).toBe(
      'Oggi resta 1 controllo da fare, ce ne sono 2 mancati da recuperare e c’è 1 non conformità aperta.',
    );
    expect(fraseDelGiorno(t, { daFare: 0, nc: 0 })).toBe(
      'Oggi non restano controlli da fare e non ci sono non conformità aperte.',
    );
    // Chi non registra i controlli ha solo le non conformità; il Dipendente solo i controlli.
    expect(fraseDelGiorno(t, { nc: 2 })).toBe('Oggi ci sono 2 non conformità aperte.');
    expect(fraseDelGiorno(t, { daFare: 3, mancati: 0 })).toBe('Oggi restano 3 controlli da fare.');
  });

  it('senza controlli non dice che è tutto a posto (F-404, collaudo B-11)', () => {
    expect(fraseDelGiorno(t, { daFare: 0, nc: 0, senzaControlli: true })).toBe(
      'Oggi non ci sono ancora controlli pianificati in questa sede e non ci sono non conformità aperte.',
    );
  });

  it('«Ricevi merce» apre il modulo del ricevimento, non i lotti (F-404, collaudo B-04)', () => {
    expect(AZIONI_RAPIDE.find((a) => a.id === 'ricevi')?.to).toBe('/t/$tenantId/ricevi-merce');
  });

  it('nessuna frase promette la conformità', () => {
    const frasi = [
      fraseDelGiorno(t, { daFare: 0, mancati: 0, nc: 0 }),
      fraseDelGiorno(t, { daFare: 4, mancati: 1, nc: 2 }),
    ].join(' ');
    expect(frasi).not.toMatch(/\bconforme\b|a norma|certificat|garant/i);
  });
});

describe('azioni rapide', () => {
  it('senza contesto nessuna; ognuna ha un percorso dell’azienda e i testi in italiano', () => {
    expect(ids(undefined)).toEqual([]);
    for (const a of AZIONI_RAPIDE) {
      expect(a.to.startsWith('/t/$tenantId/')).toBe(true);
      expect(t(`azioni.${a.id}.breve`)).not.toContain('azioni.');
      expect(t(`azioni.${a.id}.estesa`)).not.toContain('azioni.');
    }
  });

  it('chi registra i controlli (Dipendente) ha le azioni operative, non il calendario', () => {
    const dipendente = contesto({ registri: 'scrittura', nc: 'scrittura', documenti: 'lettura' });
    expect(ids(dipendente)).toEqual([
      'scansiona',
      'controlli',
      'nc',
      'ricevi',
      'pulizie',
      'etichette',
    ]);
    // Nella pagina dei controlli di oggi quell'azione non si ripete.
    expect(ids(dipendente, ['controlli'])).not.toContain('controlli');
  });

  it('la sola lettura non offre azioni che registrano; il calendario dipende dal piano', () => {
    const lettore = contesto({ registri: 'lettura', nc: 'lettura', documenti: 'lettura' });
    expect(ids(lettore)).toEqual([]);
    expect(ids(contesto({ registri: 'lettura' }, ['calendario_attivita']))).toEqual(['calendario']);
    expect(ids(contesto({ documenti: 'gestione' }))).toEqual(['documento']);
  });

  it('nel banner del desktop vanno al massimo cinque azioni, la prima è registrare un controllo', () => {
    const nelBanner = AZIONI_RAPIDE.filter((a) => a.nelBanner).map((a) => a.id);
    expect(nelBanner).toEqual(['controlli', 'nc', 'ricevi', 'etichette', 'documento']);
  });
});

describe('suggerimenti dai dati', () => {
  const controllo = (id: string) => ({
    controlloId: id,
    puntoId: 'p',
    nome: 'Frigo',
    locale: null,
    finestraInizio: '2026-10-01T07:00:00.000Z',
    finestraFine: '2026-10-01T09:00:00.000Z',
    inCorso: false,
  });

  it('niente dati o tutto a posto: nessun suggerimento', () => {
    expect(
      suggerimentiDaiDati({ dashboard: undefined, scadenze: undefined, oggi: undefined }),
    ).toEqual([]);
    expect(
      suggerimentiDaiDati({
        dashboard: { puntiIncompleti: 0 },
        scadenze: [{ id: 'a', stato: 'in_scadenza' }],
        oggi: { mancati: [] },
      }),
    ).toEqual([]);
    // `null`: chi guarda non legge la configurazione dei registri.
    expect(
      suggerimentiDaiDati({
        dashboard: { puntiIncompleti: null },
        scadenze: undefined,
        oggi: undefined,
      }),
    ).toEqual([]);
  });

  it('un suggerimento per ogni dato che lo giustifica, con la firma del dato', () => {
    expect(
      suggerimentiDaiDati({
        dashboard: { puntiIncompleti: 2 },
        scadenze: [
          { id: 'b', stato: 'scaduto' },
          { id: 'a', stato: 'scaduto' },
          { id: 'c', stato: 'in_scadenza' },
        ],
        oggi: { mancati: [controllo('m2'), controllo('m1')] },
      }),
    ).toEqual([
      { id: 'mancati', quanti: 2, firma: 'm1,m2' },
      { id: 'puntiIncompleti', quanti: 2, firma: '2' },
      { id: 'scadenzePassate', quanti: 2, firma: 'a,b' },
    ]);
  });
});

describe('serie del grafico', () => {
  const voce = (attesi: number, inFinestra: number, nc: number): VoceAndamento => ({
    inizio: '2026-10-01',
    attesi,
    inFinestra,
    indice: attesi > 0 ? Math.floor((inFinestra * 100) / attesi) : null,
    ncAperte: nc,
    ncChiuse: 0,
    fuoriLimite: nc * 2,
  });

  it('l’indice sull’intervallo si ricalcola sui totali, i conteggi si sommano', () => {
    const serie = [voce(0, 0, 1), voce(10, 10, 0), voce(30, 15, 2)];
    // 25 su 40, non la media di 100 % e 50 %.
    expect(totaleMetrica(serie, 'indice')).toBe(62);
    expect(totaleMetrica(serie, 'ncAperte')).toBe(3);
    expect(totaleMetrica(serie, 'fuoriLimite')).toBe(6);
    expect(totaleMetrica([voce(0, 0, 0)], 'indice')).toBeNull();
    expect(totaleMetrica([], 'ncChiuse')).toBe(0);
  });

  it('la scala è 100 per l’indice e un numero pari e tondo per i conteggi', () => {
    expect(massimoScala('indice', [10, null])).toBe(100);
    expect(massimoScala('ncAperte', [])).toBe(2);
    expect(massimoScala('ncAperte', [0, 0])).toBe(2);
    expect(massimoScala('ncAperte', [1, 3])).toBe(4);
    expect(massimoScala('ncAperte', [6])).toBe(6);
    expect(massimoScala('ncAperte', [11])).toBe(20);
    expect(massimoScala('fuoriLimite', [150])).toBe(200);
    for (const m of [3, 7, 19, 45, 99, 101, 730]) {
      const cima = massimoScala('ncChiuse', [m]);
      expect(cima).toBeGreaterThanOrEqual(m);
      expect(cima % 2).toBe(0);
    }
  });

  it('le etichette dell’asse sono al massimo cinque, prima e ultima comprese', () => {
    expect(indiciEtichette(0)).toEqual([]);
    expect(indiciEtichette(3)).toEqual([0, 1, 2]);
    expect(indiciEtichette(30)).toEqual([0, 7, 15, 22, 29]);
    expect(indiciEtichette(12)).toEqual([0, 3, 6, 8, 11]);
  });

  it('il mini-andamento salta gli intervalli senza valore e resta nel riquadro', () => {
    const { linea, area } = tracciatoMini([null, 0, 100, null, 50], 100, 72, 28);
    // Tre punti: il secondo, il terzo e l'ultimo intervallo.
    expect(linea).toBe('M18 26.5L36 1.5L72 14');
    expect(area.startsWith(linea)).toBe(true);
    expect(area.endsWith('Z')).toBe(true);
    expect(tracciatoMini([null, null], 100, 72, 28)).toEqual({ linea: 'M0 26.5H72', area: '' });
    expect(tracciatoMini([40], 100, 72, 28).linea).toBe('M0 16.5H72');
  });
});

describe('illustrazioni', () => {
  it.each([
    ['calendario', IllustrazioneCalendario],
    ['controlli', IllustrazioneControlli],
    ['documenti', IllustrazioneDocumenti],
    ['etichetta', IllustrazioneEtichetta],
    ['modelli', IllustrazioneModelli],
    ['persone', IllustrazionePersone],
    ['piano', IllustrazionePiano],
    ['scrittura', IllustrazioneScrittura],
    ['stampa', IllustrazioneStampa],
    ['termometro', IllustrazioneTermometro],
  ] as const)('%s: decorativa, senza testo, colori solo dai token', (_nome, Illustrazione) => {
    const { container } = render(<Illustrazione className="w-40" />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 160 120');
    expect(svg?.getAttribute('class')).toContain('w-40');
    expect(svg?.querySelector('text, title')).toBeNull();
    expect(svg?.textContent).toBe('');
    // Tratto delle icone lucide: spessore 2, estremità tonde.
    expect(svg?.getAttribute('stroke-width')).toBe('2');
    expect(svg?.getAttribute('stroke-linecap')).toBe('round');
    // Ogni forma prende il colore da una classe dei token (o non ha colore proprio).
    for (const forma of svg?.querySelectorAll('[fill], [stroke]') ?? []) {
      for (const attributo of ['fill', 'stroke']) {
        const valore = forma.getAttribute(attributo);
        if (valore !== null) expect(['none', 'transparent']).toContain(valore);
      }
    }
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    const classi = [...(svg?.querySelectorAll('[class]') ?? [])].map(
      (e) => e.getAttribute('class') ?? '',
    );
    expect(classi.some((c) => /\b(fill|stroke)-/.test(c))).toBe(true);
  });
});
