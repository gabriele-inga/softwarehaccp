import { ATTIVITA_PULIZIE, type VocePulizie } from '@haccp/shared';
import {
  ContenitorePagina,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { CalendarClock, FileText, Pencil, Plus, SprayCan } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPianoPulizie } from '../../api/pulizie.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { sorgenteFile } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga, type Azione } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneControlli } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { testoProdotto } from '../prodotti-pulizia/DettaglioProdotto.js';
import { ModuloVoce } from './ModuloVoce.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/piano-pulizie');

/**
 * F-041: piano pulizie della sede corrente; ogni voce ha il suo punto di controllo. F-270: tabella
 * divisa tra pulizie e sanificazioni, «Nuova voce» e modifica nel pannello, prodotti nella barra.
 */
export function PaginaPianoPulizie() {
  const { t } = useTranslation('pulizie');
  const { t: tP } = useTranslation('prodottiPulizia');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const piano = useQuery({
    ...queryPianoPulizie(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const attivita = ATTIVITA_PULIZIE.find((x) => x === filtri.stato) ?? '';
  const [aperta, setAperta] = useState<VocePulizie | 'nuova' | null>(null);
  const [esito, setEsito] = useState<string | null>(null);

  const tutte = piano.data?.voci;
  // F-168: prima le pulizie, poi le sanificazioni.
  const voci = tutte
    ?.filter(
      (v) =>
        (attivita === '' || v.attivita === attivita) &&
        contiene(cerca, [v.superficie, v.locale, v.prodottoAnagrafica?.nome, v.prodotto]),
    )
    .sort((a, b) => a.attivita.localeCompare(b.attivita));
  const nomeDi = (v: VocePulizie) => [v.superficie, v.locale].filter(Boolean).join(' · ');
  const prodotti = (v: VocePulizie) =>
    [v.prodottoAnagrafica?.nome, v.prodotto].filter((x): x is string => Boolean(x));
  const apri = (v: VocePulizie | 'nuova') => {
    setEsito(null);
    setAperta(v);
  };
  const stato = (v: VocePulizie) => (
    <IndicatoreStato stato={v.configurato ? 'ok' : 'attenzione'}>
      {v.configurato ? t('configurata') : t('daConfigurare')}
    </IndicatoreStato>
  );
  const azioni = (v: VocePulizie, forma: 'tabella' | 'righe'): Azione[] => [
    ...(gestione && forma === 'tabella'
      ? [
          {
            id: 'modifica',
            Icona: Pencil,
            etichetta: t('modificaBreve'),
            nome: t('modifica', { nome: v.superficie }),
            onScegli: () => {
              apri(v);
            },
          },
        ]
      : []),
    ...(sede
      ? [
          {
            id: 'frequenza',
            Icona: CalendarClock,
            etichetta: t('frequenzaBreve'),
            nome: t('frequenza', { nome: v.superficie }),
            spiegazione: t('spiegazioneFrequenzaPunto'),
            collegamento: (
              <Link
                to="/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId"
                params={{ tenantId, sedeId: sede.id, puntoId: v.puntoId }}
              />
            ),
          },
        ]
      : []),
    ...(v.prodottoAnagrafica?.schedaFileId
      ? [
          {
            id: 'scheda',
            Icona: FileText,
            etichetta: tP('apriScheda'),
            spiegazione: tP('scheda'),
            file: sorgenteFile(tenantId, v.prodottoAnagrafica.schedaFileId, tP('apriScheda')),
          },
        ]
      : []),
  ];

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titoloPiano')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {voci ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {voci ? t('conteggio', { count: voci.length }) : null}
              </span>
            </>
          ) : undefined
        }
        azioni={
          gestione && sede ? (
            <Pulsante
              onClick={() => {
                apri('nuova');
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovaVoce')}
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
          <FiltroBarra etichetta={t('attivita')}>
            <Selezione
              className="md:w-44"
              value={attivita}
              onChange={(e) => {
                filtri.cambia({ stato: e.target.value });
              }}
            >
              <option value="">{t('tutteAttivita')}</option>
              <option value="pulizia">{t('sezionePulizie')}</option>
              <option value="sanificazione">{t('sezioneSanificazioni')}</option>
            </Selezione>
          </FiltroBarra>
        }
        filtriAttivi={attivita ? 1 : 0}
        onTogliFiltri={() => {
          filtri.cambia({ stato: '' });
        }}
        azioni={[
          [
            {
              // F-225: detergenti e sanificanti con dosaggi e schede; questa è l'unica strada.
              id: 'prodotti',
              Icona: SprayCan,
              etichetta: tP('vaiProdotti'),
              spiegazione: tP('spiegazioneVai'),
              collegamento: (
                <Link to="/t/$tenantId/impostazioni/prodotti-pulizia" params={{ tenantId }} />
              ),
            },
          ],
        ]}
        aiuto={
          <Aiuto argomento={t('titoloPiano')}>
            <p>{t('spiegazioneFrequenza')}</p>
          </Aiuto>
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {piano.error ? <AvvisoErrore errore={piano.error} /> : null}
      {sede && piano.isPending ? <AttesaElenco /> : null}
      {tutte?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneControlli className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessunaVoce')}
          testo={t('spiegazioneFrequenza')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunaConFiltri')} testo={t('cambiaFiltriPiano')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titoloPiano')}
          voci={voci}
          chiave={(v) => v.id}
          colonne={[
            {
              id: 'superficie',
              titolo: t('superficie'),
              cella: (v) => <CellaNome nome={nomeDi(v)} />,
            },
            {
              id: 'prodotto',
              titolo: t('colonne.prodotto'),
              cella: (v) =>
                prodotti(v).length > 0 ? (
                  <CellaNome
                    nome={<span className="font-normal">{prodotti(v).join(' · ')}</span>}
                    sotto={v.prodottoAnagrafica ? testoProdotto(tP, v.prodottoAnagrafica) : null}
                  />
                ) : (
                  <CellaVuota />
                ),
            },
            {
              id: 'metodo',
              titolo: t('colonne.metodo'),
              cella: (v) =>
                v.metodo || v.verifica ? (
                  <>
                    {v.metodo}
                    {v.verifica ? (
                      <span className="block text-neutro-600">
                        {tP('conVerifica', { verifica: v.verifica })}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <CellaVuota />
                ),
            },
            { id: 'stato', titolo: t('frequenzaBreve'), className: 'w-52', cella: stato },
          ]}
          riga={(v) => (
            <ContenutoRiga nome={nomeDi(v)} stato={stato(v)}>
              {prodotti(v).map((nome) => (
                <span key={nome} className="text-sm">
                  {t('conProdotto', { prodotto: nome })}
                </span>
              ))}
              {v.prodottoAnagrafica && testoProdotto(tP, v.prodottoAnagrafica) ? (
                <span className="text-sm">{testoProdotto(tP, v.prodottoAnagrafica)}</span>
              ) : null}
              {v.metodo ? <span className="text-sm text-neutro-600">{v.metodo}</span> : null}
              {v.verifica ? (
                <span className="text-sm text-neutro-600">
                  {tP('conVerifica', { verifica: v.verifica })}
                </span>
              ) : null}
            </ContenutoRiga>
          )}
          apribile={() => gestione}
          apri={(v, proprieta) => (
            <button
              type="button"
              aria-label={t('modifica', { nome: v.superficie })}
              onClick={() => {
                apri(v);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          azioni={(v, forma) => <AzioniRiga nome={nomeDi(v)} principali={azioni(v, forma)} />}
          divisore={(v, prima) =>
            v.attivita === prima?.attivita ? null : (
              <span className="font-semibold text-neutro-700">
                {v.attivita === 'pulizia' ? t('sezionePulizie') : t('sezioneSanificazioni')}
              </span>
            )
          }
        />
      ) : null}
      {aperta && sede ? (
        <ModuloVoce
          tenantId={tenantId}
          sedeId={sede.id}
          voce={aperta === 'nuova' ? undefined : aperta}
          onChiudi={() => {
            setAperta(null);
          }}
          onSalvata={(superficie) => {
            setEsito(aperta === 'nuova' ? t('aggiunta', { nome: superficie }) : t('salvata'));
            setAperta(null);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
