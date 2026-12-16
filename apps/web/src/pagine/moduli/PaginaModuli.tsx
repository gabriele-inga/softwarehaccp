import { RIGHE_REGISTRO_VUOTO, type RichiestaExport } from '@haccp/shared';
import { ContenitorePagina, ElencoRighe, IntestazionePagina, Scheda, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryModelliDocumento } from '../../api/modelli-documento.js';
import { queryContesto, queryPunti } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';
import { contiene } from '../lotti/ricerca.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/moduli');

interface Modulo {
  id: string;
  nome: string;
  richiesta: RichiestaExport;
}

/** Un gruppo di moduli: titolo con il numero e, per ogni modulo, nome e PDF sulla stessa riga. */
function GruppoModuli({
  tenantId,
  titolo,
  moduli,
  vuoto,
  errore,
}: {
  tenantId: string;
  titolo: string;
  /** Assente mentre si carica. */
  moduli: readonly Modulo[] | undefined;
  vuoto: string;
  errore: ReactNode;
}) {
  const { t } = useTranslation('moduli');
  return (
    <Scheda spaziatura="nessuno" className="overflow-hidden">
      <section aria-label={titolo}>
        <h2 className="flex items-center justify-between gap-3 border-b border-bordo px-4 py-3 text-titolo-sezione">
          {titolo}
          {moduli ? (
            <span className="text-sm font-medium text-neutro-600 tabular-nums">
              {moduli.length}
            </span>
          ) : null}
        </h2>
        {errore}
        {moduli?.length === 0 ? <p className="px-4 py-3 text-sm text-neutro-600">{vuoto}</p> : null}
        {moduli && moduli.length > 0 ? (
          <ElencoRighe aria-label={titolo}>
            {moduli.map((m) => (
              <li
                key={m.id}
                className="flex flex-col px-4 py-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <span className="min-w-0 pt-2 font-medium [overflow-wrap:anywhere] sm:py-2">
                  {m.nome}
                </span>
                <div className="sm:shrink-0">
                  <ScaricaPdf
                    tenantId={tenantId}
                    richiesta={m.richiesta}
                    etichetta={t('scaricaVuoto')}
                    etichettaAccessibile={t('scaricaVuotoDi', { nome: m.nome })}
                    nome={m.nome}
                  />
                </div>
              </li>
            ))}
          </ElencoRighe>
        ) : null}
      </section>
    </Scheda>
  );
}

/**
 * F-165: moduli vuoti da stampare: modelli di documento e fogli dei registri della sede. F-270:
 * due colonne da 1024 px, ricerca e righe per foglio nella barra strumenti.
 */
export function PaginaModuli() {
  const { t } = useTranslation('moduli');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const { sede } = useSedeCorrente(tenantId);
  const modelli = useQuery(queryModelliDocumento(tenantId));
  const punti = useQuery({ ...queryPunti(tenantId, sede?.id ?? ''), enabled: sede !== undefined });
  const [righe, setRighe] = useState<number>(RIGHE_REGISTRO_VUOTO.predefinite);
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const esporta = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.export.livello ?? 'nessuno',
  );
  const attivi = punti.data?.punti.filter((p) => p.attivo);
  const deiDocumenti = modelli.data?.modelli
    .filter((m) => contiene(cerca, [m.titolo]))
    .map((m): Modulo => ({
      id: m.id,
      nome: m.titolo,
      richiesta: { tipo: 'modulo_vuoto', modelloId: m.id },
    }));
  const deiRegistri = sede
    ? attivi
        ?.filter((p) => contiene(cerca, [p.nome]))
        .map((p): Modulo => ({
          id: p.id,
          nome: p.nome,
          richiesta: {
            tipo: 'registro_vuoto',
            modelloRegistroId: p.modelloId,
            sedeId: sede.id,
            puntoId: p.id,
            righe,
          },
        }))
    : undefined;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede ? sede.nome : undefined} />
      {contesto.data && !esporta ? <p className="text-neutro-600">{t('nonConsentito')}</p> : null}
      {esporta ? (
        <>
          <BarraStrumenti
            ricerca={{
              etichetta: t('cerca'),
              valore: filtri.cerca,
              onCambia: (cerca) => {
                filtri.cambia({ cerca });
              },
            }}
            filtri={
              <FiltroBarra etichetta={t('righe')}>
                <Selezione
                  className="md:w-20"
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
                </Selezione>
              </FiltroBarra>
            }
            aiuto={
              <Aiuto argomento={t('titolo')}>
                <p>{t('spiegazione')}</p>
                <p>{t('spiegazioneRighe')}</p>
              </Aiuto>
            }
          />
          <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
            <GruppoModuli
              tenantId={tenantId}
              titolo={t('documenti')}
              moduli={deiDocumenti}
              vuoto={t('nessunModulo')}
              errore={modelli.error ? <AvvisoErrore errore={modelli.error} /> : null}
            />
            {sede ? (
              <GruppoModuli
                tenantId={tenantId}
                titolo={t('registri')}
                moduli={deiRegistri}
                vuoto={attivi?.length === 0 ? t('nessunPunto') : t('nessunModulo')}
                errore={punti.error ? <AvvisoErrore errore={punti.error} /> : null}
              />
            ) : null}
          </div>
        </>
      ) : null}
    </ContenitorePagina>
  );
}
