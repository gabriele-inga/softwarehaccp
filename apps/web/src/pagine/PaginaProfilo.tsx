import { ContenitorePagina, IntestazionePagina, Scheda } from '@haccp/ui';
import { schemaCodiciBackup, type DatiCodiceDueFattori } from '@haccp/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client.js';
import { chiaviQuery, querySessione } from '../api/query.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import { AvvisoOk, RiquadroAccesso } from './accesso/comune.js';
import { MieiAccessi } from './notifiche/MieiAccessi.js';
import { PreferenzeNotifiche } from './notifiche/PreferenzeNotifiche.js';
import { ModuloCodice } from './ModuloCodice.js';
// ── corsia B ──
import { NotifichePush } from './push/NotifichePush.js';
// ── fine corsia B ──

/**
 * F-130 (docs/07 `/profilo`): dati dell'account e, solo per chi l'aveva già attiva (F-235),
 * gestione della verifica in due passaggi: nuovi codici di backup e disattivazione.
 * Chi ha perso telefono e codici chiede il reset al supporto.
 */
export function PaginaProfilo() {
  const { t } = useTranslation('profilo');
  const { t: tDf } = useTranslation('dueFattori');
  const queryClient = useQueryClient();
  const sessione = useQuery(querySessione);
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiaviQuery.me });
  const codici = useMutation({
    mutationFn: (dati: DatiCodiceDueFattori) =>
      api.post('/auth/2fa/codici-backup', dati, schemaCodiciBackup),
  });
  const disattiva = useMutation({
    mutationFn: (dati: DatiCodiceDueFattori) => api.post('/auth/2fa/disattiva', dati),
    onSuccess: aggiorna,
  });

  if (sessione.isPending) return null;
  if (!sessione.data) {
    return (
      <RiquadroAccesso titolo={t('titolo')} introduzione={tDf('serveAccesso')}>
        <Link
          to="/accedi"
          search={{ ritorno: '/profilo' }}
          className="min-h-tocco content-center font-medium text-accento underline"
        >
          {tDf('vaiAccesso')}
        </Link>
      </RiquadroAccesso>
    );
  }
  const { utente, dueFattori } = sessione.data;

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
      {/* F-235: la 2FA con l'app di autenticazione non si attiva più; chi l'aveva già attiva
          continua a gestirla (nuovi codici, disattivazione) finché non arriva quella via email. */}
      {disattiva.isSuccess ? <AvvisoOk>{tDf('disattivata')}</AvvisoOk> : null}
      {dueFattori.attiva ? (
        <section
          className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
          aria-label={tDf('titolo')}
        >
          <h2 className="text-titolo-sezione">{tDf('titolo')}</h2>
          <>
            <AvvisoOk>{tDf('attiva')}</AvvisoOk>
            <h3 className="font-semibold">{t('nuoviCodiciTitolo')}</h3>
            {codici.data ? (
              <>
                <p>{tDf('codiciBackup')}</p>
                <ul
                  className="grid grid-cols-2 gap-2 font-mono text-lg"
                  aria-label={t('nuoviCodiciTitolo')}
                >
                  {codici.data.codiciBackup.map((c) => (
                    <li key={c} className="rounded-md bg-superficie-tenue px-3 py-2 text-center">
                      {c}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p>{t('nuoviCodiciTesto')}</p>
                {codici.error ? <AvvisoErrore errore={codici.error} /> : null}
                <ModuloCodice
                  etichetta={t('codiceNuovi')}
                  testo={t('generaCodici')}
                  testoInCorso={t('generazione')}
                  inCorso={codici.isPending}
                  onCodice={(dati) => {
                    codici.mutate(dati);
                  }}
                />
              </>
            )}
            {dueFattori.richiesta ? (
              <p>{t('obbligatoriaAttiva')}</p>
            ) : (
              <>
                <h3 className="font-semibold">{tDf('disattivaTitolo')}</h3>
                <p>{tDf('disattivaTesto')}</p>
                {disattiva.error ? <AvvisoErrore errore={disattiva.error} /> : null}
                <ModuloCodice
                  etichetta={tDf('codiceDisattiva')}
                  testo={tDf('disattiva')}
                  testoInCorso={tDf('disattivaInCorso')}
                  inCorso={disattiva.isPending}
                  onCodice={(dati) => {
                    disattiva.mutate(dati);
                  }}
                />
              </>
            )}
            <p className="text-sm text-neutro-600">{t('persoTutto')}</p>
          </>
        </section>
      ) : null}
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
        <a
          href="/api/v1/me/dati-personali"
          download
          className="min-h-tocco content-center font-medium text-accento underline"
        >
          {t('scaricaDatiPersonali')}
        </a>
      </section>
    </ContenitorePagina>
  );
}
