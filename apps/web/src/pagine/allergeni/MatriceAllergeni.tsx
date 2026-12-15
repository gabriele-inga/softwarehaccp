import { ALLERGENI_UE, TIPI_RICETTA, type TipoRicetta } from '@haccp/shared';
import { classi, Scheda, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryMatriceAllergeni } from '../../api/allergeni.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { AttesaElenco, ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
import { useEsportaPdf } from '../../componenti/elenco/useEsportaPdf.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';

/** La colonna delle ricette resta ferma mentre si scorrono i 14 allergeni: serve un fondo pieno. */
const classeFerma = 'sticky left-0 z-1 bg-superficie text-left';

/** F-303: matrice ricette × 14 allergeni (Reg. UE 1169/2011, Allegato II), con PDF. */
export function MatriceAllergeni({
  tenantId,
  esporta,
  tipo,
  onTipo,
}: {
  tenantId: string;
  esporta: boolean;
  tipo: TipoRicetta | null;
  onTipo: (tipo: string) => void;
}) {
  const { t } = useTranslation('allergeni');
  const matrice = useQuery(queryMatriceAllergeni(tenantId, tipo));
  const pdf = useEsportaPdf(tenantId);
  const righe = matrice.data?.righe ?? [];
  return (
    <>
      <BarraStrumenti
        filtri={
          <FiltroBarra etichetta={t('filtro')}>
            <Selezione
              className="md:w-48"
              value={tipo ?? ''}
              onChange={(e) => {
                onTipo(e.target.value);
              }}
            >
              <option value="">{t('filtri.tutte')}</option>
              {TIPI_RICETTA.map((x) => (
                <option key={x} value={x}>
                  {t(`filtri.${x}`)}
                </option>
              ))}
            </Selezione>
          </FiltroBarra>
        }
        filtriAttivi={tipo ? 1 : 0}
        azioni={[
          esporta
            ? [
                {
                  id: 'pdf',
                  Icona: FileText,
                  etichetta: t('pdfBreve'),
                  nome: t('scaricaPdf'),
                  spiegazione: t('spiegazionePdf'),
                  disattivata: pdf.inCorso,
                  onScegli: () => {
                    pdf.chiedi({ tipo: 'matrice_allergeni' }, t('titolo'));
                  },
                },
              ]
            : [],
        ]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
            <p>{t('aiutoIncompleti')}</p>
          </Aiuto>
        }
      />
      {pdf.esito}
      {matrice.error ? <AvvisoErrore errore={matrice.error} /> : null}
      {matrice.isPending ? <AttesaElenco /> : null}
      {matrice.data && righe.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneEtichetta className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuna')}
          testo={t('vuoto')}
        />
      ) : null}
      {righe.length > 0 ? (
        <>
          <Scheda spaziatura="nessuno" className="overflow-hidden">
            {/* Scorre di lato anche da tastiera: per questo riceve il focus. */}
            <div
              role="group"
              aria-label={t('titolo')}
              tabIndex={0}
              className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento"
            >
              <table className="w-full min-w-3xl border-collapse text-sm md:table-fixed">
                <thead>
                  <tr className="border-b border-bordo">
                    <th
                      scope="col"
                      className={classi(
                        classeFerma,
                        'px-4 py-2.5 align-bottom text-xs font-semibold tracking-wide text-neutro-600 uppercase md:w-72',
                      )}
                    >
                      {t('ricetta')}
                    </th>
                    {ALLERGENI_UE.map((a) => (
                      <th key={a.codice} scope="col" className="px-1 py-2.5 align-bottom">
                        <span className="mx-auto block max-h-44 rotate-180 text-left text-xs font-semibold text-neutro-700 [writing-mode:vertical-rl]">
                          {a.nome}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {righe.map((r) => (
                    <tr
                      key={r.ricettaId}
                      className="border-b border-primario/10 last:border-b-0 hover:bg-superficie-tenue/70"
                    >
                      <th
                        scope="row"
                        className={classi(
                          classeFerma,
                          'max-w-36 px-4 py-2.5 font-medium [overflow-wrap:anywhere] md:max-w-none',
                        )}
                      >
                        {r.completo ? r.nome : t('incompleta', { nome: r.nome })}
                      </th>
                      {ALLERGENI_UE.map((a) => {
                        const stato = r.contiene.includes(a.codice)
                          ? 'contiene'
                          : r.tracce.includes(a.codice)
                            ? 'tracce'
                            : 'assente';
                        return (
                          <td
                            key={a.codice}
                            className={classi(
                              'border-l border-primario/10 p-1 text-center font-bold',
                              stato === 'contiene' && 'bg-primario/15 text-neutro-900',
                              stato === 'tracce' && 'bg-primario/5 text-neutro-700',
                            )}
                            aria-label={t('cella', {
                              ricetta: r.nome,
                              allergene: a.nome,
                              stato: t(stato),
                            })}
                          >
                            {stato === 'contiene' ? 'X' : stato === 'tracce' ? 'T' : ''}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Scheda>
          <p className="text-sm text-neutro-700">{t('legenda')}</p>
        </>
      ) : null}
    </>
  );
}
