import type { ChecklistVerifica, DatiChecklistVerifica } from '@haccp/shared';
import { AreaTesto, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { CircleCheck, CircleOff, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { queryChecklistVerifica, useChecklistVerifica } from '../../api/verifiche.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/checklist-verifica');

/** Una voce per riga; `# Titolo` apre una sezione. */
export function vociDaTesto(testo: string): DatiChecklistVerifica['voci'] {
  let sezione: string | null = null;
  const voci: DatiChecklistVerifica['voci'] = [];
  for (const riga of testo.split('\n').map((r) => r.trim())) {
    if (!riga) continue;
    if (riga.startsWith('#')) sezione = riga.replace(/^#+/, '').trim() || null;
    else voci.push({ testo: riga, sezione });
  }
  return voci;
}

function NuovaChecklist({
  tenantId,
  onChiudi,
  onCreata,
}: {
  tenantId: string;
  onChiudi: () => void;
  onCreata: (nome: string) => void;
}) {
  const { t } = useTranslation('verifiche');
  const id = useId();
  const { crea } = useChecklistVerifica(tenantId);
  const [nome, setNome] = useState('');
  const [testo, setTesto] = useState('');
  const [tentato, setTentato] = useState(false);
  const voci = vociDaTesto(testo);
  const senzaVoci = tentato && voci.length === 0;
  return (
    <PannelloModulo
      titolo={t('configura.nuova')}
      onChiudi={onChiudi}
      onInvia={() => {
        setTentato(true);
        if (!nome.trim() || voci.length === 0) return;
        crea.mutate(
          { nome: nome.trim(), voci },
          {
            onSuccess: () => {
              onCreata(nome.trim());
            },
          },
        );
      }}
      azione={t('configura.crea')}
      azioneInCorso={t('salvataggio')}
      inCorso={crea.isPending}
      avviso={crea.error ? <AvvisoErrore errore={crea.error} /> : null}
    >
      <Campo
        etichetta={t('configura.nome')}
        data-autofocus=""
        value={nome}
        maxLength={120}
        errori={tentato && !nome.trim() ? [t('configura.erroreNome')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-voci`} className="font-medium md:text-sm">
          {t('configura.voci')}
        </label>
        <AreaTesto
          id={`${id}-voci`}
          rows={12}
          value={testo}
          errore={senzaVoci}
          aria-describedby={`${id}-aiuto${senzaVoci ? ` ${id}-errore` : ''}`}
          onChange={(e) => {
            setTesto(e.target.value);
          }}
        />
        <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
          {t('configura.spiegazione')}
        </p>
        {senzaVoci ? (
          <p id={`${id}-errore`} className="text-sm font-medium text-tono-critico">
            {t('configura.erroreVoci')}
          </p>
        ) : null}
      </div>
    </PannelloModulo>
  );
}

/**
 * F-098: checklist degli audit interni, configurate dal consulente. F-270: elenco compatto, «Nuova
 * checklist» nel pannello.
 */
export function PaginaChecklistVerifica() {
  const { t } = useTranslation('verifiche');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const incluso = contesto.data?.funzioni.includes('audit_interni') ?? false;
  const elenco = useQuery({ ...queryChecklistVerifica(tenantId, true), enabled: incluso });
  const { modifica } = useChecklistVerifica(tenantId);
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.piano.livello ?? 'nessuno',
  );
  const [nuova, setNuova] = useState(false);
  const [creata, setCreata] = useState<string | null>(null);
  const voci = elenco.data?.checklist;
  const nomeDi = (c: ChecklistVerifica) =>
    c.attiva ? c.nome : `${c.nome} · ${t('configura.disattivata')}`;
  const sezioni = (c: ChecklistVerifica) =>
    [...new Set(c.voci.map((v) => v.sezione).filter(Boolean))].join(', ');
  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina
        titolo={t('configura.titolo')}
        sottotitolo={
          <span role="status" className="tabular-nums">
            {voci ? t('configura.conteggio', { count: voci.length }) : null}
          </span>
        }
        azioni={
          incluso && scrive ? (
            <Pulsante
              onClick={() => {
                setCreata(null);
                setNuova(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('configura.nuova')}
            </Pulsante>
          ) : null
        }
      />
      {contesto.data && !incluso ? <p className="text-neutro-600">{t('nonIncluso')}</p> : null}
      {creata ? <AvvisoOk>{t('configura.creata', { nome: creata })}</AvvisoOk> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
      {incluso && elenco.isPending ? <AttesaElenco /> : null}
      {voci?.length === 0 ? (
        <ElencoVuoto titolo={t('configura.nessuna')} testo={t('configura.vuoto')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('configura.titolo')}
          voci={voci}
          chiave={(c) => c.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('configura.colonne.checklist'),
              cella: (c) => <CellaNome nome={nomeDi(c)} sotto={c.descrizione} />,
            },
            {
              id: 'sezioni',
              titolo: t('configura.colonne.sezioni'),
              cella: (c) => sezioni(c) || <CellaVuota />,
            },
            {
              id: 'voci',
              titolo: t('configura.colonne.voci'),
              className: 'w-32 tabular-nums',
              cella: (c) => t('configura.numeroVoci', { count: c.voci.length }),
            },
          ]}
          riga={(c) => (
            <ContenutoRiga
              nome={nomeDi(c)}
              dati={[t('configura.numeroVoci', { count: c.voci.length }), sezioni(c)]}
            />
          )}
          azioni={
            scrive
              ? (c) => (
                  <AzioniRiga
                    nome={c.nome}
                    principali={[
                      {
                        id: 'attiva',
                        Icona: c.attiva ? CircleOff : CircleCheck,
                        etichetta: t(c.attiva ? 'configura.disattiva' : 'configura.riattiva'),
                        nome: t(c.attiva ? 'configura.disattivaDi' : 'configura.riattivaDi', {
                          nome: c.nome,
                        }),
                        spiegazione: t(
                          c.attiva
                            ? 'configura.spiegazioneDisattiva'
                            : 'configura.spiegazioneRiattiva',
                        ),
                        disattivata: modifica.isPending,
                        onScegli: () => {
                          modifica.mutate({ id: c.id, attiva: !c.attiva });
                        },
                      },
                    ]}
                  />
                )
              : undefined
          }
        />
      ) : null}
      {nuova ? (
        <NuovaChecklist
          tenantId={tenantId}
          onChiudi={() => {
            setNuova(false);
          }}
          onCreata={(nome) => {
            setNuova(false);
            setCreata(nome);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
