import { RIGHE_REGISTRO_VUOTO } from '@haccp/shared';
import { classiControllo, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryModelliDocumento } from '../../api/modelli-documento.js';
import { queryContesto, queryPunti } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';

const rotta = getRouteApi('/t/$tenantId/moduli');

/** F-165: moduli vuoti da stampare: modelli di documento e fogli dei registri della sede. */
export function PaginaModuli() {
  const { t } = useTranslation('moduli');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const { sede } = useSedeCorrente(tenantId);
  const modelli = useQuery(queryModelliDocumento(tenantId));
  const punti = useQuery({ ...queryPunti(tenantId, sede?.id ?? ''), enabled: sede !== undefined });
  const [righe, setRighe] = useState<number>(RIGHE_REGISTRO_VUOTO.predefinite);
  const esporta = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.export.livello ?? 'nessuno',
  );
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede ? sede.nome : undefined} />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      {contesto.data && !esporta ? <p className="text-neutro-600">{t('nonConsentito')}</p> : null}
      {esporta ? (
        <>
          <section
            className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
            aria-labelledby="moduli-documenti"
          >
            <h2 id="moduli-documenti" className="text-titolo-sezione">
              {t('documenti')}
            </h2>
            {modelli.error ? <AvvisoErrore errore={modelli.error} /> : null}
            <ul className="-mx-4 -mb-4 flex flex-col divide-y divide-bordo border-t border-bordo empty:hidden">
              {modelli.data?.modelli.map((m) => (
                <li key={m.id} className="flex flex-col gap-1 px-4 py-3">
                  <span className="font-medium">{m.titolo}</span>
                  <ScaricaPdf
                    tenantId={tenantId}
                    richiesta={{ tipo: 'modulo_vuoto', modelloId: m.id }}
                    etichetta={t('scaricaVuoto')}
                    etichettaAccessibile={t('scaricaVuotoDi', { nome: m.titolo })}
                    nome={m.titolo}
                  />
                </li>
              ))}
            </ul>
          </section>
          {sede ? (
            <section
              className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
              aria-labelledby="moduli-registri"
            >
              <h2 id="moduli-registri" className="text-titolo-sezione">
                {t('registri')}
              </h2>
              <label className="flex flex-col gap-1">
                <span className="font-medium">{t('righe')}</span>
                <select
                  className={classiControllo()}
                  value={righe}
                  onChange={(e) => {
                    setRighe(Number(e.target.value));
                  }}
                >
                  {[10, 25, 40, 60].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              {punti.error ? <AvvisoErrore errore={punti.error} /> : null}
              {punti.data?.punti.filter((p) => p.attivo).length === 0 ? (
                <p className="text-neutro-600">{t('nessunPunto')}</p>
              ) : null}
              <ul className="-mx-4 -mb-4 flex flex-col divide-y divide-bordo border-t border-bordo empty:hidden">
                {punti.data?.punti
                  .filter((p) => p.attivo)
                  .map((p) => (
                    <li key={p.id} className="flex flex-col gap-1 px-4 py-3">
                      <span className="font-medium">{p.nome}</span>
                      <ScaricaPdf
                        tenantId={tenantId}
                        richiesta={{
                          tipo: 'registro_vuoto',
                          modelloRegistroId: p.modelloId,
                          sedeId: sede.id,
                          puntoId: p.id,
                          righe,
                        }}
                        etichetta={t('scaricaVuoto')}
                        etichettaAccessibile={t('scaricaVuotoDi', { nome: p.nome })}
                      />
                    </li>
                  ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
    </ContenitorePagina>
  );
}
