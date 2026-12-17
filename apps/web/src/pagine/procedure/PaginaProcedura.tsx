/**
 * F-231: procedura operativa dell'azienda. Testo a sezioni (scopo, campo di applicazione,
 * responsabilità, modalità operative, monitoraggio, azioni correttive, verifica, documenti),
 * tipologie, collegamenti a sezioni del piano, registri e punti di controllo; modifica in bozza,
 * approvazione con firma (F-058) che crea la versione in vigore, storico delle versioni,
 * archiviazione. Il testo di partenza dei modelli è di esempio: mai "a norma".
 */
import {
  haSegnaposto,
  SEZIONI_PIANO_PARTENZA,
  SEZIONI_PROCEDURA,
  TIPOLOGIE_ATTIVITA,
  type ContenutoProcedura,
  type Procedura,
  type SezioniProcedura,
  type TipologiaAttivita,
} from '@haccp/shared';
import {
  AreaTesto,
  Avviso,
  Badge,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { FileText, History, Link2, Pencil } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProcedura, useProcedure } from '../../api/procedure.js';
import { queryModelli, queryPunti } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import {
  AttesaDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
  VuotoDettaglio,
} from '../../componenti/dettaglio/Dettaglio.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { Firma } from '../../componenti/Firma.js';
import { Markdown } from '../../componenti/Markdown.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { BadgeStatoProcedura, dataDi } from './comune.js';

const rotta = getRouteApi('/t/$tenantId/procedure/$proceduraId');

/** Testo delle sezioni in sola lettura. */
function TestoProcedura({ c }: { c: ContenutoProcedura }) {
  const { t } = useTranslation('procedure');
  return (
    <div className="flex flex-col divide-y divide-primario/10">
      {SEZIONI_PROCEDURA.map((s) => (
        <section key={s} className="flex flex-col gap-1 px-4 py-3">
          <h3 className="font-semibold">{t(`sezioni.${s}`)}</h3>
          {c.sezioni[s].trim() === '' ? (
            <p className="text-sm text-neutro-600">{t('sezioneVuota')}</p>
          ) : (
            <div className="flex max-w-prose flex-col gap-2 [&_ul]:list-disc [&_ul]:pl-6">
              <Markdown testo={c.sezioni[s]} />
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

function ElencoCollegamenti({ titolo, voci }: { titolo: string; voci: ReactNode[] }) {
  const { t } = useTranslation('procedure');
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-sm font-medium">{titolo}</span>
      {voci.length === 0 ? (
        <span className="text-sm text-neutro-600">{t('nessunCollegamento')}</span>
      ) : (
        <ul className="list-disc pl-6 text-sm">{voci}</ul>
      )}
    </div>
  );
}

function Collegamenti({ tenantId, c }: { tenantId: string; c: ContenutoProcedura }) {
  const { t } = useTranslation('procedure');
  return (
    <div className="flex flex-col gap-3 px-4 py-3">
      <p className="text-sm">
        <span className="font-medium">{t('tipologieCampo')}: </span>
        {c.tipologie.length === 0
          ? t('nessunCollegamento')
          : c.tipologie.map((x) => t(`tipologie.${x}`)).join(', ')}
      </p>
      <ElencoCollegamenti
        titolo={t('sezioniPiano')}
        voci={c.sezioniPiano.map((s) => (
          <li key={s.chiave}>{s.titolo}</li>
        ))}
      />
      <ElencoCollegamenti
        titolo={t('modelliRegistro')}
        voci={c.modelliRegistro.map((m) => (
          <li key={m.id}>{m.nome}</li>
        ))}
      />
      <ElencoCollegamenti
        titolo={t('puntiControllo')}
        voci={c.puntiControllo.map((p) => (
          <li key={p.id}>
            <Link
              to="/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId"
              params={{ tenantId, sedeId: p.sedeId, puntoId: p.id }}
              className="inline-flex min-h-tocco items-center text-accento underline md:min-h-6"
            >
              {p.nome}
            </Link>
          </li>
        ))}
      />
    </div>
  );
}

/** Gruppo di caselle (tipologie, sezioni del piano, registri, punti). */
function Caselle({
  legenda,
  aiuto,
  voci,
  scelti,
  onCambia,
  vuoto,
}: {
  legenda: string;
  aiuto?: string;
  voci: { valore: string; etichetta: string }[];
  scelti: readonly string[];
  onCambia: (v: string[]) => void;
  vuoto?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="font-medium md:text-sm">{legenda}</legend>
      {aiuto ? <p className="text-sm text-neutro-600">{aiuto}</p> : null}
      {voci.length === 0 && vuoto ? <p className="text-sm text-neutro-600">{vuoto}</p> : null}
      <div className="flex flex-wrap gap-x-4">
        {voci.map((v) => (
          <label key={v.valore} className="flex min-h-tocco items-center gap-2 md:min-h-controllo">
            <input
              type="checkbox"
              className="size-5"
              checked={scelti.includes(v.valore)}
              onChange={(e) => {
                onCambia(
                  e.target.checked ? [...scelti, v.valore] : scelti.filter((x) => x !== v.valore),
                );
              }}
            />
            <span>{v.etichetta}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CampoSezione({
  etichetta,
  valore,
  onCambia,
}: {
  etichetta: string;
  valore: string;
  onCambia: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      <AreaTesto
        id={id}
        rows={Math.min(14, Math.max(3, valore.split('\n').length + 1))}
        value={valore}
        maxLength={20_000}
        onChange={(e) => {
          onCambia(e.target.value);
        }}
      />
    </div>
  );
}

/**
 * Testo e collegamenti della procedura, nel pannello laterale (F-270): le sezioni a sinistra, a
 * destra ciò a cui la procedura si collega.
 */
function ModuloProcedura({
  tenantId,
  p,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  p: Procedura;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('procedure');
  const op = useProcedure(tenantId);
  const c = p.contenuto;
  const [titolo, setTitolo] = useState(c.titolo);
  const [tipologie, setTipologie] = useState<string[]>(c.tipologie);
  const [sezioni, setSezioni] = useState<SezioniProcedura>(c.sezioni);
  const [sezioniPiano, setSezioniPiano] = useState(c.sezioniPiano.map((s) => s.chiave));
  const [modelliRegistro, setModelli] = useState(c.modelliRegistro.map((m) => m.id));
  const [puntiControllo, setPunti] = useState(c.puntiControllo.map((x) => x.id));
  const modelli = useQuery({ ...queryModelli(tenantId), retry: false });
  const punti = useQuery({
    ...queryPunti(tenantId, p.sedeId ?? ''),
    enabled: p.sedeId !== null,
    retry: false,
  });
  // Opzioni: quelle disponibili più quelle già collegate (anche se non più elencabili).
  const opzioniPiano = [
    ...SEZIONI_PIANO_PARTENZA.map((s) => ({ valore: s.chiave, etichetta: s.titolo })),
    ...c.sezioniPiano
      .filter((s) => !SEZIONI_PIANO_PARTENZA.some((x) => x.chiave === s.chiave))
      .map((s) => ({ valore: s.chiave, etichetta: s.titolo })),
  ];
  const opzioniModelli = [
    ...(modelli.data?.modelli ?? [])
      .filter((m) => m.attivo)
      .map((m) => ({ valore: m.id, etichetta: m.nome })),
    ...c.modelliRegistro
      .filter((m) => !(modelli.data?.modelli ?? []).some((x) => x.id === m.id && x.attivo))
      .map((m) => ({ valore: m.id, etichetta: m.nome })),
  ];
  const opzioniPunti = [
    ...(punti.data?.punti ?? []).map((x) => ({ valore: x.id, etichetta: x.nome })),
    ...c.puntiControllo
      .filter((x) => !(punti.data?.punti ?? []).some((y) => y.id === x.id))
      .map((x) => ({ valore: x.id, etichetta: x.nome })),
  ];
  function invia() {
    if (titolo.trim() === '') return;
    op.salva.mutate(
      {
        id: p.id,
        dati: {
          titolo: titolo.trim(),
          tipologie: tipologie as TipologiaAttivita[],
          sezioni,
          sezioniPiano,
          modelliRegistro,
          puntiControllo,
        },
      },
      { onSuccess: onSalvata },
    );
  }
  return (
    <PannelloModulo
      titolo={t('modifica')}
      descrizione={c.titolo}
      larghezza="larga"
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={op.salva.isPending}
      avviso={op.salva.error ? <AvvisoErrore errore={op.salva.error} /> : null}
    >
      <div className="grid gap-x-6 gap-y-5 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Campo
            etichetta={t('titoloCampo')}
            value={titolo}
            maxLength={200}
            required
            errori={titolo.trim() === '' ? [t('titoloCampo')] : undefined}
            onChange={(e) => {
              setTitolo(e.target.value);
            }}
          />
          {SEZIONI_PROCEDURA.map((s) => (
            <CampoSezione
              key={s}
              etichetta={t(`sezioni.${s}`)}
              valore={sezioni[s]}
              onCambia={(v) => {
                setSezioni((x) => ({ ...x, [s]: v }));
              }}
            />
          ))}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Caselle
            legenda={t('tipologieCampo')}
            aiuto={t('tipologieAiuto')}
            voci={TIPOLOGIE_ATTIVITA.map((x) => ({ valore: x, etichetta: t(`tipologie.${x}`) }))}
            scelti={tipologie}
            onCambia={setTipologie}
          />
          <Caselle
            legenda={t('sezioniPiano')}
            voci={opzioniPiano}
            scelti={sezioniPiano}
            onCambia={setSezioniPiano}
          />
          <Caselle
            legenda={t('modelliRegistro')}
            voci={opzioniModelli}
            scelti={modelliRegistro}
            onCambia={setModelli}
            vuoto={t('nessunModello')}
          />
          {p.sedeId === null && opzioniPunti.length === 0 ? (
            <p className="text-sm text-neutro-600">{t('puntiAziendale')}</p>
          ) : (
            <Caselle
              legenda={t('puntiControllo')}
              voci={opzioniPunti}
              scelti={puntiControllo}
              onCambia={setPunti}
              vuoto={t('nessunPunto')}
            />
          )}
        </div>
      </div>
    </PannelloModulo>
  );
}

function Approvazione({ tenantId, p }: { tenantId: string; p: Procedura }) {
  const { t } = useTranslation('procedure');
  const op = useProcedure(tenantId);
  const [firmare, setFirmare] = useState(false);
  if (p.stato === 'approvata') return <p className="text-sm text-neutro-600">{t('giaInVigore')}</p>;
  if (!p.puoApprovare) return <p className="text-sm text-neutro-600">{t('approvaSoloA')}</p>;
  return (
    <div className="flex flex-col gap-2" {...(firmare ? { 'data-modulo-lungo': '' } : {})}>
      {firmare ? (
        <Firma
          tenantId={tenantId}
          sedeId={p.sedeId}
          entitaTipo="procedura"
          entitaId={p.id}
          azione="approva"
          riepilogo={t('riepilogoFirma', {
            titolo: p.contenuto.titolo,
            numero: (p.versioni[0]?.numero ?? 0) + 1,
          })}
          occupato={op.approva.isPending}
          onFirmata={(f) => {
            op.approva.mutate(
              { id: p.id, firmaId: f.id },
              {
                onSuccess: () => {
                  setFirmare(false);
                },
              },
            );
          }}
        />
      ) : (
        <Pulsante
          className="w-full"
          onClick={() => {
            setFirmare(true);
          }}
        >
          {t('approva')}
        </Pulsante>
      )}
      {op.approva.error ? <AvvisoErrore errore={op.approva.error} /> : null}
    </div>
  );
}

/** Le versioni approvate, ognuna con il testo che era in vigore. */
function Versioni({ tenantId, p }: { tenantId: string; p: Procedura }) {
  const { t } = useTranslation('procedure');
  return (
    <SchedaElenco
      titolo={t('versioni')}
      Icona={History}
      conteggio={p.versioni.length}
      inAttesa={false}
    >
      {p.versioni.length === 0 ? (
        <VuotoDettaglio>{t('nessunaVersioneApprovata')}</VuotoDettaglio>
      ) : (
        <ol className="flex flex-col divide-y divide-primario/10">
          {p.versioni.map((v) => (
            <li key={v.id} className="flex flex-col px-4 py-2">
              <span className="pt-1 font-medium">
                {t('versione', {
                  numero: v.numero,
                  nome: v.approvataDa,
                  data: dataDi(v.approvataIl),
                })}
              </span>
              <details>
                <summary className="min-h-tocco cursor-pointer py-3 text-accento md:min-h-0 md:py-1.5 md:text-sm">
                  {t('mostraTesto')}
                </summary>
                <div className="mt-1 mb-2 flex flex-col rounded-md border border-bordo">
                  <h3 className="border-b border-bordo px-4 py-2.5 text-titolo-scheda">
                    {v.contenuto.titolo}
                  </h3>
                  <TestoProcedura c={v.contenuto} />
                  <div className="border-t border-bordo">
                    <Collegamenti tenantId={tenantId} c={v.contenuto} />
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </SchedaElenco>
  );
}

/**
 * F-231: una procedura. F-270: il testo e le versioni a sinistra; a destra stato, approvazione con
 * la firma e collegamenti. «Modifica» apre il pannello laterale.
 */
export function PaginaProcedura() {
  const { t } = useTranslation('procedure');
  const { tenantId, proceduraId } = rotta.useParams();
  const { sedi } = useSedeCorrente(tenantId);
  const q = useQuery(queryProcedura(tenantId, proceduraId));
  const op = useProcedure(tenantId);
  const [modifica, setModifica] = useState(false);
  const [salvata, setSalvata] = useState(false);
  const p = q.data;
  const nomeSede = p
    ? p.sedeId === null
      ? t('aziendale')
      : (sedi.find((s) => s.id === p.sedeId)?.nome ?? '')
    : '';
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={p ? p.contenuto.titolo : t('titolo')}
        sottotitolo={p ? t('sede', { nome: nomeSede }) : undefined}
        indietro={
          <Indietro
            nome={t('indietro')}
            collegamento={<Link to="/t/$tenantId/procedure" params={{ tenantId }} />}
          />
        }
      />
      {salvata ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
      {q.error ? <AvvisoErrore errore={q.error} /> : null}
      {q.isPending ? <AttesaDettaglio /> : null}
      {p ? (
        <>
          {p.archiviata ? <Avviso tono="info">{t('archiviataNota')}</Avviso> : null}
          {p.modello ? (
            <Avviso tono={haSegnaposto(p.contenuto.sezioni) ? 'attenzione' : 'info'}>
              {t('daModello', {
                titolo: p.modello.titolo,
                data: p.modello.versioneCatalogo.split('-').reverse().join('/'),
              })}{' '}
              {haSegnaposto(p.contenuto.sezioni) ? t('avvisoEsempio') : null}
            </Avviso>
          ) : null}
          {p.stato === 'bozza' && p.inVigore ? (
            <Avviso tono="attenzione">
              {t('avvisoBozzaInVigore', { numero: p.inVigore.numero })}
            </Avviso>
          ) : null}
          <DueColonne
            lato={
              <>
                <Riepilogo
                  stato={
                    p.archiviata ? (
                      <Badge tono="neutro">{t('archiviata')}</Badge>
                    ) : (
                      <BadgeStatoProcedura stato={p.stato} inVigore={p.inVigore !== null} />
                    )
                  }
                  azioni={
                    <>
                      {!p.archiviata && (p.puoScrivere || p.puoApprovare) ? (
                        <Approvazione tenantId={tenantId} p={p} />
                      ) : null}
                      {p.puoScrivere && !p.archiviata ? (
                        <Pulsante
                          variante="secondario"
                          className="w-full"
                          onClick={() => {
                            setSalvata(false);
                            setModifica(true);
                          }}
                        >
                          <Pencil aria-hidden="true" className="size-4" />
                          {t('modifica')}
                        </Pulsante>
                      ) : null}
                      {p.puoScrivere ? (
                        <Pulsante
                          variante="fantasma"
                          className="w-full"
                          disabled={op.archivia.isPending}
                          onClick={() => {
                            op.archivia.mutate({ id: p.id, archiviata: !p.archiviata });
                          }}
                        >
                          {p.archiviata ? t('ripristina') : t('archivia')}
                        </Pulsante>
                      ) : null}
                      {op.archivia.error ? <AvvisoErrore errore={op.archivia.error} /> : null}
                    </>
                  }
                >
                  <Dato etichetta={t('versioneInVigore')} largo>
                    {p.inVigore
                      ? t('numeroData', {
                          numero: p.inVigore.numero,
                          data: dataDi(p.inVigore.approvataIl),
                        })
                      : t('nessunaVersione')}
                  </Dato>
                  <Dato etichetta={t('creataDa')} largo>
                    {p.creataDa}
                  </Dato>
                </Riepilogo>
                <SchedaElenco titolo={t('collegamenti')} Icona={Link2} inAttesa={false}>
                  <Collegamenti tenantId={tenantId} c={p.contenuto} />
                </SchedaElenco>
              </>
            }
          >
            <SchedaElenco titolo={t('testo')} Icona={FileText} inAttesa={false}>
              <TestoProcedura c={p.contenuto} />
            </SchedaElenco>
            <Versioni tenantId={tenantId} p={p} />
          </DueColonne>
          {modifica && p.puoScrivere && !p.archiviata ? (
            // Senza `key` legata ai dati: un rimontaggio al rientro dei dati aggiornati farebbe
            // perdere a TanStack Query la chiusura del modulo dopo il salvataggio.
            <ModuloProcedura
              tenantId={tenantId}
              p={p}
              onChiudi={() => {
                setModifica(false);
              }}
              onSalvata={() => {
                setModifica(false);
                setSalvata(true);
              }}
            />
          ) : null}
        </>
      ) : null}
    </ContenitorePagina>
  );
}
