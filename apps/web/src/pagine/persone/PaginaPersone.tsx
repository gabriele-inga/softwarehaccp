import { RUOLI_INVITABILI, type MembroApi, type Persone } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { KeyRound, MailX, Pencil, Plus, ShieldCheck, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPersone, useRevocaInvito, useRevocaMembro } from '../../api/persone.js';
import { queryContesto, querySedi } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AzioniRiga, type Azione } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { AttesaElenco, ElencoVuoto, TabellaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { formattaData } from '../documenti/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { ImpostaPin } from './ImpostaPin.js';
import { InvitaPersona, ModificaPersona } from './ModuliPersone.js';
import { Permessi } from './Permessi.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/persone');
const RUOLI = [...RUOLI_INVITABILI, 'auditor'] as const;

type Invito = Persone['inviti'][number];
/** Il pannello aperto: uno alla volta, sempre per una persona o per un invito. */
type Pannello =
  | { tipo: 'invita' }
  | { tipo: 'modifica' | 'permessi' | 'pin' | 'togli'; m: MembroApi }
  | { tipo: 'annullaInvito'; i: Invito };

/**
 * F-020: persone dell'azienda e inviti in attesa (docs/08). F-270: elenco con ricerca e ruolo
 * nella barra strumenti; invito, modifica, permessi e PIN nel pannello laterale.
 */
export function PaginaPersone() {
  const { t } = useTranslation('persone');
  const { t: tDispositivo } = useTranslation('dispositivo');
  const { t: tPermessi } = useTranslation('permessi');
  const { tenantId } = rotta.useParams();
  const persone = useQuery(queryPersone(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const elencoSedi = useQuery(querySedi(tenantId));
  const revocaInvito = useRevocaInvito(tenantId);
  const revoca = useRevocaMembro(tenantId);
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const ruolo = RUOLI.find((r) => r === filtri.stato) ?? '';
  const [pannello, setPannello] = useState<Pannello | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  const gestione = contesto.data?.permessi.utenti.livello === 'gestione';
  const conAdmin = contesto.data?.ruolo === 'admin';
  const sedi = elencoSedi.data?.sedi ?? [];

  const nomiSedi = (v: { tutteLeSedi: boolean; sedi: string[] }) =>
    v.tutteLeSedi
      ? t('tutteLeSedi')
      : v.sedi.map((id) => sedi.find((s) => s.id === id)?.nome ?? '').join(', ');
  const membri = persone.data?.membri.filter(
    (m) => (ruolo === '' || m.ruolo === ruolo) && contiene(cerca, [m.nome, m.email, nomiSedi(m)]),
  );
  const inviti = persone.data?.inviti ?? [];
  // Solo un Amministratore tocca gli Amministratori; nessuno modifica sé stesso.
  const modificabile = (m: MembroApi) => gestione && !m.io && (conAdmin || m.ruolo !== 'admin');

  const apri = (p: Pannello) => {
    setEsito(null);
    revoca.reset();
    revocaInvito.reset();
    setPannello(p);
  };
  const chiudi = () => {
    setPannello(null);
  };
  const fatto = (messaggio: string) => {
    setPannello(null);
    setEsito(messaggio);
  };

  const nomeDi = (m: MembroApi) => (m.io ? `${m.nome} (${t('tu')})` : m.nome);
  const accesso = (m: MembroApi) =>
    m.validoAl ? t('accessoFino', { data: formattaData(new Date(m.validoAl)) }) : null;
  const azioniDi = (m: MembroApi): Azione[] => [
    {
      id: 'permessi',
      Icona: ShieldCheck,
      etichetta: t('permessiBreve'),
      nome: t('permessi', { nome: m.nome }),
      onScegli: () => {
        apri({ tipo: 'permessi', m });
      },
    },
    ...(m.ruolo !== 'admin' && m.ruolo !== 'consulente' && m.stato === 'attivo'
      ? [
          {
            id: 'pin',
            Icona: KeyRound,
            etichetta: t('pinBreve'),
            nome: tDispositivo('impostaPin', { nome: m.nome }),
            onScegli: () => {
              apri({ tipo: 'pin', m });
            },
          },
        ]
      : []),
    {
      id: 'togli',
      Icona: UserMinus,
      etichetta: t('revoca'),
      nome: t('revocaDi', { nome: m.nome }),
      onScegli: () => {
        apri({ tipo: 'togli', m });
      },
    },
  ];

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        accessori={
          inviti.length > 0 ? (
            <Badge tono="info">{t('invitiNumero', { count: inviti.length })}</Badge>
          ) : null
        }
        sottotitolo={
          <span role="status" className="tabular-nums">
            {membri ? t('conteggio', { count: membri.length }) : null}
          </span>
        }
        azioni={
          gestione && elencoSedi.data ? (
            <Pulsante
              onClick={() => {
                apri({ tipo: 'invita' });
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('invita')}
            </Pulsante>
          ) : null
        }
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca,
          onCambia: (cerca) => {
            filtri.cambia({ cerca });
          },
        }}
        filtri={
          <FiltroBarra etichetta={t('ruolo')}>
            <Selezione
              className="md:w-56"
              value={ruolo}
              onChange={(e) => {
                filtri.cambia({ stato: e.target.value });
              }}
            >
              <option value="">{t('tuttiIRuoli')}</option>
              {RUOLI.map((r) => (
                <option key={r} value={r}>
                  {t(`ruoli.${r}`)}
                </option>
              ))}
            </Selezione>
          </FiltroBarra>
        }
        filtriAttivi={ruolo ? 1 : 0}
        onTogliFiltri={() => {
          filtri.cambia({ stato: '' });
        }}
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {persone.error ? <AvvisoErrore errore={persone.error} /> : null}
      {persone.isPending ? <AttesaElenco /> : null}
      {membri ? (
        <section aria-label={t('membri')}>
          {membri.length === 0 ? (
            <ElencoVuoto titolo={t('nessunaConFiltri')} testo={t('senzaRisultati')} />
          ) : (
            <TabellaElenco
              etichetta={t('membri')}
              voci={membri}
              chiave={(m) => m.id}
              colonne={[
                {
                  id: 'persona',
                  titolo: t('colonne.persona'),
                  cella: (m) => <CellaNome nome={nomeDi(m)} sotto={m.email} />,
                },
                {
                  id: 'ruolo',
                  titolo: t('ruolo'),
                  className: 'w-52',
                  cella: (m) => <Badge tono="neutro">{t(`ruoli.${m.ruolo}`)}</Badge>,
                },
                { id: 'sedi', titolo: t('sedi'), cella: nomiSedi },
                {
                  id: 'accesso',
                  titolo: t('colonne.accesso'),
                  className: 'w-48',
                  cella: (m) => accesso(m) ?? t('senzaScadenza'),
                },
              ]}
              riga={(m) => (
                <ContenutoRiga
                  nome={nomeDi(m)}
                  stato={<Badge tono="neutro">{t(`ruoli.${m.ruolo}`)}</Badge>}
                  dati={[m.email, nomiSedi(m), accesso(m)]}
                />
              )}
              apribile={modificabile}
              apri={(m, proprieta) => (
                <button
                  type="button"
                  aria-label={t('modifica', { nome: m.nome })}
                  onClick={() => {
                    apri({ tipo: 'modifica', m });
                  }}
                  {...proprieta}
                />
              )}
              onApri={(m) => {
                apri({ tipo: 'modifica', m });
              }}
              azioni={
                gestione
                  ? (m, forma) =>
                      modificabile(m) ? (
                        <AzioniRiga
                          nome={m.nome}
                          principali={
                            // Nelle righe del telefono si modifica toccando la riga.
                            forma === 'tabella'
                              ? [
                                  {
                                    id: 'modifica',
                                    Icona: Pencil,
                                    etichetta: t('modificaBreve'),
                                    nome: t('modifica', { nome: m.nome }),
                                    spiegazione: t('spiegazioneModifica'),
                                    onScegli: () => {
                                      apri({ tipo: 'modifica', m });
                                    },
                                  },
                                ]
                              : []
                          }
                          altre={azioniDi(m)}
                        />
                      ) : null
                  : undefined
              }
            />
          )}
        </section>
      ) : null}
      {inviti.length > 0 ? (
        <section aria-label={t('inviti')} className="flex flex-col gap-2 pt-2">
          <h2 className="px-1 text-titolo-sezione">{t('inviti')}</h2>
          <TabellaElenco
            etichetta={t('inviti')}
            voci={inviti}
            chiave={(i) => i.id}
            colonne={[
              {
                id: 'email',
                titolo: t('email'),
                cella: (i) => <CellaNome nome={i.email} />,
              },
              {
                id: 'ruolo',
                titolo: t('ruolo'),
                className: 'w-52',
                cella: (i) => <Badge tono="neutro">{t(`ruoli.${i.ruolo}`)}</Badge>,
              },
              { id: 'sedi', titolo: t('sedi'), cella: nomiSedi },
              {
                id: 'stato',
                titolo: t('colonne.stato'),
                className: 'w-48',
                cella: (i) => (i.scaduto ? t('scaduto') : t('inAttesa')),
              },
            ]}
            riga={(i) => (
              <ContenutoRiga
                nome={i.email}
                dati={[
                  t(`ruoli.${i.ruolo}`),
                  nomiSedi(i),
                  i.scaduto ? t('scaduto') : t('inAttesa'),
                ]}
              />
            )}
            azioni={
              gestione
                ? (i) => (
                    <AzioniRiga
                      nome={i.email}
                      principali={[
                        {
                          id: 'annulla',
                          Icona: MailX,
                          etichetta: t('annullaInvito'),
                          nome: t('revocaInvito', { email: i.email }),
                          spiegazione: t('spiegazioneAnnullaInvito'),
                          onScegli: () => {
                            apri({ tipo: 'annullaInvito', i });
                          },
                        },
                      ]}
                    />
                  )
                : undefined
            }
          />
        </section>
      ) : null}
      {pannello?.tipo === 'invita' ? (
        <InvitaPersona
          tenantId={tenantId}
          sedi={sedi}
          conAdmin={conAdmin}
          onChiudi={chiudi}
          onInviato={(email) => {
            fatto(t('invitoInviato', { email }));
          }}
        />
      ) : null}
      {pannello?.tipo === 'modifica' ? (
        <ModificaPersona
          tenantId={tenantId}
          m={pannello.m}
          sedi={sedi}
          conAdmin={conAdmin}
          onChiudi={chiudi}
          onSalvata={() => {
            fatto(t('modificata', { nome: pannello.m.nome }));
          }}
        />
      ) : null}
      {pannello?.tipo === 'permessi' ? (
        <Permessi
          tenantId={tenantId}
          membroId={pannello.m.id}
          nome={pannello.m.nome}
          sedi={sedi}
          onChiudi={chiudi}
          onSalvati={() => {
            fatto(tPermessi('salvati'));
          }}
        />
      ) : null}
      {pannello?.tipo === 'pin' ? (
        <ImpostaPin
          tenantId={tenantId}
          membroId={pannello.m.id}
          nome={pannello.m.nome}
          onChiudi={chiudi}
          onSalvato={() => {
            fatto(tDispositivo('pinSalvato'));
          }}
        />
      ) : null}
      {pannello?.tipo === 'togli' ? (
        <PannelloConferma
          titolo={t('revoca')}
          descrizione={pannello.m.nome}
          azione={t('revoca')}
          inCorso={revoca.isPending}
          errore={revoca.error}
          onChiudi={chiudi}
          onConferma={() => {
            revoca.mutate(pannello.m.id, {
              onSuccess: () => {
                fatto(t('revocato', { nome: pannello.m.nome }));
              },
            });
          }}
        >
          <p>{t('confermaRevoca', { nome: pannello.m.nome })}</p>
          <p className="text-sm text-neutro-600">{t('spiegazioneRevoca')}</p>
        </PannelloConferma>
      ) : null}
      {pannello?.tipo === 'annullaInvito' ? (
        <PannelloConferma
          titolo={t('annullaInvito')}
          descrizione={pannello.i.email}
          azione={t('annullaInvito')}
          inCorso={revocaInvito.isPending}
          errore={revocaInvito.error}
          onChiudi={chiudi}
          onConferma={() => {
            revocaInvito.mutate(pannello.i.id, {
              onSuccess: () => {
                fatto(t('invitoAnnullato', { email: pannello.i.email }));
              },
            });
          }}
        >
          <p>{t('confermaAnnullaInvito', { email: pannello.i.email })}</p>
        </PannelloConferma>
      ) : null}
    </ContenitorePagina>
  );
}
