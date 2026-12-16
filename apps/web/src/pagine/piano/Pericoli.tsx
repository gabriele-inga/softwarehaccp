import { CATEGORIE_PERICOLO, type Fase, type MatriceRischio, type Pericolo } from '@haccp/shared';
import { Badge, classiControllo, ElencoRighe, IndicatoreStato, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMatrice, usePericoli } from '../../api/piano.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { RigaDettaglio, VuotoDettaglio } from '../../componenti/dettaglio/Dettaglio.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { ANCORE, EsitoScheda } from './comune.js';

const classeCampo = classiControllo();
const STATO_COLORE = {
  verde: 'ok',
  giallo: 'attenzione',
  arancione: 'attenzione',
  rosso: 'critico',
} as const;

function Valore({ p, m }: { p: Pericolo; m: MatriceRischio | null }) {
  const { t } = useTranslation('pericoli');
  if (!m) return null;
  const livelli = m.assi
    .map((a) => {
      const l = a.livelli.find((x) => x.valore === p.valutazione[a.chiave]);
      return l ? `${a.etichetta}: ${l.etichetta}` : null;
    })
    .filter(Boolean)
    .join(' · ');
  if (!p.esito) return livelli ? <span className="text-sm">{livelli}</span> : null;
  const testo = p.esito.soglia
    ? t('valore', { punteggio: p.esito.punteggio, soglia: p.esito.soglia.etichetta })
    : t('punteggio', { punteggio: p.esito.punteggio });
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      <span>{livelli}</span>
      <IndicatoreStato stato={p.esito.soglia ? STATO_COLORE[p.esito.soglia.colore] : 'ok'}>
        {testo}
      </IndicatoreStato>
    </span>
  );
}

/** Nuovo pericolo o (F-160) modifica di uno esistente, nel pannello laterale (F-270). */
function ModuloPericolo({
  tenantId,
  versioneId,
  fasi,
  matrice,
  pericolo,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  versioneId: string;
  fasi: readonly Fase[];
  matrice: MatriceRischio | null;
  pericolo: Pericolo | null;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('pericoli');
  const operazioni = usePericoli(tenantId, versioneId);
  const id = useId();
  const [faseId, setFaseId] = useState(pericolo?.faseId ?? '');
  const [categoria, setCategoria] = useState<(typeof CATEGORIE_PERICOLO)[number]>(
    pericolo?.categoria ?? 'biologico',
  );
  const [descrizione, setDescrizione] = useState(pericolo?.descrizione ?? '');
  const [valutazione, setValutazione] = useState<Record<string, number>>(
    pericolo?.valutazione ?? {},
  );
  const [significativo, setSignificativo] = useState(pericolo?.significativo ?? false);
  const [misure, setMisure] = useState(pericolo?.misureControllo ?? '');
  const [tentato, setTentato] = useState(false);
  const valido = faseId !== '' && descrizione.trim() !== '';
  const salva = pericolo ? operazioni.modifica : operazioni.nuovo;
  function invia() {
    setTentato(true);
    if (!valido) return;
    const dati = {
      faseId,
      categoria,
      descrizione: descrizione.trim(),
      valutazione,
      significativo,
      misureControllo: misure,
    };
    if (pericolo) {
      operazioni.modifica.mutate({ id: pericolo.id, ...dati }, { onSuccess: onSalvato });
      return;
    }
    operazioni.nuovo.mutate(dati, { onSuccess: onSalvato });
  }
  return (
    <PannelloModulo
      titolo={pericolo ? t('modificaDi', { descrizione: pericolo.descrizione }) : t('nuovo')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={pericolo ? t('salva') : t('aggiungi')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending}
      avviso={
        <>
          {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
          {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-fase`} className="font-medium md:text-sm">
          {t('fase')}
        </label>
        <select
          id={`${id}-fase`}
          className={classeCampo}
          value={faseId}
          aria-invalid={(tentato && faseId === '') || undefined}
          onChange={(e) => {
            setFaseId(e.target.value);
          }}
        >
          <option value="">{t('scegliFase')}</option>
          {fasi.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-cat`} className="font-medium md:text-sm">
          {t('categoria')}
        </label>
        <select
          id={`${id}-cat`}
          className={classeCampo}
          value={categoria}
          onChange={(e) => {
            setCategoria(e.target.value as typeof categoria);
          }}
        >
          {CATEGORIE_PERICOLO.map((c) => (
            <option key={c} value={c}>
              {t(`categorie.${c}`)}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('descrizione')}
        value={descrizione}
        maxLength={1000}
        onChange={(e) => {
          setDescrizione(e.target.value);
        }}
      />
      {matrice?.assi.map((a) => (
        <div key={a.chiave} className="flex flex-col gap-1">
          <label htmlFor={`${id}-${a.chiave}`} className="font-medium md:text-sm">
            {a.etichetta}
          </label>
          <select
            id={`${id}-${a.chiave}`}
            className={classeCampo}
            value={valutazione[a.chiave] ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              setValutazione((x) => {
                const resto = Object.fromEntries(Object.entries(x).filter(([k]) => k !== a.chiave));
                return v === '' ? resto : { ...resto, [a.chiave]: Number(v) };
              });
            }}
          >
            <option value="">{t('nonValutato')}</option>
            {a.livelli.map((l) => (
              <option key={l.valore} value={l.valore}>
                {l.etichetta}
              </option>
            ))}
          </select>
        </div>
      ))}
      <label className="flex min-h-tocco items-center gap-3 md:min-h-9">
        <input
          type="checkbox"
          className="size-5"
          checked={significativo}
          onChange={(e) => {
            setSignificativo(e.target.checked);
          }}
        />
        <span>{t('significativo')}</span>
      </label>
      <Campo
        etichetta={t('misure')}
        value={misure}
        maxLength={2000}
        onChange={(e) => {
          setMisure(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}

/**
 * F-062: analisi dei pericoli per fase con il valore della matrice del consulente. Nessuna
 * classificazione CCP/CP automatica (Q-003).
 */
export function Pericoli({
  tenantId,
  versioneId,
  fasi,
  pericoli,
  modificabile,
}: {
  tenantId: string;
  versioneId: string;
  fasi: readonly Fase[];
  pericoli: readonly Pericolo[];
  modificabile: boolean;
}) {
  const { t } = useTranslation('pericoli');
  const matrice = useQuery(queryMatrice(tenantId));
  const m = matrice.data?.matrice ?? null;
  const operazioni = usePericoli(tenantId, versioneId);
  const [modulo, setModulo] = useState<{ pericolo: Pericolo | null } | null>(null);
  const [daEliminare, setDaEliminare] = useState<Pericolo | null>(null);
  const [salvato, setSalvato] = useState(false);
  const apri = (pericolo: Pericolo | null) => {
    setSalvato(false);
    setModulo({ pericolo });
  };
  return (
    <div id={ANCORE.pericoli} className="scroll-mt-24">
      <SchedaElenco
        titolo={t('titolo')}
        Icona={TriangleAlert}
        conteggio={pericoli.length}
        inAttesa={false}
        collegamento={
          modificabile && fasi.length > 0 ? (
            <Pulsante
              variante="fantasma"
              onClick={() => {
                apri(null);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovo')}
            </Pulsante>
          ) : null
        }
      >
        <div className="flex flex-col gap-1 border-b border-primario/10 px-4 py-2.5 text-sm">
          <p className="text-neutro-600">{t('avviso')}</p>
          {matrice.isSuccess && !m ? (
            <p>
              {t('senzaMatrice')}{' '}
              <Link
                to="/t/$tenantId/matrice-rischio"
                params={{ tenantId }}
                className="font-medium text-accento underline"
              >
                {t('apriMatrice')}
              </Link>
            </p>
          ) : null}
        </div>
        {salvato ? <EsitoScheda>{t('salvato')}</EsitoScheda> : null}
        {pericoli.length === 0 ? <VuotoDettaglio>{t('nessuno')}</VuotoDettaglio> : null}
        {fasi
          .filter((f) => pericoli.some((p) => p.faseId === f.id))
          .map((f) => (
            <div key={f.id} className="border-b border-primario/10 last:border-b-0">
              <h3 className="bg-superficie-tenue/60 px-4 py-2 text-sm font-semibold">{f.nome}</h3>
              <ElencoRighe className="divide-primario/10">
                {pericoli
                  .filter((p) => p.faseId === f.id)
                  .map((p) => (
                    <RigaDettaglio
                      key={p.id}
                      titolo={`${t(`categorie.${p.categoria}`)} · ${p.descrizione}`}
                      stato={
                        p.significativo ? <Badge tono="info">{t('significativoSi')}</Badge> : null
                      }
                      azioni={
                        modificabile ? (
                          <AzioniRiga
                            nome={p.descrizione}
                            principali={[
                              {
                                id: 'modifica',
                                Icona: Pencil,
                                etichetta: t('modifica'),
                                nome: t('modificaDi', { descrizione: p.descrizione }),
                                onScegli: () => {
                                  apri(p);
                                },
                              },
                              {
                                id: 'elimina',
                                Icona: Trash2,
                                etichetta: t('elimina'),
                                nome: t('eliminaDi', { descrizione: p.descrizione }),
                                onScegli: () => {
                                  operazioni.elimina.reset();
                                  setDaEliminare(p);
                                },
                              },
                            ]}
                          />
                        ) : null
                      }
                    >
                      <Valore p={p} m={m} />
                      {p.misureControllo ? (
                        <span className="text-sm text-neutro-600">
                          {t('misureDi', { misure: p.misureControllo })}
                        </span>
                      ) : null}
                    </RigaDettaglio>
                  ))}
              </ElencoRighe>
            </div>
          ))}
      </SchedaElenco>
      {modulo ? (
        <ModuloPericolo
          tenantId={tenantId}
          versioneId={versioneId}
          fasi={fasi}
          matrice={m}
          pericolo={modulo.pericolo}
          onChiudi={() => {
            setModulo(null);
          }}
          onSalvato={() => {
            setModulo(null);
            setSalvato(true);
          }}
        />
      ) : null}
      {daEliminare ? (
        <PannelloConferma
          titolo={t('eliminaTitolo')}
          descrizione={daEliminare.descrizione}
          azione={t('confermaElimina')}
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
          <p>{t('eliminaSpiegazione')}</p>
        </PannelloConferma>
      ) : null}
    </div>
  );
}
