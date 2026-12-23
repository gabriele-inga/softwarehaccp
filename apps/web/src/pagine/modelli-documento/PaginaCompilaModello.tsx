import {
  numeroOppureNull,
  validaValoriDocumento,
  type CampoDocumento,
  type ModelloDocumento,
  type ValoriDocumento,
} from '@haccp/shared';
import {
  AreaTesto,
  CampoTesto,
  classi,
  ContenitorePagina,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryEsportazione, urlEsportazione } from '../../api/export.js';
import { queryCategorie, queryDocumento } from '../../api/documenti.js';
import {
  queryModelloDocumento,
  queryUltimaCompilazione,
  useCompila,
} from '../../api/modelli-documento.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { Campo } from '../../componenti/Campo.js';
import {
  AttesaDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
} from '../../componenti/dettaglio/Dettaglio.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { useNumeri } from '../../componenti/numeri.js';
import { AvvisoOk, erroriServer, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/documenti/modelli/$modelloId/compila');
/** Etichetta di un campo, come in `Campo`. */
const classeEtichetta = 'font-medium md:text-sm';

type Valore = string | boolean | string[][];
type Valori = Record<string, Valore>;

/**
 * Valori del modulo nella forma dell'api (numeri convertiti, vuoti tolti). F-408: numeri letti
 * all'italiana («1.250,5» = 1250,5); un numero scritto male resta testo e la validazione lo segnala.
 */
export function perApi(
  m: ModelloDocumento,
  v: Valori,
): Record<string, string | number | boolean | string[][]> {
  const r: Record<string, string | number | boolean | string[][]> = {};
  for (const c of m.sezioni.flatMap((s) => s.campi)) {
    const x = v[c.id];
    if (x === undefined || x === '') continue;
    if (c.tipo === 'numero' && typeof x === 'string') {
      const n = numeroOppureNull(x);
      r[c.id] = n !== null && Number.isFinite(n) ? n : x;
    } else r[c.id] = x;
  }
  return r;
}

function Errore({ id, messaggio }: { id: string; messaggio: string | undefined }) {
  return messaggio ? (
    <p id={id} className="text-sm text-tono-critico">
      {messaggio}
    </p>
  ) : null;
}

function CampoModulo({
  c,
  valore,
  errore,
  onValore,
}: {
  c: CampoDocumento;
  valore: Valore | undefined;
  errore: string | undefined;
  onValore: (v: Valore) => void;
}) {
  const { t } = useTranslation('modelliDocumento');
  const id = useId();
  const etichetta = `${c.etichetta}${c.obbligatorio ? ' *' : ''}`;
  const descritto = errore ? `${id}-errore` : undefined;
  switch (c.tipo) {
    case 'testo_lungo':
      return (
        <label className="col-span-full flex flex-col gap-1">
          <span className={classeEtichetta}>{etichetta}</span>
          <AreaTesto
            rows={4}
            errore={Boolean(errore)}
            value={typeof valore === 'string' ? valore : ''}
            aria-describedby={descritto}
            onChange={(e) => {
              onValore(e.target.value);
            }}
          />
          <Errore id={`${id}-errore`} messaggio={errore} />
        </label>
      );
    case 'si_no':
      return (
        <fieldset className="flex flex-col gap-1" aria-describedby={descritto}>
          <legend className={classeEtichetta}>{etichetta}</legend>
          <span className="flex gap-6">
            {([true, false] as const).map((x) => (
              <label
                key={String(x)}
                className="flex min-h-tocco items-center gap-2 md:min-h-controllo md:text-sm"
              >
                <input
                  type="radio"
                  name={`${id}-sino`}
                  className="size-5"
                  checked={valore === x}
                  onChange={() => {
                    onValore(x);
                  }}
                />
                <span>{x ? t('si') : t('no')}</span>
              </label>
            ))}
          </span>
          <Errore id={`${id}-errore`} messaggio={errore} />
        </fieldset>
      );
    case 'scelta':
      return (
        <label className="flex flex-col gap-1">
          <span className={classeEtichetta}>{etichetta}</span>
          <Selezione
            errore={Boolean(errore)}
            value={typeof valore === 'string' ? valore : ''}
            aria-describedby={descritto}
            onChange={(e) => {
              onValore(e.target.value);
            }}
          >
            <option value="">{t('scegli')}</option>
            {(c.opzioni ?? []).map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </Selezione>
          <Errore id={`${id}-errore`} messaggio={errore} />
        </label>
      );
    case 'tabella': {
      const colonne = c.colonne ?? [];
      const righe = Array.isArray(valore) ? valore : [colonne.map(() => '')];
      // In riga (da 32rem) ogni colonna ha la stessa larghezza; con molte colonne si scorre di lato.
      const griglia = {
        gridTemplateColumns: `repeat(${String(Math.max(colonne.length, 1))}, minmax(8rem, 1fr))`,
      };
      return (
        <fieldset
          className="col-span-full flex min-w-0 flex-col gap-2"
          aria-describedby={descritto}
        >
          <legend className={classeEtichetta}>{etichetta}</legend>
          <div className="flex flex-col gap-2 rounded-md bg-superficie-tenue/60 p-2 @lg:overflow-x-auto">
            <div
              aria-hidden="true"
              className="hidden gap-2 px-1 text-xs font-medium text-neutro-600 @lg:grid"
              style={griglia}
            >
              {colonne.map((col, k) => (
                <span key={k}>{col}</span>
              ))}
            </div>
            {righe.map((r, i) => (
              <div
                key={i}
                className={classi(
                  'flex flex-col gap-2 @lg:grid',
                  i > 0 && 'border-t border-primario/10 pt-2 @lg:border-0 @lg:pt-0',
                )}
                style={griglia}
              >
                {colonne.map((col, k) => (
                  <label key={k} className="flex flex-col gap-1">
                    <span className="text-sm @lg:sr-only">
                      {t('cella', { colonna: col, n: i + 1 })}
                    </span>
                    <CampoTesto
                      value={r[k] ?? ''}
                      maxLength={500}
                      onChange={(e) => {
                        const nuove = righe.map((x) => [...x]);
                        const riga = nuove[i] ?? [];
                        riga[k] = e.target.value;
                        nuove[i] = riga;
                        onValore(nuove);
                      }}
                    />
                  </label>
                ))}
              </div>
            ))}
          </div>
          <Pulsante
            variante="fantasma"
            className="self-start"
            onClick={() => {
              onValore([...righe, colonne.map(() => '')]);
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('aggiungiRiga')}
          </Pulsante>
          <Errore id={`${id}-errore`} messaggio={errore} />
        </fieldset>
      );
    }
    default:
      return (
        <Campo
          etichetta={etichetta}
          type={c.tipo === 'data' ? 'date' : 'text'}
          inputMode={c.tipo === 'numero' ? 'decimal' : undefined}
          maxLength={c.tipo === 'testo' ? 500 : undefined}
          value={typeof valore === 'string' ? valore : ''}
          errori={errore ? [errore] : undefined}
          onChange={(e) => {
            onValore(e.target.value);
          }}
        />
      );
  }
}

/** Valori salvati nella forma del modulo (numeri come testo). */
function perModulo(v: ValoriDocumento): Valori {
  return Object.fromEntries(
    Object.entries(v).flatMap(([k, x]) =>
      x === null ? [] : [[k, typeof x === 'number' ? String(x).replace('.', ',') : x]],
    ),
  );
}

interface Ricompila {
  documentoId: string;
  titoloDocumento: string;
  sedeId: string | null;
  titolo: string;
  valori: ValoriDocumento;
}

/**
 * F-270: a sinistra ciò che si compila, a destra quanto manca, dove va il PDF e «Genera il PDF».
 * Sul telefono il riepilogo è in fondo, dove si finisce di compilare.
 */
function Modulo({
  tenantId,
  m,
  ricompila,
}: {
  tenantId: string;
  m: ModelloDocumento;
  ricompila: Ricompila | null;
}) {
  const { t } = useTranslation('modelliDocumento');
  const { sede } = useSedeCorrente(tenantId);
  const compila = useCompila(tenantId);
  const numeri = useNumeri();
  const categorie = useQuery(queryCategorie(tenantId));
  const [titolo, setTitolo] = useState(ricompila?.titolo ?? m.titolo);
  const [ambito, setAmbito] = useState<'sede' | 'azienda'>('sede');
  const [valori, setValori] = useState<Valori>(ricompila ? perModulo(ricompila.valori) : {});
  const [archivia, setArchivia] = useState(true);
  const [categoriaId, setCategoriaId] = useState(m.categoriaId ?? '');
  const [errori, setErrori] = useState<Record<string, string>>({});
  const exportId = compila.data?.exportId;
  const pdf = useQuery({
    ...queryEsportazione(tenantId, exportId ?? ''),
    enabled: exportId !== undefined && exportId !== null,
  });
  const server = erroriServer(compila.error);
  function invia(e: FormEvent) {
    e.preventDefault();
    const dati = perApi(m, valori);
    const locali = validaValoriDocumento(m.sezioni, dati).errori;
    // F-408: per un numero scritto male, il motivo invece di «Numero non valido».
    for (const c of m.sezioni.flatMap((s) => s.campi)) {
      const x = valori[c.id];
      if (c.tipo !== 'numero' || typeof x !== 'string') continue;
      const motivo = numeri.leggi(x).errore;
      if (motivo) locali[c.id] = motivo;
    }
    if (!ricompila && archivia && !categoriaId) locali['categoria'] = t('scegliCategoria');
    setErrori(locali);
    if (Object.keys(locali).length > 0) return;
    compila.mutate({
      modelloId: m.id,
      sedeId: ricompila ? ricompila.sedeId : ambito === 'sede' ? (sede?.id ?? null) : null,
      titolo: titolo.trim() || m.titolo,
      valori: dati,
      ...(ricompila
        ? { archivio: { documentoId: ricompila.documentoId } }
        : archivia
          ? { archivio: { categoriaId } }
          : {}),
    });
  }
  const e = pdf.data;
  const obbligatori = m.sezioni.flatMap((s) => s.campi).filter((c) => c.obbligatorio);
  const compilati = obbligatori.filter((c) => (valori[c.id] ?? '') !== '').length;
  return (
    <form noValidate onSubmit={invia}>
      <DueColonne
        latoInFondo
        lato={
          <Riepilogo
            azioni={
              <>
                {ricompila ? (
                  <p className="text-sm text-neutro-700">
                    {t('nuovaVersioneDi', { titolo: ricompila.titoloDocumento })}
                  </p>
                ) : (
                  <>
                    <label className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm">
                      <input
                        type="checkbox"
                        className="size-5"
                        checked={archivia}
                        onChange={(ev) => {
                          setArchivia(ev.target.checked);
                        }}
                      />
                      <span>{t('salvaArchivio')}</span>
                    </label>
                    {archivia ? (
                      <label className="flex flex-col gap-1">
                        <span className={classeEtichetta}>{t('categoria')}</span>
                        <Selezione
                          value={categoriaId}
                          errore={Boolean(errori['categoria'])}
                          onChange={(ev) => {
                            setCategoriaId(ev.target.value);
                          }}
                        >
                          <option value="">{t('scegli')}</option>
                          {categorie.data?.categorie
                            .filter((c) => c.attiva)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nome}
                              </option>
                            ))}
                        </Selezione>
                        {errori['categoria'] ? (
                          <span className="text-sm text-tono-critico">{errori['categoria']}</span>
                        ) : null}
                      </label>
                    ) : null}
                  </>
                )}
                {Object.keys(errori).length > 0 ? (
                  <p role="alert" className="text-sm font-medium text-tono-critico">
                    {t('controllaCampi')}
                  </p>
                ) : null}
                {compila.error ? <AvvisoErrore errore={compila.error} /> : null}
                {compila.isSuccess ? (
                  <AvvisoOk>
                    {e?.stato === 'completato' && e.url ? (
                      <span className="flex flex-wrap gap-x-4">
                        <ApriFile
                          sorgente={sorgenteUrl(m.titolo, () => urlEsportazione(tenantId, e.id))}
                          className="min-h-tocco text-left font-semibold underline underline-offset-2 md:min-h-0"
                        >
                          {t('apriPdf')}
                        </ApriFile>
                        {compila.data?.archivia ? (
                          <Link
                            to="/t/$tenantId/documenti"
                            params={{ tenantId }}
                            className="flex min-h-tocco items-center underline underline-offset-2 md:min-h-0"
                          >
                            {t('vaiArchivio')}
                          </Link>
                        ) : null}
                      </span>
                    ) : e?.stato === 'errore' ? (
                      t('errorepdf')
                    ) : (
                      t('pdfInPreparazione')
                    )}
                  </AvvisoOk>
                ) : null}
                <InviaModulo
                  inCorso={compila.isPending}
                  testo={t('generaPdf')}
                  testoInCorso={t('salvataggio')}
                />
                {compila.isSuccess ? (
                  <Pulsante
                    variante="secondario"
                    className="w-full"
                    onClick={() => {
                      compila.reset();
                    }}
                  >
                    {t('nuovaCompilazione')}
                  </Pulsante>
                ) : null}
              </>
            }
          >
            <Dato etichetta={t('numeroSezioni')}>{m.sezioni.length}</Dato>
            {obbligatori.length > 0 ? (
              <Dato etichetta={t('obbligatoriCompilati')}>
                {t('avanzamento', { fatti: compilati, totale: obbligatori.length })}
              </Dato>
            ) : null}
          </Riepilogo>
        }
      >
        <Scheda>
          <IntestazioneScheda
            titolo={t('datiDocumento')}
            descrizione={obbligatori.length > 0 ? t('campiObbligatoriNota') : undefined}
          />
          <Campo
            etichetta={t('titoloDocumento')}
            value={titolo}
            maxLength={200}
            onChange={(ev) => {
              setTitolo(ev.target.value);
            }}
          />
          {ricompila ? null : (
            <fieldset className="flex flex-wrap gap-x-6">
              <legend className={classeEtichetta}>{t('riferito')}</legend>
              {(['sede', 'azienda'] as const).map((a) => (
                <label
                  key={a}
                  className="flex min-h-tocco items-center gap-2 md:min-h-controllo md:text-sm"
                >
                  <input
                    type="radio"
                    name="ambito"
                    className="size-5"
                    checked={ambito === a}
                    disabled={a === 'sede' && !sede}
                    onChange={() => {
                      setAmbito(a);
                    }}
                  />
                  <span>
                    {a === 'sede' ? t('allaSede', { nome: sede?.nome ?? '' }) : t('allAzienda')}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
        </Scheda>
        {m.sezioni.map((s, i) => (
          <section
            key={i}
            className="@container flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
            aria-labelledby={`sezione-${String(i)}`}
          >
            <h2 id={`sezione-${String(i)}`} className="text-titolo-sezione">
              {s.titolo}
            </h2>
            {s.testo ? (
              <p className="text-sm whitespace-pre-line text-neutro-600">{s.testo}</p>
            ) : null}
            {s.campi.length > 0 ? (
              // I campi brevi stanno a due a due dove c'è posto; testi lunghi e tabelle no.
              <div className="grid items-start gap-x-4 gap-y-3 @lg:grid-cols-2">
                {s.campi.map((c) => (
                  <CampoModulo
                    key={c.id}
                    c={c}
                    valore={valori[c.id]}
                    errore={errori[c.id] ?? server[c.id]?.[0]}
                    onValore={(v) => {
                      setValori((x) => ({ ...x, [c.id]: v }));
                    }}
                  />
                ))}
              </div>
            ) : null}
          </section>
        ))}
      </DueColonne>
    </form>
  );
}

/** F-166: compilazione di un modello di documento da smartphone e generazione del PDF. */
export function PaginaCompilaModello() {
  const { t } = useTranslation('modelliDocumento');
  const { tenantId, modelloId } = rotta.useParams();
  const { documento } = rotta.useSearch();
  const modello = useQuery(queryModelloDocumento(tenantId, modelloId));
  const ultima = useQuery({
    ...queryUltimaCompilazione(tenantId, documento ?? ''),
    enabled: documento !== undefined,
  });
  const doc = useQuery({
    ...queryDocumento(tenantId, documento ?? ''),
    enabled: documento !== undefined,
  });
  const m = modello.data;
  const pronta = documento === undefined || (ultima.isSuccess && doc.isSuccess);
  const ricompila: Ricompila | null =
    documento && doc.data
      ? {
          documentoId: documento,
          titoloDocumento: doc.data.documento.titolo,
          sedeId: doc.data.documento.sedeId,
          titolo: ultima.data?.titolo ?? doc.data.documento.titolo,
          valori: ultima.data?.valori ?? {},
        }
      : null;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('compilaTitolo', { titolo: m?.titolo ?? '' })}
        indietro={
          <Indietro
            nome={t('tornaModello')}
            collegamento={
              <Link
                to="/t/$tenantId/documenti/modelli/$modelloId"
                params={{ tenantId, modelloId }}
              />
            }
          />
        }
      />
      {modello.error ? <AvvisoErrore errore={modello.error} /> : null}
      {ultima.error ? <AvvisoErrore errore={ultima.error} /> : null}
      {doc.error ? <AvvisoErrore errore={doc.error} /> : null}
      {modello.isPending || (documento !== undefined && (ultima.isPending || doc.isPending)) ? (
        <AttesaDettaglio />
      ) : null}
      {m && pronta ? <Modulo key={m.id} tenantId={tenantId} m={m} ricompila={ricompila} /> : null}
    </ContenitorePagina>
  );
}
