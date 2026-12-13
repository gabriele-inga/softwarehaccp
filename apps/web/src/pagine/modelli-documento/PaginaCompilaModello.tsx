import {
  validaValoriDocumento,
  type CampoDocumento,
  type ModelloDocumento,
  type ValoriDocumento,
} from '@haccp/shared';
import { classiControllo, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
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
import { AvvisoOk, erroriServer, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/documenti/modelli/$modelloId/compila');
const classeInput = classiControllo();

type Valore = string | boolean | string[][];
type Valori = Record<string, Valore>;

/** Valori del modulo nella forma dell'api (numeri convertiti, vuoti tolti). */
function perApi(
  m: ModelloDocumento,
  v: Valori,
): Record<string, string | number | boolean | string[][]> {
  const r: Record<string, string | number | boolean | string[][]> = {};
  for (const c of m.sezioni.flatMap((s) => s.campi)) {
    const x = v[c.id];
    if (x === undefined || x === '') continue;
    if (c.tipo === 'numero' && typeof x === 'string') {
      const n = Number(x.replace(',', '.'));
      r[c.id] = Number.isFinite(n) ? n : x;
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
        <label className="flex flex-col gap-1">
          <span className="font-medium">{etichetta}</span>
          <textarea
            rows={4}
            className={`${classiControllo()} py-2`}
            value={typeof valore === 'string' ? valore : ''}
            aria-invalid={errore ? true : undefined}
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
          <legend className="font-medium">{etichetta}</legend>
          <span className="flex gap-6">
            {([true, false] as const).map((x) => (
              <label key={String(x)} className="flex min-h-tocco items-center gap-2">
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
          <span className="font-medium">{etichetta}</span>
          <select
            className={classeInput}
            value={typeof valore === 'string' ? valore : ''}
            aria-invalid={errore ? true : undefined}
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
          </select>
          <Errore id={`${id}-errore`} messaggio={errore} />
        </label>
      );
    case 'tabella': {
      const colonne = c.colonne ?? [];
      const righe = Array.isArray(valore) ? valore : [colonne.map(() => '')];
      return (
        <fieldset className="flex flex-col gap-2" aria-describedby={descritto}>
          <legend className="font-medium">{etichetta}</legend>
          {righe.map((r, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-md border border-bordo p-2">
              {colonne.map((col, k) => (
                <label key={k} className="flex flex-col gap-1">
                  <span className="text-sm">{t('cella', { colonna: col, n: i + 1 })}</span>
                  <input
                    className={classeInput}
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
          <button
            type="button"
            className="min-h-tocco self-start font-medium text-accento underline"
            onClick={() => {
              onValore([...righe, colonne.map(() => '')]);
            }}
          >
            {t('aggiungiRiga')}
          </button>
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
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
        <Campo
          etichetta={t('titoloDocumento')}
          value={titolo}
          maxLength={200}
          onChange={(ev) => {
            setTitolo(ev.target.value);
          }}
        />
        {ricompila ? (
          <p className="text-sm text-neutro-600">
            {t('nuovaVersioneDi', { titolo: ricompila.titoloDocumento })}
          </p>
        ) : null}
        <fieldset className={ricompila ? 'hidden' : 'flex flex-wrap gap-x-6'}>
          <legend className="font-medium">{t('riferito')}</legend>
          {(['sede', 'azienda'] as const).map((a) => (
            <label key={a} className="flex min-h-tocco items-center gap-2">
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
      </div>
      {m.sezioni.map((s, i) => (
        <section
          key={i}
          className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
          aria-labelledby={`sezione-${String(i)}`}
        >
          <h2 id={`sezione-${String(i)}`} className="text-titolo-sezione">
            {s.titolo}
          </h2>
          {s.testo ? (
            <p className="whitespace-pre-line text-sm text-neutro-600">{s.testo}</p>
          ) : null}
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
        </section>
      ))}
      {ricompila ? null : (
        <div className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
          <label className="flex min-h-tocco items-center gap-3">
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
              <span className="font-medium">{t('categoria')}</span>
              <select
                className={classeInput}
                value={categoriaId}
                aria-invalid={errori['categoria'] ? true : undefined}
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
              </select>
              {errori['categoria'] ? (
                <span className="text-sm text-tono-critico">{errori['categoria']}</span>
              ) : null}
            </label>
          ) : null}
        </div>
      )}
      {Object.keys(errori).length > 0 ? (
        <p className="text-tono-critico">{t('controllaCampi')}</p>
      ) : null}
      {compila.error ? <AvvisoErrore errore={compila.error} /> : null}
      {compila.isSuccess ? (
        <AvvisoOk>
          {e?.stato === 'completato' && e.url ? (
            <span className="flex flex-wrap gap-4">
              <ApriFile
                sorgente={sorgenteUrl(m.titolo, () => urlEsportazione(tenantId, e.id))}
                className="text-left font-medium underline"
              >
                {t('apriPdf')}
              </ApriFile>
              {compila.data?.archivia ? (
                <Link to="/t/$tenantId/documenti" params={{ tenantId }} className="underline">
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
          type="button"
          variante="secondario"
          className="self-start"
          onClick={() => {
            compila.reset();
          }}
        >
          {t('nuovaCompilazione')}
        </Pulsante>
      ) : null}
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
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('compilaTitolo', { titolo: m?.titolo ?? '' })}
        indietro={
          <Link
            to="/t/$tenantId/documenti/modelli/$modelloId"
            params={{ tenantId, modelloId }}
            aria-label={t('tornaModello')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {modello.error ? <AvvisoErrore errore={modello.error} /> : null}
      {ultima.error ? <AvvisoErrore errore={ultima.error} /> : null}
      {doc.error ? <AvvisoErrore errore={doc.error} /> : null}
      {m && pronta ? <Modulo key={m.id} tenantId={tenantId} m={m} ricompila={ricompila} /> : null}
    </ContenitorePagina>
  );
}
