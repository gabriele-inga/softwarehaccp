import { Avviso, classi, Pulsante } from '@haccp/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Bell,
  Building2,
  Download,
  History,
  KeyRound,
  Palette,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client.js';
import { querySessione } from '../api/query.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import { SceltaTema } from '../componenti/SceltaTema.js';
import { ApriFile } from '../componenti/anteprima/ApriFile.js';
import { sorgenteUrl, urlApi } from '../componenti/anteprima/sorgenti.js';
import { useDesktop } from '../componenti/useDesktop.js';
import { RiquadroAccesso } from './accesso/comune.js';
import { MieiAccessi } from './notifiche/MieiAccessi.js';
import { PreferenzeNotifiche } from './notifiche/PreferenzeNotifiche.js';
// ── corsia B ──
import { NotifichePush } from './push/NotifichePush.js';
// ── fine corsia B ──

/** Sezioni del profilo, nell'ordine dell'indice. */
const SEZIONI = [
  { id: 'accesso', Icona: KeyRound },
  { id: 'aspetto', Icona: Palette },
  { id: 'notifiche', Icona: Bell },
  { id: 'accessi', Icona: History },
  { id: 'dati', Icona: Download },
] as const satisfies readonly { id: string; Icona: LucideIcon }[];
type IdSezione = (typeof SEZIONI)[number]['id'];

/**
 * Cambio della password (collaudo M-07) con il collegamento monouso via email, lo stesso di
 * «Password dimenticata» (F-010): la rotta esiste già e chiude tutte le sessioni dopo il cambio.
 */
function CambioPassword({ email }: { email: string }) {
  const { t } = useTranslation('profilo');
  const richiedi = useMutation({
    mutationFn: () => api.post('/auth/password/recupero', { email }),
  });
  return (
    <section className="flex flex-col gap-2" aria-labelledby="titolo-accesso">
      <h2 id="titolo-accesso" className="text-titolo-sezione">
        {t('accesso.titolo')}
      </h2>
      <p className="text-sm text-neutro-600">{t('accesso.spiegazione')}</p>
      <h3 className="mt-2 text-titolo-scheda">{t('accesso.cambia')}</h3>
      <p className="text-sm text-neutro-600">{t('accesso.cambiaSpiegazione')}</p>
      {richiedi.error ? <AvvisoErrore errore={richiedi.error} /> : null}
      {richiedi.isSuccess ? (
        <Avviso tono="successo" role="status">
          <p>{t('accesso.inviata')}</p>
        </Avviso>
      ) : (
        <Pulsante
          type="button"
          variante="secondario"
          className="self-start"
          disabled={richiedi.isPending}
          onClick={() => {
            richiedi.mutate();
          }}
        >
          {richiedi.isPending ? t('accesso.invio') : t('accesso.invia')}
        </Pulsante>
      )}
    </section>
  );
}

/** Dati personali da scaricare (F-124). */
function DatiPersonali() {
  const { t } = useTranslation('profilo');
  const { t: tAnteprima } = useTranslation('anteprima');
  return (
    <section className="flex flex-col gap-2" aria-labelledby="titolo-dati-personali">
      <h2 id="titolo-dati-personali" className="text-titolo-sezione">
        {t('datiPersonali')}
      </h2>
      <p className="text-sm text-neutro-600">{t('spiegazioneDatiPersonali')}</p>
      <ApriFile
        sorgente={sorgenteUrl(tAnteprima('nomi.datiPersonali'), urlApi('/me/dati-personali'))}
        className="min-h-tocco self-start content-center text-left font-medium text-accento underline"
      >
        {t('scaricaDatiPersonali')}
      </ApriFile>
    </section>
  );
}

/**
 * F-130 (docs/07 `/profilo`): dati dell'account, notifiche, ultimi accessi e dati personali.
 * F-247: aspetto (tema chiaro, scuro o come il sistema), salvato su questo dispositivo.
 * F-236: la verifica in due passaggi è il codice via email chiesto al login (scelta per ruolo
 * dall'Amministratore dell'azienda): non c'è nulla da attivare o gestire qui.
 * F-270: contenuto della finestra del profilo. Su desktop a sinistra chi sei e l'indice, a destra
 * una sezione alla volta; sul telefono le sezioni sono una sotto l'altra.
 */
export function Profilo() {
  const { t } = useTranslation(['profilo', 'menu']);
  const desktop = useDesktop();
  const [scelta, setScelta] = useState<IdSezione>('accesso');
  const sessione = useQuery(querySessione);
  if (!sessione.data) return null;
  const { utente, membership } = sessione.data;
  const nomeCompleto = [utente.nome, utente.cognome].filter(Boolean).join(' ');
  const sigla = `${utente.nome.charAt(0)}${utente.cognome?.charAt(0) ?? ''}`.toUpperCase();

  const contenuti: Record<IdSezione, ReactNode> = {
    accesso: <CambioPassword email={utente.email} />,
    aspetto: <SceltaTema />,
    notifiche: (
      <>
        <PreferenzeNotifiche />
        {/* ── corsia B ── */}
        <NotifichePush />
        {/* ── fine corsia B ── */}
      </>
    ),
    accessi: <MieiAccessi />,
    dati: <DatiPersonali />,
  };

  return (
    <div className="scorrimento-fine flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain md:flex-row md:overflow-hidden">
      <section
        aria-label={t('chiSei')}
        className="scorrimento-fine flex shrink-0 flex-col gap-4 bg-primario/6 p-4 md:w-72 md:overflow-y-auto md:p-5"
      >
        <h1
          data-autofocus-riserva=""
          tabIndex={-1}
          className="pr-10 text-titolo-sezione outline-none focus-visible:outline-none md:pr-0"
        >
          {t('titolo')}
        </h1>
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-barra-bordo to-barra text-base font-bold text-barra-testo"
          >
            {sigla}
          </span>
          <div className="min-w-0 text-sm">
            <p className="font-semibold">{nomeCompleto}</p>
            <p className="break-all text-neutro-600">{utente.email}</p>
          </div>
        </div>
        {desktop ? (
          <nav aria-label={t('indice.titolo')}>
            <ul className="-mx-2 flex flex-col gap-0.5">
              {SEZIONI.map(({ id, Icona }) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-current={scelta === id ? 'true' : undefined}
                    onClick={() => {
                      setScelta(id);
                    }}
                    className={classi(
                      'flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-medium text-neutro-700 hover:bg-superficie/60 hover:text-neutro-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento',
                      scelta === id &&
                        'bg-superficie font-semibold text-neutro-900 shadow-voce-attiva hover:bg-superficie',
                    )}
                  >
                    <Icona aria-hidden="true" className="size-4.5 shrink-0 text-neutro-600" />
                    {t(`indice.${id}`)}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {membership.length > 0 ? (
          <div className="flex flex-col gap-2 md:mt-auto md:border-t md:border-primario/10 md:pt-4">
            <h2 className="text-xs font-bold tracking-[0.08em] text-neutro-600 uppercase">
              {t('aziende')}
            </h2>
            <ul className="flex flex-col gap-2">
              {membership.map((m) => (
                <li key={m.tenantId} className="flex items-start gap-2 text-sm">
                  <Building2
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-neutro-600"
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{m.ragioneSociale}</span>
                    <span className="text-neutro-600">{t(`menu:ruoli.${m.ruolo}`)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
      <div className="scorrimento-fine flex min-w-0 flex-1 flex-col gap-6 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] max-md:divide-y max-md:divide-bordo max-md:*:pb-6 md:overflow-y-auto md:overscroll-contain md:p-5 md:pr-16 md:pl-8">
        {SEZIONI.filter(({ id }) => !desktop || id === scelta).map(({ id }) => (
          <div key={id} data-sezione={id} className="flex flex-col gap-6">
            {contenuti[id]}
          </div>
        ))}
      </div>
    </div>
  );
}

/** `/profilo` senza una sessione (es. da un'email): con la sessione si apre la finestra. */
export function PaginaProfilo() {
  const { t } = useTranslation('profilo');
  return (
    <RiquadroAccesso titolo={t('titolo')} introduzione={t('serveAccesso')}>
      <Link
        to="/accedi"
        search={{ ritorno: '/profilo' }}
        className="min-h-tocco content-center font-medium text-accento underline"
      >
        {t('vaiAccesso')}
      </Link>
    </RiquadroAccesso>
  );
}
