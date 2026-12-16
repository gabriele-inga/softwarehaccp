import {
  TIPI_CAMPO_DOCUMENTO,
  type CampoDocumento,
  type ModelloDocumento,
  type SezioneDocumento,
  type TipoCampoDocumento,
} from '@haccp/shared';
import {
  AreaTesto,
  Badge,
  CampoTesto,
  ContenitorePagina,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  FileDown,
  FilePen,
  NotebookPen,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie } from '../../api/documenti.js';
import { queryModelloDocumento, useModelliDocumento } from '../../api/modelli-documento.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { BarraSalva } from '../../componenti/dettaglio/BarraSalva.js';
import {
  AttesaDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
} from '../../componenti/dettaglio/Dettaglio.js';
import { AzioniRiga, PulsanteAzione } from '../../componenti/elenco/azioni.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { useEsportaPdf } from '../../componenti/elenco/useEsportaPdf.js';

const rotta = getRouteApi('/t/$tenantId/documenti/modelli/$modelloId');

/** Identificativo nuovo per un campo (stabile, chiave dei valori compilati). */
const nuovoId = () => `c-${crypto.randomUUID().slice(0, 8)}`;
const elenco = (v: string) =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

/** Ciò che la persona può fare con il modello aperto. */
interface Permessi {
  esporta: boolean;
  scrive: boolean;
}

/**
 * F-270: stato, numeri e azioni del modello, nel lato. «Compila e genera il PDF» è l'azione
 * principale; finché ci sono modifiche da salvare lo è «Salva il modello», e qui si fa da parte.
 */
function RiepilogoModello({
  tenantId,
  m,
  permessi: { esporta, scrive },
  secondarie = false,
  children,
}: {
  tenantId: string;
  m: ModelloDocumento;
  permessi: Permessi;
  /** Un'altra azione della pagina è quella principale. */
  secondarie?: boolean;
  /** Azioni in più, dopo «Compila». */
  children?: ReactNode;
}) {
  const { t } = useTranslation('modelliDocumento');
  const { t: tt } = useTranslation('testi');
  const pdf = useEsportaPdf(tenantId);
  const campi = m.sezioni.flatMap((s) => s.campi);
  return (
    <Riepilogo
      stato={
        <>
          <Badge tono="info">{t(`origine.${m.origine}`)}</Badge>
          {m.origine === 'azienda' ? (
            <Badge tono={m.attivo ? 'successo' : 'neutro'}>
              {t(`stati.${m.attivo ? 'attivo' : 'disattivato'}`)}
            </Badge>
          ) : null}
        </>
      }
      azioni={
        <>
          {m.attivo && esporta && scrive ? (
            <Pulsante asChild variante={secondarie ? 'secondario' : 'primario'} className="w-full">
              <Link
                to="/t/$tenantId/documenti/modelli/$modelloId/compila"
                params={{ tenantId, modelloId: m.id }}
              >
                <FilePen aria-hidden="true" className="size-4" />
                {t('compila')}
              </Link>
            </Pulsante>
          ) : null}
          {m.attivo && scrive ? (
            // Il testo può andare a capo: lo spazio sopra e sotto resta.
            <Pulsante asChild variante="secondario" className="w-full py-1.5">
              {/* F-251: il modello come punto di partenza di un documento scritto nel software. */}
              <Link
                to="/t/$tenantId/documenti/scrivi"
                params={{ tenantId }}
                search={{ modello: m.id }}
              >
                <NotebookPen aria-hidden="true" className="size-4 shrink-0" />
                {tt('scriviDaModello')}
              </Link>
            </Pulsante>
          ) : null}
          {esporta ? (
            <>
              <Pulsante
                variante="secondario"
                className="w-full"
                disabled={pdf.inCorso}
                onClick={() => {
                  pdf.chiedi({ tipo: 'modulo_vuoto', modelloId: m.id }, m.titolo);
                }}
              >
                <FileDown aria-hidden="true" className="size-4" />
                {t('scaricaVuoto')}
              </Pulsante>
              {pdf.esito}
            </>
          ) : null}
          {children}
        </>
      }
    >
      <Dato etichetta={t('numeroSezioni')}>{m.sezioni.length}</Dato>
      <Dato etichetta={t('numeroCampi')}>{campi.length}</Dato>
      {m.categoriaSuggerita ? (
        <Dato etichetta={t('categoriaProposta')} largo>
          {m.categoriaSuggerita}
        </Dato>
      ) : null}
    </Riepilogo>
  );
}

/** Le sezioni di un modello che non si modifica: titolo, testo e campi con il loro tipo. */
function Anteprima({ m }: { m: ModelloDocumento }) {
  const { t } = useTranslation('modelliDocumento');
  return (
    <ol aria-label={t('sezioniModello')} className="flex flex-col gap-4">
      {m.sezioni.map((s, i) => (
        <li
          key={i}
          className="flex flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda"
        >
          <div className="flex flex-col gap-1 px-4 py-3">
            <h2 className="text-titolo-scheda">{s.titolo}</h2>
            {s.testo ? (
              <p className="text-sm whitespace-pre-line text-neutro-700">{s.testo}</p>
            ) : null}
          </div>
          {s.campi.length > 0 ? (
            <ul className="divide-y divide-primario/10 border-t border-primario/10 text-sm text-neutro-700">
              {s.campi.map((c) => (
                <li key={c.id} className="px-4 py-2">
                  {t('anteprimaCampo', { etichetta: c.etichetta, tipo: t(`tipi.${c.tipo}`) })}
                  {c.obbligatorio ? ` · ${t('obbligatorioBreve')}` : ''}
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/** Modello di esempio, o dell'azienda per chi non può modificarlo: si legge e si usa. */
function SolaLettura({
  tenantId,
  m,
  permessi,
}: {
  tenantId: string;
  m: ModelloDocumento;
  permessi: Permessi;
}) {
  const { t } = useTranslation('modelliDocumento');
  const navigate = useNavigate();
  const op = useModelliDocumento(tenantId);
  const esempio = m.origine === 'piattaforma';
  return (
    <DueColonne
      lato={
        <RiepilogoModello tenantId={tenantId} m={m} permessi={permessi}>
          {esempio && permessi.scrive ? (
            <Pulsante
              variante={m.attivo && permessi.esporta ? 'secondario' : 'primario'}
              className="w-full"
              disabled={op.copia.isPending}
              onClick={() => {
                op.copia.mutate(m.id, {
                  onSuccess: (copia) =>
                    void navigate({
                      to: '/t/$tenantId/documenti/modelli/$modelloId',
                      params: { tenantId, modelloId: copia.id },
                    }),
                });
              }}
            >
              <Copy aria-hidden="true" className="size-4" />
              {t('usaComeBase')}
            </Pulsante>
          ) : null}
          {op.copia.error ? <AvvisoErrore errore={op.copia.error} /> : null}
          {esempio ? <p className="text-sm text-neutro-600">{t('soloLettura')}</p> : null}
        </RiepilogoModello>
      }
    >
      <Anteprima m={m} />
    </DueColonne>
  );
}

/**
 * Un campo del modello su una riga (etichetta, tipo, obbligatorio, togli) se la scheda è larga
 * almeno 32rem; più stretta, in colonna con l'etichetta di ogni controllo in vista.
 */
function RigaCampo({
  c,
  n,
  onCambia,
  onTogli,
}: {
  c: CampoDocumento;
  /** «1.2»: secondo campo della prima sezione. */
  n: string;
  onCambia: (c: Partial<CampoDocumento>) => void;
  onTogli: () => void;
}) {
  const { t } = useTranslation('modelliDocumento');
  const id = useId();
  const classeEtichetta = 'text-sm font-medium @lg:sr-only';
  return (
    <li className="flex flex-col gap-2 px-4 py-3 @lg:py-2">
      <div className="grid gap-2 @lg:grid-cols-[minmax(0,1fr)_10rem_7.5rem_auto] @lg:items-center @lg:gap-3">
        <span className="flex flex-col gap-1">
          <label htmlFor={`${id}-etichetta`} className={classeEtichetta}>
            {t('etichetta', { n })}
          </label>
          <CampoTesto
            id={`${id}-etichetta`}
            value={c.etichetta}
            maxLength={200}
            onChange={(e) => {
              onCambia({ etichetta: e.target.value });
            }}
          />
        </span>
        <span className="flex flex-col gap-1">
          <label htmlFor={`${id}-tipo`} className={classeEtichetta}>
            {t('tipo', { n })}
          </label>
          <Selezione
            id={`${id}-tipo`}
            value={c.tipo}
            onChange={(e) => {
              onCambia({ tipo: e.target.value as TipoCampoDocumento });
            }}
          >
            {TIPI_CAMPO_DOCUMENTO.map((x) => (
              <option key={x} value={x}>
                {t(`tipi.${x}`)}
              </option>
            ))}
          </Selezione>
        </span>
        <span className="flex items-center justify-between gap-3 @lg:contents">
          <label className="flex min-h-tocco items-center gap-2 md:min-h-controllo md:text-sm">
            <input
              type="checkbox"
              className="size-5"
              checked={c.obbligatorio}
              onChange={(e) => {
                onCambia({ obbligatorio: e.target.checked });
              }}
            />
            <span>{t('obbligatorio')}</span>
          </label>
          <PulsanteAzione
            azione={{
              id: 'togli',
              Icona: X,
              etichetta: t('togliIlCampo'),
              nome: t('togliCampo', { n }),
              spiegazione: t('spiegazioneTogliCampo'),
              onScegli: onTogli,
            }}
          />
        </span>
      </div>
      {c.tipo === 'scelta' ? (
        <Campo
          etichetta={t('opzioni', { n })}
          defaultValue={(c.opzioni ?? []).join(', ')}
          onBlur={(e) => {
            onCambia({ opzioni: elenco(e.target.value) });
          }}
        />
      ) : null}
      {c.tipo === 'tabella' ? (
        <Campo
          etichetta={t('colonne', { n })}
          defaultValue={(c.colonne ?? []).join(', ')}
          onBlur={(e) => {
            onCambia({ colonne: elenco(e.target.value) });
          }}
        />
      ) : null}
    </li>
  );
}

/** Una sezione in una scheda: titolo con le azioni a icona, testo e campi in righe. */
function SchedaSezione({
  s,
  i,
  quante,
  onCambia,
  onSposta,
  onTogli,
}: {
  s: SezioneDocumento;
  i: number;
  quante: number;
  onCambia: (s: Partial<SezioneDocumento>) => void;
  onSposta: (verso: -1 | 1) => void;
  onTogli: () => void;
}) {
  const { t } = useTranslation('modelliDocumento');
  const id = useId();
  const n = i + 1;
  return (
    <li>
      <section
        aria-labelledby={`${id}-nome`}
        className="flex flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda"
      >
        <header className="flex min-h-12 items-center justify-between gap-2 border-b border-primario/10 py-0.5 pr-1.5 pl-4">
          <h2 id={`${id}-nome`} className="text-titolo-scheda">
            {t('sezione', { n })}
          </h2>
          <AzioniRiga
            nome={t('sezione', { n })}
            principali={[
              {
                id: 'su',
                Icona: ArrowUp,
                etichetta: t('spostaSu'),
                nome: t('su', { n }),
                disattivata: i === 0,
                onScegli: () => {
                  onSposta(-1);
                },
              },
              {
                id: 'giu',
                Icona: ArrowDown,
                etichetta: t('spostaGiu'),
                nome: t('giu', { n }),
                disattivata: n === quante,
                onScegli: () => {
                  onSposta(1);
                },
              },
              {
                id: 'togli',
                Icona: Trash2,
                etichetta: t('togliLaSezione'),
                nome: t('togliSezione', { n }),
                spiegazione: t('spiegazioneTogliSezione'),
                disattivata: quante === 1,
                onScegli: onTogli,
              },
            ]}
          />
        </header>
        <div className="flex flex-col gap-3 p-4">
          <Campo
            etichetta={t('titoloSezione', { n })}
            value={s.titolo}
            maxLength={200}
            onChange={(e) => {
              onCambia({ titolo: e.target.value });
            }}
          />
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-testo`} className="font-medium md:text-sm">
              {t('testoSezione', { n })}
            </label>
            <AreaTesto
              id={`${id}-testo`}
              rows={2}
              value={s.testo ?? ''}
              onChange={(e) => {
                onCambia({ testo: e.target.value });
              }}
            />
          </div>
        </div>
        <div className="@container flex flex-col border-t border-primario/10">
          <h3 className="px-4 pt-3 text-sm font-semibold text-neutro-700">{t('campi')}</h3>
          {s.campi.length > 0 ? (
            <>
              {/* In riga le etichette dei controlli stanno qui, una volta sola. */}
              <div
                aria-hidden="true"
                className="hidden px-4 pt-2 text-xs font-medium text-neutro-600 @lg:grid @lg:grid-cols-[minmax(0,1fr)_10rem_7.5rem_2.25rem] @lg:gap-3"
              >
                <span>{t('intestazioniCampo.etichetta')}</span>
                <span>{t('intestazioniCampo.tipo')}</span>
              </div>
              <ul className="flex flex-col divide-y divide-primario/10 @lg:divide-y-0">
                {s.campi.map((c, k) => (
                  <RigaCampo
                    key={c.id}
                    c={c}
                    n={`${String(n)}.${String(k + 1)}`}
                    onCambia={(nuovo) => {
                      onCambia({
                        campi: s.campi.map((y, h) => (h === k ? { ...y, ...nuovo } : y)),
                      });
                    }}
                    onTogli={() => {
                      onCambia({ campi: s.campi.filter((_, h) => h !== k) });
                    }}
                  />
                ))}
              </ul>
            </>
          ) : (
            <p className="px-4 pt-1 text-sm text-neutro-600">{t('nessunCampo')}</p>
          )}
          <Pulsante
            variante="fantasma"
            className="m-2 self-start"
            onClick={() => {
              onCambia({
                campi: [
                  ...s.campi,
                  { id: nuovoId(), etichetta: '', tipo: 'testo', obbligatorio: false },
                ],
              });
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('aggiungiCampo')}
          </Pulsante>
        </div>
      </section>
    </li>
  );
}

/**
 * Modello dell'azienda che si può modificare: le sezioni a sinistra, a destra stato, azioni e dati
 * del modello. La barra con «Salva il modello» resta in vista in fondo alle sezioni.
 */
function Editor({
  tenantId,
  m,
  permessi,
}: {
  tenantId: string;
  m: ModelloDocumento;
  permessi: Permessi;
}) {
  const { t } = useTranslation('modelliDocumento');
  const id = useId();
  const op = useModelliDocumento(tenantId);
  // Un'operazione a parte: attivare o disattivare non è «Modello salvato.».
  const stato = useModelliDocumento(tenantId).modifica;
  const categorie = useQuery(queryCategorie(tenantId));
  const [titolo, setTitolo] = useState(m.titolo);
  const [descrizione, setDescrizione] = useState(m.descrizione ?? '');
  const [categoriaId, setCategoriaId] = useState(m.categoriaId ?? '');
  const [sezioni, setSezioni] = useState<SezioneDocumento[]>(m.sezioni);
  const dati = {
    titolo: titolo.trim(),
    descrizione: descrizione.trim() || null,
    categoriaId: categoriaId || null,
    sezioni: sezioni.map((s) => ({ ...s, testo: s.testo?.trim() ? s.testo : null })),
  };
  const impronta = JSON.stringify(dati);
  const [salvata, setSalvata] = useState(impronta);
  const modificato = impronta !== salvata;
  const cambiaSezione = (i: number, s: Partial<SezioneDocumento>) => {
    setSezioni((l) => l.map((x, j) => (j === i ? { ...x, ...s } : x)));
  };
  const sposta = (i: number, verso: -1 | 1) => {
    setSezioni((l) => {
      const n = [...l];
      const [x] = n.splice(i, 1);
      if (x) n.splice(i + verso, 0, x);
      return n;
    });
  };
  function invia(e: FormEvent) {
    e.preventDefault();
    op.modifica.mutate(
      { id: m.id, ...dati },
      {
        onSuccess: () => {
          setSalvata(impronta);
        },
      },
    );
  }
  const compilabile = m.attivo && permessi.esporta;
  return (
    <form noValidate onSubmit={invia}>
      <DueColonne
        lato={
          <>
            <RiepilogoModello tenantId={tenantId} m={m} permessi={permessi} secondarie={modificato}>
              {stato.error ? <AvvisoErrore errore={stato.error} /> : null}
              <Pulsante
                variante="fantasma"
                className="w-full"
                disabled={stato.isPending}
                onClick={() => {
                  stato.mutate({ id: m.id, attivo: !m.attivo });
                }}
              >
                {m.attivo ? t('disattiva') : t('riattiva')}
              </Pulsante>
            </RiepilogoModello>
            <Scheda className="md:p-5">
              <IntestazioneScheda titolo={t('datiModello')} />
              <Campo
                etichetta={t('campoTitolo')}
                value={titolo}
                maxLength={200}
                onChange={(e) => {
                  setTitolo(e.target.value);
                }}
              />
              <div className="flex flex-col gap-1">
                <label htmlFor={`${id}-descrizione`} className="font-medium md:text-sm">
                  {t('descrizione')}
                </label>
                <AreaTesto
                  id={`${id}-descrizione`}
                  rows={3}
                  value={descrizione}
                  maxLength={1000}
                  onChange={(e) => {
                    setDescrizione(e.target.value);
                  }}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`${id}-categoria`} className="font-medium md:text-sm">
                  {t('categoria')}
                </label>
                <Selezione
                  id={`${id}-categoria`}
                  value={categoriaId}
                  onChange={(e) => {
                    setCategoriaId(e.target.value);
                  }}
                >
                  <option value="">{t('nessunaCategoria')}</option>
                  {categorie.data?.categorie
                    .filter((c) => c.attiva || c.id === categoriaId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                </Selezione>
              </div>
            </Scheda>
          </>
        }
      >
        <ol aria-label={t('sezioniModello')} className="flex flex-col gap-4">
          {sezioni.map((s, i) => (
            <SchedaSezione
              key={i}
              s={s}
              i={i}
              quante={sezioni.length}
              onCambia={(nuova) => {
                cambiaSezione(i, nuova);
              }}
              onSposta={(verso) => {
                sposta(i, verso);
              }}
              onTogli={() => {
                setSezioni((l) => l.filter((_, j) => j !== i));
              }}
            />
          ))}
        </ol>
        <Pulsante
          variante="secondario"
          className="self-start"
          onClick={() => {
            setSezioni((l) => [
              ...l,
              { titolo: t('sezione', { n: l.length + 1 }), testo: null, campi: [] },
            ]);
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          {t('aggiungiSezione')}
        </Pulsante>
        {op.modifica.error ? <AvvisoErrore errore={op.modifica.error} /> : null}
        <BarraSalva
          stato={
            modificato ? (
              t('nonSalvato')
            ) : op.modifica.isSuccess ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-tono-successo">
                <Check aria-hidden="true" className="size-4" />
                <span>{t('salvato')}</span>
              </span>
            ) : null
          }
        >
          <Pulsante
            type="submit"
            variante={modificato || !compilabile ? 'primario' : 'secondario'}
            disabled={op.modifica.isPending}
            aria-busy={op.modifica.isPending}
          >
            {op.modifica.isPending ? t('salvataggio') : t('salva')}
          </Pulsante>
        </BarraSalva>
      </DueColonne>
    </form>
  );
}

/** F-164: anteprima di un modello della piattaforma o modifica di un modello dell'azienda. */
export function PaginaModelloDocumento() {
  const { t } = useTranslation('modelliDocumento');
  const { tenantId, modelloId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const modello = useQuery(queryModelloDocumento(tenantId, modelloId));
  const m = modello.data;
  const puo = (funzione: 'export' | 'documenti') =>
    ['scrittura', 'gestione'].includes(contesto.data?.permessi[funzione].livello ?? 'nessuno');
  const permessi = { esporta: puo('export'), scrive: puo('documenti') };
  const modificabile = m?.origine === 'azienda' && permessi.scrive;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={m?.titolo ?? t('titolo')}
        // Chi modifica il modello la descrizione l'ha nel modulo.
        sottotitolo={modificabile ? undefined : m?.descrizione}
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={<Link to="/t/$tenantId/documenti/modelli" params={{ tenantId }} />}
          />
        }
      />
      {modello.error ? <AvvisoErrore errore={modello.error} /> : null}
      {modello.isPending || (m && contesto.isPending) ? <AttesaDettaglio /> : null}
      {m && !contesto.isPending ? (
        modificabile ? (
          <Editor key={m.id} tenantId={tenantId} m={m} permessi={permessi} />
        ) : (
          <SolaLettura tenantId={tenantId} m={m} permessi={permessi} />
        )
      ) : null}
    </ContenitorePagina>
  );
}
