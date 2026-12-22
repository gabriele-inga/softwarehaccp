import { COLORI_GRAVITA, type ColoreGravita, type Gravita } from '@haccp/shared';
import {
  Avviso,
  CampoTesto,
  ContenitorePagina,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryGravita, useSalvaGravita } from '../../api/nc.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { PulsanteAzione } from '../../componenti/elenco/azioni.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/gravita');

interface Voce {
  chiave: string;
  id?: string;
  nome: string;
  colore: ColoreGravita;
}

/** Il colore della gravità, sempre con simbolo e testo (docs/07). */
export function IndicatoreGravita({ gravita }: { gravita: Pick<Gravita, 'nome' | 'colore'> }) {
  return (
    <IndicatoreStato stato={gravita.colore === 'rosso' ? 'critico' : 'attenzione'}>
      {gravita.nome}
    </IndicatoreStato>
  );
}

function Elenco({
  tenantId,
  iniziali,
  modificabile,
}: {
  tenantId: string;
  iniziali: Gravita[];
  modificabile: boolean;
}) {
  const { t } = useTranslation('gravita');
  const salva = useSalvaGravita(tenantId);
  const [voci, setVoci] = useState<Voce[]>(() =>
    iniziali.map((g) => ({ chiave: g.id, id: g.id, nome: g.nome, colore: g.colore })),
  );
  const [tentato, setTentato] = useState(false);
  const cambia = (i: number, v: Partial<Voce>) => {
    setVoci((vv) => vv.map((x, j) => (j === i ? { ...x, ...v } : x)));
    salva.reset();
  };
  const sposta = (i: number, d: -1 | 1) => {
    setVoci((vv) => {
      const nuovo = [...vv];
      const [x] = nuovo.splice(i, 1);
      if (x) nuovo.splice(i + d, 0, x);
      return nuovo;
    });
    salva.reset();
  };
  const vuoti = voci.some((v) => !v.nome.trim());

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (vuoti) return;
    salva.mutate(
      {
        gravita: voci.map((v) => ({
          ...(v.id ? { id: v.id } : {}),
          nome: v.nome.trim(),
          colore: v.colore,
        })),
      },
      {
        // Le nuove voci ricevono l'id: un secondo salvataggio le aggiorna invece di duplicarle.
        onSuccess: (dati) => {
          setVoci(
            dati.gravita.map((g) => ({ chiave: g.id, id: g.id, nome: g.nome, colore: g.colore })),
          );
        },
      },
    );
  }

  return (
    <form noValidate aria-label={t('titolo')} onSubmit={invia} className="flex flex-col gap-4">
      {voci.length === 0 ? <p className="text-neutro-600">{t('nessuna')}</p> : null}
      {voci.length > 0 ? (
        <Scheda spaziatura="nessuno">
          <ol className="flex flex-col divide-y divide-primario/10">
            {voci.map((v, i) => {
              const errore = tentato && !v.nome.trim();
              return (
                // Su desktop una riga sola: nome, colore, anteprima e comandi.
                <li
                  key={v.chiave}
                  className="grid grid-cols-[minmax(0,1fr)_8rem] items-end gap-x-3 gap-y-2 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_9rem_14rem_auto]"
                >
                  <label className="flex flex-col gap-1">
                    <span className="text-sm font-medium">{t('nome', { n: i + 1 })}</span>
                    <CampoTesto
                      value={v.nome}
                      maxLength={40}
                      disabled={!modificabile}
                      errore={errore}
                      aria-describedby={errore ? `errore-${v.chiave}` : undefined}
                      onChange={(e) => {
                        cambia(i, { nome: e.target.value });
                      }}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-sm font-medium">{t('colore')}</span>
                    <Selezione
                      value={v.colore}
                      disabled={!modificabile}
                      onChange={(e) => {
                        cambia(i, { colore: e.target.value as ColoreGravita });
                      }}
                    >
                      {COLORI_GRAVITA.map((c) => (
                        <option key={c} value={c}>
                          {t(`colori.${c}`)}
                        </option>
                      ))}
                    </Selezione>
                  </label>
                  <span className="flex min-h-tocco items-center md:min-h-controllo">
                    {v.nome.trim() ? <IndicatoreGravita gravita={v} /> : null}
                  </span>
                  {modificabile ? (
                    <span className="flex justify-end">
                      <PulsanteAzione
                        azione={{
                          id: 'su',
                          Icona: ArrowUp,
                          etichetta: t('su', { nome: v.nome }),
                          disattivata: i === 0,
                          onScegli: () => {
                            sposta(i, -1);
                          },
                        }}
                      />
                      <PulsanteAzione
                        azione={{
                          id: 'giu',
                          Icona: ArrowDown,
                          etichetta: t('giu', { nome: v.nome }),
                          disattivata: i === voci.length - 1,
                          onScegli: () => {
                            sposta(i, 1);
                          },
                        }}
                      />
                      <PulsanteAzione
                        azione={{
                          id: 'togli',
                          Icona: Trash2,
                          etichetta: t('rimuovi', { nome: v.nome }),
                          onScegli: () => {
                            setVoci((vv) => vv.filter((_, j) => j !== i));
                            salva.reset();
                          },
                        }}
                      />
                    </span>
                  ) : null}
                  {errore ? (
                    <p
                      id={`errore-${v.chiave}`}
                      className="col-span-full text-sm font-medium text-tono-critico"
                    >
                      {t('obbligatorio')}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </Scheda>
      ) : null}
      {modificabile ? (
        <>
          {salva.isSuccess ? <AvvisoOk>{t('salvate')}</AvvisoOk> : null}
          {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
          <div className="flex flex-col gap-2 md:flex-row md:justify-between">
            <Pulsante
              variante="secondario"
              disabled={voci.length >= 10}
              onClick={() => {
                setVoci((vv) => [
                  ...vv,
                  { chiave: crypto.randomUUID(), nome: '', colore: 'giallo' },
                ]);
                salva.reset();
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('aggiungi')}
            </Pulsante>
            <Pulsante type="submit" disabled={salva.isPending} aria-busy={salva.isPending}>
              {salva.isPending ? t('salvataggio') : t('salva')}
            </Pulsante>
          </div>
        </>
      ) : null}
    </form>
  );
}

/** F-050: gravità delle non conformità definite dall'azienda (Q-019), nessun elenco imposto. */
export function PaginaGravita() {
  const { t } = useTranslation('gravita');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const gravita = useQuery(queryGravita(tenantId));
  const modificabile = contesto.data?.permessi.nc.livello === 'gestione';
  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t('titolo')} />
      <Avviso tono="attenzione">
        <p>{t('avviso')}</p>
        {contesto.data && !modificabile ? <p className="mt-2">{t('solaLettura')}</p> : null}
      </Avviso>
      {gravita.error ? <AvvisoErrore errore={gravita.error} /> : null}
      {gravita.data && contesto.data ? (
        <Elenco tenantId={tenantId} iniziali={gravita.data.gravita} modificabile={modificabile} />
      ) : null}
    </ContenitorePagina>
  );
}
