import { PREAVVISO_GIACENZE_MAX, type EsitoGiacenza, type Giacenza } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante, Segmenti } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { BellRing, CircleCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryGiacenze,
  queryImpostazioniGiacenze,
  useEsitoGiacenza,
  useSalvaImpostazioniGiacenze,
} from '../../api/giacenze.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
  type Colonna,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { ricercaGiacenze, type RicercaGiacenze } from '../ricette/ricerca.js';
import { dataBreve, StatoData } from './GiacenzeDaControllare.js';

const rotta = getRouteApi('/t/$tenantId/giacenze');
const VISTE = ['aperte', 'chiuse'] as const;
const ESITI = [
  { esito: 'consumata', Icona: CircleCheck, nome: 'segnaConsumata' },
  { esito: 'eliminata', Icona: Trash2, nome: 'segnaEliminata' },
] as const satisfies readonly { esito: EsitoGiacenza; Icona: unknown; nome: string }[];

const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

/**
 * F-146: alimenti etichettati in giacenza nella sede corrente, dalla data più vicina; dalla riga
 * si segnano consumati o eliminati, dopo una conferma (non si torna indietro). L'anticipo dell'avviso «in scadenza» lo sceglie
 * l'azienda (nessun valore predefinito). F-270: elenco a tutta larghezza; l'anticipo si imposta
 * da un'icona della barra strumenti.
 */
export function PaginaGiacenze() {
  const { t } = useTranslation('giacenze');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [filtri, setFiltri] = useState<RicercaGiacenze>(rotta.useSearch());
  const cambia = (nuovi: Record<string, string>) => {
    const puliti = ricercaGiacenze({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const vista = filtri.vista ?? 'aperte';
  const { sede } = useSedeCorrente(tenantId);
  const sedeId = sede?.id ?? '';
  const contesto = useQuery(queryContesto(tenantId));
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.registri.livello ?? 'nessuno');
  const configura = ['scrittura', 'gestione'].includes(
    permessi?.config_registri.livello ?? 'nessuno',
  );
  const elenco = useQuery({
    ...queryGiacenze(tenantId, sedeId, vista),
    enabled: sede !== undefined,
  });
  const impostazioni = useQuery({ ...queryImpostazioniGiacenze(tenantId), enabled: configura });
  const esito = useEsitoGiacenza(tenantId, sedeId);
  const [anticipo, setAnticipo] = useState(false);
  const [salvato, setSalvato] = useState(false);
  // Issue #193, B-07: l'esito non si può annullare, quindi si conferma prima di registrarlo.
  const [daSegnare, setDaSegnare] = useState<{ g: Giacenza; esito: EsitoGiacenza } | null>(null);

  const d = elenco.data;
  const voci = d?.giacenze.filter((g) =>
    contiene(filtri.cerca ?? '', [g.nome, g.lottoInterno, g.conservazione]),
  );
  const fatto = esito.data;

  const comandi = (g: Giacenza) => (
    <span className="flex flex-wrap gap-2 xl:flex-nowrap xl:justify-end">
      {ESITI.map(({ esito: e, Icona, nome }) => (
        <Pulsante
          key={e}
          variante="secondario"
          disabled={esito.isPending}
          aria-label={t(nome, { nome: g.nome })}
          onClick={() => {
            setSalvato(false);
            esito.reset();
            setDaSegnare({ g, esito: e });
          }}
        >
          <Icona aria-hidden="true" className="size-4" />
          {t(e)}
        </Pulsante>
      ))}
    </span>
  );
  const chiusura = (g: Giacenza) =>
    g.chiusaIl && g.stato !== 'in_giacenza'
      ? t('chiusaIl', { esito: t(g.stato), quando: dataOra(g.chiusaIl), chi: g.chiusaDa ?? '' })
      : null;

  const alimento: Colonna<Giacenza> = {
    id: 'alimento',
    titolo: t('colonne.alimento'),
    cella: (g) => <CellaNome nome={g.nome} sotto={t('lotto', { lotto: g.lottoInterno })} />,
  };
  const colonne: Colonna<Giacenza>[] =
    vista === 'aperte'
      ? [
          alimento,
          {
            id: 'conservazione',
            titolo: t('colonne.conservazione'),
            className: 'w-52',
            cella: (g) => g.conservazione ?? <CellaVuota />,
          },
          {
            id: 'data',
            titolo: t('colonne.data'),
            className: 'w-64',
            cella: (g) => <StatoData g={g} />,
          },
        ]
      : [
          alimento,
          {
            id: 'data',
            titolo: t('colonne.data'),
            className: 'w-52 tabular-nums',
            cella: (g) => (g.scadenza ? dataBreve(g.scadenza) : <CellaVuota />),
          },
          {
            id: 'esito',
            titolo: t('colonne.esito'),
            className: 'w-96',
            cella: chiusura,
          },
        ];

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {voci ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {voci ? t('conteggio', { count: voci.length }) : null}
              </span>
              {d && vista === 'aperte' ? (
                <span className="block">
                  {d.preavvisoGiorni === null
                    ? t('senzaPreavviso')
                    : d.preavvisoGiorni === 0
                      ? t('preavvisoZero')
                      : t('preavviso', { count: d.preavvisoGiorni })}
                </span>
              ) : null}
            </>
          ) : undefined
        }
      />
      <Segmenti
        etichetta={t('viste')}
        opzioni={VISTE.map((v) => ({ valore: v, etichetta: t(v) }))}
        valore={vista}
        onCambia={(v) => {
          esito.reset();
          cambia({ vista: v });
        }}
        // Larghezze secondo il testo: a 360 px «Consumate o eliminate» non sta in metà riga.
        className="w-full md:w-96 [&>button]:flex-auto"
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca ?? '',
          onCambia: (cerca) => {
            cambia({ cerca });
          },
        }}
        azioni={[
          configura && impostazioni.data
            ? [
                {
                  id: 'anticipo',
                  Icona: BellRing,
                  etichetta: t('impostazioni.titolo'),
                  spiegazione: t('impostazioni.breve'),
                  onScegli: () => {
                    setSalvato(false);
                    setAnticipo(true);
                  },
                },
              ]
            : [],
        ]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {salvato ? <AvvisoOk>{t('impostazioni.salvato')}</AvvisoOk> : null}
      {fatto && fatto.stato !== 'in_giacenza' ? (
        <AvvisoOk>{t(`segnata_${fatto.stato}`, { nome: fatto.nome })}</AvvisoOk>
      ) : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {d?.giacenze.length === 0 ? (
        vista === 'aperte' ? (
          <ElencoVuoto
            illustrazione={<IllustrazioneEtichetta className="w-20 shrink-0 md:w-24" />}
            titolo={t('nessunaAperta')}
            testo={t('vuoto')}
          />
        ) : (
          <ElencoVuoto titolo={t('nessunaChiusa')} testo={t('vuotoChiuse')} />
        )
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunaConRicerca')} testo={t('senzaRisultati')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <section aria-label={t(vista)}>
          <TabellaElenco
            etichetta={t('titolo')}
            idProva="giacenza"
            voci={voci}
            chiave={(g) => g.id}
            colonne={colonne}
            riga={(g) => (
              <ContenutoRiga
                nome={g.nome}
                dati={[
                  t('lotto', { lotto: g.lottoInterno }),
                  g.conservazione,
                  vista === 'chiuse' && g.scadenza
                    ? t('entro', { data: dataBreve(g.scadenza) })
                    : null,
                ]}
              >
                {vista === 'aperte' ? (
                  <span className="text-sm">
                    <StatoData g={g} />
                  </span>
                ) : (
                  <span className="text-sm text-neutro-700">{chiusura(g)}</span>
                )}
                {vista === 'aperte' && scrive ? <span className="pt-1.5">{comandi(g)}</span> : null}
              </ContenutoRiga>
            )}
            {...(vista === 'aperte' && scrive
              ? {
                  azioni: (g: Giacenza, forma: 'tabella' | 'righe') =>
                    forma === 'tabella' ? comandi(g) : null,
                }
              : {})}
          />
        </section>
      ) : null}
      {daSegnare ? (
        <PannelloConferma
          titolo={t(`conferma.titolo_${daSegnare.esito}`)}
          azione={t(`conferma.azione_${daSegnare.esito}`)}
          inCorso={esito.isPending}
          errore={esito.error}
          onConferma={() => {
            esito.mutate(
              { giacenzaId: daSegnare.g.id, esito: daSegnare.esito },
              {
                onSuccess: () => {
                  setDaSegnare(null);
                },
              },
            );
          }}
          onChiudi={() => {
            setDaSegnare(null);
          }}
        >
          <p>
            {t(`conferma.testo_${daSegnare.esito}`, {
              nome: daSegnare.g.nome,
              lotto: daSegnare.g.lottoInterno,
            })}
          </p>
          <p className="font-medium">{t('conferma.definitivo')}</p>
        </PannelloConferma>
      ) : null}
      {anticipo && impostazioni.data ? (
        <AnticipoAvviso
          tenantId={tenantId}
          iniziale={impostazioni.data.preavvisoGiorni}
          onChiudi={() => {
            setAnticipo(false);
          }}
          onSalvato={() => {
            setAnticipo(false);
            setSalvato(true);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}

/** F-146/F-270: giorni di anticipo dell'avviso, scelti dall'azienda, nel pannello laterale. */
function AnticipoAvviso({
  tenantId,
  iniziale,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  iniziale: number | null;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('giacenze');
  const salva = useSalvaImpostazioniGiacenze(tenantId);
  const [giorni, setGiorni] = useState(iniziale === null ? '' : String(iniziale));
  // F-408: giorni letti con il lettore unico dei numeri, motivo sotto il campo.
  const giorniLetto = useNumeri().leggi(giorni, {
    decimali: 0,
    negativi: false,
    massimo: PREAVVISO_GIACENZE_MAX,
  });
  return (
    <PannelloModulo
      titolo={t('impostazioni.titolo')}
      onChiudi={onChiudi}
      onInvia={() => {
        if (giorniLetto.errore) return;
        salva.mutate({ preavvisoGiorni: giorniLetto.valore }, { onSuccess: onSalvato });
      }}
      azione={t('impostazioni.salva')}
      azioneInCorso={t('impostazioni.salvataggio')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      <p className="text-sm text-neutro-700">{t('impostazioni.spiegazione')}</p>
      <Campo
        data-autofocus=""
        className="sm:max-w-xs"
        etichetta={t('impostazioni.giorni')}
        type="number"
        inputMode="numeric"
        min={0}
        max={365}
        value={giorni}
        errori={giorniLetto.errore ? [giorniLetto.errore] : undefined}
        onChange={(e) => {
          setGiorni(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}
