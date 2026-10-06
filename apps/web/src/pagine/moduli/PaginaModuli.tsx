import { RIGHE_REGISTRO_VUOTO } from '@haccp/shared';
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
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
      </header>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      {contesto.data && !esporta ? <p>{t('nonConsentito')}</p> : null}
      {esporta ? (
        <>
          <section className="flex flex-col gap-2" aria-labelledby="moduli-documenti">
            <h2 id="moduli-documenti" className="text-lg font-semibold">
              {t('documenti')}
            </h2>
            {modelli.error ? <AvvisoErrore errore={modelli.error} /> : null}
            <ul className="flex flex-col gap-2">
              {modelli.data?.modelli.map((m) => (
                <li key={m.id} className="flex flex-col gap-1 rounded-lg bg-white p-4">
                  <span className="font-medium">{m.titolo}</span>
                  <ScaricaPdf
                    tenantId={tenantId}
                    richiesta={{ tipo: 'modulo_vuoto', modelloId: m.id }}
                    etichetta={t('scaricaVuoto')}
                    etichettaAccessibile={t('scaricaVuotoDi', { nome: m.titolo })}
                  />
                </li>
              ))}
            </ul>
          </section>
          {sede ? (
            <section className="flex flex-col gap-2" aria-labelledby="moduli-registri">
              <h2 id="moduli-registri" className="text-lg font-semibold">
                {t('registri')}
              </h2>
              <label className="flex flex-col gap-1">
                <span className="font-medium">{t('righe')}</span>
                <select
                  className="min-h-tocco rounded-md border border-neutro-300 bg-white px-3"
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
                <p>{t('nessunPunto')}</p>
              ) : null}
              <ul className="flex flex-col gap-2">
                {punti.data?.punti
                  .filter((p) => p.attivo)
                  .map((p) => (
                    <li key={p.id} className="flex flex-col gap-1 rounded-lg bg-white p-4">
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
    </div>
  );
}
