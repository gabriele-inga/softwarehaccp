import { ALLERGENI_UE, TIPI_CONTAMINAZIONE, type Contaminazione } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { FileText, Pencil, Plus, Power, PowerOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContaminazioni, useSalvaContaminazione } from '../../api/contaminazione.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { MenuAzioni } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { useEsportaPdf } from '../../componenti/elenco/useEsportaPdf.js';
import { IllustrazionePiano } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { ricercaContaminazioni, type RicercaContaminazioni } from '../ricette/ricerca.js';
import { EditorCoppia } from './EditorCoppia.js';

const rotta = getRouteApi('/t/$tenantId/contaminazione');
const nomiAllergeni = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

/**
 * F-321: matrice della contaminazione crociata della sede corrente (Reg. CE 852/2004 All. II
 * cap. II punto 1, cap. IX punti 3 e 9). Righe scritte dall'azienda, nessuna precaricata. F-270:
 * elenco a tutta larghezza, «Nuova coppia» nel pannello, PDF nella barra strumenti.
 */
export function PaginaContaminazione() {
  const { t } = useTranslation('contaminazione');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [filtri, setFiltri] = useState<RicercaContaminazioni>(rotta.useSearch());
  const cambia = (nuovi: Record<string, string>) => {
    const puliti = ricercaContaminazioni({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const { sede } = useSedeCorrente(tenantId);
  const sedeId = sede?.id ?? '';
  const contesto = useQuery(queryContesto(tenantId));
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.piano.livello ?? 'nessuno');
  const esporta = (permessi?.export.livello ?? 'nessuno') !== 'nessuno';
  const righe = useQuery({ ...queryContaminazioni(tenantId, sedeId), enabled: sede !== undefined });
  const salva = useSalvaContaminazione(tenantId, sedeId);
  const pdf = useEsportaPdf(tenantId);
  const [modifica, setModifica] = useState<Contaminazione | 'nuova' | null>(null);
  const [esito, setEsito] = useState<string | null>(null);

  const coppia = (r: Pick<Contaminazione, 'sorgente' | 'destinazione'>) =>
    t('coppia', { sorgente: r.sorgente, destinazione: r.destinazione });
  const tutte = righe.data?.righe;
  const voci = tutte?.filter(
    (r) =>
      (!filtri.tipo || r.tipo === filtri.tipo) &&
      contiene(filtri.cerca ?? '', [
        r.sorgente,
        r.destinazione,
        r.responsabile,
        r.descrizioneMisure,
      ]),
  );
  const apri = (r: Contaminazione | 'nuova') => {
    setEsito(null);
    setModifica(r);
  };

  const nomeModifica = (r: Contaminazione) =>
    t('modificaDi', { sorgente: r.sorgente, destinazione: r.destinazione });
  const pericolo = (r: Contaminazione) =>
    [
      t(`categorie.${r.categoriaPericolo}`),
      ...r.allergeni.map((a) => nomiAllergeni.get(a) ?? a),
    ].join(', ');
  const misure = (r: Contaminazione) => r.misure.map((m) => t(`misura.${m}`)).join(', ');
  /** F-323: voce del piano pulizie e prodotto con dosaggio, tempo di contatto e risciacquo. */
  const pulizia = (r: Contaminazione) => {
    const p = r.prodottoPulizia;
    const dettagli = p
      ? [
          p.dosaggio ? t('dosaggio', { valore: p.dosaggio }) : null,
          p.tempoContattoMinuti === null ? null : t('contatto', { count: p.tempoContattoMinuti }),
          p.risciacquo === null ? null : t(p.risciacquo ? 'risciacquoSi' : 'risciacquoNo'),
        ].filter((x) => x !== null)
      : [];
    return [
      r.vocePulizia ? t('pianoPulizie', { superficie: r.vocePulizia.superficie }) : null,
      p
        ? [
            t('prodotto', { nome: p.nome }),
            p.attivo ? '' : ` ${t('prodottoDisattivato')}`,
            dettagli.length > 0 ? ` — ${dettagli.join(', ')}` : '',
          ].join('')
        : null,
    ].filter((x) => x !== null);
  };
  const fuoriUso = <Badge>{t('disattivataBreve')}</Badge>;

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
            </>
          ) : undefined
        }
        azioni={
          scrive && sede ? (
            <Pulsante
              onClick={() => {
                apri('nuova');
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuova')}
            </Pulsante>
          ) : null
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
          <FiltroBarra etichetta={t('filtroTipo')}>
            <Selezione
              className="md:w-44"
              value={filtri.tipo ?? ''}
              onChange={(e) => {
                cambia({ tipo: e.target.value });
              }}
            >
              <option value="">{t('tuttiTipi')}</option>
              {TIPI_CONTAMINAZIONE.map((x) => (
                <option key={x} value={x}>
                  {t(`tipi.${x}`)}
                </option>
              ))}
            </Selezione>
          </FiltroBarra>
        }
        filtriAttivi={filtri.tipo ? 1 : 0}
        onTogliFiltri={() => {
          cambia({ tipo: '' });
        }}
        azioni={[
          esporta && sede
            ? [
                {
                  id: 'pdf',
                  Icona: FileText,
                  etichetta: t('pdfBreve'),
                  nome: t('scaricaPdf'),
                  spiegazione: t('spiegazionePdf'),
                  disattivata: pdf.inCorso,
                  onScegli: () => {
                    pdf.chiedi(
                      { tipo: 'contaminazione_crociata', sedeId: sede.id },
                      `${t('titolo')} · ${sede.nome}`,
                    );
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
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {pdf.esito}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {righe.error ? <AvvisoErrore errore={righe.error} /> : null}
      {sede && righe.isPending ? <AttesaElenco /> : null}
      {tutte?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazionePiano className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuna')}
          testo={scrive ? `${t('vuoto')} ${t('invito')}` : t('vuoto')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunaConFiltri')} testo={t('senzaRisultati')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(r) => r.id}
          colonne={[
            {
              id: 'coppia',
              titolo: t('colonne.coppia'),
              className: 'w-64',
              cella: (r) => (
                <>
                  {scrive ? (
                    <button
                      type="button"
                      className={classeApriInTabella}
                      aria-label={nomeModifica(r)}
                      aria-haspopup="dialog"
                      onClick={() => {
                        apri(r);
                      }}
                    >
                      {coppia(r)}
                    </button>
                  ) : (
                    <CellaNome nome={coppia(r)} />
                  )}
                  {r.attiva ? null : <span className="flex pt-0.5">{fuoriUso}</span>}
                </>
              ),
            },
            {
              id: 'tipo',
              titolo: t('colonne.tipo'),
              className: 'w-44',
              cella: (r) => (
                <>
                  <span className="text-neutro-900">{t(`tipi.${r.tipo}`)}</span>
                  <span className="block text-neutro-600">{pericolo(r)}</span>
                </>
              ),
            },
            {
              id: 'misure',
              titolo: t('colonne.misure'),
              cella: (r) => (
                <>
                  <span className="text-neutro-900">{misure(r)}</span>
                  {r.descrizioneMisure ? (
                    <span className="block text-neutro-600">{r.descrizioneMisure}</span>
                  ) : null}
                </>
              ),
            },
            {
              id: 'pulizia',
              titolo: t('colonne.pulizia'),
              className: 'w-64',
              cella: (r) =>
                pulizia(r).length > 0 ? (
                  pulizia(r).map((x) => (
                    <span key={x} className="block">
                      {x}
                    </span>
                  ))
                ) : (
                  <CellaVuota />
                ),
            },
            {
              id: 'responsabile',
              titolo: t('colonne.responsabile'),
              className: 'w-36',
              cella: (r) => r.responsabile ?? <CellaVuota />,
            },
          ]}
          riga={(r) => (
            <ContenutoRiga
              nome={coppia(r)}
              stato={r.attiva ? null : fuoriUso}
              dati={[t(`tipi.${r.tipo}`), pericolo(r)]}
            >
              <span className="text-sm text-neutro-900">
                {misure(r)}
                {r.descrizioneMisure ? ` — ${r.descrizioneMisure}` : null}
              </span>
              {pulizia(r).map((x) => (
                <span key={x} className="text-sm text-neutro-700">
                  {x}
                </span>
              ))}
              {r.responsabile ? (
                <span className="text-sm text-neutro-600">
                  {t('responsabileDi', { nome: r.responsabile })}
                </span>
              ) : null}
            </ContenutoRiga>
          )}
          apri={(r, proprieta) => (
            <button
              type="button"
              aria-label={nomeModifica(r)}
              aria-haspopup="dialog"
              onClick={() => {
                apri(r);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          apribile={() => scrive}
          {...(scrive
            ? {
                azioni: (r: Contaminazione) => (
                  <MenuAzioni
                    nome={t('altreDi', { nome: coppia(r) })}
                    titolo={coppia(r)}
                    azioni={[
                      {
                        id: 'modifica',
                        Icona: Pencil,
                        etichetta: t('modifica'),
                        nome: nomeModifica(r),
                        onScegli: () => {
                          apri(r);
                        },
                      },
                      {
                        id: 'stato',
                        Icona: r.attiva ? PowerOff : Power,
                        etichetta: r.attiva ? t('disattiva') : t('riattiva'),
                        nome: t(r.attiva ? 'disattivaDi' : 'riattivaDi', { nome: coppia(r) }),
                        disattivata: salva.isPending,
                        onScegli: () => {
                          setEsito(null);
                          salva.mutate({ id: r.id, attiva: !r.attiva });
                        },
                      },
                    ]}
                  />
                ),
              }
            : {})}
        />
      ) : null}
      {modifica && sede ? (
        <EditorCoppia
          key={`${sede.id}-${modifica === 'nuova' ? 'nuova' : modifica.id}`}
          tenantId={tenantId}
          sedeId={sede.id}
          iniziale={modifica === 'nuova' ? null : modifica}
          onChiudi={() => {
            setModifica(null);
          }}
          onSalvata={(nome) => {
            setModifica(null);
            setEsito(t('salvata', { nome }));
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
