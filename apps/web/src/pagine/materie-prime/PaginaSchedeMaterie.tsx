import {
  ALLERGENI_UE,
  NUTRIENTI_UE,
  type CodiceAllergene,
  type SchedaMateria,
} from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { querySchedeMaterie } from '../../api/materie-prime.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti, FiltroCasella } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { useCsvRicette } from '../ricette/ImportaCsv.js';
import { ricercaSchedeMaterie, type RicercaSchedeMaterie } from '../ricette/ricerca.js';
import { ModuloScheda } from './ModuloScheda.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/schede-materie');
const nomeAllergene = new Map(ALLERGENI_UE.map((a) => [a.codice, a.nome]));
const nomi = (c: readonly CodiceAllergene[]) => c.map((x) => nomeAllergene.get(x)).join(', ');
const euro = (n: number) =>
  n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 });

/**
 * F-301: allergeni, tracce, valori nutrizionali e costo delle materie prime. F-270: elenco a tutta
 * larghezza con i dati mancanti in vista, CSV nella barra strumenti, scheda nel pannello largo.
 */
export function PaginaSchedeMaterie() {
  const { t } = useTranslation('schedeMaterie');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [filtri, setFiltri] = useState<RicercaSchedeMaterie>(rotta.useSearch());
  const cambia = (nuovi: { cerca?: string; mancanti?: boolean }) => {
    const puliti = ricercaSchedeMaterie({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const contesto = useQuery(queryContesto(tenantId));
  const schede = useQuery(querySchedeMaterie(tenantId));
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.anagrafica.livello ?? 'nessuno',
  );
  const csv = useCsvRicette(tenantId, 'materie', scrive);
  const [aperta, setAperta] = useState<SchedaMateria | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  const soloMancanti = filtri.mancanti === true;

  const tutte = schede.data?.schede;
  const elenco = tutte?.filter(
    (s) => contiene(filtri.cerca ?? '', [s.nome]) && (!soloMancanti || s.mancanze.length > 0),
  );
  const apri = (s: SchedaMateria) => {
    setEsito(null);
    setAperta(s);
  };
  const salvata = (s: SchedaMateria) => {
    setAperta(null);
    const mancano = s.nutrientiMancanti.map((c) => {
      const n = NUTRIENTI_UE.find((x) => x.codice === c);
      return n ? `${n.nome} (${n.unita})` : c;
    });
    setEsito(
      [
        t('salvata'),
        mancano.length > 0 ? t('nutrientiMancanti', { elenco: mancano.join(', ') }) : null,
      ]
        .filter(Boolean)
        .join(' '),
    );
  };
  const mancanze = (s: SchedaMateria) => s.mancanze.map((m) => t(`mancanze.${m}`)).join(', ');
  const costo = (s: SchedaMateria) =>
    s.costoAcquisto !== null && s.costoUnita !== null
      ? t('costoRiga', { costo: euro(s.costoAcquisto), unita: t(`unitaCosto.${s.costoUnita}`) })
      : null;

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          <span role="status" className="tabular-nums">
            {elenco ? t('conteggio', { count: elenco.length }) : null}
          </span>
        }
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca ?? '',
          onCambia: (cerca) => {
            cambia({ cerca });
          },
        }}
        filtri={
          <FiltroCasella
            etichetta={t('soloMancanti')}
            attivo={soloMancanti}
            onCambia={(mancanti) => {
              cambia({ mancanti });
            }}
          />
        }
        filtriAttivi={soloMancanti ? 1 : 0}
        azioni={[csv.azioni]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
            <p>{t('aiutoAllergeni')}</p>
          </Aiuto>
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {csv.esito}
      {schede.error ? <AvvisoErrore errore={schede.error} /> : null}
      {schede.isPending ? <AttesaElenco /> : null}
      {tutte?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneEtichetta className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuna')}
          testo={t('vuoto')}
        />
      ) : elenco?.length === 0 ? (
        soloMancanti && !filtri.cerca ? (
          <ElencoVuoto titolo={t('nessunaMancante')} testo={t('tutteCompilate')} />
        ) : (
          <ElencoVuoto titolo={t('nessunaConRicerca')} testo={t('senzaRisultati')} />
        )
      ) : null}
      {elenco && elenco.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          idProva="scheda-materia"
          voci={elenco}
          chiave={(s) => s.materiaPrimaId}
          colonne={[
            {
              id: 'nome',
              titolo: t('colonne.nome'),
              cella: (s) =>
                scrive ? (
                  <button
                    type="button"
                    className={classeApriInTabella}
                    aria-label={t('apriDi', { nome: s.nome })}
                    aria-haspopup="dialog"
                    onClick={() => {
                      apri(s);
                    }}
                  >
                    {s.nome}
                  </button>
                ) : (
                  <CellaNome nome={s.nome} />
                ),
            },
            {
              id: 'allergeni',
              titolo: t('colonne.allergeni'),
              className: 'w-[26%]',
              cella: (s) =>
                s.allergeni === null ? (
                  <CellaVuota />
                ) : (
                  <>
                    <span className="text-neutro-900">
                      {s.allergeni.length > 0 ? nomi(s.allergeni) : t('nessunoTabella')}
                    </span>
                    {s.tracce && s.tracce.length > 0 ? (
                      <span className="block text-neutro-600">
                        {t('tracceTabella', { elenco: nomi(s.tracce) })}
                      </span>
                    ) : null}
                  </>
                ),
            },
            {
              id: 'costo',
              titolo: t('colonne.costo'),
              className: 'w-48 whitespace-nowrap tabular-nums',
              cella: (s) =>
                costo(s) ? (
                  <>
                    <span className="text-neutro-900">{costo(s)}</span>
                    {s.costoAggiornatoIl ? (
                      <span className="block text-neutro-600">
                        {t('costoDel', {
                          data: s.costoAggiornatoIl.split('-').reverse().join('/'),
                        })}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <CellaVuota />
                ),
            },
            {
              id: 'mancanti',
              titolo: t('colonne.mancanti'),
              className: 'w-[30%]',
              cella: (s) =>
                s.mancanze.length > 0 ? (
                  <span className="flex items-start gap-1.5 text-tono-attenzione">
                    <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    {t('mancano', { elenco: mancanze(s) })}
                  </span>
                ) : (
                  <Badge tono="successo">{t('completa')}</Badge>
                ),
            },
          ]}
          riga={(s) => (
            <ContenutoRiga nome={s.nome}>
              {s.allergeni ? (
                <span className="text-sm text-neutro-700">
                  {s.allergeni.length > 0
                    ? t('allergeniDi', { elenco: nomi(s.allergeni) })
                    : t('nessunAllergene')}
                </span>
              ) : null}
              {s.tracce && s.tracce.length > 0 ? (
                <span className="text-sm text-neutro-700">
                  {t('tracceDi', { elenco: nomi(s.tracce) })}
                </span>
              ) : null}
              {costo(s) ? (
                <span className="text-sm text-neutro-600 tabular-nums">{costo(s)}</span>
              ) : null}
              {s.mancanze.length > 0 ? (
                <span className="text-sm font-medium text-tono-attenzione">
                  {t('mancano', { elenco: mancanze(s) })}
                </span>
              ) : null}
            </ContenutoRiga>
          )}
          apri={(s, proprieta) => (
            <button
              type="button"
              aria-label={t('apriDi', { nome: s.nome })}
              aria-haspopup="dialog"
              onClick={() => {
                apri(s);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          apribile={() => scrive}
        />
      ) : null}
      {csv.pannello}
      {aperta ? (
        <ModuloScheda
          key={aperta.materiaPrimaId}
          tenantId={tenantId}
          scheda={aperta}
          onChiudi={() => {
            setAperta(null);
          }}
          onSalvata={salvata}
        />
      ) : null}
    </ContenitorePagina>
  );
}
