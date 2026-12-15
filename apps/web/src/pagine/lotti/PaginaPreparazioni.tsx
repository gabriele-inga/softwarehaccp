import type { Preparazione } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus, GitBranch } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPreparazioni, queryRicette } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { AttesaElenco, ElencoVuoto, TabellaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneScrittura } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { NuovaPreparazione } from './NuovaPreparazione.js';
import { contiene, ricercaPreparazioni } from './ricerca.js';

const rotta = getRouteApi('/t/$tenantId/preparazioni');
type VocePreparazione = Omit<Preparazione, 'ingredienti'> & { numeroIngredienti: number };
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

/**
 * F-142: preparazioni della sede con il loro lotto interno e i lotti usati. F-270: elenco a tutta
 * larghezza con la barra strumenti; «Nuova preparazione» apre il modulo nel pannello laterale.
 */
export function PaginaPreparazioni() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [cerca, setCerca] = useState(rotta.useSearch().cerca ?? '');
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery({
    ...queryPreparazioni(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.registri.livello ?? 'nessuno',
  );
  // Già pronte quando si apre il modulo: il primo campo è la scelta della ricetta.
  useQuery({ ...queryRicette(tenantId), enabled: scrive });
  const [nuova, setNuova] = useState(false);
  const [salvata, setSalvata] = useState<string | null>(null);

  const tutte = elenco.data?.preparazioni;
  const voci = tutte?.filter((p) => contiene(cerca, [p.nome, p.lottoInterno, p.operatore]));
  const nomeDi = (p: VocePreparazione) =>
    t('opzionePreparazione', { nome: p.nome, lotto: p.lottoInterno });
  const tracciabilita = (p: VocePreparazione) => ({
    to: '/t/$tenantId/tracciabilita' as const,
    params: { tenantId },
    search: { preparazione: p.id },
  });
  const pulsanteNuova = (
    <Pulsante
      onClick={() => {
        setSalvata(null);
        setNuova(true);
      }}
    >
      <Plus aria-hidden="true" className="size-4" />
      {t('preparazioni.nuova')}
    </Pulsante>
  );

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('preparazioni.titolo')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {voci ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {voci ? t('preparazioni.conteggio', { count: voci.length }) : null}
              </span>
            </>
          ) : undefined
        }
        azioni={scrive && sede ? pulsanteNuova : null}
      />
      {salvata ? <AvvisoOk>{t('preparazioni.salvata', { lotto: salvata })}</AvvisoOk> : null}
      {tutte && tutte.length > 0 ? (
        <BarraStrumenti
          ricerca={{
            etichetta: t('preparazioni.cerca'),
            valore: cerca,
            onCambia: (v) => {
              setCerca(v);
              void navigate({ search: ricercaPreparazioni({ cerca: v }), replace: true });
            },
          }}
        />
      ) : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {tutte?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneScrittura className="w-20 shrink-0 md:w-24" />}
          titolo={t('preparazioni.nessuna')}
          testo={
            scrive
              ? `${t('preparazioni.vuoto')} ${t('preparazioni.invito')}`
              : t('preparazioni.vuoto')
          }
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto
          titolo={t('preparazioni.nessunaConRicerca')}
          testo={t('preparazioni.senzaRisultati')}
        />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('preparazioni.titolo')}
          voci={voci}
          chiave={(p) => p.id}
          colonne={[
            {
              id: 'quando',
              titolo: t('preparazioni.colonne.quando'),
              className: 'w-40 whitespace-nowrap tabular-nums',
              cella: (p) => dataOra(p.preparataIl),
            },
            {
              id: 'nome',
              titolo: t('preparazioni.colonne.nome'),
              cella: (p) => <span className="font-semibold text-neutro-900">{p.nome}</span>,
            },
            {
              id: 'lotto',
              titolo: t('preparazioni.colonne.lotto'),
              className: 'w-40 whitespace-nowrap tabular-nums',
              cella: (p) => p.lottoInterno,
            },
            {
              id: 'ingredienti',
              titolo: t('preparazioni.colonne.ingredienti'),
              className: 'w-32 whitespace-nowrap tabular-nums',
              cella: (p) => p.numeroIngredienti,
            },
            {
              id: 'operatore',
              titolo: t('preparazioni.colonne.operatore'),
              className: 'w-40',
              cella: (p) => p.operatore,
            },
          ]}
          riga={(p) => (
            <>
              <span className="font-semibold [overflow-wrap:anywhere] text-neutro-900">
                {p.nome}
              </span>
              <span className="text-sm text-neutro-900">
                {t('preparazioni.lottoRiga', { lotto: p.lottoInterno })}
              </span>
              <span className="text-sm text-neutro-600">
                {[
                  dataOra(p.preparataIl),
                  p.operatore,
                  t('preparazioni.numeroIngredienti', { count: p.numeroIngredienti }),
                ].join(' · ')}
              </span>
            </>
          )}
          apri={(p, proprieta) => (
            <Link
              {...tracciabilita(p)}
              aria-label={t('tracciabilita.apriDi', { nome: nomeDi(p) })}
              {...proprieta}
            />
          )}
          onApri={(p) => {
            void navigate(tracciabilita(p));
          }}
          azioni={(p, forma) =>
            // Sul telefono tutta la riga porta già alla tracciabilità.
            forma === 'righe' ? null : (
              <AzioniRiga
                nome={nomeDi(p)}
                principali={[
                  {
                    id: 'tracciabilita',
                    Icona: GitBranch,
                    etichetta: t('tracciabilita.apri'),
                    nome: t('tracciabilita.apriDi', { nome: nomeDi(p) }),
                    spiegazione: t('preparazioni.spiegazioneTracciabilita'),
                    collegamento: <Link {...tracciabilita(p)} />,
                  },
                ]}
              />
            )
          }
        />
      ) : null}
      {nuova && sede ? (
        <NuovaPreparazione
          tenantId={tenantId}
          sedeId={sede.id}
          onChiudi={() => {
            setNuova(false);
          }}
          onSalvata={(lotto) => {
            setNuova(false);
            setSalvata(lotto);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
