import { COLORI_GRAVITA, type ColoreGravita, type Gravita } from '@haccp/shared';
import {
  Avviso,
  classiControllo,
  ContenitorePagina,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryGravita, useSalvaGravita } from '../../api/nc.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/gravita');
const classeCampo = classiControllo();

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
    <form noValidate onSubmit={invia} className="flex flex-col gap-3">
      {voci.length === 0 ? <p className="text-neutro-600">{t('nessuna')}</p> : null}
      <ol className="flex flex-col gap-2">
        {voci.map((v, i) => (
          <li
            key={v.chiave}
            className="flex flex-col gap-2 rounded-lg bg-superficie shadow-scheda p-3"
          >
            <div className="grid grid-cols-[1fr_8rem] gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium">{t('nome', { n: i + 1 })}</span>
                <input
                  className={classeCampo}
                  value={v.nome}
                  maxLength={40}
                  disabled={!modificabile}
                  aria-invalid={tentato && !v.nome.trim() ? true : undefined}
                  onChange={(e) => {
                    cambia(i, { nome: e.target.value });
                  }}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium">{t('colore')}</span>
                <select
                  className={classeCampo}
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
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {v.nome.trim() ? <IndicatoreGravita gravita={v} /> : <span />}
              {modificabile ? (
                <span className="flex gap-1">
                  <Pulsante
                    variante="fantasma"
                    aria-label={t('su', { nome: v.nome })}
                    disabled={i === 0}
                    onClick={() => {
                      sposta(i, -1);
                    }}
                  >
                    <ArrowUp aria-hidden="true" className="size-5" />
                  </Pulsante>
                  <Pulsante
                    variante="fantasma"
                    aria-label={t('giu', { nome: v.nome })}
                    disabled={i === voci.length - 1}
                    onClick={() => {
                      sposta(i, 1);
                    }}
                  >
                    <ArrowDown aria-hidden="true" className="size-5" />
                  </Pulsante>
                  <Pulsante
                    variante="fantasma"
                    aria-label={t('rimuovi', { nome: v.nome })}
                    onClick={() => {
                      setVoci((vv) => vv.filter((_, j) => j !== i));
                      salva.reset();
                    }}
                  >
                    <Trash2 aria-hidden="true" className="size-5" />
                  </Pulsante>
                </span>
              ) : null}
            </div>
            {tentato && !v.nome.trim() ? (
              <p className="text-sm text-tono-critico">{t('obbligatorio')}</p>
            ) : null}
          </li>
        ))}
      </ol>
      {modificabile ? (
        <>
          <Pulsante
            variante="secondario"
            disabled={voci.length >= 10}
            onClick={() => {
              setVoci((vv) => [...vv, { chiave: crypto.randomUUID(), nome: '', colore: 'giallo' }]);
              salva.reset();
            }}
          >
            {t('aggiungi')}
          </Pulsante>
          {salva.isSuccess ? <AvvisoOk>{t('salvate')}</AvvisoOk> : null}
          {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
          <InviaModulo
            inCorso={salva.isPending}
            testo={t('salva')}
            testoInCorso={t('salvataggio')}
          />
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
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} />
      <Avviso tono="attenzione">
        <p>{t('avviso')}</p>
      </Avviso>
      {gravita.error ? <AvvisoErrore errore={gravita.error} /> : null}
      {gravita.data && contesto.data ? (
        <Elenco tenantId={tenantId} iniziali={gravita.data.gravita} modificabile={modificabile} />
      ) : null}
    </ContenitorePagina>
  );
}
