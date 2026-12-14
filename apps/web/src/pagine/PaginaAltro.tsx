import {
  Avviso,
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Scheda,
} from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useRouter } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { eDispositivoCondiviso, PERCORSO_ACCESSO, PERCORSO_DISPOSITIVO } from '../accesso.js';
import { schemaSpazioFile } from '@haccp/shared';
import { api } from '../api/client.js';
import { queryContesto, querySessione } from '../api/query.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import { coda, diUtente } from '../offline/coda.js';
import { riferimenti } from '../offline/riferimenti.js';

const rotta = getRouteApi('/t/$tenantId/altro');

const classeVoce = classiRigaElenco;

/** Dimensione leggibile in italiano (KB, MB, GB). */
export function dimensione(byte: number): string {
  const unita = ['byte', 'KB', 'MB', 'GB'] as const;
  let v = byte;
  let i = 0;
  while (v >= 1024 && i < unita.length - 1) {
    v /= 1024;
    i++;
  }
  const testo = new Intl.NumberFormat('it-IT', { maximumFractionDigits: i === 0 ? 0 : 1 }).format(
    v,
  );
  return `${testo} ${unita[i] ?? 'GB'}`;
}

function Voce({ children }: { children: ReactNode }) {
  return (
    <>
      <span>{children}</span>
      <ChevronRight aria-hidden="true" className="size-5 text-neutro-500" />
    </>
  );
}

/** "Altro" (F-125): impostazioni consentite dal ruolo, profilo e uscita. */
export function PaginaAltro() {
  const { t } = useTranslation('altro');
  const { tenantId } = rotta.useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const contesto = useQuery(queryContesto(tenantId));
  // F-023: chi è Consulente in almeno un'azienda ha "I miei clienti".
  const sessione = useQuery(querySessione);
  const consulente = (sessione.data?.membership ?? []).some((m) => m.ruolo === 'consulente');
  // F-132: spazio dei file dell'azienda rispetto al limite del piano.
  const spazio = useQuery({
    queryKey: ['t', tenantId, 'file', 'spazio'],
    queryFn: ({ signal }) =>
      api.get(`/t/${encodeURIComponent(tenantId)}/file/spazio`, schemaSpazioFile, signal),
  });
  const permessi = contesto.data?.permessi;
  const voci = useSyncExternalStore(coda.iscrivi, coda.voci);
  const utenteId = sessione.data?.utente.id;
  const daInviare = utenteId ? voci.filter((v) => diUtente(v, utenteId)).length : 0;
  const esci = useMutation({
    mutationFn: () => api.post('/auth/logout'),
    onSuccess: async () => {
      // F-095: la coda resta (attribuita all'autore), i dati di riferimento no.
      await riferimenti.svuota();
      queryClient.clear();
      // F-022: sul tablet condiviso si torna a "Chi sei?".
      router.history.push(eDispositivoCondiviso() ? PERCORSO_DISPOSITIVO : PERCORSO_ACCESSO);
    },
  });

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} />
      {permessi &&
      (permessi.anagrafica.livello !== 'nessuno' ||
        permessi.config_registri.livello !== 'nessuno' ||
        permessi.nc.livello === 'gestione' ||
        permessi.utenti.livello !== 'nessuno' ||
        permessi.documenti.livello === 'gestione') ? (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-titolo-sezione">{t('impostazioni')}</h2>
          <Scheda spaziatura="nessuno" className="overflow-hidden">
            <ElencoRighe>
              {permessi.anagrafica.livello === 'nessuno' ? null : (
                <>
                  <li>
                    <Link
                      to="/t/$tenantId/impostazioni/azienda"
                      params={{ tenantId }}
                      className={classeVoce}
                    >
                      <Voce>{t('datiAzienda')}</Voce>
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/t/$tenantId/impostazioni/dati-legali"
                      params={{ tenantId }}
                      className={classeVoce}
                    >
                      <Voce>{t('datiLegali')}</Voce>
                    </Link>
                  </li>
                  {contesto.data?.capacita.includes('export_completo') ? (
                    <li>
                      <Link
                        to="/t/$tenantId/impostazioni/conservazione"
                        params={{ tenantId }}
                        className={classeVoce}
                      >
                        <Voce>{t('conservazione')}</Voce>
                      </Link>
                    </li>
                  ) : null}
                  <li>
                    <Link
                      to="/t/$tenantId/impostazioni/sedi"
                      params={{ tenantId }}
                      className={classeVoce}
                    >
                      <Voce>{t('sedi')}</Voce>
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/t/$tenantId/impostazioni/addetti"
                      params={{ tenantId }}
                      className={classeVoce}
                    >
                      <Voce>{t('addetti')}</Voce>
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/t/$tenantId/impostazioni/fornitori"
                      params={{ tenantId }}
                      className={classeVoce}
                    >
                      <Voce>{t('fornitori')}</Voce>
                    </Link>
                  </li>
                </>
              )}
              {permessi.config_registri.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/punti-controllo"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('punti')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.config_registri.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/modelli"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('modelli')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.config_registri.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/piano-pulizie"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('pianoPulizie')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.config_registri.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/infestanti"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('infestanti')}</Voce>
                  </Link>
                </li>
              )}
              {/* ── corsia B ── F-224 */}
              {permessi.config_registri.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/rifiuti"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('rifiuti')}</Voce>
                  </Link>
                </li>
              )}
              {/* F-227 */}
              {permessi.anagrafica.livello === 'nessuno' ? null : (
                <li>
                  <Link to="/t/$tenantId/organigramma" params={{ tenantId }} className={classeVoce}>
                    <Voce>{t('organigramma')}</Voce>
                  </Link>
                </li>
              )}
              {/* F-230 */}
              {permessi.formazione.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/regione"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('regione')}</Voce>
                  </Link>
                </li>
              )}
              {/* F-220: ognuno vede la propria disponibilità e può segnalare */}
              <li>
                <Link
                  to="/t/$tenantId/personale/disponibilita"
                  params={{ tenantId }}
                  className={classeVoce}
                >
                  <Voce>{t('disponibilita')}</Voce>
                </Link>
              </li>
              {/* ── fine corsia B ── */}
              {permessi.config_registri.livello === 'nessuno' &&
              permessi.manutenzioni.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/attrezzature"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('attrezzature')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.config_registri.livello === 'nessuno' &&
              permessi.manutenzioni.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/strumenti"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('strumenti')}</Voce>
                  </Link>
                </li>
              )}
              {/* F-222: piano di campionamento ed esiti (piano o registri in lettura). */}
              {permessi.piano.livello === 'nessuno' &&
              permessi.registri.livello === 'nessuno' ? null : (
                <li>
                  <Link to="/t/$tenantId/analisi" params={{ tenantId }} className={classeVoce}>
                    <Voce>{t('analisi')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.registri.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/planimetrie"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('planimetrie')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.formazione.livello === 'nessuno' ? null : (
                <li>
                  <Link to="/t/$tenantId/formazione" params={{ tenantId }} className={classeVoce}>
                    <Voce>{t('formazione')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.piano.livello === 'nessuno' ? null : (
                <li>
                  <Link to="/t/$tenantId/piano" params={{ tenantId }} className={classeVoce}>
                    <Voce>{t('pianoHaccp')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.piano.livello === 'nessuno' ? null : (
                <li>
                  <Link to="/t/$tenantId/cultura" params={{ tenantId }} className={classeVoce}>
                    <Voce>{t('cultura')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.documenti.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/documenti/manuale"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('manualeHaccp')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.piano.livello === 'nessuno' ? null : (
                <li>
                  <Link to="/t/$tenantId/procedure" params={{ tenantId }} className={classeVoce}>
                    <Voce>{t('procedure')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.piano.livello === 'nessuno' ? null : (
                <li>
                  <Link to="/t/$tenantId/riferimenti" params={{ tenantId }} className={classeVoce}>
                    <Voce>{t('riferimenti')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.piano.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/matrice-rischio"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('matrice')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.notifiche.livello === 'gestione' ? (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/notifiche"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('regoleNotifica')}</Voce>
                  </Link>
                </li>
              ) : null}
              {permessi.config_registri.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/ricette"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('ricette')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.anagrafica.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/materie-prime"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('materiePrime')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.anagrafica.livello === 'nessuno' &&
              permessi.config_registri.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/schede-materie"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('schedeMaterie')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.config_registri.livello === 'nessuno' ? null : (
                <li>
                  <Link to="/t/$tenantId/allergeni" params={{ tenantId }} className={classeVoce}>
                    <Voce>{t('matriceAllergeni')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.piano.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/contaminazione"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('contaminazione')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.utenti.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/persone"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('persone')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.utenti.livello === 'nessuno' ? null : (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/dispositivi"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('dispositivi')}</Voce>
                  </Link>
                </li>
              )}
              {permessi.documenti.livello === 'gestione' ? (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/categorie-documento"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('categorieDocumento')}</Voce>
                  </Link>
                </li>
              ) : null}
              {permessi.nc.livello === 'gestione' ? (
                <li>
                  <Link
                    to="/t/$tenantId/impostazioni/gravita"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce>{t('gravita')}</Voce>
                  </Link>
                </li>
              ) : null}
            </ElencoRighe>
          </Scheda>
        </section>
      ) : null}
      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-titolo-sezione">{t('account')}</h2>
        {spazio.data ? (
          <p className="px-1 text-sm text-neutro-600">
            {spazio.data.limiteByte === null
              ? t('spazioSenzaLimite', { usato: dimensione(spazio.data.usatoByte) })
              : t('spazio', {
                  usato: dimensione(spazio.data.usatoByte),
                  limite: dimensione(spazio.data.limiteByte),
                })}
          </p>
        ) : null}
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            {permessi && permessi.registri.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/lotti" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('lotti')}</Voce>
                </Link>
              </li>
            ) : null}
            {permessi && permessi.registri.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/ddt" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('ddt')}</Voce>
                </Link>
              </li>
            ) : null}
            {permessi && permessi.registri.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/preparazioni" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('preparazioni')}</Voce>
                </Link>
              </li>
            ) : null}
            {/* F-204 (corsia A): lotti di produzione e formato dei codici lotto. */}
            {permessi && permessi.produzione.livello !== 'nessuno' ? (
              <li>
                <Link
                  to="/t/$tenantId/lotti-produzione"
                  params={{ tenantId }}
                  className={classeVoce}
                >
                  <Voce>{t('lottiProduzione')}</Voce>
                </Link>
              </li>
            ) : null}
            {permessi && permessi.config_registri.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/codici-lotto" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('codiciLotto')}</Voce>
                </Link>
              </li>
            ) : null}
            {/* F-205 (corsia A): spedizioni della sede e clienti delle spedizioni. */}
            {permessi && permessi.spedizioni.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/spedizioni" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('spedizioni')}</Voce>
                </Link>
              </li>
            ) : null}
            {permessi && permessi.anagrafica.livello !== 'nessuno' ? (
              <li>
                <Link
                  to="/t/$tenantId/spedizioni/clienti"
                  params={{ tenantId }}
                  className={classeVoce}
                >
                  <Voce>{t('clientiSpedizioni')}</Voce>
                </Link>
              </li>
            ) : null}
            {/* F-206 (corsia A): albero dei lotti fino ai clienti e richiamo. */}
            {permessi && permessi.richiami.livello !== 'nessuno' ? (
              <li>
                <Link
                  to="/t/$tenantId/tracciabilita/clienti"
                  params={{ tenantId }}
                  className={classeVoce}
                >
                  <Voce>{t('richiamo')}</Voce>
                </Link>
              </li>
            ) : null}
            {/* F-244 (corsia A): registro di simulazioni, ritiri e richiami. */}
            {permessi && permessi.richiami.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/richiami" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('registroRichiami')}</Voce>
                </Link>
              </li>
            ) : null}
            {/* F-207 (corsia A): food cost dei prodotti (costi = anagrafica). */}
            {permessi && permessi.food_cost.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/food-cost" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('foodCost')}</Voce>
                </Link>
              </li>
            ) : null}
            {/* F-245 (corsia A): cruscotto di produzione e tracciabilità. */}
            {permessi && permessi.report.livello !== 'nessuno' ? (
              <li>
                <Link
                  to="/t/$tenantId/cruscotto-produzione"
                  params={{ tenantId }}
                  className={classeVoce}
                >
                  <Voce>{t('cruscottoProduzione')}</Voce>
                </Link>
              </li>
            ) : null}
            {/* F-208 (corsia A): statistiche della sede su un periodo. */}
            {permessi && permessi.report.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/statistiche" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('statistiche')}</Voce>
                </Link>
              </li>
            ) : null}
            {permessi && permessi.registri.livello !== 'nessuno' ? (
              <li>
                <Link
                  to="/t/$tenantId/etichette-interne"
                  params={{ tenantId }}
                  className={classeVoce}
                >
                  <Voce>{t('etichetteInterne')}</Voce>
                </Link>
              </li>
            ) : null}
            {permessi && permessi.registri.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/giacenze" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('giacenze')}</Voce>
                </Link>
              </li>
            ) : null}
            {permessi && ['scrittura', 'gestione'].includes(permessi.export.livello) ? (
              <li>
                <Link to="/t/$tenantId/moduli" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('moduli')}</Voce>
                </Link>
              </li>
            ) : null}
            {contesto.data?.funzioni.includes('report_avanzati') &&
            permessi &&
            permessi.dashboard.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/report" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('report')}</Voce>
                </Link>
              </li>
            ) : null}
            {contesto.data?.funzioni.includes('audit_interni') &&
            permessi &&
            permessi.piano.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/verifiche" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('verifiche')}</Voce>
                </Link>
              </li>
            ) : null}
            {contesto.data?.funzioni.includes('audit_interni') &&
            permessi &&
            ['scrittura', 'gestione'].includes(permessi.piano.livello) ? (
              <li>
                <Link
                  to="/t/$tenantId/impostazioni/checklist-verifica"
                  params={{ tenantId }}
                  className={classeVoce}
                >
                  <Voce>{t('checklistVerifica')}</Voce>
                </Link>
              </li>
            ) : null}
            {contesto.data?.funzioni.includes('calendario_attivita') ? (
              <li>
                <Link to="/t/$tenantId/calendario" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('calendario')}</Voce>
                </Link>
              </li>
            ) : null}
            {permessi && permessi.registri.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/tracciabilita" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('tracciabilita')}</Voce>
                </Link>
              </li>
            ) : null}
            {permessi && permessi.audit.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/audit" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('audit')}</Voce>
                </Link>
              </li>
            ) : null}
            {permessi && permessi.export.livello !== 'nessuno' ? (
              <li>
                <Link to="/t/$tenantId/esportazioni" params={{ tenantId }} className={classeVoce}>
                  <Voce>{t('esportazioni')}</Voce>
                </Link>
              </li>
            ) : null}
            {consulente ? (
              <li>
                <Link to="/clienti" className={classeVoce}>
                  <Voce>{t('clienti')}</Voce>
                </Link>
              </li>
            ) : null}
            <li>
              <Link to="/profilo" className={classeVoce}>
                <Voce>{t('dueFattori')}</Voce>
              </Link>
            </li>
            <li>
              <Link to="/crea-azienda" className={classeVoce}>
                <Voce>{t('nuovaAzienda')}</Voce>
              </Link>
            </li>
          </ElencoRighe>
        </Scheda>
        {esci.error ? <AvvisoErrore errore={esci.error} /> : null}
        {daInviare > 0 ? (
          <Avviso tono="attenzione">
            <p>{t('codaUscita', { count: daInviare })}</p>
          </Avviso>
        ) : null}
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            <li>
              <button
                type="button"
                className={classeVoce}
                disabled={esci.isPending}
                onClick={() => {
                  esci.mutate();
                }}
              >
                <Voce>{t('esci')}</Voce>
              </button>
            </li>
          </ElencoRighe>
        </Scheda>
      </section>
    </ContenitorePagina>
  );
}
