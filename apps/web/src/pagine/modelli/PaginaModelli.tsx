import {
  TIPI_CAMPO,
  TIPI_MODELLO,
  type Compilazione,
  type ModelloRegistro,
  type TipoCampo,
  type TipoModello,
} from '@haccp/shared';
import {
  Avviso,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useSalvaModello } from '../../api/modelli.js';
import {
  queryCollegamenti,
  queryRiferimenti,
  useCollegaRiferimenti,
} from '../../api/riferimenti.js';
import { queryContesto, queryModelli } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { ModuloCompilazione } from '../compila/ModuloCompilazione.js';
import { bozzaDaCampo, bozzaVuota, campiDaBozza, type BozzaCampo } from './modulo-modello.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/modelli');
const classeCampo = classiControllo();
/**
 * Tipi che l'editor propone: la firma ha il suo flusso (F-035); la durata calcolata arriva dai
 * template (F-045) e si conserva, ma non si crea da qui.
 */
const TIPI_EDITOR = TIPI_CAMPO.filter((t) => t !== 'firma' && t !== 'durata');
const ID_ANTEPRIMA = '00000000-0000-4000-8000-000000000000';

function EditorCampo({
  bozza,
  indice,
  totale,
  onCambia,
  onSposta,
  onTogli,
}: {
  bozza: BozzaCampo;
  indice: number;
  totale: number;
  onCambia: (b: BozzaCampo) => void;
  onSposta: (verso: -1 | 1) => void;
  onTogli: () => void;
}) {
  const { t } = useTranslation('modelli');
  const idTipo = useId();
  const idOpzioni = useId();
  const n = indice + 1;
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-bordo bg-superficie p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">{t('campoN', { n })}</span>
        <span className="flex gap-1">
          <button
            type="button"
            aria-label={t('su', { n })}
            disabled={indice === 0}
            className="flex size-12 items-center justify-center rounded-lg hover:bg-neutro-200 disabled:opacity-40"
            onClick={() => {
              onSposta(-1);
            }}
          >
            <ArrowUp aria-hidden="true" className="size-5" />
          </button>
          <button
            type="button"
            aria-label={t('giu', { n })}
            disabled={indice === totale - 1}
            className="flex size-12 items-center justify-center rounded-lg hover:bg-neutro-200 disabled:opacity-40"
            onClick={() => {
              onSposta(1);
            }}
          >
            <ArrowDown aria-hidden="true" className="size-5" />
          </button>
          <button
            type="button"
            aria-label={t('togli', { n })}
            className="flex size-12 items-center justify-center rounded-lg hover:bg-neutro-200"
            onClick={onTogli}
          >
            <Trash2 aria-hidden="true" className="size-5" />
          </button>
        </span>
      </div>
      <Campo
        etichetta={t('etichettaN', { n })}
        value={bozza.etichetta}
        maxLength={80}
        onChange={(e) => {
          onCambia({ ...bozza, etichetta: e.target.value });
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idTipo} className="font-medium">
          {t('tipoN', { n })}
        </label>
        <select
          id={idTipo}
          className={classeCampo}
          value={bozza.tipo}
          onChange={(e) => {
            onCambia({ ...bozza, tipo: e.target.value as TipoCampo });
          }}
        >
          {(bozza.tipo === 'durata' ? [...TIPI_EDITOR, 'durata' as const] : TIPI_EDITOR).map(
            (tipo) => (
              <option key={tipo} value={tipo}>
                {t(`tipiCampo.${tipo}`)}
              </option>
            ),
          )}
        </select>
      </div>
      {bozza.tipo === 'numero' ? (
        <div className="grid grid-cols-2 gap-2">
          <Campo
            etichetta={t('unita')}
            value={bozza.unita}
            maxLength={20}
            onChange={(e) => {
              onCambia({ ...bozza, unita: e.target.value });
            }}
          />
          <Campo
            etichetta={t('decimali')}
            inputMode="numeric"
            value={bozza.decimali}
            maxLength={1}
            onChange={(e) => {
              onCambia({ ...bozza, decimali: e.target.value.replace(/[^0-3]/g, '') });
            }}
          />
        </div>
      ) : null}
      {bozza.tipo === 'scelta_singola' || bozza.tipo === 'scelta_multipla' ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={idOpzioni} className="font-medium">
            {t('opzioni')}
          </label>
          <textarea
            id={idOpzioni}
            rows={3}
            className={`${classeCampo} py-2`}
            value={bozza.opzioni}
            onChange={(e) => {
              onCambia({ ...bozza, opzioni: e.target.value });
            }}
          />
          <p className="text-sm text-neutro-600">{t('aiutoOpzioni')}</p>
        </div>
      ) : null}
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={bozza.obbligatorio}
          onChange={(e) => {
            onCambia({ ...bozza, obbligatorio: e.target.checked });
          }}
        />
        <span>{t('obbligatorio')}</span>
      </label>
    </li>
  );
}

function Editor({
  tenantId,
  iniziale,
  onFatto,
}: {
  tenantId: string;
  iniziale?: ModelloRegistro;
  onFatto: () => void;
}) {
  const { t } = useTranslation('modelli');
  const salva = useSalvaModello(tenantId);
  const idTipoModello = useId();
  const [nome, setNome] = useState(iniziale?.nome ?? '');
  const [tipo, setTipo] = useState<TipoModello>(iniziale?.tipo ?? 'personalizzato');
  const [bozze, setBozze] = useState<BozzaCampo[]>(
    iniziale ? iniziale.campi.map(bozzaDaCampo) : [{ ...bozzaVuota() }],
  );
  const [anteprima, setAnteprima] = useState(false);
  const [tentato, setTentato] = useState(false);
  const esito = campiDaBozza(bozze);
  // F-159: riferimenti normativi del catalogo collegati al modello.
  const catalogo = useQuery(queryRiferimenti(tenantId));
  const collegati = useQuery({
    ...queryCollegamenti(tenantId, 'modello_registro', iniziale?.id ?? ''),
    enabled: iniziale !== undefined,
  });
  const collega = useCollegaRiferimenti(tenantId);
  const caricati = (collegati.data?.riferimenti ?? []).map((r) => r.id);
  const [scelti, setScelti] = useState<string[] | null>(null);
  const riferimenti = scelti ?? caricati;

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!nome.trim() || !esito.ok) return;
    salva.mutate(
      { ...(iniziale ? { id: iniziale.id } : {}), nome: nome.trim(), tipo, campi: esito.campi },
      {
        onSuccess: (modello) => {
          if (scelti === null) {
            onFatto();
            return;
          }
          collega.mutate(
            { entitaTipo: 'modello_registro', entitaId: modello.id, riferimenti: scelti },
            { onSuccess: onFatto },
          );
        },
      },
    );
  }
  const datiAnteprima: Compilazione | null = esito.ok
    ? {
        puntoId: ID_ANTEPRIMA,
        sedeId: ID_ANTEPRIMA,
        nome: nome || t('anteprima'),
        locale: null,
        attivo: true,
        configurato: true,
        valoriEsempio: false,
        apreNcAuto: false,
        // In anteprima niente foto (si caricherebbero davvero).
        campi: esito.campi.filter((c) => c.tipo !== 'foto' && c.tipo !== 'allegato'),
        limiti: {},
        azioniCorrettive: [],
        fornitori: [{ id: ID_ANTEPRIMA, nome: t('fornitoreEsempio') }],
        lotti: [{ id: ID_ANTEPRIMA, origine: 'lotto', codice: 'L1', nome: t('lottoEsempio') }],
      }
    : null;

  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={iniziale ? t('modifica', { nome: iniziale.nome }) : t('nuovo')}
      className="flex flex-col gap-3 rounded-lg border border-bordo bg-superficie-tenue p-4"
    >
      <Campo
        etichetta={t('nome')}
        value={nome}
        maxLength={120}
        errori={tentato && !nome.trim() ? [t('obbligatorioCampo')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      {iniziale ? null : (
        <div className="flex flex-col gap-1">
          <label htmlFor={idTipoModello} className="font-medium">
            {t('tipoModello')}
          </label>
          <select
            id={idTipoModello}
            className={classeCampo}
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value as TipoModello);
            }}
          >
            {TIPI_MODELLO.map((x) => (
              <option key={x} value={x}>
                {t(`tipiModello.${x}`)}
              </option>
            ))}
          </select>
        </div>
      )}
      <Avviso tono="attenzione">{t('avviso')}</Avviso>
      <ol className="flex flex-col gap-2" aria-label={t('campi')}>
        {bozze.map((b, i) => (
          <EditorCampo
            key={i}
            bozza={b}
            indice={i}
            totale={bozze.length}
            onCambia={(nuova) => {
              setBozze((v) => v.map((x, j) => (j === i ? nuova : x)));
            }}
            onSposta={(verso) => {
              setBozze((v) => {
                const c = [...v];
                const [x] = c.splice(i, 1);
                if (x) c.splice(i + verso, 0, x);
                return c;
              });
            }}
            onTogli={() => {
              setBozze((v) => v.filter((_, j) => j !== i));
            }}
          />
        ))}
      </ol>
      <Pulsante
        variante="secondario"
        className="self-start"
        onClick={() => {
          setBozze((v) => [...v, bozzaVuota()]);
        }}
      >
        {t('aggiungiCampo')}
      </Pulsante>
      {tentato && !esito.ok ? (
        <ul
          role="alert"
          className="rounded-lg bg-tono-critico-sfondo px-3 py-2 text-sm font-medium text-tono-critico"
        >
          {esito.errori.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      {iniziale ? <p className="text-sm text-neutro-600">{t('nuovaVersione')}</p> : null}
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={anteprima}
          onChange={(e) => {
            setAnteprima(e.target.checked);
          }}
        />
        <span>{t('mostraAnteprima')}</span>
      </label>
      {anteprima ? (
        <section
          aria-label={t('anteprima')}
          className="flex flex-col gap-2 rounded-lg border-2 border-dashed border-bordo-controllo bg-superficie p-3"
        >
          <h3 className="font-semibold">{t('anteprimaDi', { nome: nome || t('anteprima') })}</h3>
          {datiAnteprima ? (
            <ModuloCompilazione
              tenantId={tenantId}
              dati={datiAnteprima}
              inCorso={false}
              errore={null}
              onConferma={() => undefined}
            />
          ) : (
            <p>{t('anteprimaNonPronta')}</p>
          )}
        </section>
      ) : null}
      {catalogo.data && catalogo.data.riferimenti.length > 0 ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-medium">{t('riferimenti')}</legend>
          {catalogo.data.riferimenti.map((r) => (
            <label key={r.id} className="flex min-h-tocco items-center gap-3">
              <input
                type="checkbox"
                className="size-5"
                checked={riferimenti.includes(r.id)}
                onChange={(e) => {
                  setScelti(
                    e.target.checked
                      ? [...riferimenti, r.id]
                      : riferimenti.filter((x) => x !== r.id),
                  );
                }}
              />
              <span>{r.titolo}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {collega.error ? <AvvisoErrore errore={collega.error} /> : null}
      <InviaModulo
        inCorso={salva.isPending || collega.isPending}
        testo={t('salva')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}

/**
 * F-027: modelli di registro dell'azienda ("altri controlli configurabili"): elenco, nuovo
 * modello personalizzato e modifica (nuova versione) con anteprima del form di compilazione.
 */
export function PaginaModelli() {
  const { t } = useTranslation('modelli');
  const { tenantId } = rotta.useParams();
  const modelli = useQuery(queryModelli(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const [aperto, setAperto] = useState<string | null>(null);
  const [salvato, setSalvato] = useState(false);
  const chiudi = () => {
    setAperto(null);
    setSalvato(true);
  };
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('spiegazione')} />
      {salvato ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      {modelli.error ? <AvvisoErrore errore={modelli.error} /> : null}
      {gestione ? (
        aperto === 'nuovo' ? (
          <Editor tenantId={tenantId} onFatto={chiudi} />
        ) : (
          <Pulsante
            className="self-start"
            onClick={() => {
              setAperto('nuovo');
              setSalvato(false);
            }}
          >
            {t('nuovo')}
          </Pulsante>
        )
      ) : null}
      <ul className="flex flex-col gap-3">
        {modelli.data?.modelli.map((m) => (
          <li key={m.id} className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda">
            <span className="font-medium">{m.nome}</span>
            <span className="text-sm text-neutro-600">
              {t(`tipiModello.${m.tipo}`)} · {t('versione', { n: m.versione })} ·{' '}
              {t('campiN', { count: m.campi.length })}
              {m.template ? ` · ${t('daTemplate')}` : ''}
            </span>
            {gestione ? (
              aperto === m.id ? (
                <Editor tenantId={tenantId} iniziale={m} onFatto={chiudi} />
              ) : (
                <Pulsante
                  variante="secondario"
                  className="self-start"
                  onClick={() => {
                    setAperto(m.id);
                    setSalvato(false);
                  }}
                >
                  {t('modifica', { nome: m.nome })}
                </Pulsante>
              )
            ) : null}
          </li>
        ))}
      </ul>
    </ContenitorePagina>
  );
}
