import {
  valutaLimiti,
  type CampoModello,
  type Compilazione,
  type EsitoRegistrazione,
} from '@haccp/shared';
import { classi, IndicatoreStato, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft, Delete } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCompilazione, useRegistra } from '../../api/registrazioni.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { InviaModulo } from '../accesso/comune.js';
import {
  campoSupportato,
  digita,
  mancanti,
  normalizzaTesto,
  partiLimite,
  TASTI_CIFRE,
  valoriDaStato,
  type StatoCompilazione,
  type Tasto,
} from './modulo-compila.js';

const rotta = getRouteApi('/t/$tenantId/compila/$puntoId');
const classeCampo = 'min-h-tocco w-full rounded-md border border-neutro-300 bg-white px-3';
const ALTRO = '__altro__';

function Tastierino({ onTasto, decimali }: { onTasto: (t: Tasto) => void; decimali: number }) {
  const { t } = useTranslation('compila');
  const tasto = 'min-h-14 rounded-lg border border-neutro-300 bg-white text-2xl font-semibold';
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

function RiepilogoLimiti({ dati }: { dati: Compilazione }) {
  const { t } = useTranslation('compila');
  const righe = dati.campi
    .map((c) => ({ c, parti: partiLimite(c, dati.limiti[c.chiave]) }))
    .filter((r) => r.parti.length > 0);
  if (righe.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 text-sm">
      <p>
        <span className="font-medium">{t('limiti')}:</span>{' '}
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
      {dati.valoriEsempio ? (
        <IndicatoreStato stato="attenzione" className="self-start">
          {t('esempio')}
        </IndicatoreStato>
      ) : null}
    </div>
  );
}

function CampoNumero({
  campo,
  testo,
  attivo,
  fuori,
  limiteTesto,
  onAttiva,
  onTesto,
}: {
  campo: Extract<CampoModello, { tipo: 'numero' }>;
  testo: string;
  attivo: boolean;
  fuori: boolean | null;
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
          'flex items-center justify-center gap-2 rounded-lg border-2 bg-white px-3 py-2',
          fuori === true
            ? 'border-stato-critico'
            : fuori === false
              ? 'border-stato-ok'
              : attivo
                ? 'border-primario'
                : 'border-neutro-300',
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
          onChange={(e) => {
            const n = normalizzaTesto(e.target.value, campo.decimali ?? 3);
            if (n !== null) onTesto(n);
          }}
          className="w-32 bg-transparent text-center text-4xl font-bold tabular-nums outline-none"
        />
        {campo.unita ? <span className="text-2xl text-neutro-700">{campo.unita}</span> : null}
      </div>
      <div aria-live="polite" className="min-h-8">
        {fuori === true ? (
          <IndicatoreStato stato="critico">
            {limiteTesto ? t('fuoriLimiteDettaglio', { limite: limiteTesto }) : t('fuoriLimite')}
          </IndicatoreStato>
        ) : fuori === false ? (
          <IndicatoreStato stato="ok">{t('nelLimiti')}</IndicatoreStato>
        ) : null}
      </div>
    </div>
  );
}

function CampoGenerico({
  campo,
  valore,
  fuori,
  onValore,
}: {
  campo: CampoModello;
  valore: StatoCompilazione[string];
  fuori: boolean | null;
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
                  'min-h-tocco rounded-lg border text-lg font-semibold',
                  valore === v
                    ? 'border-primario bg-primario text-primario-testo'
                    : 'border-neutro-300 bg-white',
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
    default:
      return null;
  }
}

function Esito({
  tenantId,
  esito,
  onNuova,
}: {
  tenantId: string;
  esito: EsitoRegistrazione;
  onNuova: () => void;
}) {
  const { t } = useTranslation('compila');
  const fuori = esito.esito === 'non_conforme';
  return (
    <div className="flex flex-col gap-4">
      <div
        role="status"
        className={classi(
          'flex items-start gap-2 rounded-md px-3 py-3 text-lg font-semibold',
          fuori ? 'bg-stato-critico-sfondo text-stato-critico' : 'bg-stato-ok-sfondo text-stato-ok',
        )}
      >
        <span aria-hidden="true">{fuori ? '✕' : '✓'}</span>
        <p>{fuori ? t('salvataFuoriLimite') : t('salvataNelLimiti')}</p>
      </div>
      {esito.ncId ? <p>{t('ncAperta')}</p> : null}
      <Pulsante asChild dimensione="grande">
        <Link to="/t/$tenantId" params={{ tenantId }}>
          {t('indietro')}
        </Link>
      </Pulsante>
      <Pulsante variante="secondario" dimensione="grande" onClick={onNuova}>
        {t('nuova')}
      </Pulsante>
    </div>
  );
}

function Modulo({
  tenantId,
  dati,
  onSalvata,
}: {
  tenantId: string;
  dati: Compilazione;
  onSalvata: (e: EsitoRegistrazione) => void;
}) {
  const { t } = useTranslation('compila');
  const registra = useRegistra(tenantId, dati.sedeId);
  // Stesso id per i nuovi tentativi dopo un errore di rete: l'api non crea doppioni.
  const [id] = useState(() => crypto.randomUUID());
  const campi = dati.campi.filter(campoSupportato);
  const numerici = campi.filter((c) => c.tipo === 'numero');
  const [stato, setStato] = useState<StatoCompilazione>({});
  const [attivo, setAttivo] = useState(numerici[0]?.chiave);
  const [azione, setAzione] = useState('');
  const [altraAzione, setAltraAzione] = useState('');
  const [tentato, setTentato] = useState(false);

  const valori = valoriDaStato(campi, stato);
  const { esito, fuoriLimite } = valutaLimiti(campi, valori, dati.limiti);
  const fuori = (c: CampoModello): boolean | null => {
    if (!(c.chiave in valori) || !dati.limiti[c.chiave]) return null;
    return fuoriLimite.includes(c.chiave);
  };
  const daCompilare = mancanti(dati.campi, valori);
  const azioneScelta = azione === ALTRO ? altraAzione.trim() : azione;
  const nonConforme = esito === 'non_conforme';
  const campoAttivo = numerici.find((c) => c.chiave === attivo);

  const imposta = (chiave: string, v: StatoCompilazione[string]) => {
    setStato((s) => ({ ...s, [chiave]: v }));
  };

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (daCompilare.length > 0 || (nonConforme && !azioneScelta)) return;
    registra.mutate(
      {
        id,
        puntoId: dati.puntoId,
        eseguitaIl: new Date().toISOString(),
        valori,
        azioneCorrettiva: nonConforme ? azioneScelta : null,
      },
      { onSuccess: onSalvata },
    );
  }

  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-5">
      {campi.map((c) => {
        const errore = tentato && daCompilare.includes(c.chiave);
        const contenuto =
          c.tipo === 'numero' ? (
            <CampoNumero
              campo={c}
              testo={typeof stato[c.chiave] === 'string' ? (stato[c.chiave] as string) : ''}
              attivo={attivo === c.chiave}
              fuori={fuori(c)}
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
          ) : (
            <CampoGenerico
              campo={c}
              valore={stato[c.chiave]}
              fuori={fuori(c)}
              onValore={(v) => {
                imposta(c.chiave, v);
              }}
            />
          );
        return (
          <div key={c.chiave} className="flex flex-col gap-2">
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
            {errore ? <p className="text-sm text-stato-critico">{t('obbligatorio')}</p> : null}
          </div>
        );
      })}
      {dati.campi.some((c) => !campoSupportato(c) && c.obbligatorio) ? (
        <p className="text-sm text-neutro-700">{t('nonDisponibile')}</p>
      ) : null}

      {nonConforme ? (
        <fieldset className="flex flex-col gap-1 rounded-lg border-2 border-stato-critico p-3">
          <legend className="px-1 font-semibold">{t('azioneCorrettiva')}</legend>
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
            <p className="text-sm text-stato-critico">{t('obbligatorio')}</p>
          ) : null}
          {dati.apreNcAuto ? (
            <p className="mt-1 flex gap-2 text-sm">
              <span aria-hidden="true">⚠</span>
              {t('avvisoNc')}
            </p>
          ) : null}
        </fieldset>
      ) : null}

      {registra.error ? <AvvisoErrore errore={registra.error} /> : null}
      <InviaModulo inCorso={registra.isPending} testo={t('conferma')} testoInCorso={t('inCorso')} />
    </form>
  );
}

/**
 * F-033: compilazione rapida di un punto di controllo (docs/07 W-02), generata dai campi del
 * modello: tastierino numerico con la virgola, esito nei/fuori limite mentre si digita, azione
 * correttiva obbligatoria se fuori limite (predefinite dal consulente + "Altro").
 */
export function PaginaCompila() {
  const { t } = useTranslation('compila');
  const { tenantId, puntoId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const dati = useQuery({
    ...queryCompilazione(tenantId, sede?.id ?? '', puntoId),
    enabled: sede !== undefined,
  });
  const [salvata, setSalvata] = useState<EsitoRegistrazione | null>(null);
  const [giro, setGiro] = useState(0);
  const d = dati.data;

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <header className="flex items-start gap-2">
        <Link
          to="/t/$tenantId"
          params={{ tenantId }}
          aria-label={t('indietro')}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-100"
        >
          <ArrowLeft aria-hidden="true" className="size-6" />
        </Link>
        <div className="flex min-w-0 flex-col">
          <h1 className="text-2xl font-bold">{d?.nome ?? '…'}</h1>
          {d?.locale ? <p className="text-neutro-700">{d.locale}</p> : null}
        </div>
      </header>
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {d ? (
        salvata ? (
          <Esito
            tenantId={tenantId}
            esito={salvata}
            onNuova={() => {
              setSalvata(null);
              setGiro((g) => g + 1);
            }}
          />
        ) : !d.attivo ? (
          <p className="rounded-md bg-stato-attenzione-sfondo p-3">{t('disattivato')}</p>
        ) : !d.configurato ? (
          <p className="rounded-md bg-stato-attenzione-sfondo p-3">{t('nonConfigurato')}</p>
        ) : (
          <>
            <RiepilogoLimiti dati={d} />
            <Modulo key={giro} tenantId={tenantId} dati={d} onSalvata={setSalvata} />
          </>
        )
      ) : null}
    </div>
  );
}
