import {
  AREA_DIAGRAMMA,
  disponiDiagramma,
  NODO,
  puntiFreccia,
  type Fase,
  type Posizione,
  type PuntoCritico,
} from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { Workflow } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useFasi } from '../../api/piano.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { ANCORE } from './comune.js';
import { AiutoSigla } from '../../componenti/AiutoSigla.js';

const PASSO_TASTIERA = 20;
const SOGLIA_TRASCINAMENTO = 4;
// F-247: colori dai token del design system (cambiano col tema chiaro/scuro).
const TRATTO = {
  CCP: 'stroke-stato-critico',
  CP: 'stroke-stato-attenzione',
  nessuno: 'stroke-neutro-600',
} as const;
const TESTO_TIPO = { CCP: 'fill-stato-critico', CP: 'fill-stato-attenzione' } as const;

const limita = (p: Posizione): Posizione => ({
  x: Math.max(0, Math.min(AREA_DIAGRAMMA.larghezza, Math.round(p.x))),
  y: Math.max(0, Math.min(AREA_DIAGRAMMA.altezza, Math.round(p.y))),
});

/**
 * F-096: diagramma di flusso delle fasi: nodi trascinabili (anche col dito su tablet o con le
 * frecce della tastiera), collegamenti toccando due fasi, rimozione dall'elenco dei
 * collegamenti; CCP e CP evidenziati. I predecessori restano quelli delle fasi (stessi dati).
 */
export function EditorDiagramma({
  tenantId,
  versioneId,
  fasi,
  punti,
  modificabile,
}: {
  tenantId: string;
  versioneId: string;
  fasi: readonly Fase[];
  punti: readonly PuntoCritico[];
  modificabile: boolean;
}) {
  const { t } = useTranslation('piano');
  const operazioni = useFasi(tenantId, versioneId);
  // Posizioni spostate in questa sessione (finché il salvataggio non torna dall'api).
  const [locali, setLocali] = useState<Record<string, Posizione>>({});
  const [collega, setCollega] = useState(false);
  const [origine, setOrigine] = useState<string | null>(null);
  const trascina = useRef<{
    id: string;
    x0: number;
    y0: number;
    da: Posizione;
    mosso: boolean;
  } | null>(null);
  const disposizione = disponiDiagramma(
    fasi.map((f) => ({
      id: f.id,
      precedenti: f.precedenti,
      posizione: locali[f.id] ?? f.posizione,
    })),
  );
  const posizione = new Map(disposizione.nodi.map((n) => [n.id, n]));
  const nome = (id: string) => fasi.find((f) => f.id === id)?.nome ?? '';
  const tipo = (id: string): keyof typeof TRATTO => {
    const tipi = punti.filter((p) => p.faseId === id).map((p) => p.tipo);
    return tipi.includes('CCP') ? 'CCP' : tipi.includes('CP') ? 'CP' : 'nessuno';
  };

  const salvaPosizione = (id: string, p: Posizione) => {
    const nuova = limita(p);
    setLocali((l) => ({ ...l, [id]: nuova }));
    operazioni.modifica.mutate({ id, posizione: nuova });
  };
  const tocca = (id: string) => {
    if (!collega) return;
    if (!origine) {
      setOrigine(id);
      return;
    }
    const verso = fasi.find((f) => f.id === id);
    if (origine !== id && verso && !verso.precedenti.includes(origine))
      operazioni.modifica.mutate({ id, precedenti: [...verso.precedenti, origine] });
    setOrigine(null);
  };
  const giu = (e: PointerEvent<SVGGElement>, id: string) => {
    if (!modificabile) return;
    const n = posizione.get(id);
    if (!n) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Non disponibile in alcuni ambienti: il trascinamento funziona comunque.
    }
    trascina.current = { id, x0: e.clientX, y0: e.clientY, da: { x: n.x, y: n.y }, mosso: false };
  };
  const muovi = (e: PointerEvent<SVGGElement>) => {
    const d = trascina.current;
    if (!d || collega) return;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (!d.mosso && Math.hypot(dx, dy) < SOGLIA_TRASCINAMENTO) return;
    d.mosso = true;
    setLocali((l) => ({ ...l, [d.id]: limita({ x: d.da.x + dx, y: d.da.y + dy }) }));
  };
  const su = (id: string) => {
    const d = trascina.current;
    trascina.current = null;
    if (d?.mosso) {
      const p = locali[id];
      if (p) salvaPosizione(id, p);
    } else tocca(id);
  };
  const tasto = (e: KeyboardEvent<SVGGElement>, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      tocca(id);
      return;
    }
    const passo = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    const n = posizione.get(id);
    if (!passo || !n || !modificabile) return;
    e.preventDefault();
    salvaPosizione(id, {
      x: n.x + (passo[0] ?? 0) * PASSO_TASTIERA,
      y: n.y + (passo[1] ?? 0) * PASSO_TASTIERA,
    });
  };
  const collegamenti = disposizione.archi;

  if (fasi.length === 0) return null;
  return (
    <div id={ANCORE.diagramma} className="scroll-mt-24">
      <SchedaElenco
        titolo={t('diagrammaFasi.titolo')}
        Icona={Workflow}
        inAttesa={false}
        collegamento={
          modificabile ? (
            <Aiuto argomento={t('diagrammaFasi.titolo')}>
              <p>{t('diagrammaFasi.istruzioni')}</p>
            </Aiuto>
          ) : null
        }
      >
        <div className="flex flex-col gap-3 p-4">
          <p className="text-sm text-neutro-600">
            {t('diagrammaFasi.legenda')} <AiutoSigla sigla="CCP" />
          </p>
          {modificabile ? (
            <div className="flex flex-wrap gap-2">
              <Pulsante
                type="button"
                variante={collega ? 'primario' : 'secondario'}
                aria-pressed={collega}
                onClick={() => {
                  setCollega((c) => !c);
                  setOrigine(null);
                }}
              >
                {collega ? t('diagrammaFasi.fineCollega') : t('diagrammaFasi.collega')}
              </Pulsante>
              <Pulsante
                type="button"
                variante="fantasma"
                onClick={() => {
                  setLocali({});
                  for (const f of fasi)
                    if (f.posizione) operazioni.modifica.mutate({ id: f.id, posizione: null });
                }}
              >
                {t('diagrammaFasi.automatica')}
              </Pulsante>
            </div>
          ) : null}
          {collega ? (
            <p role="status" className="text-sm font-medium">
              {origine
                ? t('diagrammaFasi.sceltaOrigine', { nome: nome(origine) })
                : t('diagrammaFasi.scegliOrigine')}
            </p>
          ) : null}
          {operazioni.modifica.error ? <AvvisoErrore errore={operazioni.modifica.error} /> : null}
          <div className="overflow-auto rounded-md border border-bordo">
            <svg
              width={disposizione.larghezza}
              height={disposizione.altezza}
              viewBox={`0 0 ${String(disposizione.larghezza)} ${String(disposizione.altezza)}`}
              role="group"
              aria-label={t('diagrammaFasi.titolo')}
            >
              <defs>
                <marker
                  id="freccia-fase"
                  viewBox="0 0 10 10"
                  refX="10"
                  refY="5"
                  markerWidth="8"
                  markerHeight="8"
                  orient="auto-start-reverse"
                >
                  <path d="M0,0 L10,5 L0,10 z" className="fill-neutro-600" />
                </marker>
              </defs>
              {collegamenti.map((a) => {
                const da = posizione.get(a.da);
                const verso = posizione.get(a.a);
                if (!da || !verso) return null;
                const p = puntiFreccia(da, verso);
                return (
                  <line
                    key={`${a.da}-${a.a}`}
                    {...p}
                    className={TRATTO.nessuno}
                    strokeWidth={1.5}
                    markerEnd="url(#freccia-fase)"
                  />
                );
              })}
              {fasi.map((f) => {
                const n = posizione.get(f.id);
                if (!n) return null;
                const ti = tipo(f.id);
                const scelto = origine === f.id;
                return (
                  <g
                    key={f.id}
                    transform={`translate(${String(n.x)} ${String(n.y)})`}
                    role="button"
                    tabIndex={modificabile ? 0 : -1}
                    aria-label={t(
                      modificabile ? 'diagrammaFasi.nodo' : 'diagrammaFasi.nodoLettura',
                      {
                        nome: f.nome,
                        tipo: ti === 'nessuno' ? '' : ` (${ti})`,
                      },
                    )}
                    aria-pressed={collega ? scelto : undefined}
                    style={{
                      touchAction: modificabile ? 'none' : 'auto',
                      cursor: modificabile ? 'grab' : 'default',
                    }}
                    onPointerDown={(e) => {
                      giu(e, f.id);
                    }}
                    onPointerMove={muovi}
                    onPointerUp={() => {
                      su(f.id);
                    }}
                    onKeyDown={(e) => {
                      tasto(e, f.id);
                    }}
                  >
                    <rect
                      width={NODO.larghezza}
                      height={NODO.altezza}
                      rx={8}
                      className={`${scelto ? 'fill-tono-info-sfondo' : 'fill-superficie'} ${TRATTO[ti]}`}
                      strokeWidth={ti === 'nessuno' ? 1.5 : 3}
                    />
                    <text
                      x={NODO.larghezza / 2}
                      y={ti === 'nessuno' ? 37 : 26}
                      textAnchor="middle"
                      fontSize={14}
                      className="fill-neutro-900"
                    >
                      {f.codice ? `${f.codice} · ${f.nome}` : f.nome}
                    </text>
                    {ti === 'nessuno' ? null : (
                      <text
                        x={NODO.larghezza / 2}
                        y={48}
                        textAnchor="middle"
                        fontSize={12}
                        fontWeight="bold"
                        className={TESTO_TIPO[ti]}
                      >
                        {ti}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
          {modificabile && collegamenti.length > 0 ? (
            <details className="rounded-md border border-bordo px-3 py-1">
              <summary className="min-h-tocco cursor-pointer content-center font-medium">
                {t('diagrammaFasi.collegamenti', { count: collegamenti.length })}
              </summary>
              <ul className="mt-2 flex flex-col gap-1">
                {collegamenti.map((a) => (
                  <li key={`${a.da}-${a.a}`} className="flex flex-wrap items-center gap-3">
                    <span>{t('diagrammaFasi.freccia', { da: nome(a.da), a: nome(a.a) })}</span>
                    <button
                      type="button"
                      className="min-h-tocco font-medium text-accento underline"
                      aria-label={t('diagrammaFasi.rimuoviDi', { da: nome(a.da), a: nome(a.a) })}
                      onClick={() => {
                        const verso = fasi.find((f) => f.id === a.a);
                        if (verso)
                          operazioni.modifica.mutate({
                            id: verso.id,
                            precedenti: verso.precedenti.filter((p) => p !== a.da),
                          });
                      }}
                    >
                      {t('diagrammaFasi.rimuovi')}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      </SchedaElenco>
    </div>
  );
}
