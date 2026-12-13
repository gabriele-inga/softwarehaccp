import { Avviso, Badge, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { AMBITI_CATALOGO, type AmbitoCatalogo, type Riferimento } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import {
  queryCatalogoRiferimenti,
  queryRiferimenti,
  useEliminaRiferimento,
  useImportaCatalogo,
  useSalvaRiferimento,
} from '../../api/riferimenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/riferimenti');

function Modulo({
  tenantId,
  riferimento,
  onFine,
}: {
  tenantId: string;
  riferimento?: Riferimento;
  onFine?: () => void;
}) {
  const { t } = useTranslation('riferimenti');
  const salva = useSalvaRiferimento(tenantId);
  const [titolo, setTitolo] = useState(riferimento?.titolo ?? '');
  const [estremi, setEstremi] = useState(riferimento?.estremi ?? '');
  const [articolo, setArticolo] = useState(riferimento?.articolo ?? '');
  const [url, setUrl] = useState(riferimento?.url ?? '');
  const [note, setNote] = useState(riferimento?.note ?? '');
  const [verificatoIl, setVerificatoIl] = useState(riferimento?.verificatoIl ?? '');
  const [tentato, setTentato] = useState(false);
  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!titolo.trim()) return;
    salva.mutate(
      {
        ...(riferimento ? { id: riferimento.id } : {}),
        titolo: titolo.trim(),
        estremi,
        articolo,
        url,
        note,
        verificatoIl,
      },
      {
        onSuccess: () => {
          if (!riferimento) {
            setTitolo('');
            setEstremi('');
            setArticolo('');
            setUrl('');
            setNote('');
            setVerificatoIl('');
            setTentato(false);
          }
          onFine?.();
        },
      },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={riferimento ? t('modificaDi', { titolo: riferimento.titolo }) : t('nuovo')}
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
    >
      <Campo
        etichetta={t('titoloCampo')}
        value={titolo}
        maxLength={200}
        errori={tentato && !titolo.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setTitolo(e.target.value);
        }}
      />
      <Campo
        etichetta={t('estremi')}
        value={estremi}
        maxLength={200}
        onChange={(e) => {
          setEstremi(e.target.value);
        }}
      />
      <Campo
        etichetta={t('articolo')}
        value={articolo}
        maxLength={100}
        onChange={(e) => {
          setArticolo(e.target.value);
        }}
      />
      <Campo
        etichetta={t('url')}
        type="url"
        value={url}
        maxLength={500}
        onChange={(e) => {
          setUrl(e.target.value);
        }}
      />
      <Campo
        etichetta={t('note')}
        value={note}
        maxLength={1000}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
      <Campo
        etichetta={t('verificatoIl')}
        type="date"
        value={verificatoIl}
        onChange={(e) => {
          setVerificatoIl(e.target.value);
        }}
      />
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo
        inCorso={salva.isPending}
        testo={riferimento ? t('salva') : t('aggiungi')}
        testoInCorso={t('salvataggio')}
      />
      {riferimento ? (
        <button
          type="button"
          className="min-h-tocco font-medium text-accento underline"
          onClick={onFine}
        >
          {t('annulla')}
        </button>
      ) : null}
    </form>
  );
}

const dataBreve = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('it-IT');

const ETICHETTA_AMBITO = {
  ue: 'ambitoUe',
  nazionale: 'ambitoNazionale',
  ministero: 'ambitoMinistero',
} as const satisfies Record<AmbitoCatalogo, string>;

/**
 * F-105: catalogo di piattaforma (UE, nazionale, Ministero) con link ufficiale e data di verifica;
 * si scelgono le voci da importare nel catalogo dell'azienda, quelle già importate sono segnate.
 */
function CatalogoDiPartenza({ tenantId, scrittura }: { tenantId: string; scrittura: boolean }) {
  const { t } = useTranslation('riferimenti');
  const catalogo = useQuery(queryCatalogoRiferimenti(tenantId));
  const importa = useImportaCatalogo(tenantId);
  const [scelte, setScelte] = useState<ReadonlySet<string>>(new Set());
  const [tentato, setTentato] = useState(false);
  const voci = catalogo.data?.voci ?? [];
  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (scelte.size === 0) return;
    importa.mutate(
      { codici: [...scelte] },
      {
        onSuccess: () => {
          setScelte(new Set());
          setTentato(false);
        },
      },
    );
  }
  return (
    <details className="rounded-lg bg-superficie p-4 shadow-scheda" data-testid="catalogo-partenza">
      <summary className="min-h-tocco cursor-pointer content-center text-titolo-sezione">
        {t('catalogoApri')}
      </summary>
      <form
        noValidate
        onSubmit={invia}
        className="mt-2 flex flex-col gap-3"
        aria-label={t('catalogoTitolo')}
      >
        <p className="text-sm text-neutro-600">{t('catalogoSpiegazione')}</p>
        {catalogo.error ? <AvvisoErrore errore={catalogo.error} /> : null}
        {AMBITI_CATALOGO.map((ambito) => {
          const delGruppo = voci.filter((v) => v.ambito === ambito);
          if (delGruppo.length === 0) return null;
          return (
            <fieldset key={ambito} className="flex flex-col gap-1">
              <legend className="mb-1 font-semibold">{t(ETICHETTA_AMBITO[ambito])}</legend>
              {delGruppo.map((v) => {
                const importata = v.importatoId !== null;
                return (
                  <label
                    key={v.codice}
                    className="flex min-h-tocco items-start gap-3 border-t border-bordo py-2 first-of-type:border-t-0"
                  >
                    <input
                      type="checkbox"
                      className="mt-1 size-5 shrink-0"
                      disabled={!scrittura || importata}
                      checked={importata || scelte.has(v.codice)}
                      onChange={(e) => {
                        const nuove = new Set(scelte);
                        if (e.target.checked) nuove.add(v.codice);
                        else nuove.delete(v.codice);
                        setScelte(nuove);
                      }}
                    />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-medium">{v.titolo}</span>
                      <span className="text-sm">
                        {[v.estremi, v.articolo].filter(Boolean).join(' · ')}
                      </span>
                      {v.note ? <span className="text-sm text-neutro-600">{v.note}</span> : null}
                      <span className="flex flex-wrap items-center gap-2 text-sm text-neutro-600">
                        <a
                          href={v.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium break-all text-accento underline"
                        >
                          {new URL(v.url).hostname}
                        </a>
                        <span>{t('verificatoIlElenco', { data: dataBreve(v.verificatoIl) })}</span>
                        {importata ? <Badge tono="successo">{t('giaImportato')}</Badge> : null}
                      </span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          );
        })}
        {tentato && scelte.size === 0 ? (
          <Avviso tono="attenzione" role="alert">
            {t('sceltaVuota')}
          </Avviso>
        ) : null}
        {importa.error ? <AvvisoErrore errore={importa.error} /> : null}
        {importa.data ? (
          <Avviso tono="successo" role="status">
            {t('esitoImporta', {
              importati: importa.data.importati,
              giaPresenti: importa.data.giaPresenti,
            })}
          </Avviso>
        ) : null}
        {scrittura ? (
          <Pulsante type="submit" className="self-start" disabled={importa.isPending}>
            {importa.isPending ? t('importazione') : t('importa')}
          </Pulsante>
        ) : null}
      </form>
    </details>
  );
}

/**
 * F-065: catalogo dei riferimenti normativi dell'azienda, vuoto finché non li si inserisce o
 * importa (F-105, catalogo di partenza).
 */
export function PaginaRiferimenti() {
  const { t } = useTranslation('riferimenti');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery(queryRiferimenti(tenantId));
  const elimina = useEliminaRiferimento(tenantId);
  const [inModifica, setInModifica] = useState<string | null>(null);
  const [daEliminare, setDaEliminare] = useState<string | null>(null);
  const livello = contesto.data?.permessi.piano.livello;
  const scrittura = livello === 'scrittura' || livello === 'gestione';
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('spiegazione')} />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isSuccess && elenco.data.riferimenti.length === 0 ? (
        <p className="text-neutro-600">{t('nessuno')}</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {elenco.data?.riferimenti.map((r) =>
          inModifica === r.id ? (
            <li key={r.id}>
              <Modulo
                tenantId={tenantId}
                riferimento={r}
                onFine={() => {
                  setInModifica(null);
                }}
              />
            </li>
          ) : (
            <li
              key={r.id}
              className="flex flex-col gap-1 rounded-lg bg-superficie shadow-scheda p-4"
            >
              <span className="font-medium">{r.titolo}</span>
              {r.estremi || r.articolo ? (
                <span className="text-sm">
                  {[r.estremi, r.articolo].filter(Boolean).join(' · ')}
                </span>
              ) : null}
              {r.url ? (
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-accento underline"
                >
                  {r.url}
                </a>
              ) : null}
              {r.note ? <span className="text-sm text-neutro-600">{r.note}</span> : null}
              <span className="flex flex-wrap items-center gap-2 text-sm text-neutro-600">
                <span>
                  {r.verificatoIl
                    ? t('verificatoIlElenco', { data: dataBreve(r.verificatoIl) })
                    : t('nonVerificato')}
                </span>
                {r.codiceCatalogo ? <Badge tono="info">{t('daCatalogo')}</Badge> : null}
              </span>
              {scrittura ? (
                <span className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    className="min-h-tocco font-medium text-accento underline"
                    aria-label={t('modificaDi', { titolo: r.titolo })}
                    onClick={() => {
                      setInModifica(r.id);
                    }}
                  >
                    {t('modifica')}
                  </button>
                  {daEliminare === r.id ? (
                    <button
                      type="button"
                      className="min-h-tocco font-semibold text-tono-critico underline"
                      onClick={() => {
                        elimina.mutate(r.id);
                        setDaEliminare(null);
                      }}
                    >
                      {t('confermaElimina', { titolo: r.titolo })}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="min-h-tocco font-medium text-accento underline"
                      aria-label={t('eliminaDi', { titolo: r.titolo })}
                      onClick={() => {
                        setDaEliminare(r.id);
                      }}
                    >
                      {t('elimina')}
                    </button>
                  )}
                </span>
              ) : null}
            </li>
          ),
        )}
      </ul>
      {elimina.error ? <AvvisoErrore errore={elimina.error} /> : null}
      <CatalogoDiPartenza tenantId={tenantId} scrittura={scrittura} />
      {scrittura ? (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-titolo-sezione">{t('nuovo')}</h2>
          <Modulo tenantId={tenantId} />
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
