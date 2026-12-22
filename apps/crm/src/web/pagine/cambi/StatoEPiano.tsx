import { Avviso, IntestazioneScheda, Pulsante, Scheda, Selezione } from '@haccp/ui';
import { useState, type ReactNode } from 'react';
import {
  chiamateCambi,
  type Opzioni,
  type Piano,
  type StatoAzienda as Stato,
} from '../../api/cambi.js';
import type { SchedaAzienda } from '../../api/schemi.js';
import { PannelloModulo } from '../../componenti/Modulo.js';
import { spazio } from '../../componenti/numeri.js';
import { StatoAzienda } from '../../componenti/StatoAzienda.js';
import { Voce } from '../../componenti/Voce.js';
import { cambi as t } from '../../i18n/cambi.js';
import { it } from '../../i18n/it.js';
import { PIANI } from '../clienti/ricerca.js';
import { Parte } from '../scheda/DatiAzienda.js';
import { nomeFunzione } from '../scheda/moduli.js';
import { causali, differenze, limiti, passaggio, statiPossibili } from './effetti.js';
import {
  AvvisoCambio,
  CheCosaLeggera,
  CheCosaSuccede,
  ConOpzioni,
  ElencoEffetti,
  FunzioniCambiate,
  PerConfermare,
  Scelte,
} from './Pezzi.js';
import { useCambio, type Cambio } from './useCambio.js';

const { stati, piani, funzioni } = it.azienda;

interface Pannello {
  scheda: SchedaAzienda;
  /** Che cosa è cambiato intanto, da dire sopra i pulsanti. */
  intanto: string | undefined;
  onChiudi: () => void;
  /** Il cambio è riuscito: la frase da dire nella scheda. */
  onFatto: (frase: string) => void;
}

/** Il pannello di un cambio. Senza una scelta non c'è niente da confermare. */
function Attorno({
  intanto,
  titolo,
  adesso,
  cambio,
  scelto,
  salva,
  critico = false,
  perdeLaScelta = false,
  onChiudi,
  children,
}: {
  intanto: string | undefined;
  titolo: string;
  adesso?: string;
  cambio: Cambio;
  scelto: boolean;
  salva: string;
  critico?: boolean;
  /** La sola scelta costa lavoro: chiudendo si chiede conferma anche se non c'è niente di scritto. */
  perdeLaScelta?: boolean;
  onChiudi: () => void;
  children: (opzioni: Opzioni) => ReactNode;
}) {
  const [manca, setManca] = useState(false);
  return (
    <PannelloModulo
      titolo={titolo}
      nonSalvato={(perdeLaScelta && scelto) || cambio.sporco}
      inCorso={cambio.inCorso}
      avviso={
        <>
          {/* Sopra i pulsanti: in cima, scrivendo il motivo, resterebbe fuori vista. */}
          {intanto === undefined ? null : (
            <Avviso tono="attenzione">
              <p>{intanto}</p>
            </Avviso>
          )}
          <AvvisoCambio testo={manca && !scelto ? t.scegliPrima : cambio.avviso} />
        </>
      }
      salva={salva}
      critico={critico}
      attesa={t.attesa}
      onChiudi={onChiudi}
      onInvia={() => {
        setManca(!scelto);
        if (scelto) cambio.conferma();
      }}
    >
      {adesso === undefined ? null : <p className="text-sm font-semibold">{t.adesso(adesso)}</p>}
      <ConOpzioni>{children}</ConOpzioni>
    </PannelloModulo>
  );
}

function CambiaStato({ scheda, intanto, onChiudi, onFatto }: Pannello) {
  const { id, stato, nomeConferma } = scheda.azienda;
  const [presa, setPresa] = useState<{ da: Stato; a: Stato }>();
  const [causale, setCausale] = useState<string>();
  // La scelta vale solo per lo stato da cui è stata fatta: se intanto è cambiato, si rifà.
  const scelta = presa?.da === stato ? presa.a : undefined;
  const quale = scelta && passaggio(stato, scelta);
  const cambio = useCambio({
    scheda,
    invia: (dati) => {
      if (scelta === undefined || causale === undefined) throw new Error('scelta assente');
      return chiamateCambi.stato(id, {
        ...dati,
        causale,
        statoAttuale: stato,
        nuovoStato: scelta,
      });
    },
    applica: (nuovo) => ({ stato: nuovo }),
    onCambiato: () => {
      setPresa(undefined);
    },
    onFatto: ({ prima, dopo }) => {
      onFatto(t.daA(stati[prima], stati[dopo]));
    },
  });
  return (
    <Attorno
      intanto={intanto}
      titolo={t.cambiaStato}
      adesso={stati[stato]}
      cambio={cambio}
      scelto={quale !== undefined}
      salva={quale ? t.conferma[quale] : t.cambiaStato}
      critico={quale === 'sospendi' || quale === 'disdici'}
      onChiudi={onChiudi}
    >
      {(opzioni) => {
        const frasi = causali(opzioni, 'cambia_stato', stato, scelta);
        const frase = frasi.find((c) => c.causale === causale) ?? frasi[0];
        return (
          <>
            <Scelte
              titolo={t.cheCosaFare}
              voci={statiPossibili(opzioni, stato).map((a) => {
                const p = passaggio(stato, a);
                return {
                  valore: a,
                  nome: p ? t.passaggi[p] : stati[a],
                  sotto: `(${t.daA(stati[stato], stati[a])})`,
                };
              })}
              scelta={scelta}
              onScegli={(a) => {
                setPresa({ da: stato, a });
                setCausale(causali(opzioni, 'cambia_stato', stato, a)[0]?.causale);
              }}
            />
            {scelta && quale && frase ? (
              <>
                <CheCosaSuccede>
                  <ElencoEffetti frasi={t.effetti[quale]} />
                  <p>{t.rapportoAParte}</p>
                </CheCosaSuccede>
                <CheCosaLeggera
                  causali={frasi}
                  causale={frase}
                  valori={t.primaEDopo(stati[stato], stati[scelta])}
                  nota={scelta === 'disdetto' ? t.soloSeRipristinata : undefined}
                  onCausale={setCausale}
                />
                <PerConfermare cambio={cambio} nome={nomeConferma} />
              </>
            ) : null}
          </>
        );
      }}
    </Attorno>
  );
}

function CambiaPiano({ scheda, intanto, onChiudi, onFatto }: Pannello) {
  const { id, piano, eccezioni, nomeConferma } = scheda.azienda;
  const [presa, setPresa] = useState<{ da: Piano; a: Piano }>();
  const [causale, setCausale] = useState('cambio_piano');
  // La scelta vale solo per il piano da cui è stata fatta: se intanto è cambiato, si rifà.
  const nuovo = presa?.da === piano ? presa.a : undefined;
  const cambio = useCambio({
    scheda,
    invia: (dati) => {
      if (nuovo === undefined) throw new Error('scelta assente');
      return chiamateCambi.piano(id, { ...dati, causale, pianoAttuale: piano, piano: nuovo });
    },
    applica: (dopo) => ({ piano: dopo }),
    onCambiato: () => {
      setPresa(undefined);
    },
    onFatto: ({ prima, dopo }) => {
      onFatto(t.daA(piani[prima], piani[dopo]));
    },
  });
  return (
    <Attorno
      intanto={intanto}
      titolo={t.cambiaPiano}
      adesso={piani[piano]}
      cambio={cambio}
      scelto={nuovo !== undefined}
      salva={t.conferma.piano}
      onChiudi={onChiudi}
    >
      {(opzioni) => {
        const frasi = causali(opzioni, 'cambia_piano');
        const frase = frasi.find((c) => c.causale === causale);
        const l = nuovo && limiti(opzioni, scheda, nuovo);
        return (
          <>
            <Scelte
              titolo={t.nuovoPiano}
              voci={PIANI.filter((p) => p !== piano).map((p) => ({ valore: p, nome: piani[p] }))}
              scelta={nuovo}
              onScegli={(a) => {
                setPresa({ da: piano, a });
              }}
            />
            {nuovo && l && frase ? (
              <>
                <CheCosaSuccede>
                  <FunzioniCambiate
                    d={differenze(opzioni, { piano, eccezioni }, { piano: nuovo, eccezioni })}
                    seUguali={t.stesseFunzioni}
                  />
                  {Object.keys(eccezioni).length > 0 ? <p>{t.eccezioniRestano}</p> : null}
                  <p>
                    {t.sedi(l.attive, l.sedi)}{' '}
                    {l.troppeSedi ? <strong>{t.troppeSedi}</strong> : null}
                  </p>
                  <p>
                    {t.file(l.occupa === null ? null : spazio(l.occupa), l.storageGb)}{' '}
                    {l.troppiFile ? <strong>{t.troppiFile}</strong> : null}
                  </p>
                </CheCosaSuccede>
                <CheCosaLeggera
                  causali={frasi}
                  causale={frase}
                  valori={t.primaEDopo(piani[piano], piani[nuovo])}
                  onCausale={setCausale}
                />
                <PerConfermare cambio={cambio} nome={nomeConferma} />
              </>
            ) : null}
          </>
        );
      }}
    </Attorno>
  );
}

type SceltaFunzione = 'piano' | 'si' | 'no';
const VALORI = { piano: null, si: true, no: false } as const;
const comeScelta = (v: boolean | undefined): SceltaFunzione =>
  v === undefined ? 'piano' : v ? 'si' : 'no';

function CambiaFunzioni({ scheda, intanto, onChiudi, onFatto }: Pannello) {
  const { id, piano, eccezioni, nomeConferma } = scheda.azienda;
  const [scelte, setScelte] = useState<Record<string, SceltaFunzione>>({});
  const [causale, setCausale] = useState('cambio_funzioni');
  const cambiate = Object.entries(scelte).filter(([f, s]) => comeScelta(eccezioni[f]) !== s);
  const nuove = Object.fromEntries(
    Object.keys(funzioni).flatMap((f) => {
      const v = VALORI[scelte[f] ?? comeScelta(eccezioni[f])];
      return v === null ? [] : [[f, v]];
    }),
  );
  const cambio = useCambio({
    scheda,
    invia: (dati) =>
      chiamateCambi.eccezioni(id, {
        ...dati,
        causale,
        eccezioniAttuali: eccezioni,
        // Solo ciò che è cambiato: il resto non si tocca.
        modifiche: Object.fromEntries(cambiate.map(([f, s]) => [f, VALORI[s]])),
      }),
    applica: (dopo) => ({ eccezioni: dopo }),
    onCambiato: () => {
      setScelte({});
    },
    onFatto: () => {
      onFatto(t.fatto);
    },
  });
  return (
    <Attorno
      intanto={intanto}
      titolo={t.cambiaFunzioni}
      adesso={it.clienti.conPiano(piani[piano])}
      cambio={cambio}
      scelto={cambiate.length > 0}
      salva={t.conferma.funzioni}
      perdeLaScelta
      onChiudi={onChiudi}
    >
      {(opzioni) => {
        const frasi = causali(opzioni, 'cambia_eccezioni');
        const frase = frasi.find((c) => c.causale === causale);
        return (
          <>
            <fieldset className="flex flex-col gap-3 md:gap-2">
              <legend className="pb-2 font-medium md:text-sm">{t.funzioniTitolo}</legend>
              {Object.entries(funzioni).map(([f, nome]) => (
                <label
                  key={f}
                  className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between md:gap-4 md:text-sm"
                >
                  <span className="min-w-0">{nome}</span>
                  <Selezione
                    className="md:w-56 md:shrink-0"
                    value={scelte[f] ?? comeScelta(eccezioni[f])}
                    onChange={(e) => {
                      const s = (['piano', 'si', 'no'] as const).find((x) => x === e.target.value);
                      if (s) setScelte((x) => ({ ...x, [f]: s }));
                    }}
                  >
                    <option value="piano">
                      {t.scelte.piano(opzioni.configPiani[piano].funzioni.includes(f))}
                    </option>
                    <option value="si">{t.scelte.si}</option>
                    <option value="no">{t.scelte.no}</option>
                  </Selezione>
                </label>
              ))}
            </fieldset>
            {cambiate.length > 0 && frase ? (
              <>
                <CheCosaSuccede>
                  <FunzioniCambiate
                    d={differenze(opzioni, { piano, eccezioni }, { piano, eccezioni: nuove })}
                    seUguali={t.nienteCambia}
                  />
                </CheCosaSuccede>
                <CheCosaLeggera
                  causali={frasi}
                  causale={frase}
                  valori={t.valoriFunzioni}
                  onCausale={setCausale}
                />
                <PerConfermare cambio={cambio} nome={nomeConferma} />
              </>
            ) : null}
          </>
        );
      }}
    </Attorno>
  );
}

const PANNELLI = { stato: CambiaStato, piano: CambiaPiano, funzioni: CambiaFunzioni };
type Quale = keyof typeof PANNELLI;

/** Stato, piano e funzioni dell'azienda, con i tre cambi (F-353). */
export function StatoEPiano({
  scheda,
  lettaIl,
}: {
  scheda: SchedaAzienda;
  /** L'istante dell'ultima lettura voluta: un aggiornamento automatico non lo cambia. */
  lettaIl: number;
}) {
  const [aperto, setAperto] = useState<Quale>();
  const [fatto, setFatto] = useState<string>();
  /**
   * Il pannello lavora sui valori letti all'apertura e manda quelli: cambiano solo con una lettura
   * voluta, come quella che chiede lui stesso dopo un rifiuto. Mai da soli mentre si sceglie.
   */
  const [vista, setVista] = useState({ scheda, lettaIl });
  if (vista.lettaIl !== lettaIl) setVista({ scheda, lettaIl });
  const { stato, piano, eccezioni } = scheda.azienda;
  const prima = vista.scheda.azienda;
  const intanto =
    prima.stato === stato && prima.piano === piano && prima.eccezioni === eccezioni
      ? undefined
      : t.cambiatoIntanto(stati[stato], piani[piano]);
  const diverse = Object.entries(eccezioni);
  const Aperto = aperto && PANNELLI[aperto];
  const pulsante = (quale: Quale, testo: string) => (
    <Pulsante
      variante="secondario"
      className="self-start"
      onClick={() => {
        setFatto(undefined);
        setVista({ scheda, lettaIl });
        setAperto(quale);
      }}
    >
      {testo}
    </Pulsante>
  );
  return (
    <Scheda className="gap-5">
      <IntestazioneScheda titolo={t.titolo} descrizione={t.descrizione} />
      {/* Sempre presente: i lettori di schermo annunciano ciò che vi compare. */}
      <p role="status" className="text-sm font-semibold empty:sr-only">
        {fatto}
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Voce nome={t.stato}>
          <StatoAzienda stato={stato} />
        </Voce>
        <Voce nome={t.piano}>{piani[piano]}</Voce>
      </dl>
      <div className="flex flex-wrap gap-2">
        {pulsante('stato', t.cambiaStato)}
        {pulsante('piano', t.cambiaPiano)}
      </div>
      <Parte titolo={t.diverse}>
        {diverse.length === 0 ? (
          <p className="text-sm text-neutro-600">{t.nessunaDiversa}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {diverse.map(([funzione, attiva]) => (
              <li key={funzione}>
                {attiva
                  ? it.scheda.dati.inPiu(nomeFunzione(funzione))
                  : it.scheda.dati.tolta(nomeFunzione(funzione))}
              </li>
            ))}
          </ul>
        )}
        {pulsante('funzioni', t.cambiaFunzioni)}
      </Parte>
      {Aperto ? (
        <Aperto
          scheda={vista.scheda}
          intanto={intanto}
          onChiudi={() => {
            setAperto(undefined);
          }}
          onFatto={(frase) => {
            setAperto(undefined);
            setFatto(frase === t.fatto ? frase : `${t.fatto} ${frase}`);
          }}
        />
      ) : null}
    </Scheda>
  );
}
