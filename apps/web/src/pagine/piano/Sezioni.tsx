import type { SezionePiano } from '@haccp/shared';
import { AreaTesto, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSezioni } from '../../api/piano.js';
import { queryRiferimenti, useCollegaRiferimenti } from '../../api/riferimenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { Markdown } from '../../componenti/Markdown.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { ANCORE, EsitoScheda } from './comune.js';

/** F-065: riferimenti normativi collegati alla sezione. */
function RiferimentiSezione({ sezione }: { sezione: SezionePiano }) {
  const { t } = useTranslation('piano');
  if (!sezione.riferimenti || sezione.riferimenti.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 border-t border-primario/10 pt-2 text-sm">
      <span className="font-medium">{t('riferimenti')}</span>
      <ul className="list-disc pl-6">
        {sezione.riferimenti.map((r) => (
          <li key={r.id}>{[r.titolo, r.estremi].filter(Boolean).join(' · ')}</li>
        ))}
      </ul>
    </div>
  );
}

/** Testo della sezione e, di fianco, i riferimenti normativi da collegare (F-270: pannello). */
function ModificaSezione({
  tenantId,
  versioneId,
  sezione,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  versioneId: string;
  sezione: SezionePiano;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('piano');
  const id = useId();
  const operazioni = useSezioni(tenantId, versioneId);
  const catalogo = useQuery(queryRiferimenti(tenantId));
  const collega = useCollegaRiferimenti(tenantId);
  const [titolo, setTitolo] = useState(sezione.titolo);
  const [contenuto, setContenuto] = useState(sezione.contenuto);
  const iniziali = (sezione.riferimenti ?? []).map((r) => r.id);
  const [scelti, setScelti] = useState<string[]>(iniziali);
  function invia() {
    if (!titolo.trim()) return;
    operazioni.modifica.mutate(
      { id: sezione.id, titolo: titolo.trim(), contenuto },
      {
        onSuccess: () => {
          const cambiati =
            scelti.length !== iniziali.length || scelti.some((x) => !iniziali.includes(x));
          if (!cambiati) {
            onSalvata();
            return;
          }
          collega.mutate(
            { entitaTipo: 'piano_sezione', entitaId: sezione.id, riferimenti: scelti },
            { onSuccess: onSalvata },
          );
        },
      },
    );
  }
  return (
    <PannelloModulo
      titolo={t('modificaSezione', { titolo: sezione.titolo })}
      larghezza="larga"
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={operazioni.modifica.isPending || collega.isPending}
      avviso={
        <>
          {operazioni.modifica.error ? <AvvisoErrore errore={operazioni.modifica.error} /> : null}
          {collega.error ? <AvvisoErrore errore={collega.error} /> : null}
        </>
      }
    >
      <div className="grid gap-x-6 gap-y-5 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Campo
            etichetta={t('titoloSezione')}
            value={titolo}
            maxLength={160}
            errori={titolo.trim() ? undefined : [t('obbligatorio')]}
            onChange={(e) => {
              setTitolo(e.target.value);
            }}
          />
          <div className="flex flex-col gap-1">
            <label htmlFor={id} className="font-medium md:text-sm">
              {t('contenuto')}
            </label>
            <AreaTesto
              id={id}
              rows={16}
              value={contenuto}
              aria-describedby={`${id}-aiuto`}
              onChange={(e) => {
                setContenuto(e.target.value);
              }}
              className="py-2 font-mono md:text-sm"
            />
            <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
              {t('aiutoMarkdown')}
            </p>
          </div>
        </div>
        <fieldset className="flex min-w-0 flex-col gap-1">
          <legend className="mb-1 font-medium md:text-sm">{t('collegaRiferimenti')}</legend>
          {catalogo.isSuccess && catalogo.data.riferimenti.length === 0 ? (
            <p className="text-sm text-neutro-600">{t('nessunRiferimentoCatalogo')}</p>
          ) : null}
          {(catalogo.data?.riferimenti ?? []).map((r) => (
            <label key={r.id} className="flex min-h-tocco items-center gap-3 md:min-h-9 md:text-sm">
              <input
                type="checkbox"
                className="size-5 shrink-0"
                checked={scelti.includes(r.id)}
                onChange={(e) => {
                  setScelti((s) => (e.target.checked ? [...s, r.id] : s.filter((x) => x !== r.id)));
                }}
              />
              <span className="min-w-0">{r.titolo}</span>
            </label>
          ))}
          <Link
            to="/t/$tenantId/riferimenti"
            params={{ tenantId }}
            className="min-h-tocco content-center text-sm font-medium text-accento underline md:min-h-9"
          >
            {t('apriCatalogo')}
          </Link>
        </fieldset>
      </div>
    </PannelloModulo>
  );
}

function NuovaSezione({
  tenantId,
  versioneId,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  versioneId: string;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('piano');
  const operazioni = useSezioni(tenantId, versioneId);
  const [titolo, setTitolo] = useState('');
  const [tentato, setTentato] = useState(false);
  return (
    <PannelloModulo
      titolo={t('nuovaSezione')}
      onChiudi={onChiudi}
      onInvia={() => {
        setTentato(true);
        if (!titolo.trim()) return;
        operazioni.nuova.mutate(titolo.trim(), { onSuccess: onSalvata });
      }}
      azione={t('aggiungiSezione')}
      azioneInCorso={t('salvataggio')}
      inCorso={operazioni.nuova.isPending}
      avviso={operazioni.nuova.error ? <AvvisoErrore errore={operazioni.nuova.error} /> : null}
    >
      <Campo
        etichetta={t('titoloSezione')}
        value={titolo}
        maxLength={160}
        errori={tentato && !titolo.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setTitolo(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}

/**
 * F-060: i testi del piano, una voce per sezione. Nella bozza ogni sezione ha «Modifica» e, nel
 * menu, ordine ed eliminazione (F-270); le altre versioni si leggono soltanto.
 */
export function Sezioni({
  tenantId,
  versioneId,
  sezioni,
  modificabile,
}: {
  tenantId: string;
  versioneId: string;
  sezioni: readonly SezionePiano[];
  modificabile: boolean;
}) {
  const { t } = useTranslation('piano');
  const operazioni = useSezioni(tenantId, versioneId);
  const [nuova, setNuova] = useState(false);
  const [inModifica, setInModifica] = useState<SezionePiano | null>(null);
  const [daEliminare, setDaEliminare] = useState<SezionePiano | null>(null);
  const [salvata, setSalvata] = useState(false);
  const sposta = (i: number, d: -1 | 1) => {
    const ids = sezioni.map((s) => s.id);
    const [x] = ids.splice(i, 1);
    if (x) ids.splice(i + d, 0, x);
    operazioni.ordina.mutate(ids);
  };
  return (
    <div id={ANCORE.sezioni} className="scroll-mt-24">
      <SchedaElenco
        titolo={t('sezioni')}
        Icona={FileText}
        conteggio={sezioni.length}
        inAttesa={false}
        errore={operazioni.ordina.error}
        collegamento={
          modificabile ? (
            <Pulsante
              variante="fantasma"
              onClick={() => {
                setSalvata(false);
                setNuova(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovaSezione')}
            </Pulsante>
          ) : null
        }
      >
        {salvata ? <EsitoScheda>{t('sezioneSalvata')}</EsitoScheda> : null}
        <ol className="flex flex-col divide-y divide-primario/10">
          {sezioni.map((s, i) => (
            <li
              key={s.id}
              id={ANCORE.sezione(s.id)}
              className="flex scroll-mt-24 flex-col gap-2 px-4 py-3"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 pt-2.5 text-titolo-scheda [overflow-wrap:anywhere] md:pt-1.5">
                  {s.titolo}
                </h3>
                {modificabile ? (
                  <AzioniRiga
                    nome={s.titolo}
                    principali={[
                      {
                        id: 'modifica',
                        Icona: Pencil,
                        etichetta: t('modifica'),
                        nome: t('modificaSezione', { titolo: s.titolo }),
                        onScegli: () => {
                          setSalvata(false);
                          setInModifica(s);
                        },
                      },
                    ]}
                    altre={[
                      {
                        id: 'su',
                        Icona: ArrowUp,
                        etichetta: t('suBreve'),
                        nome: t('su', { titolo: s.titolo }),
                        disattivata: i === 0 || operazioni.ordina.isPending,
                        onScegli: () => {
                          sposta(i, -1);
                        },
                      },
                      {
                        id: 'giu',
                        Icona: ArrowDown,
                        etichetta: t('giuBreve'),
                        nome: t('giu', { titolo: s.titolo }),
                        disattivata: i === sezioni.length - 1 || operazioni.ordina.isPending,
                        onScegli: () => {
                          sposta(i, 1);
                        },
                      },
                      {
                        id: 'elimina',
                        Icona: Trash2,
                        etichetta: t('elimina'),
                        nome: t('eliminaSezione', { titolo: s.titolo }),
                        onScegli: () => {
                          operazioni.elimina.reset();
                          setDaEliminare(s);
                        },
                      },
                    ]}
                  />
                ) : null}
              </div>
              {s.contenuto ? (
                <div className="max-w-prose">
                  <Markdown testo={s.contenuto} />
                </div>
              ) : (
                <p className="text-neutro-600">{t('vuota')}</p>
              )}
              <RiferimentiSezione sezione={s} />
            </li>
          ))}
        </ol>
      </SchedaElenco>
      {nuova ? (
        <NuovaSezione
          tenantId={tenantId}
          versioneId={versioneId}
          onChiudi={() => {
            setNuova(false);
          }}
          onSalvata={() => {
            setNuova(false);
            setSalvata(true);
          }}
        />
      ) : null}
      {inModifica ? (
        <ModificaSezione
          tenantId={tenantId}
          versioneId={versioneId}
          sezione={inModifica}
          onChiudi={() => {
            setInModifica(null);
          }}
          onSalvata={() => {
            setInModifica(null);
            setSalvata(true);
          }}
        />
      ) : null}
      {daEliminare ? (
        <PannelloConferma
          titolo={t('eliminaSezioneTitolo')}
          descrizione={daEliminare.titolo}
          azione={t('confermaElimina', { titolo: daEliminare.titolo })}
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
          <p>{t('eliminaSezioneSpiegazione')}</p>
        </PannelloConferma>
      ) : null}
    </div>
  );
}
