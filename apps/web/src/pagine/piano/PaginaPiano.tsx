import { Avviso, classi, classiControllo, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import type { SezionePiano } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowDown, ArrowLeft, ArrowUp } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPiano, useSezioni } from '../../api/piano.js';
import { queryRiferimenti, useCollegaRiferimenti } from '../../api/riferimenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Markdown } from '../../componenti/Markdown.js';
import { InviaModulo } from '../accesso/comune.js';
import { EditorDiagramma } from './EditorDiagramma.js';
import { Fasi } from './Fasi.js';
import { Pericoli } from './Pericoli.js';
import { PuntiCritici } from './PuntiCritici.js';
import { Proposte } from './Proposte.js';
import { EsportaPiano } from './EsportaPiano.js';
import { Revisioni } from './Revisioni.js';
import { QuestionarioPiano } from './QuestionarioPiano.js';
import { ProdottiPiano } from './ProdottiPiano.js';
import { queryContesto } from '../../api/query.js';
import { RiquadroRiesame } from '../riesame/PaginaRiesame.js';

const rotta = getRouteApi('/t/$tenantId/piano/$pianoId');
const bottoneIcona =
  'flex size-12 items-center justify-center rounded-lg bg-superficie shadow-pulsante hover:bg-superficie-tenue disabled:opacity-40';

/** F-065: riferimenti normativi collegati alla sezione. */
function RiferimentiSezione({ sezione }: { sezione: SezionePiano }) {
  const { t } = useTranslation('piano');
  if (!sezione.riferimenti || sezione.riferimenti.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 border-t border-bordo pt-2 text-sm">
      <span className="font-medium">{t('riferimenti')}</span>
      <ul className="list-disc pl-6">
        {sezione.riferimenti.map((r) => (
          <li key={r.id}>{[r.titolo, r.estremi].filter(Boolean).join(' · ')}</li>
        ))}
      </ul>
    </div>
  );
}

function Editor({
  tenantId,
  sezione,
  operazioni,
  onFine,
}: {
  tenantId: string;
  sezione: SezionePiano;
  operazioni: ReturnType<typeof useSezioni>;
  onFine: () => void;
}) {
  const { t } = useTranslation('piano');
  const id = useId();
  const catalogo = useQuery(queryRiferimenti(tenantId));
  const collega = useCollegaRiferimenti(tenantId);
  const [titolo, setTitolo] = useState(sezione.titolo);
  const [contenuto, setContenuto] = useState(sezione.contenuto);
  const iniziali = (sezione.riferimenti ?? []).map((r) => r.id);
  const [scelti, setScelti] = useState<string[]>(iniziali);
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!titolo.trim()) return;
    operazioni.modifica.mutate(
      { id: sezione.id, titolo: titolo.trim(), contenuto },
      {
        onSuccess: () => {
          const cambiati =
            scelti.length !== iniziali.length || scelti.some((x) => !iniziali.includes(x));
          if (!cambiati) {
            onFine();
            return;
          }
          collega.mutate(
            { entitaTipo: 'piano_sezione', entitaId: sezione.id, riferimenti: scelti },
            { onSuccess: onFine },
          );
        },
      },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('modificaSezione', { titolo: sezione.titolo })}
      className="flex flex-col gap-3"
    >
      <Campo
        etichetta={t('titoloSezione')}
        value={titolo}
        maxLength={160}
        onChange={(e) => {
          setTitolo(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="font-medium">
          {t('contenuto')}
        </label>
        <textarea
          id={id}
          rows={10}
          value={contenuto}
          aria-describedby={`${id}-aiuto`}
          onChange={(e) => {
            setContenuto(e.target.value);
          }}
          className={classi(classiControllo(), 'py-2 font-mono md:text-sm')}
        />
        <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
          {t('aiutoMarkdown')}
        </p>
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium">{t('collegaRiferimenti')}</legend>
        {catalogo.isSuccess && catalogo.data.riferimenti.length === 0 ? (
          <p className="text-sm text-neutro-600">{t('nessunRiferimentoCatalogo')}</p>
        ) : null}
        {(catalogo.data?.riferimenti ?? []).map((r) => (
          <label key={r.id} className="flex min-h-tocco items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={scelti.includes(r.id)}
              onChange={(e) => {
                setScelti((s) => (e.target.checked ? [...s, r.id] : s.filter((x) => x !== r.id)));
              }}
            />
            <span>{r.titolo}</span>
          </label>
        ))}
        <Link
          to="/t/$tenantId/riferimenti"
          params={{ tenantId }}
          className="min-h-tocco content-center text-sm font-medium text-accento underline"
        >
          {t('apriCatalogo')}
        </Link>
      </fieldset>
      {operazioni.modifica.error ? <AvvisoErrore errore={operazioni.modifica.error} /> : null}
      {collega.error ? <AvvisoErrore errore={collega.error} /> : null}
      <InviaModulo
        inCorso={operazioni.modifica.isPending || collega.isPending}
        testo={t('salva')}
        testoInCorso={t('salvataggio')}
      />
      <button
        type="button"
        className="min-h-tocco font-medium text-accento underline"
        onClick={onFine}
      >
        {t('annulla')}
      </button>
    </form>
  );
}

function Bozza({
  tenantId,
  versioneId,
  sezioni,
}: {
  tenantId: string;
  versioneId: string;
  sezioni: SezionePiano[];
}) {
  const { t } = useTranslation('piano');
  const operazioni = useSezioni(tenantId, versioneId);
  const [inModifica, setInModifica] = useState<string | null>(null);
  const [daEliminare, setDaEliminare] = useState<string | null>(null);
  const [nuovoTitolo, setNuovoTitolo] = useState('');
  const sposta = (i: number, d: -1 | 1) => {
    const ids = sezioni.map((s) => s.id);
    const [x] = ids.splice(i, 1);
    if (x) ids.splice(i + d, 0, x);
    operazioni.ordina.mutate(ids);
  };
  return (
    <>
      <ol className="flex flex-col gap-3">
        {sezioni.map((s, i) => (
          <li key={s.id} className="flex flex-col gap-2 rounded-lg bg-superficie shadow-scheda p-4">
            {inModifica === s.id ? (
              <Editor
                tenantId={tenantId}
                sezione={s}
                operazioni={operazioni}
                onFine={() => {
                  setInModifica(null);
                }}
              />
            ) : (
              <>
                <h2 className="text-titolo-sezione">{s.titolo}</h2>
                {s.contenuto ? (
                  <Markdown testo={s.contenuto} />
                ) : (
                  <p className="text-neutro-600">{t('vuota')}</p>
                )}
                <RiferimentiSezione sezione={s} />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="min-h-tocco font-medium text-accento underline"
                    aria-label={t('modificaSezione', { titolo: s.titolo })}
                    onClick={() => {
                      setInModifica(s.id);
                    }}
                  >
                    {t('modifica')}
                  </button>
                  <button
                    type="button"
                    className={bottoneIcona}
                    aria-label={t('su', { titolo: s.titolo })}
                    disabled={i === 0 || operazioni.ordina.isPending}
                    onClick={() => {
                      sposta(i, -1);
                    }}
                  >
                    <ArrowUp aria-hidden="true" className="size-5" />
                  </button>
                  <button
                    type="button"
                    className={bottoneIcona}
                    aria-label={t('giu', { titolo: s.titolo })}
                    disabled={i === sezioni.length - 1 || operazioni.ordina.isPending}
                    onClick={() => {
                      sposta(i, 1);
                    }}
                  >
                    <ArrowDown aria-hidden="true" className="size-5" />
                  </button>
                  {daEliminare === s.id ? (
                    <button
                      type="button"
                      className="min-h-tocco font-semibold text-tono-critico underline"
                      onClick={() => {
                        operazioni.elimina.mutate(s.id);
                        setDaEliminare(null);
                      }}
                    >
                      {t('confermaElimina', { titolo: s.titolo })}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="min-h-tocco font-medium text-accento underline"
                      aria-label={t('eliminaSezione', { titolo: s.titolo })}
                      onClick={() => {
                        setDaEliminare(s.id);
                      }}
                    >
                      {t('elimina')}
                    </button>
                  )}
                </div>
              </>
            )}
          </li>
        ))}
      </ol>
      {[operazioni.elimina.error, operazioni.ordina.error, operazioni.nuova.error].map((e, i) =>
        e ? <AvvisoErrore key={i} errore={e} /> : null,
      )}
      <form
        noValidate
        aria-label={t('nuovaSezione')}
        className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!nuovoTitolo.trim()) return;
          operazioni.nuova.mutate(nuovoTitolo.trim(), {
            onSuccess: () => {
              setNuovoTitolo('');
            },
          });
        }}
      >
        <Campo
          etichetta={t('titoloSezione')}
          value={nuovoTitolo}
          maxLength={160}
          onChange={(e) => {
            setNuovoTitolo(e.target.value);
          }}
        />
        <InviaModulo
          inCorso={operazioni.nuova.isPending}
          testo={t('aggiungiSezione')}
          testoInCorso={t('salvataggio')}
        />
      </form>
    </>
  );
}

/** F-060: piano HACCP con le sezioni della versione corrente; modificabile solo in bozza. */
export function PaginaPiano() {
  const { t } = useTranslation('piano');
  const { tenantId, pianoId } = rotta.useParams();
  const [versione, setVersione] = useState<string | undefined>(undefined);
  const dettaglio = useQuery(queryPiano(tenantId, pianoId, versione));
  const contesto = useQuery(queryContesto(tenantId));
  const permesso = contesto.data?.permessi.piano;
  const scrittura = permesso?.livello === 'scrittura' || permesso?.livello === 'gestione';
  const d = dettaglio.data;
  return (
    <ContenitorePagina>
      <IntestazionePagina
        titolo={d?.piano.titolo ?? '…'}
        sottotitolo={
          d?.piano.versione
            ? t('versione', {
                n: d.piano.versione.numero,
                stato: t(`stati.${d.piano.versione.stato}`),
              })
            : undefined
        }
        indietro={
          <Link
            to="/t/$tenantId/piano"
            params={{ tenantId }}
            aria-label={t('indietro')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      <Avviso tono="attenzione">
        <p>{t('avviso')}</p>
      </Avviso>
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {d ? (
        <Proposte
          tenantId={tenantId}
          pianoId={pianoId}
          sezioni={d.sezioni}
          scrittura={scrittura}
          onBozza={setVersione}
        />
      ) : null}
      {d ? (
        <Revisioni
          tenantId={tenantId}
          dettaglio={d}
          scrittura={scrittura}
          approvazione={permesso?.approvazione === true}
          onVersione={setVersione}
        />
      ) : null}
      {/* F-228: riesame periodico del piano. */}
      {d ? <RiquadroRiesame tenantId={tenantId} pianoId={pianoId} /> : null}
      {d?.piano.versione &&
      ['scrittura', 'gestione'].includes(contesto.data?.permessi.export.livello ?? '') ? (
        <EsportaPiano
          key={d.piano.versione.id}
          tenantId={tenantId}
          versioneId={d.piano.versione.id}
          numero={d.piano.versione.numero}
        />
      ) : null}
      {/* F-153: struttura della bozza dalle risposte al questionario. */}
      {d && d.modificabile && d.piano.versione ? (
        <QuestionarioPiano
          key={d.piano.versione.id}
          tenantId={tenantId}
          versioneId={d.piano.versione.id}
          fasiPresenti={(d.fasi ?? []).length > 0}
        />
      ) : null}
      {d && d.modificabile && d.piano.versione ? (
        <Bozza tenantId={tenantId} versioneId={d.piano.versione.id} sezioni={d.sezioni} />
      ) : (
        <ol className="flex flex-col gap-3">
          {d?.sezioni.map((s) => (
            <li
              key={s.id}
              className="flex flex-col gap-2 rounded-lg bg-superficie shadow-scheda p-4"
            >
              <h2 className="text-titolo-sezione">{s.titolo}</h2>
              {s.contenuto ? (
                <Markdown testo={s.contenuto} />
              ) : (
                <p className="text-neutro-600">{t('vuota')}</p>
              )}
              <RiferimentiSezione sezione={s} />
            </li>
          ))}
        </ol>
      )}
      {/* F-330: descrizione dei prodotti, prima del diagramma di flusso. */}
      {d?.piano.versione ? (
        <ProdottiPiano tenantId={tenantId} versioneId={d.piano.versione.id} />
      ) : null}
      {d?.piano.versione ? (
        <Fasi
          tenantId={tenantId}
          versioneId={d.piano.versione.id}
          sedeId={d.piano.sedeId}
          fasi={d.fasi ?? []}
          diagrammaFileId={d.diagrammaFileId ?? null}
          modificabile={d.modificabile}
        />
      ) : null}
      {d?.piano.versione ? (
        <EditorDiagramma
          tenantId={tenantId}
          versioneId={d.piano.versione.id}
          fasi={d.fasi ?? []}
          punti={d.puntiCritici ?? []}
          modificabile={d.modificabile}
        />
      ) : null}
      {d?.piano.versione ? (
        <Pericoli
          tenantId={tenantId}
          versioneId={d.piano.versione.id}
          fasi={d.fasi ?? []}
          pericoli={d.pericoli ?? []}
          modificabile={d.modificabile}
        />
      ) : null}
      {d?.piano.versione ? (
        <PuntiCritici
          tenantId={tenantId}
          versioneId={d.piano.versione.id}
          fasi={d.fasi ?? []}
          pericoli={d.pericoli ?? []}
          punti={d.puntiCritici ?? []}
          modificabile={d.modificabile}
        />
      ) : null}
    </ContenitorePagina>
  );
}
