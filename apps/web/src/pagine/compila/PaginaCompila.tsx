import type { Compilazione, EsitoRegistrazione } from '@haccp/shared';
import { classi, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPlanimetria } from '../../api/infestanti.js';
import { queryCompilazione, useRegistra, type InCoda } from '../../api/registrazioni.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { DdtRicevimento } from '../lotti/DdtRicevimento.js';
import { LottiRicevimento } from '../lotti/LottiRicevimento.js';
import { ModuloCompilazione, RiepilogoLimiti } from './ModuloCompilazione.js';

const rotta = getRouteApi('/t/$tenantId/compila/$puntoId');

function Esito({
  tenantId,
  esito,
  onNuova,
  sedeRicevimento,
}: {
  tenantId: string;
  esito: EsitoRegistrazione;
  onNuova: () => void;
  /** F-139: sede del ricevimento merci, per registrare i lotti della consegna. */
  sedeRicevimento: string | null;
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
      <Link
        to="/t/$tenantId/registri/$registrazioneId"
        params={{ tenantId, registrazioneId: esito.id }}
        className="min-h-tocco content-center self-start underline"
      >
        {t('vediRegistrazione')}
      </Link>
      {sedeRicevimento ? (
        <>
          <LottiRicevimento
            tenantId={tenantId}
            sedeId={sedeRicevimento}
            registrazioneId={esito.id}
          />
          <DdtRicevimento tenantId={tenantId} sedeId={sedeRicevimento} registrazioneId={esito.id} />
        </>
      ) : null}
      {esito.ncId ? (
        <p className="flex flex-wrap items-center gap-2">
          <span>{t('ncAperta')}</span>
          <Link
            to="/t/$tenantId/nc/$ncId"
            params={{ tenantId, ncId: esito.ncId }}
            className="min-h-tocco content-center font-semibold underline"
          >
            {t('vediNc')}
          </Link>
        </p>
      ) : null}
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

/** F-156: planimetria della sede, aperta a richiesta, per trovare la postazione. */
function PlanimetriaPostazioni({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('compila');
  const planimetria = useQuery(queryPlanimetria(tenantId, sedeId));
  const url = planimetria.data?.url;
  if (!url) return null;
  return (
    <details className="rounded-lg bg-white p-3">
      <summary className="min-h-tocco cursor-pointer content-center font-medium">
        {t('planimetria')}
      </summary>
      <a href={url} target="_blank" rel="noreferrer" className="mt-2 block">
        <img
          src={url}
          alt={t('planimetriaAlt')}
          className="w-full rounded-md border border-neutro-300 object-contain"
        />
      </a>
    </details>
  );
}

/** Valore di `<input type="datetime-local">` (ora del dispositivo) da un istante ISO. */
function perInputLocale(iso: string): string {
  const d = new Date(iso);
  const due = (n: number) => String(n).padStart(2, '0');
  return `${String(d.getFullYear())}-${due(d.getMonth() + 1)}-${due(d.getDate())}T${due(d.getHours())}:${due(d.getMinutes())}`;
}

const oraBreve = (d: Date) => d.toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });

/**
 * F-169 (Q-007, ipotesi di default): controllo mancato registrato in ritardo. L'ora del controllo
 * sta nella sua finestra e non nel futuro; oltre la soglia della sede serve il motivo.
 */
function DatiTardivi({
  finestra,
  soglia,
  ora,
  onOra,
  motivo,
  onMotivo,
  tentato,
}: {
  finestra: { inizio: string; fine: string };
  soglia: number | null;
  ora: string;
  onOra: (v: string) => void;
  motivo: string;
  onMotivo: (v: string) => void;
  tentato: boolean;
}) {
  const { t } = useTranslation('compila');
  const idOra = useId();
  const idMotivo = useId();
  // Ora di apertura del form: basta per i limiti del campo (il controllo vero è all'invio).
  const [adesso] = useState(() => Date.now());
  const v = validaTardivo(finestra, soglia, ora, motivo, adesso);
  return (
    <section
      aria-labelledby={`${idOra}-titolo`}
      className="flex flex-col gap-3 rounded-lg bg-stato-attenzione-sfondo p-3"
    >
      <h2 id={`${idOra}-titolo`} className="font-semibold text-stato-attenzione">
        {t('tardivoTitolo')}
      </h2>
      <p className="text-sm">{t('tardivoSpiegazione')}</p>
      <label htmlFor={idOra} className="font-medium">
        {t('oraControllo')}
      </label>
      <input
        id={idOra}
        type="datetime-local"
        className="min-h-tocco rounded-md border border-neutro-300 bg-white px-3"
        value={ora}
        min={perInputLocale(finestra.inizio)}
        max={perInputLocale(new Date(Math.min(Date.parse(finestra.fine), adesso)).toISOString())}
        onChange={(e) => {
          onOra(e.target.value);
        }}
        aria-invalid={tentato && !v.oraValida}
      />
      {tentato && !v.oraValida ? (
        <p role="alert" className="text-sm text-stato-critico">
          {t('oraFuoriFinestra', {
            inizio: oraBreve(new Date(finestra.inizio)),
            fine: oraBreve(new Date(finestra.fine)),
          })}
        </p>
      ) : null}
      {v.serveMotivo ? (
        <>
          <label htmlFor={idMotivo} className="font-medium">
            {t('motivoRitardo')}
          </label>
          <textarea
            id={idMotivo}
            rows={2}
            maxLength={500}
            className="rounded-md border border-neutro-300 bg-white p-2"
            value={motivo}
            onChange={(e) => {
              onMotivo(e.target.value);
            }}
            aria-invalid={tentato && !v.motivoValido}
          />
          {tentato && !v.motivoValido ? (
            <p role="alert" className="text-sm text-stato-critico">
              {t('motivoRitardoMancante')}
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function validaTardivo(
  finestra: { inizio: string; fine: string },
  soglia: number | null,
  ora: string,
  motivo: string,
  adesso: number,
) {
  const istante = new Date(ora).getTime();
  const oraValida =
    !Number.isNaN(istante) &&
    istante >= Math.floor(Date.parse(finestra.inizio) / 60_000) * 60_000 &&
    istante < Date.parse(finestra.fine) &&
    istante <= adesso;
  const serveMotivo = soglia !== null && adesso - istante > soglia * 60_000;
  const motivoValido = !serveMotivo || motivo.trim() !== '';
  return { istante, oraValida, serveMotivo, motivoValido, valido: oraValida && motivoValido };
}

function Modulo({
  tenantId,
  dati,
  finestra,
  onSalvata,
}: {
  tenantId: string;
  dati: Compilazione;
  finestra: { inizio: string; fine: string } | null;
  onSalvata: (e: EsitoRegistrazione | InCoda) => void;
}) {
  const registra = useRegistra(tenantId, dati.sedeId, dati.nome);
  // Stesso id per i nuovi tentativi dopo un errore di rete: l'api non crea doppioni.
  const [id] = useState(() => crypto.randomUUID());
  const [ora, setOra] = useState(() => (finestra ? perInputLocale(finestra.inizio) : ''));
  const [motivo, setMotivo] = useState('');
  const [tentato, setTentato] = useState(false);
  const soglia = dati.sogliaTardivaMinuti ?? null;
  return (
    <>
      {finestra ? (
        <DatiTardivi
          finestra={finestra}
          soglia={soglia}
          ora={ora}
          onOra={setOra}
          motivo={motivo}
          onMotivo={setMotivo}
          tentato={tentato}
        />
      ) : null}
      <ModuloCompilazione
        tenantId={tenantId}
        dati={dati}
        inCorso={registra.isPending}
        errore={registra.error}
        onConferma={({ valori, azioneCorrettiva }) => {
          let eseguitaIl = new Date().toISOString();
          let motivoRitardo: string | undefined;
          if (finestra) {
            setTentato(true);
            const v = validaTardivo(finestra, soglia, ora, motivo, Date.now());
            if (!v.valido) return;
            eseguitaIl = new Date(v.istante).toISOString();
            if (v.serveMotivo) motivoRitardo = motivo.trim();
          }
          registra.mutate(
            {
              id,
              puntoId: dati.puntoId,
              eseguitaIl,
              valori,
              azioneCorrettiva,
              ...(motivoRitardo ? { motivoRitardo } : {}),
            },
            { onSuccess: onSalvata },
          );
        }}
      />
    </>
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
  const { inizio, fine } = rotta.useSearch();
  const finestra = inizio && fine ? { inizio, fine } : null;
  const { sede } = useSedeCorrente(tenantId);
  const dati = useQuery({
    ...queryCompilazione(tenantId, sede?.id ?? '', puntoId),
    enabled: sede !== undefined,
  });
  const [salvata, setSalvata] = useState<EsitoRegistrazione | InCoda | null>(null);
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
        salvata && 'inCoda' in salvata ? (
          <div className="flex flex-col gap-3">
            <p
              role="status"
              className="rounded-md bg-stato-attenzione-sfondo p-3 text-stato-attenzione"
            >
              {t('salvataSulDispositivo')}
            </p>
            <Pulsante
              type="button"
              variante="secondario"
              onClick={() => {
                setSalvata(null);
                setGiro((g) => g + 1);
              }}
            >
              {t('nuova')}
            </Pulsante>
          </div>
        ) : salvata ? (
          <Esito
            tenantId={tenantId}
            esito={salvata}
            sedeRicevimento={d.template === 'ricevimento' ? d.sedeId : null}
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
            {d.template === 'infestanti' ? (
              <PlanimetriaPostazioni tenantId={tenantId} sedeId={d.sedeId} />
            ) : null}
            <Modulo
              key={giro}
              tenantId={tenantId}
              dati={d}
              finestra={giro === 0 ? finestra : null}
              onSalvata={setSalvata}
            />
          </>
        )
      ) : null}
    </div>
  );
}
