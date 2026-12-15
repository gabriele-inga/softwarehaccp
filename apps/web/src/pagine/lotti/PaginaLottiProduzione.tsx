import {
  dataLocale,
  lottoScaduto,
  STATI_INIZIALI_LOTTO,
  STATI_LOTTO_PRODUZIONE,
  UNITA_LOTTO_PRODUZIONE,
  type DatiLottoProduzione,
  type Fabbisogno,
  type LottiUtilizzabili,
  type StatoLottoProduzione,
  type UnitaLottoProduzione,
  type VoceLottoProduzione,
} from '@haccp/shared';
import {
  Avviso,
  Badge,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
  Selezione,
  type Tono,
} from '@haccp/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryConfigCodiceLotto,
  queryFabbisogno,
  queryLottiProduzione,
  queryLottiUtilizzabili,
  queryLottoProduzione,
  urlCsvLottiProduzione,
  useLottiProduzione,
} from '../../api/lotti-produzione.js';
import { queryContesto } from '../../api/query.js';
// F-300 (corsia B): composizione della ricetta, per proporre una riga per ingrediente.
import { queryRicetta } from '../../api/ricette.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { ErroreLottoProduzione } from './ErroreLottoProduzione.js';

const rotta = getRouteApi('/t/$tenantId/lotti-produzione');
const dataIt = (g: string) => g.split('-').reverse().join('/');
/** Numero all'italiana (virgola decimale), fino ai millesimi. */
const num = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 3 });
const numero = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : null);
const TONI: Record<StatoLottoProduzione, Tono> = {
  aperto: 'info',
  rilasciato: 'successo',
  bloccato: 'attenzione',
  richiamato: 'critico',
  esaurito: 'neutro',
};

/** Riga di consumo: `l:<id>` lotto ricevuto, `p:<id>` lotto di produzione. */
interface RigaConsumo {
  scelta: string;
  quantita: string;
  /** Dalla composizione della ricetta: limita le scelte all'ingrediente. */
  materiaPrimaId?: string | undefined;
  sottoRicettaId?: string | undefined;
  nome?: string | undefined;
}
const rigaVuota = (): RigaConsumo => ({ scelta: '', quantita: '' });
/** Numero da rimettere in un campo (virgola decimale, senza separatore delle migliaia). */
const numCampo = (n: number) =>
  n.toLocaleString('it-IT', { maximumFractionDigits: 3, useGrouping: false });

/** F-243: righe di consumo dalla proposta FEFO (una per lotto proposto, una vuota se nessuno). */
function righeDaFabbisogno(f: Fabbisogno): RigaConsumo[] {
  return f.righe.flatMap((r) => {
    const meta = {
      materiaPrimaId: r.materiaPrimaId ?? undefined,
      sottoRicettaId: r.sottoRicettaId ?? undefined,
      nome: r.nome,
    };
    if (r.prelievi.length === 0) return [{ ...rigaVuota(), ...meta }];
    return r.prelievi.map((p) => ({
      ...meta,
      scelta: `${p.tipo === 'materia' ? 'l' : 'p'}:${p.lottoId}`,
      quantita: numCampo(p.quantita),
    }));
  });
}

/** F-243: dosi, calcolo del fabbisogno e riepilogo per ingrediente con la mancanza. */
function ProposteFefo({
  tenantId,
  sedeId,
  ricettaId,
  quantita,
  unita,
  onProposta,
}: {
  tenantId: string;
  sedeId: string;
  ricettaId: string;
  quantita: number | null;
  unita: string;
  onProposta: (righe: RigaConsumo[]) => void;
}) {
  const { t } = useTranslation('lottiProduzione');
  const qc = useQueryClient();
  const [dosi, setDosi] = useState('');
  const [esito, setEsito] = useState<Fabbisogno | null>(null);
  const [errore, setErrore] = useState<unknown>(null);
  const [inCorso, setInCorso] = useState(false);
  const titolo = useId();

  function calcola() {
    const d = numero(dosi);
    setInCorso(true);
    setErrore(null);
    qc.fetchQuery(
      queryFabbisogno(tenantId, sedeId, {
        ricettaId,
        ...(d ? { dosi: d } : quantita ? { quantita, unita } : {}),
      }),
    ).then(
      (f) => {
        setInCorso(false);
        setEsito(f);
        if (f.dosi !== null && f.righe.length > 0) onProposta(righeDaFabbisogno(f));
      },
      (e: unknown) => {
        setInCorso(false);
        setEsito(null);
        setErrore(e);
      },
    );
  }

  return (
    <section
      aria-labelledby={titolo}
      className="flex flex-col gap-2 rounded-md border border-bordo p-3"
    >
      <h3 id={titolo} className="font-medium">
        {t('fabbisogno')}
      </h3>
      <p className="text-sm text-neutro-600">{t('spiegazioneFabbisogno')}</p>
      <Campo
        etichetta={t('dosi')}
        aiuto={t('aiutoDosi')}
        inputMode="decimal"
        value={dosi}
        onChange={(e) => {
          setDosi(e.target.value.replace(/[^\d,.]/g, ''));
        }}
      />
      <Pulsante
        type="button"
        variante="secondario"
        className="self-start"
        disabled={!ricettaId || inCorso}
        onClick={calcola}
      >
        {inCorso ? t('calcoloInCorso') : t('proponi')}
      </Pulsante>
      {errore ? <AvvisoErrore errore={errore} /> : null}
      {esito ? (
        <div aria-live="polite" className="flex flex-col gap-1 text-sm">
          {esito.righe.length === 0 ? <p>{t('nessunaComposizione')}</p> : null}
          {esito.righe.length > 0 && esito.dosi === null ? (
            <p role="note">{t('dosiNonCalcolabili')}</p>
          ) : null}
          {esito.dosi !== null ? (
            <>
              <p>{t('dosiUsate', { dosi: num(esito.dosi) })}</p>
              {esito.dosiCalcolate && !esito.resaIndicata ? <p>{t('resaNonIndicata')}</p> : null}
              <ul className="flex flex-col gap-1" data-testid="fabbisogno">
                {esito.righe.map((r) => (
                  <li key={r.posizione} className="flex flex-wrap items-center gap-2">
                    <span>
                      {t('riepilogoIngrediente', {
                        nome: r.nome,
                        quantita: num(r.quantita ?? 0),
                        unita: r.unita,
                      })}
                    </span>
                    {r.mancante > 0 ? (
                      <Badge tono="critico">
                        {t('mancante', { quantita: num(r.mancante), unita: r.unita })}
                      </Badge>
                    ) : (
                      <Badge tono="successo">{t('coperto')}</Badge>
                    )}
                    {r.esclusi.scaduti > 0 ? (
                      <span className="text-neutro-600">
                        {t('esclusiScaduti', { count: r.esclusi.scaduti })}
                      </span>
                    ) : null}
                    {r.esclusi.respinti > 0 ? (
                      <span className="text-neutro-600">
                        {t('esclusiRespinti', { count: r.esclusi.respinti })}
                      </span>
                    ) : null}
                    {r.esclusi.unitaDiverse > 0 ? (
                      <span className="text-neutro-600">
                        {t('esclusiUnita', { count: r.esclusi.unitaDiverse })}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function CampoSelezione({
  etichetta,
  children,
  value,
  onChange,
  errore,
}: {
  etichetta: string;
  children: ReactNode;
  value: string;
  onChange: (v: string) => void;
  /** Collaudo M-08: errore mostrato sotto la scelta e collegato per i lettori di schermo. */
  errore?: string | undefined;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      <Selezione
        id={id}
        value={value}
        errore={Boolean(errore)}
        aria-describedby={errore ? `${id}-errore` : undefined}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      >
        {children}
      </Selezione>
      {errore ? (
        <p id={`${id}-errore`} className="text-sm font-medium text-tono-critico">
          {errore}
        </p>
      ) : null}
    </div>
  );
}

function OpzioniLotti({
  disponibili,
  riga,
}: {
  disponibili: LottiUtilizzabili | undefined;
  riga: RigaConsumo;
}) {
  const { t } = useTranslation('lottiProduzione');
  const residuo = (r: number | null, u: string | null) =>
    r === null ? t('residuoNonIndicato') : `${num(r)} ${u ?? ''}`.trim();
  // Collaudo M-04: l'api non propone più i lotti scaduti; il filtro resta anche qui per i dati
  // già in memoria quando cambia il giorno.
  const oggi = dataLocale(new Date());
  const mp = (disponibili?.materiePrime ?? []).filter(
    (l) =>
      !riga.sottoRicettaId &&
      (!riga.materiaPrimaId || l.materiaPrimaId === riga.materiaPrimaId) &&
      !lottoScaduto(l.scadenza, oggi),
  );
  const prod = (disponibili?.produzioni ?? []).filter(
    (l) =>
      !riga.materiaPrimaId &&
      (!riga.sottoRicettaId || l.ricettaId === riga.sottoRicettaId) &&
      !lottoScaduto(l.scadenza, oggi),
  );
  return (
    <>
      <option value="">{t('scegliLotto')}</option>
      {mp.length > 0 ? (
        <optgroup label={t('lottiRicevuti')}>
          {mp.map((l) => (
            <option key={l.id} value={`l:${l.id}`}>
              {t('opzioneLottoMp', {
                materia: l.materia,
                codice: l.codice,
                residuo: residuo(l.residuo, l.unita),
              })}
            </option>
          ))}
        </optgroup>
      ) : null}
      {prod.length > 0 ? (
        <optgroup label={t('lottiProdotti')}>
          {prod.map((l) => (
            <option key={l.id} value={`p:${l.id}`}>
              {t('opzioneLottoProdotto', {
                prodotto: l.prodotto,
                codice: l.codice,
                residuo: residuo(l.residuo, l.unita),
              })}
            </option>
          ))}
        </optgroup>
      ) : null}
    </>
  );
}

function NuovoLotto({
  tenantId,
  sedeId,
  approva,
}: {
  tenantId: string;
  sedeId: string;
  /** Senza approvazione un lotto non nasce «rilasciato» (F-211, verificato dall'api). */
  approva: boolean;
}) {
  const { t } = useTranslation('lottiProduzione');
  const config = useQuery(queryConfigCodiceLotto(tenantId));
  const disponibili = useQuery(queryLottiUtilizzabili(tenantId, sedeId));
  const { crea } = useLottiProduzione(tenantId, sedeId);
  const qc = useQueryClient();
  const [ricettaId, setRicettaId] = useState('');
  const [prodottoIl, setProdottoIl] = useState(() => dataLocale(new Date()));
  const [quantita, setQuantita] = useState('');
  const [unita, setUnita] = useState<UnitaLottoProduzione>('kg');
  const [codice, setCodice] = useState('');
  const [scadenza, setScadenza] = useState('');
  const [tipoScadenza, setTipoScadenza] = useState<'scadenza' | 'tmc'>('scadenza');
  const [confezioni, setConfezioni] = useState('');
  const [linea, setLinea] = useState('');
  const [stato, setStato] = useState<(typeof STATI_INIZIALI_LOTTO)[number]>('aperto');
  const [note, setNote] = useState('');
  const [righe, setRighe] = useState<RigaConsumo[]>([rigaVuota()]);
  const ultimaRicetta = useRef('');
  // Collaudo M-08: errori delle righe dopo il primo invio; senza lotti consumati serve la
  // conferma esplicita (la casella), perché la tracciabilità a monte resterebbe vuota.
  const [tentato, setTentato] = useState(false);
  const [senzaConsumiConfermato, setSenzaConsumiConfermato] = useState(false);
  const erroreRiga = (r: RigaConsumo) =>
    !tentato
      ? {}
      : !r.scelta && numero(r.quantita)
        ? { lotto: t('erroreLottoMancante') }
        : r.scelta && !numero(r.quantita)
          ? { quantita: t('erroreQuantitaMancante') }
          : {};
  const nessunConsumo = !righe.some((r) => r.scelta && numero(r.quantita));

  function scegliProdotto(id: string) {
    setRicettaId(id);
    ultimaRicetta.current = id;
    setRighe([rigaVuota()]);
    if (!id) return;
    void qc.fetchQuery(queryRicetta(tenantId, id)).then(
      (d) => {
        // Una risposta arrivata dopo il cambio di prodotto non vale più.
        if (ultimaRicetta.current !== id || d.composizione.length === 0) return;
        setRighe(
          d.composizione.map((c) => ({
            ...rigaVuota(),
            materiaPrimaId: c.materiaPrimaId ?? undefined,
            sottoRicettaId: c.sottoRicettaId ?? undefined,
            nome: c.nome,
          })),
        );
      },
      () => undefined,
    );
  }
  const cambiaRiga = (i: number, v: Partial<RigaConsumo>) => {
    setRighe((r) => r.map((x, j) => (j === i ? { ...x, ...v } : x)));
  };

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    const q = numero(quantita);
    if (!ricettaId || !q) return;
    // Collaudo M-08: niente quantità senza lotto (o lotto senza quantità) ignorata in silenzio.
    if (righe.some((r) => Boolean(r.scelta) !== Boolean(numero(r.quantita)))) return;
    if (nessunConsumo && !senzaConsumiConfermato) return;
    const consumi: DatiLottoProduzione['consumi'] = righe
      .filter((r) => r.scelta && numero(r.quantita))
      .map((r) => {
        const qt = numero(r.quantita) ?? 0;
        return r.scelta.startsWith('l:')
          ? { lottoId: r.scelta.slice(2), quantita: qt }
          : { lottoProduzioneId: r.scelta.slice(2), quantita: qt };
      });
    crea.mutate(
      {
        ricettaId,
        prodottoIl,
        quantita: q,
        unita,
        codice: codice.trim() || null,
        scadenza: scadenza || null,
        tipoScadenza: scadenza ? tipoScadenza : null,
        confezioni: numero(confezioni),
        linea: linea.trim() || null,
        stato,
        note: note.trim() || null,
        consumi,
      },
      {
        onSuccess: () => {
          setRicettaId('');
          ultimaRicetta.current = '';
          setQuantita('');
          setCodice('');
          setScadenza('');
          setConfezioni('');
          setNote('');
          setRighe([rigaVuota()]);
          setTentato(false);
          setSenzaConsumiConfermato(false);
        },
      },
    );
  }

  const prodotti = config.data?.prodotti ?? [];
  const formato = config.data?.formato;
  return (
    <Scheda>
      <form
        noValidate
        onSubmit={invia}
        className="flex flex-col gap-3"
        aria-labelledby="titolo-nuovo-lotto"
      >
        <h2 id="titolo-nuovo-lotto" className="text-titolo-sezione">
          {t('nuovo')}
        </h2>
        {crea.isSuccess ? <AvvisoOk>{t('salvato', { codice: crea.data.codice })}</AvvisoOk> : null}
        {config.isSuccess && prodotti.length === 0 ? <p>{t('nessunProdotto')}</p> : null}
        <CampoSelezione etichetta={t('prodotto')} value={ricettaId} onChange={scegliProdotto}>
          <option value="">{t('scegliProdotto')}</option>
          {prodotti.map((p) => (
            <option key={p.ricettaId} value={p.ricettaId}>
              {p.codice ? `${p.nome} (${p.codice})` : p.nome}
            </option>
          ))}
        </CampoSelezione>
        <div className="grid grid-cols-2 gap-3">
          <Campo
            etichetta={t('quantita')}
            inputMode="decimal"
            value={quantita}
            onChange={(e) => {
              setQuantita(e.target.value.replace(/[^\d,.]/g, ''));
            }}
          />
          <CampoSelezione
            etichetta={t('unita')}
            value={unita}
            onChange={(v) => {
              setUnita(v as UnitaLottoProduzione);
            }}
          >
            {UNITA_LOTTO_PRODUZIONE.map((u) => (
              <option key={u} value={u}>
                {t(`unitaValori.${u}`)}
              </option>
            ))}
          </CampoSelezione>
        </div>
        <Campo
          etichetta={t('prodottoIl')}
          type="date"
          value={prodottoIl}
          onChange={(e) => {
            setProdottoIl(e.target.value);
          }}
        />
        <Campo
          etichetta={t('codice')}
          aiuto={
            formato
              ? t('aiutoCodiceFormato', {
                  formato: formato.formato,
                  interpolation: { escapeValue: false },
                })
              : t('aiutoCodiceSenzaFormato')
          }
          value={codice}
          spellCheck={false}
          autoCapitalize="characters"
          onChange={(e) => {
            setCodice(e.target.value);
          }}
        />
        <Campo
          etichetta={t('scadenza')}
          aiuto={t('aiutoScadenza')}
          type="date"
          value={scadenza}
          onChange={(e) => {
            setScadenza(e.target.value);
          }}
        />
        {scadenza ? (
          <CampoSelezione
            etichetta={t('tipoScadenza')}
            value={tipoScadenza}
            onChange={(v) => {
              setTipoScadenza(v as 'scadenza' | 'tmc');
            }}
          >
            <option value="scadenza">{t('tipiScadenza.scadenza')}</option>
            <option value="tmc">{t('tipiScadenza.tmc')}</option>
          </CampoSelezione>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <Campo
            etichetta={t('confezioni')}
            inputMode="numeric"
            value={confezioni}
            onChange={(e) => {
              setConfezioni(e.target.value.replace(/\D/g, ''));
            }}
          />
          <Campo
            etichetta={t('linea')}
            value={linea}
            onChange={(e) => {
              setLinea(e.target.value);
            }}
          />
        </div>
        <CampoSelezione
          etichetta={t('stato')}
          value={stato}
          onChange={(v) => {
            setStato(v as (typeof STATI_INIZIALI_LOTTO)[number]);
          }}
        >
          {STATI_INIZIALI_LOTTO.filter((s) => approva || s !== 'rilasciato').map((s) => (
            <option key={s} value={s}>
              {t(`stati.${s}`)}
            </option>
          ))}
        </CampoSelezione>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 font-medium">{t('consumi')}</legend>
          <p className="text-sm text-neutro-600">{t('spiegazioneConsumi')}</p>
          {ricettaId ? (
            <ProposteFefo
              key={ricettaId}
              tenantId={tenantId}
              sedeId={sedeId}
              ricettaId={ricettaId}
              quantita={numero(quantita)}
              unita={unita}
              onProposta={setRighe}
            />
          ) : null}
          {righe.map((r, i) => (
            <div
              key={i}
              className="flex flex-col gap-2 rounded-md border border-bordo p-3"
              data-testid="riga-consumo"
            >
              <CampoSelezione
                etichetta={r.nome ?? t('ingrediente', { n: i + 1 })}
                value={r.scelta}
                errore={erroreRiga(r).lotto}
                onChange={(v) => {
                  cambiaRiga(i, { scelta: v });
                }}
              >
                <OpzioniLotti disponibili={disponibili.data} riga={r} />
              </CampoSelezione>
              <div className="flex items-end gap-2">
                <Campo
                  className="flex-1"
                  etichetta={t('quantitaPrelevata')}
                  inputMode="decimal"
                  errori={erroreRiga(r).quantita ? [erroreRiga(r).quantita ?? ''] : undefined}
                  value={r.quantita}
                  onChange={(e) => {
                    cambiaRiga(i, { quantita: e.target.value.replace(/[^\d,.]/g, '') });
                  }}
                />
                {righe.length > 1 ? (
                  <Pulsante
                    type="button"
                    variante="fantasma"
                    onClick={() => {
                      setRighe((x) => x.filter((_, j) => j !== i));
                    }}
                  >
                    {t('togli')}
                  </Pulsante>
                ) : null}
              </div>
            </div>
          ))}
          <button
            type="button"
            className="min-h-tocco self-start font-medium text-accento underline"
            onClick={() => {
              setRighe((x) => [...x, rigaVuota()]);
            }}
          >
            {t('altroLotto')}
          </button>
        </fieldset>
        <Campo
          etichetta={t('note')}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
          }}
        />
        {tentato && ricettaId && nessunConsumo ? (
          <Avviso tono="attenzione">
            <p>{t('senzaConsumi')}</p>
            <label className="mt-2 flex min-h-tocco items-center gap-3 font-medium">
              <input
                type="checkbox"
                className="size-5"
                checked={senzaConsumiConfermato}
                onChange={(e) => {
                  setSenzaConsumiConfermato(e.target.checked);
                }}
              />
              <span>{t('confermaSenzaConsumi')}</span>
            </label>
          </Avviso>
        ) : null}
        {crea.error ? <ErroreLottoProduzione errore={crea.error} /> : null}
        <InviaModulo inCorso={crea.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
      </form>
    </Scheda>
  );
}

function DettaglioLotto({
  tenantId,
  sedeId,
  lotto,
  approva,
}: {
  tenantId: string;
  sedeId: string;
  lotto: VoceLottoProduzione;
  approva: boolean;
}) {
  const { t } = useTranslation('lottiProduzione');
  const dettaglio = useQuery(queryLottoProduzione(tenantId, sedeId, lotto.id));
  const { stato, elimina } = useLottiProduzione(tenantId, sedeId);
  const [nuovoStato, setNuovoStato] = useState<StatoLottoProduzione>(lotto.stato);
  return (
    <div className="mt-2 flex flex-col gap-3 rounded-md bg-superficie-tenue p-3">
      <h3 className="font-medium">{t('consumiDi')}</h3>
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {dettaglio.data?.consumi.length === 0 ? <p>{t('nessunConsumo')}</p> : null}
      <ul className="flex flex-col gap-1 text-sm empty:hidden">
        {dettaglio.data?.consumi.map((c) => (
          <li key={`${c.lottoId ?? ''}${c.lottoProduzioneId ?? ''}`}>
            {t('consumo', {
              nome: c.nome,
              codice: c.codice,
              quantita: num(c.quantita),
              unita: c.unita ?? '',
            })}
            {c.fornitore ? ` · ${t('fornitore', { nome: c.fornitore })}` : null}
          </li>
        ))}
      </ul>
      {/* F-207: costo effettivo dai lotti consumati (solo a chi vede i costi). */}
      {dettaglio.data?.costoEffettivo !== undefined ? (
        <p className="text-sm">
          {dettaglio.data.costoEffettivo === null
            ? t('costoEffettivoIncompleto')
            : t('costoEffettivo', {
                costo: dettaglio.data.costoEffettivo.toLocaleString('it-IT', {
                  style: 'currency',
                  currency: 'EUR',
                }),
                unita: lotto.unita,
              })}
        </p>
      ) : null}
      {/* F-205: spedizioni del lotto ai clienti (a valle). */}
      <h3 className="font-medium">{t('spedizioniDi')}</h3>
      {dettaglio.data?.spedizioni.length === 0 ? <p>{t('nessunaSpedizione')}</p> : null}
      <ul className="flex flex-col gap-1 text-sm empty:hidden">
        {dettaglio.data?.spedizioni.map((s) => (
          <li key={s.spedizioneId}>
            {t('spedizione', {
              data: dataIt(s.speditaIl),
              cliente: s.citta ? `${s.cliente} (${s.citta})` : s.cliente,
              quantita: num(s.quantita),
              unita: t(`unitaValori.${lotto.unita}`),
            })}
            {s.documento ? ` · ${t('documentoSpedizione', { documento: s.documento })}` : null}
          </li>
        ))}
      </ul>
      {/* F-206: albero completo fino ai clienti, simulazione di richiamo e blocco. */}
      <Link
        to="/t/$tenantId/tracciabilita/clienti"
        params={{ tenantId }}
        search={{ produzione: lotto.id }}
        className="flex min-h-tocco items-center self-start font-medium text-accento underline"
      >
        {t('alberoClienti')}
      </Link>
      {lotto.note ? <p className="text-sm">{lotto.note}</p> : null}
      <p className="text-sm text-neutro-600">{t('operatore', { nome: lotto.operatore })}</p>
      {approva ? (
        <>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <CampoSelezione
                etichetta={t('cambiaStato')}
                value={nuovoStato}
                onChange={(v) => {
                  setNuovoStato(v as StatoLottoProduzione);
                }}
              >
                {STATI_LOTTO_PRODUZIONE.map((s) => (
                  <option key={s} value={s}>
                    {t(`stati.${s}`)}
                  </option>
                ))}
              </CampoSelezione>
            </div>
            <Pulsante
              type="button"
              variante="secondario"
              disabled={stato.isPending || nuovoStato === lotto.stato}
              onClick={() => {
                stato.mutate({ id: lotto.id, stato: nuovoStato });
              }}
            >
              {t('applicaStato')}
            </Pulsante>
          </div>
          {stato.error ? <ErroreLottoProduzione errore={stato.error} /> : null}
          {lotto.riusi > 0 || lotto.numeroSpedizioni > 0 ? (
            <p className="text-sm text-neutro-600">
              {lotto.riusi > 0 ? t('nonEliminabile') : t('nonEliminabileSpedito')}
            </p>
          ) : (
            <Pulsante
              type="button"
              variante="critico"
              className="self-start"
              disabled={elimina.isPending}
              onClick={() => {
                if (window.confirm(t('confermaElimina', { codice: lotto.codice })))
                  elimina.mutate(lotto.id);
              }}
            >
              {t('elimina')}
            </Pulsante>
          )}
          {elimina.error ? <ErroreLottoProduzione errore={elimina.error} /> : null}
        </>
      ) : null}
    </div>
  );
}

function RigaLotto({
  tenantId,
  sedeId,
  lotto,
  approva,
}: {
  tenantId: string;
  sedeId: string;
  lotto: VoceLottoProduzione;
  approva: boolean;
}) {
  const { t } = useTranslation('lottiProduzione');
  const [aperto, setAperto] = useState(false);
  const dettagli = [
    lotto.scadenza ? t('rigaScadenza', { data: dataIt(lotto.scadenza) }) : null,
    lotto.linea ? t('rigaLinea', { linea: lotto.linea }) : null,
    lotto.confezioni ? t('rigaConfezioni', { count: lotto.confezioni }) : null,
  ].filter(Boolean);
  return (
    <li className="flex flex-col gap-1 px-4 py-3" data-testid="lotto-produzione">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono font-medium">{lotto.codice}</span>
        <Badge tono={TONI[lotto.statoEffettivo]}>{t(`stati.${lotto.statoEffettivo}`)}</Badge>
      </div>
      <span>
        {lotto.codiceProdotto ? `${lotto.prodotto} (${lotto.codiceProdotto})` : lotto.prodotto}
      </span>
      <span className="text-sm text-neutro-600">
        {t('riga', {
          data: dataIt(lotto.prodottoIl),
          quantita: num(lotto.quantita),
          unita: t(`unitaValori.${lotto.unita}`),
          residuo: num(lotto.residuo),
        })}
      </span>
      {dettagli.length > 0 ? (
        <span className="text-sm text-neutro-600">{dettagli.join(' · ')}</span>
      ) : null}
      <button
        type="button"
        className="flex min-h-tocco items-center self-start font-medium text-accento underline"
        aria-expanded={aperto}
        onClick={() => {
          setAperto((a) => !a);
        }}
      >
        {aperto ? t('nascondi') : t('dettagli')}
      </button>
      {aperto ? (
        <DettaglioLotto tenantId={tenantId} sedeId={sedeId} lotto={lotto} approva={approva} />
      ) : null}
    </li>
  );
}

/** F-204: lotti di produzione della sede con codice da formato configurabile. */
export function PaginaLottiProduzione() {
  const { t } = useTranslation('lottiProduzione');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const [filtroStato, setFiltroStato] = useState<StatoLottoProduzione | ''>('');
  const [cerca, setCerca] = useState('');
  const elenco = useQuery({
    ...queryLottiProduzione(tenantId, sede?.id ?? '', {
      stato: filtroStato || undefined,
      cerca: cerca.trim() || undefined,
    }),
    enabled: sede !== undefined,
  });
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.produzione.livello ?? 'nessuno');
  const approva = permessi?.produzione.approvazione ?? false;
  const filtrato = Boolean(filtroStato || cerca.trim());
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
      {permessi && permessi.config_registri.livello !== 'nessuno' ? (
        <Link
          to="/t/$tenantId/codici-lotto"
          params={{ tenantId }}
          className="flex min-h-tocco items-center self-start font-medium text-accento underline"
        >
          {t('impostaCodici')}
        </Link>
      ) : null}
      {scrive && sede ? (
        <NuovoLotto tenantId={tenantId} sedeId={sede.id} approva={approva} />
      ) : null}
      <Scheda spaziatura="nessuno" className="overflow-hidden">
        <div className="flex flex-col gap-3 p-4">
          <IntestazioneScheda titolo={t('titolo')} />
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoSelezione
              etichetta={t('filtroStato')}
              value={filtroStato}
              onChange={(v) => {
                setFiltroStato(v as StatoLottoProduzione | '');
              }}
            >
              <option value="">{t('tuttiStati')}</option>
              {STATI_LOTTO_PRODUZIONE.map((s) => (
                <option key={s} value={s}>
                  {t(`stati.${s}`)}
                </option>
              ))}
            </CampoSelezione>
            <Campo
              etichetta={t('cerca')}
              type="search"
              value={cerca}
              onChange={(e) => {
                setCerca(e.target.value);
              }}
            />
          </div>
          {sede ? (
            // F-237: il CSV si apre nel visualizzatore, da cui si scarica.
            <ApriFile
              sorgente={sorgenteUrl(t('titolo'), urlCsvLottiProduzione(tenantId, sede.id))}
              className="flex min-h-tocco items-center self-start font-medium text-accento underline"
            >
              {t('scaricaCsv')}
            </ApriFile>
          ) : null}
        </div>
        {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
        {elenco.data?.lotti.length === 0 ? (
          <p className="px-4 pb-4 text-neutro-600">
            {filtrato ? t('nessunoFiltro') : t('nessuno')}
          </p>
        ) : null}
        <ElencoRighe>
          {sede
            ? elenco.data?.lotti.map((l) => (
                <RigaLotto
                  key={`${l.id}:${l.stato}:${String(l.residuo)}`}
                  tenantId={tenantId}
                  sedeId={sede.id}
                  lotto={l}
                  approva={approva}
                />
              ))
            : null}
        </ElencoRighe>
      </Scheda>
    </ContenitorePagina>
  );
}
