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
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProcedura, useProcedure } from '../../api/procedure.js';
import { queryModelli, queryPunti } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Firma } from '../../componenti/Firma.js';
import { Markdown } from '../../componenti/Markdown.js';
import { BadgeStatoProcedura, dataDi } from './comune.js';

const rotta = getRouteApi('/t/$tenantId/procedure/$proceduraId');

/** Testo delle sezioni in sola lettura. */
function TestoProcedura({ c }: { c: ContenutoProcedura }) {
  const { t } = useTranslation('procedure');
  return (
    <div className="flex flex-col gap-4">
      {SEZIONI_PROCEDURA.map((s) => (
        <section key={s} className="flex flex-col gap-1">
          <h3 className="font-semibold">{t(`sezioni.${s}`)}</h3>
          {c.sezioni[s].trim() === '' ? (
            <p className="text-neutro-600">{t('sezioneVuota')}</p>
          ) : (
            <div className="flex flex-col gap-2 [&_ul]:list-disc [&_ul]:pl-6">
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
    <div className="flex flex-col gap-1">
      <span className="font-medium">{titolo}</span>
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
    <div className="flex flex-col gap-3">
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
              className="text-accento underline"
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

function ModuloProcedura({
  tenantId,
  p,
  onFine,
}: {
  tenantId: string;
  p: Procedura;
  onFine: () => void;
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
  function invia(e: FormEvent) {
    e.preventDefault();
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
      { onSuccess: onFine },
    );
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4" aria-label={t('modifica')}>
      <Scheda>
        <div className="flex flex-col gap-4">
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
      </Scheda>
      <Scheda>
        <IntestazioneScheda titolo={t('collegamenti')} />
        <div className="flex flex-col gap-4">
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
      </Scheda>
      {op.salva.error ? <AvvisoErrore errore={op.salva.error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Pulsante type="submit" disabled={op.salva.isPending}>
          {t('salva')}
        </Pulsante>
        <Pulsante variante="secondario" onClick={onFine}>
          {t('annulla')}
        </Pulsante>
      </div>
    </form>
  );
}

function Approvazione({ tenantId, p }: { tenantId: string; p: Procedura }) {
  const { t } = useTranslation('procedure');
  const op = useProcedure(tenantId);
  const [firmare, setFirmare] = useState(false);
  if (p.stato === 'approvata') return <p className="text-sm text-neutro-600">{t('giaInVigore')}</p>;
  if (!p.puoApprovare) return <p className="text-sm text-neutro-600">{t('approvaSoloA')}</p>;
  return (
    <div className="flex flex-col gap-2">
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
          className="self-start"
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

function Versioni({ tenantId, p }: { tenantId: string; p: Procedura }) {
  const { t } = useTranslation('procedure');
  return (
    <Scheda>
      <IntestazioneScheda titolo={t('versioni')} />
      {p.versioni.length === 0 ? (
        <p className="text-neutro-600">{t('nessunaVersioneApprovata')}</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {p.versioni.map((v) => (
            <li key={v.id} className="flex flex-col gap-1">
              <span>
                {t('versione', {
                  numero: v.numero,
                  nome: v.approvataDa,
                  data: dataDi(v.approvataIl),
                })}
              </span>
              <details>
                <summary className="min-h-tocco cursor-pointer py-3 text-accento md:min-h-0 md:py-1">
                  {t('mostraTesto')}
                </summary>
                <div className="flex flex-col gap-4 pt-2">
                  <h3 className="text-titolo-sezione">{v.contenuto.titolo}</h3>
                  <TestoProcedura c={v.contenuto} />
                  <Collegamenti tenantId={tenantId} c={v.contenuto} />
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </Scheda>
  );
}

export function PaginaProcedura() {
  const { t } = useTranslation('procedure');
  const { tenantId, proceduraId } = rotta.useParams();
  const { sedi } = useSedeCorrente(tenantId);
  const q = useQuery(queryProcedura(tenantId, proceduraId));
  const op = useProcedure(tenantId);
  const [modifica, setModifica] = useState(false);
  const p = q.data;
  const nomeSede = p
    ? p.sedeId === null
      ? t('aziendale')
      : (sedi.find((s) => s.id === p.sedeId)?.nome ?? '')
    : '';
  return (
    <ContenitorePagina>
      <IntestazionePagina
        titolo={p ? p.contenuto.titolo : t('titolo')}
        sottotitolo={p ? t('sede', { nome: nomeSede }) : undefined}
        accessori={
          p ? (
            p.archiviata ? (
              <Badge tono="neutro">{t('archiviata')}</Badge>
            ) : (
              <BadgeStatoProcedura stato={p.stato} inVigore={p.inVigore !== null} />
            )
          ) : undefined
        }
        indietro={
          <Link
            to="/t/$tenantId/procedure"
            params={{ tenantId }}
            aria-label={t('indietro')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {q.error ? <AvvisoErrore errore={q.error} /> : null}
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
          {modifica && p.puoScrivere && !p.archiviata ? (
            // Senza `key` legata ai dati: un rimontaggio al rientro dei dati aggiornati farebbe
            // perdere a TanStack Query la chiusura del modulo dopo il salvataggio.
            <ModuloProcedura
              tenantId={tenantId}
              p={p}
              onFine={() => {
                setModifica(false);
              }}
            />
          ) : (
            <>
              <Scheda>
                <div className="flex flex-col gap-4">
                  <TestoProcedura c={p.contenuto} />
                  {p.puoScrivere && !p.archiviata ? (
                    <Pulsante
                      variante="secondario"
                      className="self-start"
                      onClick={() => {
                        setModifica(true);
                      }}
                    >
                      {t('modifica')}
                    </Pulsante>
                  ) : null}
                </div>
              </Scheda>
              <Scheda>
                <IntestazioneScheda titolo={t('collegamenti')} />
                <Collegamenti tenantId={tenantId} c={p.contenuto} />
              </Scheda>
              {!p.archiviata && (p.puoScrivere || p.puoApprovare) ? (
                <Approvazione tenantId={tenantId} p={p} />
              ) : null}
            </>
          )}
          <Versioni tenantId={tenantId} p={p} />
          {p.puoScrivere ? (
            <div className="flex flex-col gap-2">
              <Pulsante
                variante="secondario"
                className="self-start"
                disabled={op.archivia.isPending}
                onClick={() => {
                  op.archivia.mutate({ id: p.id, archiviata: !p.archiviata });
                }}
              >
                {p.archiviata ? t('ripristina') : t('archivia')}
              </Pulsante>
              {op.archivia.error ? <AvvisoErrore errore={op.archivia.error} /> : null}
            </div>
          ) : null}
          <p className="text-sm text-neutro-600">{t('creataDa', { nome: p.creataDa })}</p>
        </>
      ) : null}
    </ContenitorePagina>
  );
}
