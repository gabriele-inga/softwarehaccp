/**
 * F-033: form di compilazione generato dai campi del modello (docs/07 W-02), usato per le nuove
 * registrazioni e (F-049) per le correzioni, che chiedono anche il motivo.
 */
import {
  conDurate,
  controllaPlausibilita,
  dataLocale,
  lottoScaduto,
  minutiTra,
  REGEX_DATA_ORA,
  valutaLimiti,
  type CampoModello,
  type Compilazione,
} from '@haccp/shared';
import { Avviso, classi, classiControllo, IndicatoreStato, Scheda } from '@haccp/ui';
import { Delete } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { useIntervalliPlausibilita } from '../../api/plausibilita.js';
import { useNumeri } from '../../componenti/numeri.js';
import { CampoAllegato } from './CampoAllegato.js';
import { CampoFoto } from './CampoFoto.js';
import { SceltaStrumento } from '../strumenti/comune.js';
import { InviaModulo } from '../accesso/comune.js';
import { BadgeStatoQualifica } from '../qualifica-fornitori/comune.js';
import {
  campoSupportato,
  chiaveMotivoFornitore,
  motiviFornitoreMancanti,
  digita,
  erroriNumeri,
  formattaDurata,
  mancanti,
  MAX_TESTO_NUMERO,
  partiLimite,
  statoLotto,
  TASTI_CIFRE,
  valoriDaStato,
  type StatoCompilazione,
  type Tasto,
} from './modulo-compila.js';

const classeCampo = classiControllo();
const ALTRO = '__altro__';
/** Campo «Scadenza del prodotto» del template di ricevimento merci (F-040). */
const CHIAVE_SCADENZA_PRODOTTO = 'scadenza_prodotto';

function Tastierino({ onTasto, decimali }: { onTasto: (t: Tasto) => void; decimali: number }) {
  const { t } = useTranslation('compila');
  const tasto =
    'min-h-14 rounded-lg bg-superficie text-2xl font-semibold shadow-pulsante hover:bg-superficie-tenue active:bg-neutro-200 active:shadow-none';
  return (
    <div role="group" aria-label={t('tastierino')} className="grid grid-cols-4 gap-2">
      <div className="col-span-3 grid grid-cols-3 gap-2">
        {TASTI_CIFRE.map((c) => (
          <button
            key={c}
            type="button"
            className={classi(tasto, c === '0' && 'col-start-2')}
            onClick={() => {
              onTasto(c);
            }}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="grid grid-rows-3 gap-2">
        <button
          type="button"
          className={tasto}
          aria-label={t('segno')}
          onClick={() => {
            onTasto('±');
          }}
        >
          ±
        </button>
        <button
          type="button"
          className={tasto}
          aria-label={t('virgola')}
          disabled={decimali === 0}
          onClick={() => {
            onTasto(',');
          }}
        >
          ,
        </button>
        <button
          type="button"
          className={classi(tasto, 'flex items-center justify-center')}
          aria-label={t('cancella')}
          onClick={() => {
            onTasto('⌫');
          }}
        >
          <Delete aria-hidden="true" className="size-6" />
        </button>
      </div>
    </div>
  );
}

/**
 * F-409 (collaudo): l'avviso «valori di esempio» lo vede solo chi può cambiare i limiti
 * (`gestisceLimiti`); a chi registra bastano i limiti.
 */
export function RiepilogoLimiti({
  dati,
  gestisceLimiti,
}: {
  dati: Compilazione;
  gestisceLimiti: boolean;
}) {
  const { t } = useTranslation('compila');
  const righe = dati.campi
    .map((c) => ({ c, parti: partiLimite(c, dati.limiti[c.chiave]) }))
    .filter((r) => r.parti.length > 0);
  if (righe.length === 0) return null;
  return (
    <Avviso tono="info">
      <p className="font-normal">
        <span className="font-semibold">{t('limiti')}:</span>{' '}
        {righe
          .map(
            ({ c, parti }) =>
              `${c.etichetta} ${parti
                .map((p) =>
                  t(p.tipo, {
                    valore: p.tipo === 'atteso' ? t(p.valore as 'si' | 'no') : p.valore,
                  }),
                )
                .join(' · ')}`,
          )
          .join(' — ')}
      </p>
      {dati.valoriEsempio && gestisceLimiti ? (
        <IndicatoreStato stato="attenzione" className="mt-2 self-start whitespace-normal">
          {t('esempio')}
        </IndicatoreStato>
      ) : null}
    </Avviso>
  );
}

function CampoNumero({
  campo,
  testo,
  attivo,
  fuori,
  insolito,
  limiteTesto,
  onAttiva,
  onTesto,
}: {
  campo: Extract<CampoModello, { tipo: 'numero' }>;
  testo: string;
  attivo: boolean;
  fuori: boolean | null;
  /** F-400: valore poco plausibile (niente «nei limiti» verde finché non lo si controlla). */
  insolito: boolean;
  limiteTesto: string;
  onAttiva: () => void;
  onTesto: (testo: string) => void;
}) {
  const { t } = useTranslation('compila');
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-medium">
        {campo.etichetta}
        {campo.obbligatorio ? '' : ` ${t('facoltativo')}`}
      </label>
      <div
        className={classi(
          'flex items-center justify-center gap-2 rounded-lg border-2 bg-superficie px-3 py-2',
          fuori === true
            ? 'border-tono-critico-forte bg-tono-critico-sfondo/40'
            : insolito
              ? 'border-tono-attenzione'
              : fuori === false
                ? 'border-tono-successo bg-tono-successo-sfondo/40'
                : attivo
                  ? 'border-accento'
                  : 'border-bordo-controllo',
        )}
      >
        <input
          id={id}
          // Si scrive con il tastierino (niente tastiera di sistema su mobile); da desktop si
          // può comunque digitare.
          inputMode="none"
          autoComplete="off"
          value={testo}
          onFocus={onAttiva}
          // F-400: il testo resta com'è scritto (niente caratteri scartati in silenzio): se non
          // è un numero valido il motivo compare sotto il campo.
          onChange={(e) => {
            onTesto(e.target.value.slice(0, MAX_TESTO_NUMERO));
          }}
          className="min-h-tocco w-32 bg-transparent text-center text-4xl font-bold tabular-nums outline-none"
        />
        {campo.unita ? <span className="text-2xl text-neutro-600">{campo.unita}</span> : null}
      </div>
      <div aria-live="polite" className="min-h-8">
        {fuori === true ? (
          <IndicatoreStato stato="critico">
            {limiteTesto ? t('fuoriLimiteDettaglio', { limite: limiteTesto }) : t('fuoriLimite')}
          </IndicatoreStato>
        ) : fuori === false && !insolito ? (
          <IndicatoreStato stato="ok">{t('nelLimiti')}</IndicatoreStato>
        ) : null}
      </div>
    </div>
  );
}

/** F-045: durata calcolata dagli orari, non modificabile. */
function CampoDurata({
  campo,
  minuti,
  fuori,
}: {
  campo: CampoModello;
  minuti: unknown;
  fuori: boolean | null;
}) {
  const { t } = useTranslation('compila');
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <span id={id} className="font-medium">
        {campo.etichetta}
      </span>
      <output className="text-lg" aria-labelledby={id}>
        {typeof minuti === 'number' ? formattaDurata(minuti) : t('durataDaOrari')}
      </output>
      {fuori === true ? (
        <IndicatoreStato stato="critico" className="self-start">
          {t('fuoriLimite')}
        </IndicatoreStato>
      ) : null}
    </div>
  );
}

function CampoGenerico({
  campo,
  valore,
  fuori,
  fornitori,
  lotti,
  onValore,
}: {
  campo: CampoModello;
  valore: StatoCompilazione[string];
  fuori: boolean | null;
  fornitori: Compilazione['fornitori'];
  lotti: NonNullable<Compilazione['lotti']>;
  onValore: (v: StatoCompilazione[string]) => void;
}) {
  const { t } = useTranslation('compila');
  const id = useId();
  const etichetta = `${campo.etichetta}${campo.obbligatorio ? '' : ` ${t('facoltativo')}`}`;
  const esito =
    fuori === true ? (
      <IndicatoreStato stato="critico" className="self-start">
        {t('fuoriLimite')}
      </IndicatoreStato>
    ) : null;

  switch (campo.tipo) {
    case 'si_no':
      return (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">{etichetta}</legend>
          <div className="grid grid-cols-2 gap-2">
            {([true, false] as const).map((v) => (
              <button
                key={String(v)}
                type="button"
                aria-pressed={valore === v}
                onClick={() => {
                  onValore(v);
                }}
                className={classi(
                  'min-h-tocco rounded-lg text-lg font-semibold',
                  valore === v
                    ? 'bg-primario text-primario-testo shadow-pulsante-scuro'
                    : 'bg-superficie shadow-pulsante hover:bg-superficie-tenue',
                )}
              >
                {v ? t('si') : t('no')}
              </button>
            ))}
          </div>
          {esito}
        </fieldset>
      );
    case 'scelta_singola':
    case 'scelta_multipla': {
      const multipla = campo.tipo === 'scelta_multipla';
      const scelti = Array.isArray(valore) ? valore : [];
      return (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-medium">{etichetta}</legend>
          {campo.opzioni.map((o) => (
            <label key={o} className="flex min-h-tocco items-center gap-3">
              <input
                type={multipla ? 'checkbox' : 'radio'}
                name={id}
                className="size-5"
                checked={multipla ? scelti.includes(o) : valore === o}
                onChange={(e) => {
                  if (!multipla) onValore(o);
                  else onValore(e.target.checked ? [...scelti, o] : scelti.filter((x) => x !== o));
                }}
              />
              <span>{o}</span>
            </label>
          ))}
          {esito}
        </fieldset>
      );
    }
    case 'testo':
    case 'data':
      return (
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="font-medium">
            {etichetta}
          </label>
          {campo.tipo === 'testo' ? (
            <textarea
              id={id}
              rows={2}
              maxLength={1000}
              className={classi(classeCampo, 'py-2')}
              value={typeof valore === 'string' ? valore : ''}
              onChange={(e) => {
                onValore(e.target.value);
              }}
            />
          ) : (
            <input
              id={id}
              type="date"
              className={classeCampo}
              value={typeof valore === 'string' ? valore : ''}
              onChange={(e) => {
                onValore(e.target.value);
              }}
            />
          )}
        </div>
      );
    case 'ora':
    case 'data_ora':
      return (
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="font-medium">
            {etichetta}
          </label>
          <input
            id={id}
            type={campo.tipo === 'ora' ? 'time' : 'datetime-local'}
            className={classeCampo}
            value={typeof valore === 'string' ? valore : ''}
            onChange={(e) => {
              onValore(e.target.value);
            }}
          />
          {esito}
        </div>
      );
    case 'fornitore': {
      // F-038: fornitore dall'anagrafica (quelli attivi; un disattivato resta se già scelto).
      const scelto = typeof valore === 'string' ? valore : '';
      return (
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="font-medium">
            {etichetta}
          </label>
          <select
            id={id}
            className={classeCampo}
            value={scelto}
            onChange={(e) => {
              onValore(e.target.value);
            }}
          >
            <option value="">{t('scegliFornitore')}</option>
            {scelto && !fornitori.some((f) => f.id === scelto) ? (
              <option value={scelto}>{t('fornitoreNonAttivo')}</option>
            ) : null}
            {fornitori.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
          </select>
          {fornitori.length === 0 ? (
            <p className="text-sm text-neutro-600">{t('nessunFornitore')}</p>
          ) : null}
        </div>
      );
    }
    case 'lotto': {
      // F-223: lotto in giacenza o preparazione recente della sede; uno già registrato (es.
      // esaurito nel frattempo) resta scelto nella correzione.
      const scelto = typeof valore === 'string' ? valore : '';
      const opzione = (l: (typeof lotti)[number]) => (
        <option key={l.id} value={statoLotto(l.origine, l.id)}>
          {t('opzioneLotto', { codice: l.codice, nome: l.nome })}
        </option>
      );
      const ricevuti = lotti.filter((l) => l.origine === 'lotto');
      const preparazioni = lotti.filter((l) => l.origine === 'preparazione');
      return (
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="font-medium">
            {etichetta}
          </label>
          <select
            id={id}
            className={classeCampo}
            value={scelto}
            onChange={(e) => {
              onValore(e.target.value);
            }}
          >
            <option value="">{t('scegliLotto')}</option>
            {scelto && !lotti.some((l) => statoLotto(l.origine, l.id) === scelto) ? (
              <option value={scelto}>{t('lottoGiaCollegato')}</option>
            ) : null}
            {ricevuti.length > 0 ? (
              <optgroup label={t('gruppoLotti')}>{ricevuti.map(opzione)}</optgroup>
            ) : null}
            {preparazioni.length > 0 ? (
              <optgroup label={t('gruppoPreparazioni')}>{preparazioni.map(opzione)}</optgroup>
            ) : null}
          </select>
          {lotti.length === 0 ? (
            <p className="text-sm text-neutro-600">{t('nessunLotto')}</p>
          ) : null}
        </div>
      );
    }
    default:
      return null;
  }
}

/**
 * F-232: stato di qualifica del fornitore scelto (deciso dall'azienda). Per un fornitore sospeso
 * o non qualificato un avviso; se l'azienda ha scelto il blocco, la motivazione dell'accettazione.
 */
function QualificaFornitoreScelto({
  fornitore,
  motivo,
  mostraErrore,
  onMotivo,
}: {
  fornitore: Compilazione['fornitori'][number] | undefined;
  motivo: string;
  mostraErrore: boolean;
  onMotivo: (v: string) => void;
}) {
  const { t } = useTranslation('qualificaFornitori');
  const id = useId();
  if (!fornitore?.statoQualifica) return null;
  const stato = fornitore.statoQualifica;
  return (
    <div className="flex flex-col gap-2">
      <span className="flex flex-wrap items-center gap-2 text-sm">
        {t('statoFornitore')}
        <BadgeStatoQualifica stato={stato} />
      </span>
      {fornitore.documentiDaVerificare ? (
        <p className="text-sm text-tono-attenzione">
          {t('documentiDaVerificare', { count: fornitore.documentiDaVerificare })}
        </p>
      ) : null}
      {fornitore.azioneQualifica ? (
        <Avviso tono="attenzione">
          <p>{t('avvisoRicevimento', { stato: t(`stati.${stato}`).toLowerCase() })}</p>
        </Avviso>
      ) : null}
      {fornitore.azioneQualifica === 'blocco' ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="font-medium">
            {t('motivoRicevimento')}
          </label>
          <textarea
            id={id}
            rows={2}
            maxLength={500}
            className={classi(classeCampo, 'py-2')}
            value={motivo}
            onChange={(e) => {
              onMotivo(e.target.value);
            }}
          />
          {mostraErrore && !motivo.trim() ? (
            <p className="text-sm font-medium text-tono-critico">{t('obbligatoria')}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export interface DatiConfermati {
  valori: Record<string, unknown>;
  azioneCorrettiva: string | null;
  /** Solo per le correzioni (`conMotivo`). */
  motivo: string;
  /** F-221: strumento di misura usato (se il punto ne propone). */
  strumentoId: string | null;
}

export function ModuloCompilazione({
  tenantId,
  dati,
  iniziali,
  conMotivo = false,
  inCorso,
  errore,
  onConferma,
}: {
  tenantId: string;
  dati: Compilazione;
  /** Valori di partenza (correzione di una registrazione). */
  iniziali?: { stato: StatoCompilazione; azione: string | null; strumentoId?: string | null };
  conMotivo?: boolean;
  inCorso: boolean;
  errore: unknown;
  onConferma: (d: DatiConfermati) => void;
}) {
  // F-407: intervalli «poco plausibile» dell'azienda (esempi finché non arrivano).
  const intervalli = useIntervalliPlausibilita(tenantId);
  const { t } = useTranslation('compila');
  const idMotivo = useId();
  const campi = dati.campi.filter(campoSupportato);
  const numerici = campi.filter((c) => c.tipo === 'numero');
  const [stato, setStato] = useState<StatoCompilazione>(iniziali?.stato ?? {});
  const [attivo, setAttivo] = useState(numerici[0]?.chiave);
  const predefinita = iniziali?.azione ?? null;
  const [azione, setAzione] = useState(
    predefinita === null ? '' : dati.azioniCorrettive.includes(predefinita) ? predefinita : ALTRO,
  );
  const [altraAzione, setAltraAzione] = useState(
    predefinita !== null && !dati.azioniCorrettive.includes(predefinita) ? predefinita : '',
  );
  const [motivo, setMotivo] = useState('');
  const [strumentoId, setStrumentoId] = useState(iniziali?.strumentoId ?? '');
  const [tentato, setTentato] = useState(false);
  const numeri = useNumeri();
  const { t: tn } = useTranslation('numeri');
  const modulo = useRef<HTMLFormElement>(null);
  /** F-400 (collaudo B-15): a ogni conferma non riuscita si porta in vista il primo errore. */
  const [scorri, setScorri] = useState(0);
  /** Valori insoliti confermati: vale solo per quelli (cambiandone uno si richiede la conferma). */
  const [confermati, setConfermati] = useState('');
  const strumenti = dati.strumenti ?? [];
  const strumentoObbligatorio = dati.strumentoObbligatorio === true;

  const valori = valoriDaStato(campi, stato);
  // F-045: durate calcolate dagli orari, come farà il server, per l'esito mentre si compila.
  const calcolati = conDurate(campi, valori);
  const { esito, fuoriLimite } = valutaLimiti(campi, calcolati, dati.limiti);
  const fuori = (c: CampoModello): boolean | null => {
    if (!(c.chiave in calcolati) || !dati.limiti[c.chiave]) return null;
    return fuoriLimite.includes(c.chiave);
  };
  const nonNumeri = erroriNumeri(campi, stato);
  // Un numero scritto male non è un campo vuoto: il suo errore è il motivo, non «obbligatorio».
  const daCompilare = mancanti(dati.campi, valori).filter((k) => !(k in nonNumeri));
  // F-400 (collaudo B-01, B-02): valori impossibili (bloccano) o insoliti (da confermare).
  const plausibilita = controllaPlausibilita(campi, calcolati, {
    oggi: dataLocale(new Date()),
    template: dati.template,
    intervalli,
  });
  const impossibili = plausibilita.filter((a) => a.gravita === 'impossibile');
  const insoliti = plausibilita.filter((a) => a.gravita === 'insolito');
  const firmaInsoliti = insoliti.map((a) => `${a.campo}:${a.motivo}`).join('|');
  const confermaInsoliti = confermati === firmaInsoliti;
  // Con data e ora la fine prima dell'inizio non si salva (il server la rifiuta, F-147).
  const fineInvalida = campi.flatMap((c) => {
    if (c.tipo !== 'durata') return [];
    const [da, a] = [valori[c.da], valori[c.a]];
    return typeof da === 'string' &&
      typeof a === 'string' &&
      REGEX_DATA_ORA.test(da) &&
      REGEX_DATA_ORA.test(a) &&
      minutiTra(da, a) === null
      ? [c.a]
      : [];
  });
  const azioneScelta = azione === ALTRO ? altraAzione.trim() : azione;
  const nonConforme = esito === 'non_conforme';
  const campoAttivo = numerici.find((c) => c.chiave === attivo);

  const imposta = (chiave: string, v: StatoCompilazione[string]) => {
    setStato((s) => ({ ...s, [chiave]: v }));
  };

  useEffect(() => {
    if (scorri === 0) return;
    const primo = modulo.current?.querySelector('[data-errore]');
    // Al centro dello schermo, non sotto la barra in alto; in jsdom `scrollIntoView` non c'è.
    if (primo && 'scrollIntoView' in primo) primo.scrollIntoView({ block: 'center' });
  }, [scorri]);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    const bloccato =
      daCompilare.length > 0 ||
      Object.keys(nonNumeri).length > 0 ||
      impossibili.length > 0 ||
      fineInvalida.length > 0 ||
      (insoliti.length > 0 && !confermaInsoliti) ||
      (nonConforme && !azioneScelta) ||
      motiviFornitoreMancanti(campi, stato, dati.fornitori).length > 0 ||
      (conMotivo && !motivo.trim()) ||
      (strumentoObbligatorio && !strumentoId);
    if (bloccato) {
      setScorri((n) => n + 1);
      return;
    }
    onConferma({
      valori,
      azioneCorrettiva: nonConforme ? azioneScelta : null,
      motivo: motivo.trim(),
      strumentoId: strumentoId || null,
    });
  }

  return (
    <form ref={modulo} noValidate onSubmit={invia} className="flex flex-col gap-5">
      {campi.map((c) => {
        const errore = tentato && daCompilare.includes(c.chiave);
        const nonNumero = nonNumeri[c.chiave];
        const avvisiCampo = plausibilita.filter((a) => a.campo === c.chiave);
        const contenuto =
          c.tipo === 'numero' ? (
            <CampoNumero
              campo={c}
              testo={typeof stato[c.chiave] === 'string' ? (stato[c.chiave] as string) : ''}
              attivo={attivo === c.chiave}
              fuori={fuori(c)}
              insolito={avvisiCampo.length > 0}
              limiteTesto={partiLimite(c, dati.limiti[c.chiave])
                .map((p) => t(p.tipo, { valore: p.valore }))
                .join(' · ')}
              onAttiva={() => {
                setAttivo(c.chiave);
              }}
              onTesto={(v) => {
                imposta(c.chiave, v);
              }}
            />
          ) : c.tipo === 'durata' ? (
            <CampoDurata campo={c} minuti={calcolati[c.chiave]} fuori={fuori(c)} />
          ) : c.tipo === 'allegato' ? (
            <CampoAllegato
              tenantId={tenantId}
              sedeId={dati.sedeId}
              etichetta={`${c.etichetta}${c.obbligatorio ? '' : ` ${t('facoltativo')}`}`}
              valore={Array.isArray(stato[c.chiave]) ? (stato[c.chiave] as string[]) : []}
              onValore={(v) => {
                imposta(c.chiave, v);
              }}
            />
          ) : c.tipo === 'foto' ? (
            <CampoFoto
              tenantId={tenantId}
              sedeId={dati.sedeId}
              etichetta={`${c.etichetta}${c.obbligatorio ? '' : ` ${t('facoltativo')}`}`}
              valore={Array.isArray(stato[c.chiave]) ? (stato[c.chiave] as string[]) : []}
              onValore={(v) => {
                imposta(c.chiave, v);
              }}
            />
          ) : (
            <CampoGenerico
              campo={c}
              valore={stato[c.chiave]}
              fuori={fuori(c)}
              fornitori={dati.fornitori}
              lotti={dati.lotti ?? []}
              onValore={(v) => {
                imposta(c.chiave, v);
              }}
            />
          );
        return (
          <Scheda key={c.chiave}>
            {contenuto}
            {c.tipo === 'numero' && campoAttivo?.chiave === c.chiave ? (
              <Tastierino
                decimali={c.decimali ?? 3}
                onTasto={(k) => {
                  const prima =
                    typeof stato[c.chiave] === 'string' ? (stato[c.chiave] as string) : '';
                  imposta(c.chiave, digita(prima, k, c.decimali ?? 3));
                }}
              />
            ) : null}
            {c.tipo === 'fornitore' ? (
              <QualificaFornitoreScelto
                fornitore={dati.fornitori.find((f) => f.id === stato[c.chiave])}
                motivo={
                  typeof stato[chiaveMotivoFornitore(c.chiave)] === 'string'
                    ? (stato[chiaveMotivoFornitore(c.chiave)] as string)
                    : ''
                }
                mostraErrore={tentato}
                onMotivo={(v) => {
                  imposta(chiaveMotivoFornitore(c.chiave), v);
                }}
              />
            ) : null}
            {errore ? (
              <p data-errore className="text-sm font-medium text-tono-critico">
                {t('obbligatorio')}
              </p>
            ) : null}
            {nonNumero && (tentato || c.tipo === 'numero') ? (
              <p
                data-errore={tentato ? '' : undefined}
                role="status"
                className="text-sm font-medium text-tono-critico"
              >
                {numeri.messaggio(nonNumero)}
              </p>
            ) : null}
            {fineInvalida.includes(c.chiave) ? (
              <p data-errore role="status" className="text-sm font-medium text-tono-critico">
                {tn('plausibilita.fineDopoInizio')}
              </p>
            ) : null}
            {avvisiCampo.map((a) => (
              <div
                key={a.motivo}
                data-errore={
                  tentato && (a.gravita === 'impossibile' || !confermaInsoliti) ? '' : undefined
                }
              >
                <Avviso tono={a.gravita === 'impossibile' ? 'critico' : 'attenzione'} role="status">
                  <p>{numeri.plausibilita(a)}</p>
                </Avviso>
              </div>
            ))}
            {/* Collaudo M-04: scadenza del prodotto già passata ⇒ avviso prima della conferma
                (l'esito resta quello dei limiti del punto: nessuna regola nuova). */}
            {c.chiave === CHIAVE_SCADENZA_PRODOTTO &&
            typeof stato[c.chiave] === 'string' &&
            lottoScaduto((stato[c.chiave] as string) || null, dataLocale(new Date())) ? (
              <Avviso tono="critico" role="status">
                <p>{t('scadenzaProdottoPassata')}</p>
              </Avviso>
            ) : null}
          </Scheda>
        );
      })}
      {strumenti.length > 0 || strumentoObbligatorio ? (
        <Scheda>
          <SceltaStrumento
            strumenti={strumenti}
            obbligatorio={strumentoObbligatorio}
            valore={strumentoId}
            onValore={setStrumentoId}
            mostraErrore={tentato}
          />
        </Scheda>
      ) : null}
      {dati.campi.some((c) => !campoSupportato(c) && c.obbligatorio) ? (
        <Avviso tono="attenzione">
          <p>{t('nonDisponibile')}</p>
        </Avviso>
      ) : null}

      {nonConforme ? (
        <fieldset className="flex flex-col gap-1 rounded-lg border-2 border-tono-critico-forte bg-superficie p-4 shadow-scheda">
          <legend className="px-1 text-titolo-sezione text-tono-critico">
            {t('azioneCorrettiva')}
          </legend>
          {[...dati.azioniCorrettive, ALTRO].map((a) => (
            <label key={a} className="flex min-h-tocco items-center gap-3">
              <input
                type="radio"
                name="azione"
                className="size-5"
                checked={azione === a}
                onChange={() => {
                  setAzione(a);
                }}
              />
              <span>{a === ALTRO ? t('altraAzione') : a}</span>
            </label>
          ))}
          {azione === ALTRO ? (
            <textarea
              aria-label={t('descriviAzione')}
              rows={2}
              maxLength={500}
              className={classi(classeCampo, 'py-2')}
              value={altraAzione}
              onChange={(e) => {
                setAltraAzione(e.target.value);
              }}
            />
          ) : null}
          {tentato && !azioneScelta ? (
            <p data-errore className="text-sm font-medium text-tono-critico">
              {t('obbligatorio')}
            </p>
          ) : null}
          {dati.apreNcAuto ? (
            <Avviso tono="attenzione" className="mt-2">
              <p>{t('avvisoNc')}</p>
            </Avviso>
          ) : null}
        </fieldset>
      ) : null}

      {conMotivo ? (
        <Scheda className="gap-1">
          <label htmlFor={idMotivo} className="font-medium">
            {t('motivoCorrezione')}
          </label>
          <textarea
            id={idMotivo}
            rows={2}
            maxLength={500}
            className={classi(classeCampo, 'py-2')}
            value={motivo}
            onChange={(e) => {
              setMotivo(e.target.value);
            }}
          />
          {tentato && !motivo.trim() ? (
            <p data-errore className="text-sm font-medium text-tono-critico">
              {t('obbligatorio')}
            </p>
          ) : null}
        </Scheda>
      ) : null}

      {insoliti.length > 0 ? (
        <div data-errore={tentato && !confermaInsoliti ? '' : undefined}>
          <Avviso tono="attenzione">
            <p className="font-semibold">{tn('plausibilita.titolo')}</p>
            <p className="font-normal">{tn('plausibilita.spiegazione')}</p>
            <label className="mt-2 flex min-h-tocco items-center gap-3">
              <input
                type="checkbox"
                className="size-5"
                checked={confermaInsoliti}
                onChange={(e) => {
                  setConfermati(e.target.checked ? firmaInsoliti : '');
                }}
              />
              <span>{tn('plausibilita.conferma')}</span>
            </label>
            {tentato && !confermaInsoliti ? (
              <p className="text-sm font-medium text-tono-critico">
                {tn('plausibilita.confermaObbligatoria')}
              </p>
            ) : null}
          </Avviso>
        </div>
      ) : null}
      {errore ? <AvvisoErrore errore={errore} /> : null}
      <InviaModulo
        inCorso={inCorso}
        testo={conMotivo ? t('salvaCorrezione') : t('conferma')}
        testoInCorso={t('inCorso')}
      />
    </form>
  );
}
