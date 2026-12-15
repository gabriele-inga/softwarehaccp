import {
  Avviso,
  classi,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  RiquadroIcona,
  type ColoreRiquadro,
} from '@haccp/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Bell,
  BellRing,
  Building2,
  Download,
  History,
  KeyRound,
  Palette,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client.js';
import { querySessione } from '../api/query.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import { SceltaTema } from '../componenti/SceltaTema.js';
import { ApriFile } from '../componenti/anteprima/ApriFile.js';
import { sorgenteUrl, urlApi } from '../componenti/anteprima/sorgenti.js';
import { RiquadroAccesso } from './accesso/comune.js';
import { MieiAccessi } from './notifiche/MieiAccessi.js';
import { PreferenzeNotifiche } from './notifiche/PreferenzeNotifiche.js';
// ── corsia B ──
import { NotifichePush } from './push/NotifichePush.js';
// ── fine corsia B ──

/** Sezioni della pagina, nell'ordine in cui compaiono e nell'indice a lato. */
const SEZIONI = ['accesso', 'aspetto', 'notifiche', 'accessi', 'dati'] as const;
type IdSezione = (typeof SEZIONI)[number];

const ancora = (id: IdSezione) => `profilo-${id}`;

/**
 * Una sezione del profilo: scheda con il riquadro dell'icona a sinistra e il contenuto a destra.
 * Il titolo lo porta il contenuto (i riquadri esistenti hanno già il loro), così non si ripete.
 */
function Sezione({
  id,
  Icona,
  colore = 'acciaio',
  children,
}: {
  id?: IdSezione;
  Icona: LucideIcon;
  colore?: ColoreRiquadro;
  children: ReactNode;
}) {
  return (
    <div
      id={id ? ancora(id) : undefined}
      className="flex scroll-mt-24 items-start gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
    >
      <RiquadroIcona colore={colore} dimensione="grande" className="hidden sm:flex">
        <Icona />
      </RiquadroIcona>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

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

/**
 * F-130 (docs/07 `/profilo`): dati dell'account, notifiche, ultimi accessi e dati personali.
 * F-247: aspetto (tema chiaro, scuro o come il sistema), salvato su questo dispositivo.
 * F-236: la verifica in due passaggi è il codice via email chiesto al login (scelta per ruolo
 * dall'Amministratore dell'azienda): non c'è nulla da attivare o gestire qui.
 * F-264: pagina a sezioni, con la scheda di chi sei e l'indice a lato su desktop, e il cambio
 * della password.
 */
export function PaginaProfilo() {
  const { t } = useTranslation(['profilo', 'menu']);
  const { t: tAnteprima } = useTranslation('anteprima');
  const sessione = useQuery(querySessione);

  if (sessione.isPending) return null;
  if (!sessione.data) {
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
  const { utente, membership } = sessione.data;
  const nomeCompleto = [utente.nome, utente.cognome].filter(Boolean).join(' ');
  const sigla = `${utente.nome.charAt(0)}${utente.cognome?.charAt(0) ?? ''}`.toUpperCase();

  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('sottotitolo')} />
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-col gap-4 lg:sticky lg:top-24">
          <section
            aria-labelledby="titolo-chi-sei"
            className="flex flex-col gap-4 rounded-lg bg-superficie p-4 shadow-scheda"
          >
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-14 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-barra-bordo to-barra text-lg font-bold text-barra-testo"
              >
                {sigla}
              </span>
              <h2 id="titolo-chi-sei" className="min-w-0 text-titolo-sezione">
                {t('chiSei')}
              </h2>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-neutro-600">{t('nome')}</dt>
              <dd className="font-medium">{nomeCompleto}</dd>
              <dt className="text-neutro-600">{t('email')}</dt>
              <dd className="font-medium break-all">{utente.email}</dd>
            </dl>
            {membership.length > 0 ? (
              <div className="flex flex-col gap-2 border-t border-primario/10 pt-3">
                <h3 className="text-sm font-semibold text-neutro-600">{t('aziende')}</h3>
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

          <nav
            aria-label={t('indice.titolo')}
            className="hidden flex-col rounded-lg bg-superficie p-2 shadow-scheda lg:flex"
          >
            {SEZIONI.map((id) => (
              <a
                key={id}
                href={`#${ancora(id)}`}
                className={classi(
                  'flex min-h-10 items-center rounded-md px-3 text-sm font-medium text-neutro-700',
                  'hover:bg-superficie-tenue/70 hover:text-neutro-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento',
                )}
              >
                {t(`indice.${id}`)}
              </a>
            ))}
          </nav>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Sezione id="accesso" Icona={KeyRound} colore="azzurro">
            <CambioPassword email={utente.email} />
          </Sezione>
          <Sezione id="aspetto" Icona={Palette}>
            <SceltaTema />
          </Sezione>
          <Sezione id="notifiche" Icona={Bell} colore="ambra">
            <PreferenzeNotifiche />
          </Sezione>
          {/* ── corsia B ── */}
          <Sezione Icona={BellRing} colore="ambra">
            <NotifichePush />
          </Sezione>
          {/* ── fine corsia B ── */}
          <Sezione id="accessi" Icona={History}>
            <MieiAccessi />
          </Sezione>
          <Sezione id="dati" Icona={Download}>
            <section className="flex flex-col gap-2" aria-labelledby="titolo-dati-personali">
              <h2 id="titolo-dati-personali" className="text-titolo-sezione">
                {t('datiPersonali')}
              </h2>
              <p className="text-sm text-neutro-600">{t('spiegazioneDatiPersonali')}</p>
              <ApriFile
                sorgente={sorgenteUrl(
                  tAnteprima('nomi.datiPersonali'),
                  urlApi('/me/dati-personali'),
                )}
                className="min-h-tocco self-start content-center text-left font-medium text-accento underline"
              >
                {t('scaricaDatiPersonali')}
              </ApriFile>
            </section>
          </Sezione>
        </div>
      </div>
    </ContenitorePagina>
  );
}
