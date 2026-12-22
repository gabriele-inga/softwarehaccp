import type { AttivitaPulizie, VocePulizie } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { History } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPianoPulizie } from '../../api/pulizie.js';
import { queryOggi, useRegistra } from '../../api/registrazioni.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk } from '../accesso/comune.js';
import { DettaglioProdotto } from '../prodotti-pulizia/DettaglioProdotto.js';
import { SoloSeConsentita } from '../../componenti/SoloSeConsentita.js';

const rotta = getRouteApi('/t/$tenantId/pulizie');

const ora = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

type Voce = VocePulizie;
const nomeProdotto = (v: Voce) => v.prodottoAnagrafica?.nome ?? v.prodotto;

/** Un gruppo (pulizie o sanificazioni) con la propria selezione e il proprio tasto. */
function Gruppo({
  tenantId,
  sedeId,
  attivita,
  voci,
  titolo,
}: {
  tenantId: string;
  sedeId: string;
  attivita: AttivitaPulizie;
  voci: readonly Voce[];
  /** Intestazione del gruppo (assente se è l'unico). */
  titolo: string | null;
}) {
  const { t } = useTranslation('pulizie');
  const registra = useRegistra(
    tenantId,
    sedeId,
    (puntoId) => voci.find((v) => v.puntoId === puntoId)?.superficie ?? '',
  );
  const [scelte, setScelte] = useState<string[]>([]);
  const [inCorso, setInCorso] = useState(false);
  const [fatte, setFatte] = useState<number | null>(null);
  const [errore, setErrore] = useState<unknown>(null);
  const san = attivita === 'sanificazione';

  async function segna() {
    setInCorso(true);
    setErrore(null);
    let n = 0;
    try {
      for (const v of voci.filter((x) => scelte.includes(x.id))) {
        await registra.mutateAsync({
          id: crypto.randomUUID(),
          puntoId: v.puntoId,
          eseguitaIl: new Date().toISOString(),
          // F-225: il prodotto dell'anagrafica, altrimenti il testo libero della voce.
          valori: { eseguita: true, ...(nomeProdotto(v) ? { prodotto: nomeProdotto(v) } : {}) },
        });
        n++;
      }
    } catch (e) {
      setErrore(e);
    } finally {
      setInCorso(false);
      setFatte(n);
      setScelte([]);
    }
  }

  // Resta montato anche quando le voci fatte escono dall'elenco, per il messaggio di esito.
  if (voci.length === 0 && !fatte && !errore) return null;
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
      {titolo && voci.length > 0 ? <h2 className="text-titolo-sezione">{titolo}</h2> : null}
      {errore ? <AvvisoErrore errore={errore} /> : null}
      {fatte ? (
        <AvvisoOk>
          {san ? t('registrateSan', { count: fatte }) : t('registrate', { count: fatte })}
        </AvvisoOk>
      ) : null}
      {voci.length > 0 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">{san ? t('scegliSan') : t('scegli')}</legend>
          <label className="flex min-h-tocco items-center gap-3 px-1">
            <input
              type="checkbox"
              className="size-5"
              checked={scelte.length === voci.length}
              onChange={(e) => {
                setScelte(e.target.checked ? voci.map((v) => v.id) : []);
              }}
            />
            <span>{t('tutte')}</span>
          </label>
          {voci.map((v) => (
            <label
              key={v.id}
              className="flex min-h-tocco items-center gap-3 rounded-lg border border-bordo px-4 py-2 hover:bg-superficie-tenue"
            >
              <input
                type="checkbox"
                className="size-5"
                checked={scelte.includes(v.id)}
                onChange={(e) => {
                  setScelte((s) => (e.target.checked ? [...s, v.id] : s.filter((x) => x !== v.id)));
                }}
              />
              <span className="flex flex-col">
                <span className="font-medium">{v.superficie}</span>
                <span className="text-sm text-neutro-600">
                  {[v.locale, nomeProdotto(v)].filter(Boolean).join(' · ')}
                </span>
                {v.prodottoAnagrafica ? (
                  <DettaglioProdotto
                    tenantId={tenantId}
                    prodotto={v.prodottoAnagrafica}
                    senzaScheda
                  />
                ) : null}
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {voci.length > 0 ? (
        <Pulsante
          dimensione="grande"
          className="md:self-start"
          disabled={scelte.length === 0 || inCorso}
          onClick={() => void segna()}
        >
          {inCorso
            ? t('salvataggio')
            : san
              ? t('segnaSan', { count: scelte.length })
              : t('segna', { count: scelte.length })}
        </Pulsante>
      ) : null}
    </section>
  );
}

/**
 * F-041: compilazione rapida multipla: le voci del piano da fare ora, da selezionare e segnare
 * come eseguite insieme (una registrazione per voce, ognuna sul suo controllo atteso). F-168:
 * pulizie e sanificazioni in due gruppi distinti. F-270: è una scheda di «Controlli da fare»,
 * quindi senza freccia di ritorno.
 */
function Pulizie() {
  const { t } = useTranslation('pulizie');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const sedeId = sede?.id ?? '';
  const piano = useQuery({ ...queryPianoPulizie(tenantId, sedeId), enabled: sede !== undefined });
  const oggi = useQuery({ ...queryOggi(tenantId, sedeId), enabled: sede !== undefined });

  const aperti = new Set(oggi.data?.daFare.filter((c) => c.inCorso).map((c) => c.puntoId) ?? []);
  const daFare = (piano.data?.voci ?? []).filter((v) => v.attivo && aperti.has(v.puntoId));
  // F-404 (collaudo B-25): quelle di oggi la cui finestra non è ancora aperta. Prima la pagina
  // diceva «nessuna da fare» mentre «Controlli di oggi» le mostrava come «più tardi».
  const vociAttive = new Map(
    (piano.data?.voci ?? []).filter((v) => v.attivo).map((v) => [v.puntoId, v]),
  );
  const piuTardi = (oggi.data?.daFare ?? [])
    .filter((c) => !c.inCorso && !aperti.has(c.puntoId) && vociAttive.has(c.puntoId))
    .sort((a, b) => a.finestraInizio.localeCompare(b.finestraInizio));
  const pulizie = daFare.filter((v) => v.attivita === 'pulizia');
  const sanificazioni = daFare.filter((v) => v.attivita === 'sanificazione');

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={sede?.nome}
        azioni={
          // F-173: storico delle esecuzioni per addetto.
          <Pulsante asChild variante="secondario">
            <Link to="/t/$tenantId/pulizie/storico" params={{ tenantId }}>
              <History aria-hidden="true" className="size-4" />
              {t('vediStorico')}
            </Link>
          </Pulsante>
        }
      />
      {/* Collaudo 2026-12-14: anche l'errore dei controlli di oggi (es. 403 a chi ha solo la
          lettura dei registri), altrimenti la pagina restava vuota senza spiegazioni. */}
      {piano.error || oggi.error ? <AvvisoErrore errore={piano.error ?? oggi.error} /> : null}
      {piano.isSuccess && oggi.isSuccess && daFare.length === 0 ? (
        <p className="text-neutro-600">
          {piuTardi.length > 0 ? t('nessunaOraPiuTardi') : t('nessunaDaFare')}
        </p>
      ) : null}
      {sede ? (
        // F-270: pulizie e sanificazioni affiancate su desktop.
        <div className="grid gap-4 lg:grid-cols-[repeat(auto-fit,minmax(24rem,1fr))] lg:items-start">
          <Gruppo
            tenantId={tenantId}
            sedeId={sede.id}
            attivita="pulizia"
            voci={pulizie}
            titolo={sanificazioni.length > 0 ? t('gruppoPulizie') : null}
          />
          <Gruppo
            tenantId={tenantId}
            sedeId={sede.id}
            attivita="sanificazione"
            voci={sanificazioni}
            titolo={t('gruppoSanificazioni')}
          />
        </div>
      ) : null}
      {piuTardi.length > 0 ? (
        <section
          aria-labelledby="pulizie-piu-tardi"
          className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda"
        >
          <h2 id="pulizie-piu-tardi" className="text-titolo-sezione">
            {t('piuTardi', { count: piuTardi.length })}
          </h2>
          <ul className="flex flex-col divide-y divide-bordo">
            {piuTardi.map((c) => (
              <li key={c.controlloId} className="flex flex-wrap justify-between gap-x-3 py-2">
                <span className="font-medium">
                  {vociAttive.get(c.puntoId)?.superficie ?? c.nome}
                </span>
                <span className="text-sm text-neutro-600 tabular-nums">
                  {t('finestraPiuTardi', {
                    inizio: ora(c.finestraInizio),
                    fine: ora(c.finestraFine),
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </ContenitorePagina>
  );
}

/** F-403 (B-23): chi non ha i permessi per la pagina legge perché, invece di un errore 403. */
export function PaginaPulizie() {
  const { tenantId } = rotta.useParams();
  return (
    <SoloSeConsentita tenantId={tenantId} pagina="/t/$tenantId/pulizie">
      <Pulizie />
    </SoloSeConsentita>
  );
}
