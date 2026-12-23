import {
  numeroOppureNull,
  erroreMercato,
  FORMATI_ETICHETTA,
  LINGUE_MERCATO,
  LAYOUT_STANDARD,
  MERCATI_VENDITA,
  adattaEtichetta,
  etichettaVuota,
  FORMATI_SENZA_CODICE,
  formatoAdattabile,
  LIMITI_MISURE_ETICHETTA,
  MISURE_FORMATO_ETICHETTA,
  gtinValido,
  TIPI_CODICE_ETICHETTA,
  TIPI_DATA_ETICHETTA,
  UNITA_QUANTITA_NETTA,
  type DatiEtichetta,
  type FormatoEtichetta,
  type LinguaEtichetta,
  type MercatoVendita,
  type PaeseProduzione,
  type StampaEtichetta,
  type TipoCodiceEtichetta,
  type TipoDataEtichetta,
  dataLocale,
  DENSITA_MAX,
  type BaseNutrizione,
  type PaeseMarchio,
} from '@haccp/shared';
import {
  AreaTesto,
  Avviso,
  ContenitorePagina,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { FileText, Globe, Languages, ListOrdered } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryEtichetta,
  queryLayoutEtichetta,
  urlQrPaginaPubblica,
  usePaginaPubblica,
  useSalvaEtichetta,
} from '../../api/etichette.js';
import { ErroreApi } from '../../api/errori.js';
import { queryContesto } from '../../api/query.js';
import { queryRicetta } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { Campo } from '../../componenti/Campo.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { useEsportaPdf } from '../../componenti/elenco/useEsportaPdf.js';
import { AvvisoOk } from '../accesso/comune.js';
import { useCollegamentiRicetta } from '../ricette/collegamenti.js';
import { Anteprima } from './Anteprima.js';
import { CampiMisure } from './CampiMisure.js';
import { CampiBaseNutrizione, CampiStabilimento } from './CampiStabilimento.js';
import { CampiVendita } from './CampiVendita.js';
import { StampeEtichetta } from './StampeEtichetta.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/ricette/$ricettaId/etichetta');

/** F-408: lettore unico dei numeri («1.000» = 1000, «1e3» non valido). Testo numerico → numero (accetta la virgola), `null` se vuoto, `NaN` se errato. */
function numero(testo: string): number | null {
  return numeroOppureNull(testo);
}
const testoDi = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));
// F-334: il giorno di oggi in Italia, non in UTC (tra mezzanotte e l'una/le due cambia).
const oggi = () => dataLocale(new Date());

/** Misure scritte a mano, `null` se fuori dai limiti del foglio. */
function misureValide(larghezza: string, altezza: string) {
  const l = numero(larghezza);
  const a = numero(altezza);
  const L = LIMITI_MISURE_ETICHETTA;
  const dentro = (n: number | null, max: number): n is number =>
    n !== null && Number.isFinite(n) && n >= L.minMm && n <= max;
  return dentro(l, L.larghezzaMaxMm) && dentro(a, L.altezzaMaxMm)
    ? { larghezzaMm: l, altezzaMm: a }
    : null;
}

/** Modelli che si possono stampare per il paese di vendita (F-337). */
const formatiPer = (mercato: MercatoVendita) =>
  FORMATI_ETICHETTA.filter(
    (formato) => !erroreMercato({ mercato, lingua: LINGUE_MERCATO[mercato][0], formato }),
  );

/**
 * F-304: etichetta UE del prodotto: dati compilati dall'operatore (nessuna durata predefinita),
 * anteprima con ingredienti in ordine di peso e allergeni in grassetto, PDF con lotto e data.
 */
export function PaginaEtichetta() {
  const { t } = useTranslation('etichette');
  const { tenantId, ricettaId } = rotta.useParams();
  const [stampa, setStampa] = useState({
    lotto: '',
    dataProduzione: oggi(),
    formato: 'completo' as FormatoEtichetta,
    pesoNetto: '',
    prezzoKg: '',
    codice: 'nessuno' as TipoCodiceEtichetta,
    lingua: 'it' as LinguaEtichetta,
    mercato: 'ue' as MercatoVendita,
    larghezza: '',
    altezza: '',
    confezionePiccola: false,
  });
  // Parametri validi della stampa: i numeri errati non si inviano.
  const peso = numero(stampa.pesoNetto);
  const prezzo = numero(stampa.prezzoKg);
  const conPeso = stampa.formato === 'peso_variabile';
  const conPrezzo = conPeso || stampa.formato === 'sfuso';
  const conCodice = !FORMATI_SENZA_CODICE.includes(stampa.formato);
  const parametri: StampaEtichetta & { lotto?: string; dataProduzione?: string } = {
    formato: stampa.formato,
    ...(stampa.lingua !== 'it' ? { lingua: stampa.lingua } : {}),
    ...(stampa.mercato !== 'ue' ? { mercato: stampa.mercato } : {}),
    ...(conCodice && stampa.codice !== 'nessuno' ? { codice: stampa.codice } : {}),
    ...(stampa.lotto.trim() ? { lotto: stampa.lotto.trim() } : {}),
    ...(stampa.dataProduzione ? { dataProduzione: stampa.dataProduzione } : {}),
    ...(conPeso && peso !== null && Number.isFinite(peso) && peso > 0 ? { pesoNettoG: peso } : {}),
    ...(conPrezzo && prezzo !== null && Number.isFinite(prezzo) && prezzo >= 0
      ? { prezzoKg: prezzo }
      : {}),
  };
  const numeriErrati =
    (conPeso && peso !== null && !(Number.isFinite(peso) && peso > 0)) ||
    (conPrezzo && prezzo !== null && !(Number.isFinite(prezzo) && prezzo >= 0));
  const ricetta = useQuery(queryRicetta(tenantId, ricettaId));
  const etichetta = useQuery(queryEtichetta(tenantId, ricettaId, parametri));
  const contesto = useQuery(queryContesto(tenantId));
  const layout = useQuery(queryLayoutEtichetta(tenantId));
  const puoConfigurare = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  // Cambiando paese restano la lingua e il modello scelti, se lì vanno bene.
  const cambiaMercato = (mercato: MercatoVendita) => {
    setStampa((s) => {
      const lingue = LINGUE_MERCATO[mercato];
      const lingua = lingue.includes(s.lingua) ? s.lingua : (lingue[0] ?? 'it');
      const formato = formatiPer(mercato).includes(s.formato) ? s.formato : 'completo';
      return { ...s, mercato, lingua, formato };
    });
  };
  const pdf = useEsportaPdf(tenantId);
  const collegamenti = useCollegamentiRicetta(tenantId);
  // F-336: i modelli che si adattano prendono le misure del supporto.
  const opzioni = {
    ordine: (layout.data ?? LAYOUT_STANDARD).ordine,
    scala: (layout.data ?? LAYOUT_STANDARD).scala,
    confezionePiccola: stampa.confezionePiccola,
  };
  const adattabile = formatoAdattabile(stampa.formato);
  const misure = adattabile ? misureValide(stampa.larghezza, stampa.altezza) : null;
  // Cambiando formato resta per un attimo l'anteprima precedente: si aspetta quella nuova.
  const anteprima = etichetta.data?.anteprima;
  const esito = !misure
    ? null
    : anteprima?.formato === stampa.formato
      ? adattaEtichetta(anteprima, misure, opzioni)
      : undefined;
  const vuota = anteprima ? etichettaVuota(anteprima) : false;
  const nonProdotto =
    etichetta.error instanceof ErroreApi && etichetta.error.codice === 'NON_PRODOTTO';
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo', { nome: ricetta.data?.nome ?? '' })}
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={<Link to="/t/$tenantId/impostazioni/ricette" params={{ tenantId }} />}
          />
        }
        azioni={
          etichetta.data ? (
            <AzioniPagina
              azioni={[
                {
                  id: 'traduzioni',
                  Icona: Languages,
                  etichetta: t('traduzioni.apri'),
                  spiegazione: t('spiegazioni.traduzioni'),
                  collegamento: (
                    <Link
                      to="/t/$tenantId/impostazioni/ricette/$ricettaId/traduzioni"
                      params={{ tenantId, ricettaId }}
                    />
                  ),
                },
                {
                  id: 'esportazione',
                  Icona: Globe,
                  etichetta: t('esportazione.apri'),
                  spiegazione: t('spiegazioni.esportazione'),
                  collegamento: (
                    <Link
                      to="/t/$tenantId/impostazioni/ricette/$ricettaId/etichetta-export"
                      params={{ tenantId, ricettaId }}
                    />
                  ),
                },
                ...(puoConfigurare
                  ? [
                      {
                        id: 'impaginazione',
                        Icona: ListOrdered,
                        etichetta: t('impaginazione.apri'),
                        spiegazione: t('spiegazioni.impaginazione'),
                        collegamento: (
                          <Link
                            to="/t/$tenantId/impostazioni/etichette/impaginazione"
                            params={{ tenantId }}
                          />
                        ),
                      },
                    ]
                  : []),
                ...collegamenti({ id: ricettaId, tipo: 'prodotto' }).filter(
                  (a) => a.id !== 'etichetta',
                ),
              ]}
            >
              <Pulsante
                disabled={pdf.inCorso || (adattabile && (vuota || !esito?.entra))}
                onClick={() => {
                  pdf.chiedi(
                    {
                      tipo: 'etichetta_prodotto',
                      ricettaId,
                      ...parametri,
                      ...(misure ? { ...misure, confezionePiccola: stampa.confezionePiccola } : {}),
                    },
                    t('titolo', { nome: ricetta.data?.nome ?? '' }),
                  );
                }}
              >
                <FileText aria-hidden="true" className="size-4" />
                {t('scaricaPdf')}
              </Pulsante>
            </AzioniPagina>
          ) : null
        }
      />
      {pdf.esito}
      <Avviso tono="attenzione">
        <p>{t('avvertenza')}</p>
      </Avviso>
      {nonProdotto ? <p role="alert">{t('nonProdotto')}</p> : null}
      {etichetta.error && !nonProdotto ? <AvvisoErrore errore={etichetta.error} /> : null}
      {etichetta.data ? (
        // F-266: ciò che si usa ogni giorno (lotto, formato, anteprima) viene prima nel documento e
        // da 1024 px sta a destra, fermo, mentre a sinistra scorrono i dati.
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_27rem]">
          <section
            className="flex min-w-0 flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda lg:sticky lg:top-22 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto"
            aria-labelledby="stampa-etichetta"
          >
            <h2 id="stampa-etichetta" className="text-titolo-sezione">
              {t('stampa')}
            </h2>
            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="font-medium md:text-sm">{t('vendita.paese')}</span>
                <Selezione
                  value={stampa.mercato}
                  onChange={(e) => {
                    cambiaMercato(e.target.value as MercatoVendita);
                  }}
                >
                  {MERCATI_VENDITA.map((m) => (
                    <option key={m} value={m}>
                      {t(`vendita.mercati.${m}`)}
                    </option>
                  ))}
                </Selezione>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium md:text-sm">{t('traduzioni.lingua')}</span>
                <Selezione
                  value={stampa.lingua}
                  onChange={(e) => {
                    const lingua = e.target.value as LinguaEtichetta;
                    setStampa((s) => ({ ...s, lingua }));
                  }}
                >
                  {LINGUE_MERCATO[stampa.mercato].map((l) => (
                    <option key={l} value={l}>
                      {t(`traduzioni.lingue.${l}`)}
                    </option>
                  ))}
                </Selezione>
              </label>
              {stampa.mercato !== 'ue' ? (
                <p className="text-sm text-neutro-600 sm:col-span-2">
                  {t(`vendita.note.${stampa.mercato}`)}
                </p>
              ) : null}
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-medium md:text-sm">{t('formato')}</span>
                <Selezione
                  value={stampa.formato}
                  onChange={(e) => {
                    const formato = e.target.value as FormatoEtichetta;
                    const base = MISURE_FORMATO_ETICHETTA[formato];
                    setStampa((s) => ({
                      ...s,
                      formato,
                      larghezza: testoDi(base.larghezzaMm),
                      altezza: testoDi(base.altezzaMm),
                    }));
                  }}
                >
                  {formatiPer(stampa.mercato).map((f) => (
                    <option key={f} value={f}>
                      {t(`formati.${f}`)}
                    </option>
                  ))}
                </Selezione>
              </label>
              {conCodice ? (
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-medium md:text-sm">{t('codice')}</span>
                  <Selezione
                    value={stampa.codice}
                    onChange={(e) => {
                      const codice = e.target.value as TipoCodiceEtichetta;
                      setStampa((s) => ({ ...s, codice }));
                    }}
                  >
                    {TIPI_CODICE_ETICHETTA.map((c) => (
                      <option key={c} value={c}>
                        {t(`codici.${c}`)}
                      </option>
                    ))}
                  </Selezione>
                </label>
              ) : null}
              {conPeso ? (
                <Campo
                  etichetta={t('pesoNetto')}
                  inputMode="decimal"
                  value={stampa.pesoNetto}
                  onChange={(e) => {
                    setStampa((s) => ({ ...s, pesoNetto: e.target.value }));
                  }}
                />
              ) : null}
              {conPrezzo ? (
                <Campo
                  etichetta={t('prezzoKg')}
                  inputMode="decimal"
                  value={stampa.prezzoKg}
                  onChange={(e) => {
                    setStampa((s) => ({ ...s, prezzoKg: e.target.value }));
                  }}
                />
              ) : null}
              <Campo
                etichetta={t('lotto')}
                value={stampa.lotto}
                maxLength={40}
                onChange={(e) => {
                  setStampa((s) => ({ ...s, lotto: e.target.value }));
                }}
              />
              <Campo
                etichetta={t('dataProduzione')}
                type="date"
                value={stampa.dataProduzione}
                onChange={(e) => {
                  setStampa((s) => ({ ...s, dataProduzione: e.target.value }));
                }}
              />
            </div>
            {numeriErrati ? (
              <p role="alert" className="text-sm font-medium text-tono-critico">
                {t('errori.numero')}
              </p>
            ) : null}
            {adattabile ? (
              <CampiMisure
                formato={stampa.formato}
                valori={stampa}
                esito={esito}
                vuota={vuota}
                onCambia={(nuovi) => {
                  setStampa((s) => ({ ...s, ...nuovi }));
                }}
              />
            ) : null}
            <Anteprima
              e={etichetta.data.anteprima}
              layout={layout.data ?? LAYOUT_STANDARD}
              adattamento={esito?.entra ? esito.adattamento : undefined}
            />
          </section>
          <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
            <ModuloEtichetta
              key={etichetta.data.ricettaId}
              tenantId={tenantId}
              ricettaId={ricettaId}
              dati={etichetta.data.dati}
              righe={etichetta.data.righe}
              proposte={etichetta.data.proposte}
              mercato={stampa.mercato}
              puoScrivere={['scrittura', 'gestione'].includes(
                contesto.data?.permessi.config_registri.livello ?? 'nessuno',
              )}
            />
            <StampeEtichetta
              tenantId={tenantId}
              ricettaId={ricettaId}
              parametri={parametri}
              etichetta={etichetta.data.anteprima}
              opzioni={opzioni}
              puoStampare={['scrittura', 'gestione'].includes(
                contesto.data?.permessi.export.livello ?? 'nessuno',
              )}
            />
            <PaginaPubblica
              tenantId={tenantId}
              ricettaId={ricettaId}
              salvata={etichetta.data.salvata}
              pubblica={etichetta.data.pubblica}
              puoScrivere={['scrittura', 'gestione'].includes(
                contesto.data?.permessi.config_registri.livello ?? 'nessuno',
              )}
            />
          </div>
        </div>
      ) : null}
    </ContenitorePagina>
  );
}

/** F-309: link pubblico del prodotto (e-label) con il suo QR; attivabile, rigenerabile, spegnibile. */
function PaginaPubblica(props: {
  tenantId: string;
  ricettaId: string;
  salvata: boolean;
  pubblica: { token: string; dal: string } | null;
  puoScrivere: boolean;
}) {
  const { t } = useTranslation('etichette');
  const imposta = usePaginaPubblica(props.tenantId, props.ricettaId);
  const p = props.pubblica;
  const link = p ? `${window.location.origin}/e?t=${p.token}` : null;
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
      aria-labelledby="pagina-pubblica"
    >
      <h2 id="pagina-pubblica" className="text-titolo-sezione">
        {t('pubblica.titolo')}
      </h2>
      <p className="text-sm text-neutro-600">{t('pubblica.spiegazione')}</p>
      {p && link ? (
        <>
          <p>
            {t('pubblica.attiva', { data: new Date(p.dal).toLocaleDateString('it-IT') })}{' '}
            <a href={link} target="_blank" rel="noreferrer" className="break-all underline">
              {link}
            </a>
          </p>
          <img
            src={urlQrPaginaPubblica(props.tenantId, props.ricettaId, p.token)}
            alt={t('pubblica.qr')}
            className="h-40 w-40 border border-neutro-300 bg-superficie tema-chiaro"
          />
        </>
      ) : (
        <p>{props.salvata ? t('pubblica.spenta') : t('pubblica.primaSalva')}</p>
      )}
      {props.puoScrivere && props.salvata ? (
        <div className="flex flex-wrap gap-2">
          <Pulsante
            disabled={imposta.isPending}
            onClick={() => {
              imposta.mutate(true);
            }}
          >
            {p ? t('pubblica.rigenera') : t('pubblica.attivaPulsante')}
          </Pulsante>
          {p ? (
            <Pulsante
              variante="secondario"
              disabled={imposta.isPending}
              onClick={() => {
                imposta.mutate(false);
              }}
            >
              {t('pubblica.disattiva')}
            </Pulsante>
          ) : null}
        </div>
      ) : null}
      {p && props.puoScrivere ? (
        <p className="text-sm text-neutro-600">{t('pubblica.avvisoRigenera')}</p>
      ) : null}
      {imposta.error ? <AvvisoErrore errore={imposta.error} /> : null}
    </section>
  );
}

function ErroreEtichetta({ errore }: { errore: unknown }) {
  const { t } = useTranslation('etichette');
  if (errore instanceof ErroreApi) {
    const testo =
      errore.codice === 'QUANTITA_INCOMPLETA'
        ? t('errori.quantitaIncompleta')
        : errore.codice === 'DATA_INCOMPLETA'
          ? t('errori.dataIncompleta')
          : errore.codice === 'QUID_NON_VALIDO'
            ? t('errori.quidNonValido')
            : errore.codice === 'MARCHIO_INCOMPLETO'
              ? t('errori.marchioIncompleto')
              : null;
    if (testo)
      return (
        <Avviso tono="critico" role="alert">
          <p>{testo}</p>
        </Avviso>
      );
  }
  return <AvvisoErrore errore={errore} />;
}

function ModuloEtichetta(props: {
  tenantId: string;
  ricettaId: string;
  dati: DatiEtichetta;
  righe: readonly { id: string; nome: string; tipo: string }[];
  proposte: { stabilimenti: string[]; riconoscimenti: string[] };
  /** F-337: paese scelto per la stampa. */
  mercato: MercatoVendita;
  puoScrivere: boolean;
}) {
  const { t } = useTranslation('etichette');
  const id = useId();
  const d = props.dati;
  const salva = useSalvaEtichetta(props.tenantId, props.ricettaId);
  const [f, setF] = useState({
    denominazione: d.denominazione ?? '',
    quantitaNetta: testoDi(d.quantitaNetta),
    unitaQuantita: d.unitaQuantita ?? '',
    tipoData: d.tipoData ?? '',
    giorniDurata: testoDi(d.giorniDurata),
    conservazione: d.conservazione ?? '',
    istruzioniUso: d.istruzioniUso ?? '',
    operatore: d.operatore ?? '',
    origine: d.origine ?? '',
    gtin: d.gtin ?? '',
    quid: d.quid,
    mostraNutrizione: d.mostraNutrizione,
    mostraTracce: d.mostraTracce,
    stabilimento: d.stabilimento ?? '',
    stabilimentoOmesso: d.stabilimentoOmesso,
    marchioPaese: d.marchioPaese ?? '',
    marchioNumero: d.marchioNumero ?? '',
    nutrizionePer: d.nutrizionePer as string,
    densitaGMl: testoDi(d.densitaGMl),
    importatoreUk: d.importatoreUk ?? '',
    paeseProduzione: d.paeseProduzione ?? '',
    origineIngredienti: d.origineIngredienti ?? '',
    contaminazioni: d.contaminazioni,
  });
  const cambia = (nuovi: Partial<typeof f>) => {
    setF((x) => ({ ...x, ...nuovi }));
  };
  const [erroreNumero, setErroreNumero] = useState(false);
  const [erroreGtin, setErroreGtin] = useState(false);
  const imposta = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setF((x) => ({ ...x, [k]: e.target.value }));
  };
  const invia = (e: FormEvent) => {
    e.preventDefault();
    const quantita = numero(f.quantitaNetta);
    const giorni = numero(f.giorniDurata);
    const densita = numero(f.densitaGMl);
    const errato =
      (quantita !== null && !(Number.isFinite(quantita) && quantita > 0)) ||
      (giorni !== null && !(Number.isInteger(giorni) && giorni >= 0)) ||
      (densita !== null && !(Number.isFinite(densita) && densita > 0 && densita <= DENSITA_MAX));
    setErroreNumero(errato);
    const gtin = f.gtin.trim();
    const gtinErrato = gtin !== '' && !gtinValido(gtin);
    setErroreGtin(gtinErrato);
    if (errato || gtinErrato) return;
    salva.mutate({
      denominazione: f.denominazione,
      quantitaNetta: quantita,
      unitaQuantita: f.unitaQuantita === '' ? null : (f.unitaQuantita as 'g' | 'ml'),
      tipoData: f.tipoData === '' ? null : (f.tipoData as TipoDataEtichetta),
      giorniDurata: giorni,
      conservazione: f.conservazione,
      istruzioniUso: f.istruzioniUso,
      operatore: f.operatore,
      origine: f.origine,
      gtin,
      quid: f.quid,
      mostraNutrizione: f.mostraNutrizione,
      mostraTracce: f.mostraTracce,
      stabilimento: f.stabilimento,
      stabilimentoOmesso: f.stabilimentoOmesso,
      marchioPaese: f.marchioPaese === '' ? null : (f.marchioPaese as PaeseMarchio),
      marchioNumero: f.marchioNumero,
      nutrizionePer: f.nutrizionePer as BaseNutrizione,
      densitaGMl: densita,
      importatoreUk: f.importatoreUk,
      paeseProduzione: f.paeseProduzione === '' ? null : (f.paeseProduzione as PaeseProduzione),
      origineIngredienti: f.origineIngredienti,
      contaminazioni: f.contaminazioni,
    });
  };
  const area = (k: 'conservazione' | 'istruzioniUso' | 'operatore', righe = 2) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${id}-${k}`} className="font-medium md:text-sm">
        {t(k)}
      </label>
      <AreaTesto
        id={`${id}-${k}`}
        rows={righe}
        maxLength={k === 'istruzioniUso' ? 1000 : 500}
        value={f[k]}
        onChange={imposta(k)}
      />
    </div>
  );
  return (
    <form onSubmit={invia} aria-label={t('dati')}>
      <Scheda className="gap-4">
        <IntestazioneScheda titolo={t('dati')} />
        <fieldset
          disabled={!props.puoScrivere}
          className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2"
        >
          <Campo
            etichetta={t('denominazione')}
            aiuto={t('denominazioneAiuto')}
            maxLength={200}
            value={f.denominazione}
            onChange={imposta('denominazione')}
          />
          <div className="grid grid-cols-2 gap-3">
            <Campo
              etichetta={t('quantitaNetta')}
              inputMode="decimal"
              value={f.quantitaNetta}
              onChange={imposta('quantitaNetta')}
            />
            <label className="flex flex-col gap-1">
              <span className="font-medium md:text-sm">{t('unitaQuantita')}</span>
              <Selezione value={f.unitaQuantita} onChange={imposta('unitaQuantita')}>
                <option value="">{t('nessuna')}</option>
                {UNITA_QUANTITA_NETTA.map((u) => (
                  <option key={u} value={u}>
                    {t(`unita.${u}`)}
                  </option>
                ))}
              </Selezione>
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-medium md:text-sm">{t('tipoData')}</span>
            <Selezione value={f.tipoData} onChange={imposta('tipoData')}>
              <option value="">{t('nessuna')}</option>
              {TIPI_DATA_ETICHETTA.map((x) => (
                <option key={x} value={x}>
                  {t(`tipiData.${x}`)}
                </option>
              ))}
            </Selezione>
          </label>
          <Campo
            etichetta={t('giorniDurata')}
            aiuto={t('giorniAiuto')}
            inputMode="numeric"
            value={f.giorniDurata}
            onChange={imposta('giorniDurata')}
          />
          {area('conservazione')}
          {area('istruzioniUso')}
          {area('operatore')}
          <Campo
            etichetta={t('origine')}
            maxLength={200}
            value={f.origine}
            onChange={imposta('origine')}
          />
          <CampiStabilimento valori={f} proposte={props.proposte} onCambia={cambia} />
          <Campo
            etichetta={t('gtin')}
            aiuto={t('gtinAiuto')}
            inputMode="numeric"
            maxLength={14}
            value={f.gtin}
            onChange={imposta('gtin')}
            errori={erroreGtin ? [t('errori.gtin')] : undefined}
          />
          {props.righe.length > 0 ? (
            <fieldset className="flex flex-col gap-1 xl:col-span-2">
              <legend className="mb-1 text-titolo-scheda">{t('quid')}</legend>
              <p className="text-sm text-neutro-600">{t('quidAiuto')}</p>
              {props.righe.map((r) => (
                <label
                  key={r.id}
                  className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm"
                >
                  <input
                    type="checkbox"
                    checked={f.quid.includes(r.id)}
                    onChange={(e) => {
                      const on = e.target.checked;
                      setF((x) => ({
                        ...x,
                        quid: on ? [...x.quid, r.id] : x.quid.filter((q) => q !== r.id),
                      }));
                    }}
                  />
                  {r.nome}
                </label>
              ))}
            </fieldset>
          ) : null}
          {(['mostraNutrizione', 'mostraTracce'] as const).map((k) => (
            <label
              key={k}
              className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm"
            >
              <input
                type="checkbox"
                checked={f[k]}
                onChange={(e) => {
                  const on = e.target.checked;
                  setF((x) => ({ ...x, [k]: on }));
                }}
              />
              {t(k)}
            </label>
          ))}
          {f.mostraNutrizione ? <CampiBaseNutrizione valori={f} onCambia={cambia} /> : null}
          <CampiVendita valori={f} daAprire={props.mercato !== 'ue'} onCambia={cambia} />
        </fieldset>
        {erroreNumero ? (
          <p role="alert" className="text-sm font-medium text-tono-critico">
            {t('errori.numero')}
          </p>
        ) : null}
        {salva.error ? <ErroreEtichetta errore={salva.error} /> : null}
        {salva.isSuccess ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
        {props.puoScrivere ? (
          <Pulsante
            type="submit"
            className="md:min-w-40 md:self-start"
            disabled={salva.isPending}
            aria-busy={salva.isPending}
          >
            {salva.isPending ? t('salvataggio') : t('salva')}
          </Pulsante>
        ) : null}
      </Scheda>
    </form>
  );
}
