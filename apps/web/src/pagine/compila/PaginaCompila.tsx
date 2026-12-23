import { formattaData, type Compilazione, type EsitoRegistrazione } from '@haccp/shared';
import {
  Avviso,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPlanimetria } from '../../api/infestanti.js';
import { queryContesto } from '../../api/query.js';
import { queryCompilazione, queryOggi, useRegistra, type InCoda } from '../../api/registrazioni.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ProteggiModulo } from '../../componenti/ProteggiModulo.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl, urlPresente } from '../../componenti/anteprima/sorgenti.js';
import { DdtRicevimento } from '../lotti/DdtRicevimento.js';
import { LottiRicevimento } from '../lotti/LottiRicevimento.js';
import { ModuloCompilazione, RiepilogoLimiti } from './ModuloCompilazione.js';

const rotta = getRouteApi('/t/$tenantId/compila/$puntoId');

function Esito({
  tenantId,
  esito,
  onNuova,
  sedeRicevimento,
  scadenzaRicevuta,
}: {
  tenantId: string;
  esito: EsitoRegistrazione;
  onNuova: () => void;
  /** F-139: sede del ricevimento merci, per registrare i lotti della consegna. */
  sedeRicevimento: string | null;
  /** F-400 (collaudo B-02): scadenza scritta nel ricevimento, proposta per i lotti. */
  scadenzaRicevuta: string | null;
}) {
  const { t } = useTranslation('compila');
  const fuori = esito.esito === 'non_conforme';
  // F-274 (collaudo M-02): nessun valore confrontato con un limite, quindi nessuna spunta verde.
  const neutro = esito.esito === 'senza_limite';
  return (
    <div className="flex flex-col gap-4">
      <Avviso
        tono={fuori ? 'critico' : neutro ? 'info' : 'successo'}
        role="status"
        className="py-3 text-base font-semibold"
      >
        <p>
          {fuori
            ? t('salvataFuoriLimite')
            : neutro
              ? t('salvataSenzaLimiti')
              : t('salvataNelLimiti')}
        </p>
      </Avviso>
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
            scadenza={scadenzaRicevuta}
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
    <details className="rounded-lg bg-superficie px-4 py-1 shadow-scheda">
      <summary className="min-h-tocco cursor-pointer content-center font-medium">
        {t('planimetria')}
      </summary>
      <ApriFile
        sorgente={sorgenteUrl(t('planimetria'), async () =>
          urlPresente((await planimetria.refetch()).data?.url),
        )}
        className="mt-2 block w-full"
      >
        <img
          src={url}
          alt={t('planimetriaAlt')}
          className="mb-3 w-full rounded-md border border-bordo object-contain"
        />
      </ApriFile>
    </details>
  );
}

const oraRoma = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

/**
 * F-170: controlli mancati di questo punto (gli stessi di "Mancati" in Oggi), con l'ora in cui
 * dovevano essere fatti: da qui (es. aprendo il QR del frigorifero) si passa all'inserimento
 * tardivo (F-169) nella finestra del controllo.
 */
function MancatiDelPunto({
  tenantId,
  sedeId,
  puntoId,
}: {
  tenantId: string;
  sedeId: string;
  puntoId: string;
}) {
  const { t } = useTranslation('compila');
  const oggi = useQuery(queryOggi(tenantId, sedeId));
  const mancati = (oggi.data?.mancati ?? []).filter((c) => c.puntoId === puntoId);
  if (mancati.length === 0) return null;
  return (
    <Avviso tono="attenzione">
      <p>{t('mancatiDelPunto', { count: mancati.length })}</p>
      <ul className="mt-1 flex flex-col">
        {mancati.map((c) => (
          <li key={c.controlloId}>
            <Link
              to="/t/$tenantId/compila/$puntoId"
              params={{ tenantId, puntoId }}
              search={{ inizio: c.finestraInizio, fine: c.finestraFine }}
              className="flex min-h-tocco items-center font-semibold underline"
            >
              {t('registraMancatoDel', {
                giorno: formattaData(new Date(c.finestraInizio)),
                inizio: oraRoma(c.finestraInizio),
                fine: oraRoma(c.finestraFine),
              })}
            </Link>
          </li>
        ))}
      </ul>
    </Avviso>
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
      className="flex flex-col gap-3 rounded-lg border-l-4 border-tono-attenzione bg-tono-attenzione-sfondo p-4"
    >
      <h2 id={`${idOra}-titolo`} className="text-titolo-sezione text-tono-attenzione">
        {t('tardivoTitolo')}
      </h2>
      <p className="text-sm">{t('tardivoSpiegazione')}</p>
      <label htmlFor={idOra} className="font-medium">
        {t('oraControllo')}
      </label>
      <input
        id={idOra}
        type="datetime-local"
        className={classiControllo(tentato && !v.oraValida)}
        value={ora}
        min={perInputLocale(finestra.inizio)}
        max={perInputLocale(new Date(Math.min(Date.parse(finestra.fine), adesso)).toISOString())}
        onChange={(e) => {
          onOra(e.target.value);
        }}
        aria-invalid={tentato && !v.oraValida}
      />
      {tentato && !v.oraValida ? (
        <p role="alert" className="text-sm font-medium text-tono-critico">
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
            className={`${classiControllo(tentato && !v.motivoValido)} py-2`}
            value={motivo}
            onChange={(e) => {
              onMotivo(e.target.value);
            }}
            aria-invalid={tentato && !v.motivoValido}
          />
          {tentato && !v.motivoValido ? (
            <p role="alert" className="text-sm font-medium text-tono-critico">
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
  onSalvata: (e: EsitoRegistrazione | InCoda, valori: Record<string, unknown>) => void;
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
        onConferma={({ valori, azioneCorrettiva, strumentoId }) => {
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
              ...(strumentoId ? { strumentoId } : {}),
            },
            {
              onSuccess: (e) => {
                onSalvata(e, valori);
              },
            },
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
  const contesto = useQuery(queryContesto(tenantId));
  const gestisceLimiti = contesto.data?.permessi.config_registri.livello === 'gestione';
  const dati = useQuery({
    ...queryCompilazione(tenantId, sede?.id ?? '', puntoId),
    enabled: sede !== undefined,
  });
  const [salvata, setSalvata] = useState<EsitoRegistrazione | InCoda | null>(null);
  const [scadenzaRicevuta, setScadenzaRicevuta] = useState<string | null>(null);
  const [giro, setGiro] = useState(0);
  const d = dati.data;

  return (
    <ContenitorePagina larghezza="stretta" className="max-w-md">
      <IntestazionePagina
        titolo={d?.nome ?? '…'}
        sottotitolo={d?.locale ?? undefined}
        indietro={
          <Link
            to="/t/$tenantId"
            params={{ tenantId }}
            aria-label={t('indietro')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {d ? (
        salvata && 'inCoda' in salvata ? (
          <div className="flex flex-col gap-3">
            <Avviso tono="attenzione" role="status">
              <p>{t('salvataSulDispositivo')}</p>
            </Avviso>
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
            scadenzaRicevuta={scadenzaRicevuta}
            onNuova={() => {
              setSalvata(null);
              setGiro((g) => g + 1);
            }}
          />
        ) : !d.attivo ? (
          <Avviso tono="attenzione">
            <p>{t('disattivato')}</p>
          </Avviso>
        ) : !d.configurato ? (
          <Avviso tono="attenzione">
            <p>{t('nonConfigurato')}</p>
          </Avviso>
        ) : (
          <>
            {finestra ? null : (
              <MancatiDelPunto tenantId={tenantId} sedeId={d.sedeId} puntoId={d.puntoId} />
            )}
            <RiepilogoLimiti dati={d} gestisceLimiti={gestisceLimiti} />
            {d.template === 'infestanti' ? (
              <PlanimetriaPostazioni tenantId={tenantId} sedeId={d.sedeId} />
            ) : null}
            {/* F-401 (collaudo B-16): «Indietro» o ricarica a metà chiedono prima conferma. */}
            <ProteggiModulo key={`${String(giro)}-${inizio ?? ''}`}>
              <Modulo
                // F-170: dal riquadro dei mancati cambia la finestra sulla stessa pagina.
                tenantId={tenantId}
                dati={d}
                finestra={giro === 0 ? finestra : null}
                onSalvata={(e, valori) => {
                  const scadenza = valori['scadenza_prodotto'];
                  setScadenzaRicevuta(typeof scadenza === 'string' ? scadenza : null);
                  setSalvata(e);
                }}
              />
            </ProteggiModulo>
          </>
        )
      ) : null}
    </ContenitorePagina>
  );
}
