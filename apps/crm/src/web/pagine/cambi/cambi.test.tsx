// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SchedaAzienda } from '../../api/schemi.js';
import { cambi as t } from '../../i18n/cambi.js';
import { it as testi } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import {
  apri,
  controlliBassi,
  NON_AUTENTICATO,
  servizioFinto,
  SESSIONE,
} from '../../test/aiuti.js';
import { OPZIONI } from '../../test/cambi.js';
import { LAVORO_VUOTO, rifiuto } from '../../test/lavoro.js';
import { ID, NOME, scheda, utilizzo } from '../../test/scheda.js';

const S = `GET /api/aziende/${ID}`;
const POST = (che: string) => `POST /api/aziende/${ID}/${che}`;
const MOTIVO = 'Non paga da tre mesi';

async function apriScheda(azienda: Partial<SchedaAzienda['azienda']> = {}, resto = {}) {
  const s = servizioFinto({
    'GET /api/sessione': { corpo: SESSIONE },
    'GET /api/opzioni': { corpo: OPZIONI },
    [S]: scheda({ azienda, ...resto }),
    [`${S}/utilizzo?periodo=30`]: utilizzo(),
    ...LAVORO_VUOTO,
  });
  const app = apri(`/aziende/${ID}`);
  await screen.findByRole('button', { name: t.cambiaStato });
  return { s, ...app };
}
const dentro = () => within(screen.getByRole('dialog'));
const premi = (nome: string) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};
const invia = (nome: string) => {
  fireEvent.click(dentro().getByRole('button', { name: nome }));
};
const scegli = async (nome: RegExp) => {
  fireEvent.click(await dentro().findByRole('radio', { name: nome }));
};
const campo = (nome: string) => dentro().getByLabelText<HTMLInputElement>(nome);
const scrivi = (nome: string, value: string) => {
  fireEvent.change(campo(nome), { target: { value } });
};
const compila = () => {
  scrivi(t.motivo, MOTIVO);
  scrivi(t.scriviNome, NOME);
  scrivi(t.codice, '123456');
};
const sospendi = async () => {
  premi(t.cambiaStato);
  await scegli(/^Sospendi/);
};

describe('cambio di stato', () => {
  it('gli elenchi si leggono solo aprendo un cambio', async () => {
    const { s } = await apriScheda();
    expect(s.verso('GET /api/opzioni')).toHaveLength(0);
    premi(t.cambiaStato);
    await dentro().findAllByRole('radio');
    expect(s.verso('GET /api/opzioni')).toHaveLength(1);
  });

  it('prima di confermare dice che cosa succede e che cosa leggerà il cliente', async () => {
    await apriScheda();
    premi(t.cambiaStato);
    await scegli(/^Disdici/);
    for (const frase of t.effetti.disdici) expect(dentro().getByText(frase)).toBeTruthy();
    // Nel suo registro la frase non è nell'elenco: si legge aprendo il cambio.
    expect(
      dentro().getByText(
        'Chi può aprire il registro del programma troverà questo cambio, con autore «veloCCP». Aprendolo legge:',
      ),
    ).toBeTruthy();
    expect(dentro().getByText('Disdetta del servizio', { selector: 'span' })).toBeTruthy();
    expect(dentro().getByText('Prima: Attivo. Dopo: Disdetto.')).toBeTruthy();
    expect(dentro().getByText(t.soloSeRipristinata)).toBeTruthy();
    expect(dentro().getByText(t.aiutoMotivo)).toBeTruthy();
    await scegli(/^Sospendi/);
    for (const frase of t.effetti.sospendi) expect(dentro().getByText(frase)).toBeTruthy();
    expect(dentro().queryByText(t.effetti.disdici[0])).toBeNull();
    expect(dentro().queryByText(t.soloSeRipristinata)).toBeNull();
    // Senza testo c'è solo la X del pannello, alta quanto gli altri con una classe sua.
    expect(controlliBassi().filter((x) => x !== '')).toEqual([]);
  });

  it('manda tutto una volta sola, aggiorna la scheda e lo dice', async () => {
    const { s } = await apriScheda();
    await sospendi();
    compila();
    s.imposta(POST('stato'), { corpo: { prima: 'attivo', dopo: 'sospeso' } });
    s.imposta(S, scheda({ azienda: { stato: 'sospeso' } }));
    invia(t.conferma.sospendi);
    invia(t.conferma.sospendi);
    await screen.findByText('Cambio fatto. Attivo → Sospeso');
    expect(screen.queryByRole('dialog')).toBeNull();
    const [prima, ...altre] = s.verso(POST('stato'));
    expect(altre).toEqual([]);
    expect(prima?.corpo).toEqual({
      statoAttuale: 'attivo',
      nuovoStato: 'sospeso',
      causale: 'sospensione',
      motivo: MOTIVO,
      confermaNome: NOME,
      codice: '123456',
    });
    expect(s.verso(S)).toHaveLength(2);
    expect(screen.getAllByText('Sospeso').length).toBeGreaterThan(1);
  });

  it('la causale scelta è quella mostrata e quella mandata', async () => {
    const { s } = await apriScheda();
    await sospendi();
    fireEvent.change(campo(t.causale), { target: { value: 'correzione' } });
    expect(dentro().getByText('Correzione di un errore', { selector: 'span' })).toBeTruthy();
    compila();
    s.imposta(POST('stato'), { corpo: { prima: 'attivo', dopo: 'sospeso' } });
    invia(t.conferma.sospendi);
    await screen.findByText(/^Cambio fatto/);
    expect(s.verso(POST('stato'))[0]?.corpo).toMatchObject({ causale: 'correzione' });
  });

  it('senza scelta o con i campi vuoti non parte niente, e il focus va al primo errore', async () => {
    const { s } = await apriScheda();
    premi(t.cambiaStato);
    await dentro().findAllByRole('radio');
    invia(t.cambiaStato);
    expect(dentro().getByText(t.scegliPrima)).toBeTruthy();
    await scegli(/^Sospendi/);
    scrivi(t.motivo, '  corto   ');
    invia(t.conferma.sospendi);
    for (const frase of [t.motivoCorto, t.nomeVuoto, testi.campi.codiceSeiCifre]) {
      expect(dentro().getByText(frase)).toBeTruthy();
    }
    expect(document.activeElement).toBe(campo(t.motivo));
    scrivi(t.motivo, 'x'.repeat(502));
    invia(t.conferma.sospendi);
    expect(dentro().getByText(t.motivoLungo(2))).toBeTruthy();
    expect(s.chiamate.filter((c) => c.metodo === 'POST')).toEqual([]);
  });

  it('il motivo resta su una riga sola', async () => {
    await apriScheda();
    await sospendi();
    scrivi(t.motivo, 'Prima riga\r\n  seconda');
    expect(campo(t.motivo).value).toBe('Prima riga seconda');
  });

  it('nome diverso: il codice non è stato usato e resta', async () => {
    const { s } = await apriScheda();
    await sospendi();
    compila();
    s.imposta(POST('stato'), rifiuto(400, 'NOME_DIVERSO'));
    invia(t.conferma.sospendi);
    await dentro().findByText(t.errori.nomeDiverso);
    expect(campo(t.codice).value).toBe('123456');
    expect(campo(t.motivo).value).toBe(MOTIVO);
    await waitFor(() => {
      expect(document.activeElement).toBe(campo(t.scriviNome));
    });
  });

  it('codice sbagliato: si svuota solo il codice e si rilegge la sessione', async () => {
    const { s } = await apriScheda();
    await sospendi();
    compila();
    const prima = s.verso('GET /api/sessione').length;
    s.imposta(POST('stato'), rifiuto(403, 'CONFERMA_ERRATA'));
    invia(t.conferma.sospendi);
    await dentro().findByText(t.errori.codiceSbagliato);
    expect(campo(t.codice).value).toBe('');
    expect(campo(t.scriviNome).value).toBe(NOME);
    await waitFor(() => {
      expect(s.verso('GET /api/sessione').length).toBe(prima + 1);
    });
  });

  it('cambiato intanto da un altro: rilegge, toglie la scelta e tiene il motivo', async () => {
    const { s } = await apriScheda();
    await sospendi();
    compila();
    s.imposta(POST('stato'), rifiuto(409, 'CAMBIATO_NEL_FRATTEMPO'));
    s.imposta(S, scheda({ azienda: { stato: 'sospeso' } }));
    invia(t.conferma.sospendi);
    await dentro().findByText(t.errori.cambiatoNelFrattempo);
    await dentro().findByText(t.adesso('Sospeso'));
    expect(dentro().queryByLabelText(t.codice)).toBeNull();
    await scegli(/^Riattiva/);
    expect(campo(t.motivo).value).toBe(MOTIVO);
    expect(campo(t.codice).value).toBe('');
    s.imposta(POST('stato'), { corpo: { prima: 'sospeso', dopo: 'attivo' } });
    scrivi(t.codice, '654321');
    invia(t.conferma.riattiva);
    await screen.findByText(/^Cambio fatto/);
    expect(s.verso(POST('stato')).at(-1)?.corpo).toMatchObject({
      statoAttuale: 'sospeso',
      nuovoStato: 'attivo',
      causale: 'riattivazione',
    });
  });

  it('errore del servizio: non dice che non è successo niente, e rilegge la scheda', async () => {
    const { s } = await apriScheda();
    await sospendi();
    compila();
    s.imposta(POST('stato'), { stato: 502 });
    s.imposta(S, scheda({ azienda: { stato: 'sospeso' } }));
    invia(t.conferma.sospendi);
    await dentro().findByText(t.errori.forseFatto);
    // Il cambio era arrivato: la scelta di prima non c'è più e non si può rifare per sbaglio.
    await dentro().findByText(t.adesso('Sospeso'));
    expect(dentro().queryByLabelText(t.codice)).toBeNull();
  });

  it('la scelta fatta da uno stato non vale per un altro', async () => {
    const { s } = await apriScheda({ stato: 'prova' });
    premi(t.cambiaStato);
    await scegli(/^Attiva dopo la prova/);
    compila();
    s.imposta(POST('stato'), { stato: 502 });
    s.imposta(S, scheda({ azienda: { stato: 'sospeso' } }));
    invia(t.conferma.attiva);
    await dentro().findByText(t.adesso('Sospeso'));
    // «Attivo» si può scegliere anche da «Sospeso», ma è un altro cambio: si sceglie di nuovo.
    const riattiva = dentro().getByRole<HTMLInputElement>('radio', { name: /^Riattiva/ });
    expect(riattiva.checked).toBe(false);
    expect(dentro().queryByLabelText(t.codice)).toBeNull();
  });

  it.each([
    ['spazi ripetuti', 'non      paga'],
    ['caratteri invisibili', `non paga${'\u200b'.repeat(5)}.`],
  ])('nel motivo contano solo i caratteri che si vedono: %s', async (_, motivo) => {
    const { s } = await apriScheda();
    await sospendi();
    compila();
    scrivi(t.motivo, motivo);
    invia(t.conferma.sospendi);
    expect(dentro().getByText(t.motivoCorto)).toBeTruthy();
    expect(s.verso(POST('stato'))).toEqual([]);
  });

  it.each([
    [503, 'OCCUPATO', t.errori.occupato],
    [400, 'CAMBIO_NON_AMMESSO', t.errori.nonAmmesso],
    [400, 'VALIDAZIONE', t.errori.datiNonValidi],
  ])('%s %s ha una frase sua', async (stato, codice, frase) => {
    const { s } = await apriScheda();
    await sospendi();
    compila();
    s.imposta(POST('stato'), rifiuto(stato, codice));
    invia(t.conferma.sospendi);
    expect(await dentro().findByText(frase)).toBeTruthy();
    expect(screen.queryByText('non si mostra')).toBeNull();
  });

  it('il nome da scrivere è quello ripulito dal servizio, sempre come testo', async () => {
    await apriScheda({ nomeConferma: '<img src=x onerror=alert(1)>' });
    await sospendi();
    const nome = dentro().getByText('<img src=x onerror=alert(1)>');
    expect(nome.tagName).toBe('BDI');
    expect(document.querySelector('dialog img')).toBeNull();
  });
});

/** La risposta alle modifiche resta in sospeso finché la prova non la dà (o scade l'attesa). */
function inSospeso() {
  const prima = globalThis.fetch;
  const limite = new AbortController();
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limite.signal);
  let rispondi: (r: Response) => void = () => undefined;
  let modifiche = 0;
  vi.stubGlobal('fetch', (indirizzo: string, opzioni: RequestInit = {}) => {
    if (opzioni.method !== 'POST') return prima(indirizzo, opzioni);
    modifiche++;
    return new Promise<Response>((si, no) => {
      rispondi = si;
      opzioni.signal?.addEventListener('abort', () => {
        no(new DOMException('tempo scaduto', 'TimeoutError'));
      });
    });
  });
  return {
    modifiche: () => modifiche,
    rispondi: (corpo: unknown) => {
      rispondi(new Response(JSON.stringify(corpo), { status: 200 }));
    },
    scade: () => {
      limite.abort();
    },
  };
}

describe('mentre il cambio è in viaggio', () => {
  const partito = async () => {
    const app = await apriScheda();
    await sospendi();
    compila();
    const attesa = inSospeso();
    invia(t.conferma.sospendi);
    await dentro().findByRole('button', { name: t.attesa.pulsante });
    return { ...app, attesa };
  };
  const ancoraAperto = () => {
    expect(dentro().getByText(t.attesa.avviso).getAttribute('role')).toBe('status');
    expect(screen.queryByText(lavoro.comune.uscita.conferma)).toBeNull();
    expect(dentro().getByRole('heading', { name: t.cambiaStato })).toBeTruthy();
  };

  it('niente «Annulla»; X ed Esc non chiudono e non fanno domande', async () => {
    const { s, attesa } = await partito();
    expect(dentro().queryByRole('button', { name: testi.comune.annulla })).toBeNull();
    invia(lavoro.comune.uscita.chiudi);
    ancoraAperto();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    ancoraAperto();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    ancoraAperto();
    s.imposta(S, scheda({ azienda: { stato: 'sospeso' } }));
    attesa.rispondi({ prima: 'attivo', dopo: 'sospeso' });
    await screen.findByText('Cambio fatto. Attivo → Sospeso');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(attesa.modifiche()).toBe(1);
  });

  it('cambiare pagina e chiudere la scheda del browser: si resta qui fino all’esito', async () => {
    const { s, attesa, router } = await partito();
    const qui = router.state.location.href;
    await act(async () => {
      void router.navigate({ to: '/promemoria' });
      await new Promise((ok) => setTimeout(ok, 50));
    });
    expect(router.state.location.href).toBe(qui);
    ancoraAperto();
    s.imposta(S, scheda({ azienda: { stato: 'sospeso' } }));
    attesa.rispondi({ prima: 'attivo', dopo: 'sospeso' });
    await screen.findByText(/^Cambio fatto/);
    await act(() => router.navigate({ to: '/promemoria' }));
    expect(router.state.location.pathname).toBe('/promemoria');
  });

  it('se la risposta non arriva lo dice, rilegge la scheda e si può chiudere', async () => {
    const { s, attesa } = await partito();
    s.imposta(S, scheda({ azienda: { stato: 'sospeso' } }));
    attesa.scade();
    await dentro().findByText(t.errori.forseFatto);
    await dentro().findByText(t.adesso('Sospeso'));
    expect(s.verso(S)).toHaveLength(2);
    expect(dentro().queryByText(t.attesa.avviso)).toBeNull();
    // Il motivo è ancora scritto: si chiude, ma con la domanda.
    invia(testi.comune.annulla);
    fireEvent.click(await screen.findByRole('button', { name: lavoro.comune.uscita.esci }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('chiudere senza aver scritto niente', () => {
  it('guardare che cosa succede non chiede conferma: non c’è niente da perdere', async () => {
    await apriScheda();
    await sospendi();
    expect(dentro().getByText(t.effetti.sospendi[0])).toBeTruthy();
    invia(testi.comune.annulla);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(lavoro.comune.uscita.conferma)).toBeNull();
  });

  it('le funzioni già scelte sono lavoro fatto: si chiede conferma', async () => {
    await apriScheda();
    premi(t.cambiaFunzioni);
    fireEvent.change(await dentro().findByLabelText(/^Verifiche interne/), {
      target: { value: 'no' },
    });
    invia(testi.comune.annulla);
    expect(await screen.findByText(lavoro.comune.uscita.conferma)).toBeTruthy();
  });
});

describe('motivo e codice non restano', () => {
  it('chiudendo si chiede conferma, e riaprendo i campi sono vuoti', async () => {
    const { queryClient } = await apriScheda();
    await sospendi();
    compila();
    invia(testi.comune.annulla);
    fireEvent.click(await screen.findByRole('button', { name: lavoro.comune.uscita.esci }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await sospendi();
    expect(campo(t.motivo).value).toBe('');
    expect(campo(t.codice).value).toBe('');
    expect(queryClient.getMutationCache().getAll()).toEqual([]);
  });

  it('sessione finita: niente nella pagina, nell’indirizzo o in memoria', async () => {
    const { s, router, queryClient } = await apriScheda();
    await sospendi();
    compila();
    s.imposta(POST('stato'), NON_AUTENTICATO);
    invia(t.conferma.sospendi);
    await screen.findByText(testi.accesso.sessioneScaduta);
    expect(router.state.location.href).not.toMatch(/paga|123456/);
    await waitFor(() => {
      expect(queryClient.getMutationCache().getAll()).toEqual([]);
    });
    await act(() => router.navigate({ to: '/aziende/$id', params: { id: ID } }));
    await screen.findByRole('button', { name: t.cambiaStato });
    expect(document.body.innerHTML).not.toContain(MOTIVO);
  });

  it('riuscito: in memoria non resta la richiesta', async () => {
    const { s, queryClient } = await apriScheda();
    await sospendi();
    compila();
    s.imposta(POST('stato'), { corpo: { prima: 'attivo', dopo: 'sospeso' } });
    invia(t.conferma.sospendi);
    await screen.findByText(/^Cambio fatto/);
    await waitFor(() => {
      expect(queryClient.getMutationCache().getAll()).toEqual([]);
    });
  });
});

describe('cambio di piano', () => {
  const sede = { nome: 'S', comune: null, provincia: null, archiviata: false };

  it('verso il basso: che cosa perde e quali limiti supera', async () => {
    const { s } = await apriScheda({ sedi: [sede, sede, sede] });
    premi(t.cambiaPiano);
    await scegli(/^Base/);
    const perse = within(dentro().getByRole('list', { name: t.perde }))
      .getAllByRole('listitem')
      .map((x) => x.textContent);
    expect(perse).toContain('Verifiche interne');
    expect(perse).not.toContain('Editor dei diagrammi');
    expect(dentro().getByText(/^Queste sono nell’elenco/).textContent).toContain(
      'Editor dei diagrammi',
    );
    expect(dentro().getByText(t.troppeSedi)).toBeTruthy();
    expect(dentro().queryByText(t.troppiFile)).toBeNull();
    compila();
    s.imposta(POST('piano'), { corpo: { prima: 'pro', dopo: 'base' } });
    invia(t.conferma.piano);
    await screen.findByText('Cambio fatto. Pro → Base');
    expect(s.verso(POST('piano'))[0]?.corpo).toEqual({
      pianoAttuale: 'pro',
      piano: 'base',
      causale: 'cambio_piano',
      motivo: MOTIVO,
      confermaNome: NOME,
      codice: '123456',
    });
  });

  it('verso l’alto: niente da perdere, e lo spazio sconosciuto si dice', async () => {
    await apriScheda({}, { riepilogo: null });
    premi(t.cambiaPiano);
    await scegli(/^Enterprise/);
    expect(dentro().queryByRole('list', { name: t.perde })).toBeNull();
    expect(dentro().getByText(t.stesseFunzioni)).toBeTruthy();
    expect(dentro().getByText(t.file(null, null))).toBeTruthy();
  });
});

describe('scelta del piano', () => {
  it('la scelta fatta da un piano non vale per un altro', async () => {
    const { s } = await apriScheda();
    premi(t.cambiaPiano);
    await scegli(/^Base/);
    compila();
    s.imposta(POST('piano'), { stato: 502 });
    s.imposta(S, scheda({ azienda: { piano: 'enterprise' } }));
    invia(t.conferma.piano);
    await dentro().findByText(t.adesso('Enterprise'));
    expect(dentro().getByRole<HTMLInputElement>('radio', { name: /^Base/ }).checked).toBe(false);
    expect(dentro().queryByLabelText(t.codice)).toBeNull();
  });
});

describe('cambio di funzioni', () => {
  it('manda ciò che ha mostrato e solo le chiavi cambiate', async () => {
    const eccezioni = { sso: true, report_avanzati: false };
    const { s } = await apriScheda({ eccezioni });
    premi(t.cambiaFunzioni);
    await dentro().findByLabelText(/^Report avanzati/);
    const cambia = (nome: RegExp, value: string) => {
      fireEvent.change(dentro().getByLabelText(nome), { target: { value } });
    };
    cambia(/^Verifiche interne/, 'no');
    cambia(/^Report avanzati/, 'piano');
    cambia(/^Notifiche/, 'no');
    // Rimessa com'era: non è un cambiamento.
    cambia(/^Notifiche/, 'piano');
    const voci = (nome: string) =>
      within(dentro().getByRole('list', { name: nome }))
        .getAllByRole('listitem')
        .map((x) => x.textContent);
    expect(voci(t.perde)).toEqual(['Verifiche interne']);
    expect(voci(t.guadagna)).toEqual(['Report avanzati']);
    compila();
    s.imposta(POST('eccezioni'), {
      corpo: { prima: eccezioni, dopo: { sso: true, audit_interni: false } },
    });
    invia(t.conferma.funzioni);
    await screen.findByText(t.fatto);
    expect(s.verso(POST('eccezioni'))[0]?.corpo).toMatchObject({
      eccezioniAttuali: eccezioni,
      modifiche: { audit_interni: false, report_avanzati: null },
      causale: 'cambio_funzioni',
    });
  });

  it('una scelta che per il cliente non cambia niente lo dice', async () => {
    await apriScheda();
    premi(t.cambiaFunzioni);
    fireEvent.change(await dentro().findByLabelText(/^Report avanzati/), {
      target: { value: 'si' },
    });
    expect(dentro().getByText(t.nienteCambia)).toBeTruthy();
  });
});
