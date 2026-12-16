import type { Fase } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { ArrowDown, ArrowUp, ListOrdered, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFasi } from '../../api/piano.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { RigaDettaglio, VuotoDettaglio } from '../../componenti/dettaglio/Dettaglio.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { CampoAllegato, LinkAllegato } from '../compila/CampoAllegato.js';
import { ANCORE, EsitoScheda } from './comune.js';

/** Nuova fase o modifica di una esistente, nel pannello laterale (F-270). */
function ModuloFase({
  tenantId,
  versioneId,
  fase,
  fasi,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  versioneId: string;
  fase: Fase | null;
  fasi: readonly Fase[];
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('piano');
  const operazioni = useFasi(tenantId, versioneId);
  const [nome, setNome] = useState(fase?.nome ?? '');
  const [codice, setCodice] = useState(fase?.codice ?? '');
  const [descrizione, setDescrizione] = useState(fase?.descrizione ?? '');
  const [precedenti, setPrecedenti] = useState<string[]>(fase?.precedenti ?? []);
  const [tentato, setTentato] = useState(false);
  const altre = fasi.filter((f) => f.id !== fase?.id);
  function invia() {
    setTentato(true);
    if (!nome.trim()) return;
    operazioni.salva.mutate(
      { ...(fase ? { id: fase.id } : {}), nome: nome.trim(), codice, descrizione, precedenti },
      { onSuccess: onSalvata },
    );
  }
  return (
    <PannelloModulo
      titolo={fase ? t('modificaFase', { nome: fase.nome }) : t('nuovaFase')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={fase ? t('salvaFase') : t('aggiungiFase')}
      azioneInCorso={t('salvataggio')}
      inCorso={operazioni.salva.isPending}
      avviso={operazioni.salva.error ? <AvvisoErrore errore={operazioni.salva.error} /> : null}
    >
      <Campo
        etichetta={t('nomeFase')}
        value={nome}
        maxLength={160}
        errori={tentato && !nome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('codiceFase')}
        value={codice}
        maxLength={20}
        onChange={(e) => {
          setCodice(e.target.value);
        }}
      />
      <Campo
        etichetta={t('descrizioneFase')}
        value={descrizione}
        maxLength={2000}
        onChange={(e) => {
          setDescrizione(e.target.value);
        }}
      />
      {altre.length > 0 ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-medium md:text-sm">{t('precedenti')}</legend>
          {altre.map((f) => (
            <label key={f.id} className="flex min-h-tocco items-center gap-3 md:min-h-9">
              <input
                type="checkbox"
                className="size-5"
                checked={precedenti.includes(f.id)}
                onChange={(e) => {
                  setPrecedenti((p) =>
                    e.target.checked ? [...p, f.id] : p.filter((x) => x !== f.id),
                  );
                }}
              />
              <span>{f.nome}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
    </PannelloModulo>
  );
}

/**
 * F-061: fasi di processo in ordine, con i predecessori indicati, e diagramma di flusso caricato;
 * modificabili solo nella bozza. F-270: righe compatte, modulo nel pannello laterale.
 */
export function Fasi({
  tenantId,
  versioneId,
  sedeId,
  fasi,
  diagrammaFileId,
  modificabile,
}: {
  tenantId: string;
  versioneId: string;
  sedeId: string | null;
  fasi: readonly Fase[];
  diagrammaFileId: string | null;
  modificabile: boolean;
}) {
  const { t } = useTranslation('piano');
  const operazioni = useFasi(tenantId, versioneId);
  const [modulo, setModulo] = useState<{ fase: Fase | null } | null>(null);
  const [daEliminare, setDaEliminare] = useState<Fase | null>(null);
  const [salvata, setSalvata] = useState(false);
  const nome = (id: string) => fasi.find((f) => f.id === id)?.nome ?? '';
  const apri = (fase: Fase | null) => {
    setSalvata(false);
    setModulo({ fase });
  };
  const sposta = (i: number, d: -1 | 1) => {
    const ids = fasi.map((f) => f.id);
    const [x] = ids.splice(i, 1);
    if (x) ids.splice(i + d, 0, x);
    operazioni.ordina.mutate(ids);
  };
  return (
    <div id={ANCORE.fasi} className="scroll-mt-24">
      <SchedaElenco
        titolo={t('fasi')}
        Icona={ListOrdered}
        conteggio={fasi.length}
        inAttesa={false}
        errore={operazioni.ordina.error ?? operazioni.diagramma.error}
        collegamento={
          modificabile ? (
            <Pulsante
              variante="fantasma"
              onClick={() => {
                apri(null);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovaFase')}
            </Pulsante>
          ) : null
        }
      >
        {salvata ? <EsitoScheda>{t('faseSalvata')}</EsitoScheda> : null}
        {fasi.length === 0 ? <VuotoDettaglio>{t('nessunaFase')}</VuotoDettaglio> : null}
        <ol className="flex flex-col divide-y divide-primario/10 empty:hidden">
          {fasi.map((f, i) => (
            <RigaDettaglio
              key={f.id}
              titolo={f.codice ? `${f.codice} · ${f.nome}` : f.nome}
              azioni={
                modificabile ? (
                  <AzioniRiga
                    nome={f.nome}
                    principali={[
                      {
                        id: 'modifica',
                        Icona: Pencil,
                        etichetta: t('modifica'),
                        nome: t('modificaFase', { nome: f.nome }),
                        onScegli: () => {
                          apri(f);
                        },
                      },
                    ]}
                    altre={[
                      {
                        id: 'su',
                        Icona: ArrowUp,
                        etichetta: t('suBreve'),
                        nome: t('su', { titolo: f.nome }),
                        disattivata: i === 0 || operazioni.ordina.isPending,
                        onScegli: () => {
                          sposta(i, -1);
                        },
                      },
                      {
                        id: 'giu',
                        Icona: ArrowDown,
                        etichetta: t('giuBreve'),
                        nome: t('giu', { titolo: f.nome }),
                        disattivata: i === fasi.length - 1 || operazioni.ordina.isPending,
                        onScegli: () => {
                          sposta(i, 1);
                        },
                      },
                      {
                        id: 'elimina',
                        Icona: Trash2,
                        etichetta: t('elimina'),
                        nome: t('eliminaFase', { nome: f.nome }),
                        onScegli: () => {
                          operazioni.elimina.reset();
                          setDaEliminare(f);
                        },
                      },
                    ]}
                  />
                ) : null
              }
            >
              {f.descrizione ? <span className="text-sm">{f.descrizione}</span> : null}
              {f.precedenti.length > 0 ? (
                <span className="text-sm text-neutro-600">
                  {t('dopo', { fasi: f.precedenti.map(nome).join(', ') })}
                </span>
              ) : null}
            </RigaDettaglio>
          ))}
        </ol>
        {/* Il disegno fatto altrove (immagine o PDF), accanto a quello costruito dalle fasi. */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-primario/10 bg-superficie-tenue/60 px-4 py-2.5">
          <div className="flex min-w-0 flex-col text-sm">
            <h3 className="font-semibold">{t('diagramma')}</h3>
            {diagrammaFileId ? (
              <LinkAllegato
                tenantId={tenantId}
                fileId={diagrammaFileId}
                testo={t('apriDiagramma')}
              />
            ) : (
              <p className="text-neutro-600">{t('nessunDiagramma')}</p>
            )}
          </div>
          {modificabile ? (
            <div className="flex flex-col items-start gap-1 text-sm">
              <CampoAllegato
                tenantId={tenantId}
                sedeId={sedeId}
                etichetta={diagrammaFileId ? t('sostituisciDiagramma') : t('caricaDiagramma')}
                valore={[]}
                onValore={(v) => {
                  const ultimo = v.at(-1);
                  if (ultimo) operazioni.diagramma.mutate(ultimo);
                }}
                funzionalita="piano"
              />
              {diagrammaFileId ? (
                <Pulsante
                  variante="fantasma"
                  onClick={() => {
                    operazioni.diagramma.mutate(null);
                  }}
                >
                  {t('togliDiagramma')}
                </Pulsante>
              ) : null}
            </div>
          ) : null}
        </div>
      </SchedaElenco>
      {modulo ? (
        <ModuloFase
          tenantId={tenantId}
          versioneId={versioneId}
          fase={modulo.fase}
          fasi={fasi}
          onChiudi={() => {
            setModulo(null);
          }}
          onSalvata={() => {
            setModulo(null);
            setSalvata(true);
          }}
        />
      ) : null}
      {daEliminare ? (
        <PannelloConferma
          titolo={t('eliminaFaseTitolo')}
          descrizione={daEliminare.nome}
          azione={t('confermaElimina', { titolo: daEliminare.nome })}
          inCorso={operazioni.elimina.isPending}
          errore={operazioni.elimina.error}
          onChiudi={() => {
            setDaEliminare(null);
          }}
          onConferma={() => {
            operazioni.elimina.mutate(daEliminare.id, {
              onSuccess: () => {
                setDaEliminare(null);
              },
            });
          }}
        >
          <p>{t('eliminaFaseSpiegazione')}</p>
        </PannelloConferma>
      ) : null}
    </div>
  );
}
