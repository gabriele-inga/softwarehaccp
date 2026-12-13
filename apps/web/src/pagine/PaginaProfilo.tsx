import { ContenitorePagina, IntestazionePagina, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { querySessione } from '../api/query.js';
import { SceltaTema } from '../componenti/SceltaTema.js';
import { ApriFile } from '../componenti/anteprima/ApriFile.js';
import { sorgenteUrl, urlApi } from '../componenti/anteprima/sorgenti.js';
import { RiquadroAccesso } from './accesso/comune.js';
import { MieiAccessi } from './notifiche/MieiAccessi.js';
import { PreferenzeNotifiche } from './notifiche/PreferenzeNotifiche.js';
// ── corsia B ──
import { NotifichePush } from './push/NotifichePush.js';
// ── fine corsia B ──

/**
 * F-130 (docs/07 `/profilo`): dati dell'account, notifiche, ultimi accessi e dati personali.
 * F-247: aspetto (tema chiaro, scuro o come il sistema), salvato su questo dispositivo.
 * F-236: la verifica in due passaggi è il codice via email chiesto al login (scelta per ruolo
 * dall'Amministratore dell'azienda): non c'è nulla da attivare o gestire qui.
 */
export function PaginaProfilo() {
  const { t } = useTranslation('profilo');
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
  const { utente } = sessione.data;

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} />
      <Scheda>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-neutro-600">{t('nome')}</dt>
          <dd>{[utente.nome, utente.cognome].filter(Boolean).join(' ')}</dd>
          <dt className="text-neutro-600">{t('email')}</dt>
          <dd className="break-all">{utente.email}</dd>
        </dl>
      </Scheda>
      <Scheda>
        <SceltaTema />
      </Scheda>
      <Scheda>
        <PreferenzeNotifiche />
      </Scheda>
      {/* ── corsia B ── */}
      <Scheda>
        <NotifichePush />
      </Scheda>
      {/* ── fine corsia B ── */}
      <Scheda>
        <MieiAccessi />
      </Scheda>
      <section
        className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda"
        aria-labelledby="titolo-dati-personali"
      >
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
    </ContenitorePagina>
  );
}
