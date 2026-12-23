import { dataLocale, type DatiVerbale, type Verbale } from '@haccp/shared';
import {
  AreaTesto,
  Badge,
  CampoTesto,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus, Trash2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { queryVerbale, useVerbali } from '../../api/verbali.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  AttesaDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
} from '../../componenti/dettaglio/Dettaglio.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { CellaVuota } from '../../componenti/elenco/TabellaElenco.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';
import { AvvisoOk } from '../accesso/comune.js';
import { dataIt } from '../documenti/comune.js';

const rotta = getRouteApi('/t/$tenantId/verbali/$sedeId/$verbaleId');
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

interface RilievoBozza {
  chiave: string;
  id?: string;
  testo: string;
  apriNc: boolean;
}
interface AzioneBozza {
  chiave: string;
  id?: string;
  descrizione: string;
  responsabile: string;
  scadenza: string;
  rilievoId: string;
}
interface Bozza {
  dataVisita: string;
  presenti: string;
  puntiVerificati: string;
  note: string;
  rilievi: RilievoBozza[];
  azioni: AzioneBozza[];
}

let progressivo = 0;
const nuovaChiave = () => `n${String((progressivo += 1))}`;

function bozzaDi(v: Verbale): Bozza {
  return {
    dataVisita: v.dataVisita,
    presenti: v.presenti ?? '',
    puntiVerificati: v.puntiVerificati ?? '',
    note: v.note ?? '',
    rilievi: v.rilievi.map((r) => ({ chiave: r.id, id: r.id, testo: r.testo, apriNc: r.apriNc })),
    azioni: v.azioni.map((a) => ({
      chiave: a.id,
      id: a.id,
      descrizione: a.descrizione,
      responsabile: a.responsabile,
      scadenza: a.scadenza,
      rilievoId: a.rilievoId ?? '',
    })),
  };
}

/** Dalla bozza ai dati dell'api: i campi vuoti diventano null, un rilievo tolto si scollega. */
function datiDi(b: Bozza): DatiVerbale {
  const vuoto = (s: string) => s.trim() || null;
  const rimasti = new Set(b.rilievi.flatMap((r) => (r.id ? [r.id] : [])));
  return {
    dataVisita: b.dataVisita,
    presenti: vuoto(b.presenti),
    puntiVerificati: vuoto(b.puntiVerificati),
    note: vuoto(b.note),
    rilievi: b.rilievi.map((r) => ({
      ...(r.id ? { id: r.id } : {}),
      testo: r.testo,
      apriNc: r.apriNc,
    })),
    azioni: b.azioni.map((a) => ({
      ...(a.id ? { id: a.id } : {}),
      descrizione: a.descrizione,
      responsabile: a.responsabile,
      scadenza: a.scadenza,
      rilievoId: a.rilievoId && rimasti.has(a.rilievoId) ? a.rilievoId : null,
    })),
  };
}

function Etichettato({
  etichetta,
  aiuto,
  children,
}: {
  etichetta: string;
  aiuto?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      {aiuto ? <p className="text-sm text-neutro-600">{aiuto}</p> : null}
      {children(id)}
    </div>
  );
}

/** Bozza: tutti i campi si modificano; «Chiudi» salva e poi chiude. */
function Modifica({ tenantId, v }: { tenantId: string; v: Verbale }) {
  const { t } = useTranslation('verbali');
  const op = useVerbali(tenantId, v.sedeId);
  const [b, setB] = useState<Bozza>(() => bozzaDi(v));
  const [chiudendo, setChiudendo] = useState(false);
  const cambia = (p: Partial<Bozza>) => {
    setB((x) => ({ ...x, ...p }));
  };
  const cambiaRilievo = (i: number, p: Partial<RilievoBozza>) => {
    cambia({ rilievi: b.rilievi.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  };
  const cambiaAzione = (i: number, p: Partial<AzioneBozza>) => {
    cambia({ azioni: b.azioni.map((a, j) => (j === i ? { ...a, ...p } : a)) });
  };
  const salvati = b.rilievi.flatMap((r, i) => (r.id ? [{ id: r.id, n: i + 1 }] : []));
  const nc = b.rilievi.filter((r) => r.apriNc).length;
  const salva = (poi?: () => void) => {
    op.modifica.mutate(
      { id: v.id, ...datiDi(b) },
      {
        onSuccess: (dopo) => {
          setB(bozzaDi(dopo));
          poi?.();
        },
      },
    );
  };
  const errore = op.modifica.error ?? op.chiudi.error;
  return (
    <>
      <DueColonne
        latoInFondo
        lato={
          <Riepilogo
            stato={<Badge tono="attenzione">{t('stati.bozza')}</Badge>}
            azioni={
              <>
                {op.modifica.isSuccess && !chiudendo ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
                {errore && !chiudendo ? <AvvisoErrore errore={errore} /> : null}
                <Pulsante
                  className="w-full"
                  disabled={op.modifica.isPending}
                  onClick={() => {
                    salva();
                  }}
                >
                  {t('salva')}
                </Pulsante>
                <Pulsante
                  variante="secondario"
                  className="w-full"
                  onClick={() => {
                    setChiudendo(true);
                  }}
                >
                  {t('chiudi')}
                </Pulsante>
              </>
            }
          >
            <Dato etichetta={t('colonne.redattoDa')}>{v.redattoDa}</Dato>
          </Riepilogo>
        }
      >
        <Scheda className="gap-4">
          <Etichettato etichetta={t('campi.dataVisita')}>
            {(id) => (
              <CampoTesto
                id={id}
                type="date"
                required
                value={b.dataVisita}
                onChange={(e) => {
                  cambia({ dataVisita: e.target.value });
                }}
              />
            )}
          </Etichettato>
          <Etichettato etichetta={t('campi.presenti')} aiuto={t('campi.presentiAiuto')}>
            {(id) => (
              <AreaTesto
                id={id}
                rows={2}
                maxLength={1000}
                value={b.presenti}
                onChange={(e) => {
                  cambia({ presenti: e.target.value });
                }}
              />
            )}
          </Etichettato>
          <Etichettato etichetta={t('campi.puntiVerificati')}>
            {(id) => (
              <AreaTesto
                id={id}
                rows={3}
                maxLength={4000}
                value={b.puntiVerificati}
                onChange={(e) => {
                  cambia({ puntiVerificati: e.target.value });
                }}
              />
            )}
          </Etichettato>
        </Scheda>
        <Scheda className="gap-3">
          <h2 className="text-titolo-scheda">{t('rilievi.titolo')}</h2>
          {b.rilievi.length === 0 ? (
            <p className="text-sm text-neutro-600">{t('rilievi.nessuno')}</p>
          ) : null}
          <ol className="flex flex-col gap-4">
            {b.rilievi.map((r, i) => (
              <li key={r.chiave} className="flex flex-col gap-2">
                <Etichettato etichetta={t('rilievi.numero', { n: i + 1 })}>
                  {(id) => (
                    <AreaTesto
                      id={id}
                      rows={2}
                      maxLength={1000}
                      placeholder={t('rilievi.testo')}
                      value={r.testo}
                      onChange={(e) => {
                        cambiaRilievo(i, { testo: e.target.value });
                      }}
                    />
                  )}
                </Etichettato>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex min-h-tocco items-center gap-2 md:min-h-9 md:text-sm">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={r.apriNc}
                      onChange={(e) => {
                        cambiaRilievo(i, { apriNc: e.target.checked });
                      }}
                    />
                    {t('rilievi.apriNc')}
                  </label>
                  <Pulsante
                    variante="fantasma"
                    aria-label={t('rilievi.togli', { n: i + 1 })}
                    onClick={() => {
                      cambia({ rilievi: b.rilievi.filter((_, j) => j !== i) });
                    }}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Pulsante>
                </div>
              </li>
            ))}
          </ol>
          <Pulsante
            variante="secondario"
            className="self-start"
            disabled={b.rilievi.length >= 100}
            onClick={() => {
              cambia({
                rilievi: [...b.rilievi, { chiave: nuovaChiave(), testo: '', apriNc: false }],
              });
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('rilievi.aggiungi')}
          </Pulsante>
        </Scheda>
        <Scheda className="gap-3">
          <h2 className="text-titolo-scheda">{t('azioni.titolo')}</h2>
          {b.azioni.length === 0 ? (
            <p className="text-sm text-neutro-600">{t('azioni.nessuna')}</p>
          ) : null}
          <ol className="flex flex-col gap-4">
            {b.azioni.map((a, i) => (
              <li key={a.chiave}>
                <fieldset className="flex flex-col gap-2">
                  <legend className="font-medium md:text-sm">
                    {t('azioni.numero', { n: i + 1 })}
                  </legend>
                  <Etichettato etichetta={t('azioni.descrizione')}>
                    {(id) => (
                      <AreaTesto
                        id={id}
                        rows={2}
                        maxLength={1000}
                        value={a.descrizione}
                        onChange={(e) => {
                          cambiaAzione(i, { descrizione: e.target.value });
                        }}
                      />
                    )}
                  </Etichettato>
                  <div className="grid gap-2 md:grid-cols-3">
                    <Etichettato etichetta={t('azioni.responsabile')}>
                      {(id) => (
                        <CampoTesto
                          id={id}
                          maxLength={120}
                          value={a.responsabile}
                          onChange={(e) => {
                            cambiaAzione(i, { responsabile: e.target.value });
                          }}
                        />
                      )}
                    </Etichettato>
                    <Etichettato etichetta={t('azioni.scadenza')}>
                      {(id) => (
                        <CampoTesto
                          id={id}
                          type="date"
                          value={a.scadenza}
                          onChange={(e) => {
                            cambiaAzione(i, { scadenza: e.target.value });
                          }}
                        />
                      )}
                    </Etichettato>
                    <Etichettato etichetta={t('azioni.rilievo')}>
                      {(id) => (
                        <Selezione
                          id={id}
                          value={a.rilievoId}
                          onChange={(e) => {
                            cambiaAzione(i, { rilievoId: e.target.value });
                          }}
                        >
                          <option value="">{t('azioni.nessunRilievo')}</option>
                          {salvati.map((r) => (
                            <option key={r.id} value={r.id}>
                              {t('rilievi.numero', { n: r.n })}
                            </option>
                          ))}
                        </Selezione>
                      )}
                    </Etichettato>
                  </div>
                  <Pulsante
                    variante="fantasma"
                    className="self-end"
                    aria-label={t('azioni.togli', { n: i + 1 })}
                    onClick={() => {
                      cambia({ azioni: b.azioni.filter((_, j) => j !== i) });
                    }}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Pulsante>
                </fieldset>
              </li>
            ))}
          </ol>
          {b.rilievi.some((r) => !r.id) ? (
            <p className="text-sm text-neutro-600">{t('azioni.soloSalvati')}</p>
          ) : null}
          <Pulsante
            variante="secondario"
            className="self-start"
            disabled={b.azioni.length >= 100}
            onClick={() => {
              cambia({
                azioni: [
                  ...b.azioni,
                  {
                    chiave: nuovaChiave(),
                    descrizione: '',
                    responsabile: '',
                    scadenza: '',
                    rilievoId: '',
                  },
                ],
              });
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('azioni.aggiungi')}
          </Pulsante>
        </Scheda>
        <Scheda>
          <Etichettato etichetta={t('campi.note')}>
            {(id) => (
              <AreaTesto
                id={id}
                rows={3}
                maxLength={4000}
                value={b.note}
                onChange={(e) => {
                  cambia({ note: e.target.value });
                }}
              />
            )}
          </Etichettato>
        </Scheda>
      </DueColonne>
      {chiudendo ? (
        <PannelloConferma
          titolo={t('chiudiConferma')}
          descrizione={t('dettaglio', { data: dataIt(b.dataVisita) })}
          azione={t('chiudi')}
          inCorso={op.modifica.isPending || op.chiudi.isPending}
          errore={errore}
          onChiudi={() => {
            setChiudendo(false);
          }}
          onConferma={() => {
            salva(() => {
              op.chiudi.mutate(v.id);
            });
          }}
        >
          <p>{t('chiudiSpiegazione')}</p>
          {nc > 0 ? <p>{t('chiudiNc', { count: nc })}</p> : null}
        </PannelloConferma>
      ) : null}
    </>
  );
}

/** Verbale chiuso (o lettura): i dati, i rilievi con le NC e le azioni da segnare come fatte. */
function Lettura({ tenantId, v, scrive }: { tenantId: string; v: Verbale; scrive: boolean }) {
  const { t } = useTranslation('verbali');
  const op = useVerbali(tenantId, v.sedeId);
  const oggi = dataLocale(new Date());
  const numero = new Map(v.rilievi.map((r, i) => [r.id, i + 1]));
  return (
    <DueColonne
      latoInFondo
      lato={
        <Riepilogo
          stato={
            <Badge tono={v.stato === 'chiuso' ? 'neutro' : 'attenzione'}>
              {t(`stati.${v.stato}`)}
            </Badge>
          }
          azioni={
            <>
              {op.segna.error ? <AvvisoErrore errore={op.segna.error} /> : null}
              <ScaricaPdf
                tenantId={tenantId}
                richiesta={{ tipo: 'verbale_visita', sedeId: v.sedeId, verbaleId: v.id }}
                etichetta={t('pdf')}
                nome={t('pdfNome')}
              />
            </>
          }
        >
          <Dato etichetta={t('colonne.redattoDa')}>{v.redattoDa}</Dato>
          {v.chiusoIl ? (
            <Dato etichetta={t('stati.chiuso')} largo>
              {t('chiusoIl', { data: dataOra(v.chiusoIl), chi: v.chiusoDa ?? '' })}
            </Dato>
          ) : null}
        </Riepilogo>
      }
    >
      <Scheda className="gap-3">
        <dl className="flex flex-col gap-3">
          {(
            [
              ['presenti', v.presenti],
              ['puntiVerificati', v.puntiVerificati],
              ['note', v.note],
            ] as const
          ).map(([k, valore]) => (
            <div key={k}>
              <dt className="font-medium md:text-sm">{t(`campi.${k}`)}</dt>
              <dd className="whitespace-pre-line [overflow-wrap:anywhere]">
                {valore ?? <CellaVuota />}
              </dd>
            </div>
          ))}
        </dl>
      </Scheda>
      <Scheda className="gap-3">
        <h2 className="text-titolo-scheda">{t('rilievi.titolo')}</h2>
        {v.rilievi.length === 0 ? (
          <p className="text-sm text-neutro-600">{t('rilievi.nessuno')}</p>
        ) : (
          <ol className="flex flex-col divide-y divide-primario/10">
            {v.rilievi.map((r, i) => (
              <li key={r.id} className="flex flex-col gap-1 py-2">
                <span className="text-sm text-neutro-600">{t('rilievi.numero', { n: i + 1 })}</span>
                <span className="whitespace-pre-line [overflow-wrap:anywhere]">{r.testo}</span>
                {r.ncId ? (
                  <Link
                    to="/t/$tenantId/nc/$ncId"
                    params={{ tenantId, ncId: r.ncId }}
                    className="flex min-h-tocco items-center self-start font-medium text-accento underline md:min-h-8 md:text-sm"
                  >
                    {t('rilievi.ncAperta')}
                  </Link>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </Scheda>
      <Scheda className="gap-3">
        <h2 className="text-titolo-scheda">{t('azioni.titolo')}</h2>
        {v.azioni.length === 0 ? (
          <p className="text-sm text-neutro-600">{t('azioni.nessuna')}</p>
        ) : (
          <ol className="flex flex-col divide-y divide-primario/10">
            {v.azioni.map((a) => {
              const n = a.rilievoId ? numero.get(a.rilievoId) : undefined;
              return (
                <li key={a.id} className="flex flex-col gap-1 py-2">
                  <span className="whitespace-pre-line [overflow-wrap:anywhere]">
                    {a.descrizione}
                  </span>
                  <span className="text-sm text-neutro-600">
                    {[
                      a.responsabile,
                      a.fattaIl
                        ? t('azioni.fattaIl', { data: dataIt(a.fattaIl) })
                        : t(a.scadenza < oggi ? 'azioni.scaduta' : 'azioni.daFare', {
                            data: dataIt(a.scadenza),
                          }),
                      n ? t('rilievi.numero', { n }) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {scrive && v.stato === 'chiuso' ? (
                    <label className="flex min-h-tocco items-center gap-2 md:min-h-9 md:text-sm">
                      <input
                        type="checkbox"
                        className="size-5"
                        aria-label={t('azioni.segnaFatta', { azione: a.descrizione })}
                        checked={a.fattaIl !== null}
                        disabled={op.segna.isPending}
                        onChange={(e) => {
                          op.segna.mutate({ id: v.id, azioneId: a.id, fatta: e.target.checked });
                        }}
                      />
                      <span aria-hidden="true">{t('azioni.fatta')}</span>
                    </label>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </Scheda>
    </DueColonne>
  );
}

/**
 * F-436: verbale di visita. In bozza (con la scrittura del piano) si compila; chiuso si legge, si
 * segnano le azioni fatte e si scarica il PDF.
 */
export function PaginaVerbale() {
  const { t } = useTranslation('verbali');
  const { tenantId, sedeId, verbaleId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const verbale = useQuery(queryVerbale(tenantId, sedeId, verbaleId));
  const v = verbale.data;
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.piano.livello ?? 'nessuno',
  );
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={<Link to="/t/$tenantId/verbali" params={{ tenantId }} />}
          />
        }
        titolo={v ? t('dettaglio', { data: dataIt(v.dataVisita) }) : t('titolo')}
        sottotitolo={v ? t('redatto', { chi: v.redattoDa }) : undefined}
      />
      <p className="text-sm text-neutro-600">{t('nota')}</p>
      {verbale.error ? <AvvisoErrore errore={verbale.error} /> : null}
      {verbale.isPending ? <AttesaDettaglio /> : null}
      {v ? (
        v.stato === 'bozza' && scrive ? (
          <Modifica key={`${v.id}-${v.stato}`} tenantId={tenantId} v={v} />
        ) : (
          <Lettura tenantId={tenantId} v={v} scrive={scrive} />
        )
      ) : null}
    </ContenitorePagina>
  );
}
