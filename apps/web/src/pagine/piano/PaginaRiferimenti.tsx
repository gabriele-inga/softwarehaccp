import {
  Avviso,
  Badge,
  BarraPannello,
  ContenitorePagina,
  CorpoPannello,
  IntestazionePagina,
  PannelloLaterale,
  Pulsante,
} from '@haccp/ui';
import { AMBITI_CATALOGO, type AmbitoCatalogo, type Riferimento } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { ExternalLink, LibraryBig, Pencil, Plus, Trash2 } from 'lucide-react';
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
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga, type Azione } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { PannelloModulo, useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneDocumenti } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/riferimenti');

/** Riferimento nuovo o da modificare, nel pannello laterale. */
function ModuloRiferimento({
  tenantId,
  riferimento,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  riferimento: Riferimento | null;
  onChiudi: () => void;
  onSalvato: () => void;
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
  function invia() {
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
      { onSuccess: onSalvato },
    );
  }
  return (
    <PannelloModulo
      titolo={riferimento ? t('modificaDi', { titolo: riferimento.titolo }) : t('nuovo')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={riferimento ? t('salva') : t('aggiungi')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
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
        className="sm:max-w-xs"
        etichetta={t('verificatoIl')}
        type="date"
        value={verificatoIl}
        onChange={(e) => {
          setVerificatoIl(e.target.value);
        }}
      />
    </PannelloModulo>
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
 * F-270: in un pannello largo aperto dalla barra strumenti; resta aperto dopo l'importazione.
 */
function CatalogoDiPartenza({
  tenantId,
  scrittura,
  onChiudi,
}: {
  tenantId: string;
  scrittura: boolean;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('riferimenti');
  const { t: tc } = useTranslation('barraStrumenti');
  const testi = useTestiPannello();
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
    <PannelloLaterale
      aperto
      larghezza="larga"
      onChiudi={onChiudi}
      titolo={t('catalogoTitolo')}
      nonSalvato={scelte.size > 0}
      testi={testi}
    >
      <form
        noValidate
        onSubmit={invia}
        className="flex min-h-0 flex-1 flex-col"
        aria-label={t('catalogoTitolo')}
      >
        <CorpoPannello>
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
                            className="inline-flex min-h-tocco items-center font-medium break-all text-accento underline md:min-h-0"
                          >
                            {new URL(v.url).hostname}
                          </a>
                          <span>
                            {t('verificatoIlElenco', { data: dataBreve(v.verificatoIl) })}
                          </span>
                          {importata ? <Badge tono="successo">{t('giaImportato')}</Badge> : null}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            );
          })}
        </CorpoPannello>
        {scrittura ? (
          <BarraPannello
            annulla={tc('pannello.chiudi')}
            avviso={
              importa.error ? (
                <AvvisoErrore errore={importa.error} />
              ) : tentato && scelte.size === 0 ? (
                <Avviso tono="attenzione" role="alert">
                  {t('sceltaVuota')}
                </Avviso>
              ) : importa.data ? (
                <Avviso tono="successo" role="status">
                  {t('esitoImporta', {
                    importati: importa.data.importati,
                    giaPresenti: importa.data.giaPresenti,
                  })}
                </Avviso>
              ) : null
            }
          >
            <Pulsante type="submit" disabled={importa.isPending} aria-busy={importa.isPending}>
              {importa.isPending ? t('importazione') : t('importa')}
            </Pulsante>
          </BarraPannello>
        ) : null}
      </form>
    </PannelloLaterale>
  );
}

/** Indirizzo leggibile: senza protocollo, tagliato dalla colonna. */
const senzaProtocollo = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '');

/**
 * F-065: catalogo dei riferimenti normativi dell'azienda, vuoto finché non li si inserisce o
 * importa (F-105, catalogo di partenza). F-270: tabella con la barra strumenti; riferimento e
 * catalogo di partenza nel pannello laterale.
 */
export function PaginaRiferimenti() {
  const { t } = useTranslation('riferimenti');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery(queryRiferimenti(tenantId));
  const elimina = useEliminaRiferimento(tenantId);
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  /** `nuovo`, il riferimento da modificare, il catalogo o nessun pannello aperto. */
  const [pannello, setPannello] = useState<'nuovo' | 'catalogo' | Riferimento | null>(null);
  const [salvato, setSalvato] = useState(false);
  const [daEliminare, setDaEliminare] = useState<Riferimento | null>(null);
  const livello = contesto.data?.permessi.piano.livello;
  const scrittura = livello === 'scrittura' || livello === 'gestione';
  const apri = (quale: 'nuovo' | 'catalogo' | Riferimento) => {
    setSalvato(false);
    setDaEliminare(null);
    setPannello(quale);
  };
  const tutti = elenco.data?.riferimenti;
  const voci = tutti?.filter((r) => contiene(cerca, [r.titolo, r.estremi, r.articolo, r.note]));
  const estremi = (r: Riferimento) => [r.estremi, r.articolo].filter(Boolean).join(' · ');
  const verifica = (r: Riferimento) => (
    <span className="flex flex-wrap items-center gap-2">
      <span>
        {r.verificatoIl
          ? t('verificatoIlElenco', { data: dataBreve(r.verificatoIl) })
          : t('nonVerificato')}
      </span>
      {r.codiceCatalogo ? <Badge tono="info">{t('daCatalogo')}</Badge> : null}
    </span>
  );

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          <span role="status" className="tabular-nums">
            {voci ? t('conteggio', { count: voci.length }) : null}
          </span>
        }
        azioni={
          scrittura ? (
            <Pulsante
              onClick={() => {
                apri('nuovo');
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovo')}
            </Pulsante>
          ) : null
        }
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca,
          onCambia: (cerca) => {
            filtri.cambia({ cerca });
          },
        }}
        azioni={[
          [
            {
              id: 'catalogo',
              Icona: LibraryBig,
              etichetta: t('catalogoTitolo'),
              spiegazione: t('spiegazioneCatalogo'),
              onScegli: () => {
                apri('catalogo');
              },
            },
          ],
        ]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {salvato ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isPending ? <AttesaElenco /> : null}
      {tutti?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneDocumenti className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuno')}
          testo={scrittura ? t('daDove') : t('soloLettura')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunoConRicerca')} testo={t('senzaRisultati')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(r) => r.id}
          colonne={[
            {
              id: 'titolo',
              titolo: t('colonne.titolo'),
              cella: (r) => (
                <>
                  {scrittura ? (
                    <button
                      type="button"
                      className={classeApriInTabella}
                      onClick={() => {
                        apri(r);
                      }}
                    >
                      {r.titolo}
                    </button>
                  ) : (
                    <span className="font-semibold text-neutro-900">{r.titolo}</span>
                  )}
                  {estremi(r) ? <span className="block">{estremi(r)}</span> : null}
                  {r.note ? <span className="block text-neutro-600">{r.note}</span> : null}
                </>
              ),
            },
            {
              id: 'link',
              titolo: t('colonne.link'),
              className: 'w-60',
              cella: (r) =>
                r.url ? (
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block max-w-56 truncate text-accento underline"
                  >
                    {senzaProtocollo(r.url)}
                  </a>
                ) : (
                  <CellaVuota />
                ),
            },
            {
              id: 'verifica',
              titolo: t('colonne.verifica'),
              className: 'w-52',
              cella: verifica,
            },
          ]}
          riga={(r) => (
            <ContenutoRiga nome={r.titolo} stato={verifica(r)} dati={[r.estremi, r.articolo]}>
              {r.note ? <span className="text-sm text-neutro-600">{r.note}</span> : null}
            </ContenutoRiga>
          )}
          apribile={() => scrittura}
          apri={(r, proprieta) => (
            <button
              type="button"
              {...proprieta}
              onClick={() => {
                apri(r);
              }}
            />
          )}
          onApri={apri}
          azioni={(r, forma) => {
            // Nella tabella il link è già una colonna.
            const link: Azione[] =
              r.url && forma === 'righe'
                ? [
                    {
                      id: 'link',
                      Icona: ExternalLink,
                      etichetta: t('colonne.link'),
                      nome: t('apriLink', { titolo: r.titolo }),
                      collegamento: <a href={r.url} target="_blank" rel="noreferrer" />,
                    },
                  ]
                : [];
            const gestione: Azione[] = scrittura
              ? [
                  {
                    id: 'modifica',
                    Icona: Pencil,
                    etichetta: t('modifica'),
                    nome: t('modificaDi', { titolo: r.titolo }),
                    onScegli: () => {
                      apri(r);
                    },
                  },
                  {
                    id: 'elimina',
                    Icona: Trash2,
                    etichetta: t('elimina'),
                    nome: t('eliminaDi', { titolo: r.titolo }),
                    onScegli: () => {
                      setSalvato(false);
                      elimina.reset();
                      setDaEliminare(r);
                    },
                  },
                ]
              : [];
            return link.length + gestione.length > 0 ? (
              <AzioniRiga
                nome={r.titolo}
                principali={[
                  ...link,
                  ...gestione.filter((a) => forma === 'tabella' || a.id !== 'modifica'),
                ]}
              />
            ) : null;
          }}
        />
      ) : null}
      {daEliminare ? (
        <PannelloConferma
          titolo={t('eliminaTitolo')}
          descrizione={daEliminare.titolo}
          azione={t('confermaElimina', { titolo: daEliminare.titolo })}
          inCorso={elimina.isPending}
          errore={elimina.error}
          onChiudi={() => {
            setDaEliminare(null);
          }}
          onConferma={() => {
            elimina.mutate(daEliminare.id, {
              onSuccess: () => {
                setDaEliminare(null);
              },
            });
          }}
        >
          <p>{t('domandaElimina', { titolo: daEliminare.titolo })}</p>
        </PannelloConferma>
      ) : null}
      {pannello === 'catalogo' ? (
        <CatalogoDiPartenza
          tenantId={tenantId}
          scrittura={scrittura}
          onChiudi={() => {
            setPannello(null);
          }}
        />
      ) : pannello ? (
        <ModuloRiferimento
          tenantId={tenantId}
          riferimento={pannello === 'nuovo' ? null : pannello}
          onChiudi={() => {
            setPannello(null);
          }}
          onSalvato={() => {
            setPannello(null);
            setSalvato(true);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
