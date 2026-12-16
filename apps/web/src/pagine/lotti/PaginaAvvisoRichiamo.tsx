/**
 * F-249: avviso al consumatore di un richiamo e avviso di revoca, sul «Modello standard per i
 * richiami» del Ministero della Salute (docs/ricerche/F-244-richiami.md). Campi nell'ordine visivo
 * del modulo, proposti dal registro; almeno una foto; avviso (non blocco) sul motivo generico;
 * promemoria e canali di diffusione da spuntare. Stampa dal browser (anche in PDF), registrata
 * nell'audit dall'api. Il programma non pubblica e non invia nulla. F-270: modulo a sinistra; a
 * destra, ferma mentre si scorre, l'anteprima del foglio con salvataggio e stampa.
 */
import {
  CAMPI_AVVISO_FACOLTATIVI,
  CAMPI_AVVISO_LUNGHI,
  CAMPI_AVVISO_RICHIAMO,
  CANALI_DIFFUSIONE_RICHIAMO,
  dataAvvisoLeggibile,
  mancanzeAvvisoRichiamo,
  motivoRichiamoGenerico,
  PASSI_PROMEMORIA_RICHIAMO,
  TIPI_AVVISO_RICHIAMO,
  type AvvisiRichiamo,
  type CampiAvvisoRichiamo,
  type CampoAvvisoRichiamo,
  type CanaleDiffusioneRichiamo,
  type PassoPromemoriaRichiamo,
  type TipoAvvisoRichiamo,
} from '@haccp/shared';
import {
  AreaTesto,
  Avviso,
  classi,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type ChangeEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryAvvisiRichiamo, useAvvisoRichiamo } from '../../api/avvisi-richiamo.js';
import { caricaFile, queryUrlFile } from '../../api/file.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/richiami/$richiamoId/avviso/$tipo');
const classeLink = 'flex min-h-tocco items-center self-start font-medium text-accento underline';
const classeScheda = 'flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda print:hidden';
/** Due colonne da 1024 px: il foglio ha bisogno di più spazio del riepilogo di un dettaglio. */
const classeDueColonne =
  'grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_27rem]';
/** Classe aggiunta al body durante la stampa: resta visibile solo il documento. */
const CLASSE_BODY_STAMPA = 'print:invisible';
const quando = (iso: string) => new Date(iso).toLocaleString('it-IT', { timeZone: 'Europe/Rome' });

const eTipo = (v: string): v is TipoAvvisoRichiamo =>
  (TIPI_AVVISO_RICHIAMO as readonly string[]).includes(v);

interface Stato {
  campi: CampiAvvisoRichiamo;
  foto1FileId: string | null;
  foto2FileId: string | null;
  canali: CanaleDiffusioneRichiamo[];
  promemoria: PassoPromemoriaRichiamo[];
}

/** Stato iniziale: l'avviso salvato, altrimenti i campi proposti dal registro. */
function iniziale(dati: AvvisiRichiamo, tipo: TipoAvvisoRichiamo): Stato {
  const salvato = dati.avvisi.find((a) => a.tipo === tipo);
  if (salvato) return salvato;
  const richiamo = dati.avvisi.find((a) => a.tipo === 'richiamo');
  if (tipo === 'revoca' && richiamo) {
    // La revoca riprende i dati del prodotto dall'avviso di richiamo; il motivo è nuovo.
    return {
      campi: { ...richiamo.campi, data: dati.proposta.data, motivo: '' },
      foto1FileId: richiamo.foto1FileId,
      foto2FileId: richiamo.foto2FileId,
      canali: [],
      promemoria: [],
    };
  }
  return {
    campi: tipo === 'revoca' ? { ...dati.proposta, motivo: '' } : dati.proposta,
    foto1FileId: null,
    foto2FileId: null,
    canali: [],
    promemoria: [],
  };
}

export function PaginaAvvisoRichiamo() {
  const { t } = useTranslation('avvisiRichiamo');
  const { tenantId, richiamoId, tipo } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const dati = useQuery({
    ...queryAvvisiRichiamo(tenantId, sede?.id ?? '', richiamoId),
    enabled: Boolean(sede),
  });
  const approva = contesto.data?.permessi.richiami.approvazione ?? false;
  const titolo = eTipo(tipo) ? t(`titolo.${tipo}`) : t('tipoNonValido');
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={titolo}
        sottotitolo={sede?.nome}
        indietro={
          <Indietro
            nome={t('indietro')}
            collegamento={
              <Link to="/t/$tenantId/richiami/$richiamoId" params={{ tenantId, richiamoId }} />
            }
          />
        }
      />
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {!eTipo(tipo) ? <Avviso tono="critico">{t('tipoNonValido')}</Avviso> : null}
      {dati.data && !dati.data.consentito ? <Avviso tono="info">{t('nonPrevisto')}</Avviso> : null}
      {eTipo(tipo) && dati.data?.consentito && sede ? (
        <ModuloAvviso
          key={tipo}
          tenantId={tenantId}
          sedeId={sede.id}
          richiamoId={richiamoId}
          tipo={tipo}
          dati={dati.data}
          approva={approva}
        />
      ) : null}
    </ContenitorePagina>
  );
}

function ModuloAvviso({
  tenantId,
  sedeId,
  richiamoId,
  tipo,
  dati,
  approva,
}: {
  tenantId: string;
  sedeId: string;
  richiamoId: string;
  tipo: TipoAvvisoRichiamo;
  dati: AvvisiRichiamo;
  approva: boolean;
}) {
  const { t } = useTranslation('avvisiRichiamo');
  const idModulo = useId();
  const [stato, setStato] = useState<Stato>(() => iniziale(dati, tipo));
  const [salvatoOra, setSalvatoOra] = useState(false);
  const { salva, stampa } = useAvvisoRichiamo(tenantId, sedeId, richiamoId, tipo);
  const salvato = dati.avvisi.find((a) => a.tipo === tipo);
  const mancano = mancanzeAvvisoRichiamo(stato);
  const generico = motivoRichiamoGenerico(stato.campi.motivo);

  function cambia(c: Partial<Stato>) {
    setSalvatoOra(false);
    setStato((s) => ({ ...s, ...c }));
  }
  const cambiaCampo = (campo: CampoAvvisoRichiamo, valore: string) => {
    cambia({ campi: { ...stato.campi, [campo]: valore } });
  };
  function alterna<T extends string>(elenco: T[], voce: T, attiva: boolean): T[] {
    return attiva ? [...elenco.filter((x) => x !== voce), voce] : elenco.filter((x) => x !== voce);
  }

  function invia(e: FormEvent) {
    e.preventDefault();
    salva.mutate(stato, {
      onSuccess: () => {
        setSalvatoOra(true);
      },
    });
  }
  async function stampaDocumento() {
    await salva.mutateAsync(stato);
    await stampa.mutateAsync();
    document.body.classList.add(CLASSE_BODY_STAMPA);
    try {
      window.print();
    } finally {
      document.body.classList.remove(CLASSE_BODY_STAMPA);
    }
  }

  return (
    <>
      <p className="text-neutro-600 print:hidden">{t('spiegazione')}</p>
      {!approva ? <Avviso tono="info">{t('soloLettura')}</Avviso> : null}
      {tipo === 'revoca' ? (
        <p className="text-sm text-neutro-600 print:hidden">{t('revocaSpiegazione')}</p>
      ) : null}
      <div className={classeDueColonne}>
        <div className="flex min-w-0 flex-col gap-4 print:hidden">
          {tipo === 'revoca' ? null : (
            <section className={classeScheda} aria-label={t('promemoria.titolo')}>
              <h2 className="text-titolo-sezione">{t('promemoria.titolo')}</h2>
              <p className="text-sm text-neutro-600">{t('promemoria.spiegazione')}</p>
              {PASSI_PROMEMORIA_RICHIAMO.map((p) => (
                <Spunta
                  key={p}
                  etichetta={t(`promemoria.${p}`)}
                  attiva={stato.promemoria.includes(p)}
                  disabilitata={!approva}
                  onCambia={(v) => {
                    cambia({ promemoria: alterna(stato.promemoria, p, v) });
                  }}
                />
              ))}
            </section>
          )}
          <form
            id={idModulo}
            noValidate
            onSubmit={invia}
            className="flex flex-col gap-4 print:hidden"
          >
            <section className={classeScheda} aria-label={t(`titolo.${tipo}`)}>
              {!salvato ? <p className="text-sm text-neutro-600">{t('proposta')}</p> : null}
              {/* Nell'ordine del modello ministeriale; su schermi larghi due per riga. */}
              <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                {CAMPI_AVVISO_RICHIAMO.map((c) => (
                  <div
                    key={c}
                    className={classi(
                      'min-w-0',
                      CAMPI_AVVISO_LUNGHI.includes(c) && 'sm:col-span-2',
                    )}
                  >
                    <CampoAvviso
                      campo={c}
                      tipo={tipo}
                      valore={stato.campi[c]}
                      disabilitato={!approva}
                      onCambia={(v) => {
                        cambiaCampo(c, v);
                      }}
                    />
                  </div>
                ))}
              </div>
              {tipo === 'richiamo' && generico ? (
                <Avviso tono="attenzione">{t('motivoGenerico')}</Avviso>
              ) : null}
              <Foto
                tenantId={tenantId}
                sedeId={sedeId}
                uno={stato.foto1FileId}
                due={stato.foto2FileId}
                disabilitato={!approva}
                onCambia={(f) => {
                  cambia(f);
                }}
              />
            </section>
            {tipo === 'richiamo' ? (
              <section className={classeScheda} aria-label={t('canali.titolo')}>
                <h2 className="text-titolo-sezione">{t('canali.titolo')}</h2>
                <p className="text-sm text-neutro-600">{t('canali.spiegazione')}</p>
                {CANALI_DIFFUSIONE_RICHIAMO.map((c) => (
                  <Spunta
                    key={c}
                    etichetta={t(`canali.${c}`)}
                    attiva={stato.canali.includes(c)}
                    disabilitata={!approva}
                    onCambia={(v) => {
                      cambia({ canali: alterna(stato.canali, c, v) });
                    }}
                  />
                ))}
              </section>
            ) : null}
          </form>
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-22 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto lg:pb-3 print:static print:max-h-none print:overflow-visible [&>*]:shrink-0">
          <section aria-label={t('azioni')} className={classeScheda}>
            {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
            {stampa.error ? <AvvisoErrore errore={stampa.error} /> : null}
            {salvatoOra ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
            {mancano.length > 0 ? (
              <Avviso tono="info">
                {t('mancano', {
                  campi: mancano.map((m) => t(`campi.${m}`)).join(', '),
                })}
              </Avviso>
            ) : null}
            {salvato?.ultimaStampaIl ? (
              <p className="text-sm text-neutro-600">
                {t('stampe', { count: salvato.stampe, data: quando(salvato.ultimaStampaIl) })}
              </p>
            ) : null}
            {salvato ? (
              <p className="text-sm text-neutro-600">
                {t('aggiornato', {
                  data: quando(salvato.aggiornatoIl),
                  nome: salvato.aggiornatoDa,
                })}
              </p>
            ) : null}
            {approva ? (
              <div className="flex flex-wrap gap-2">
                <Pulsante type="submit" form={idModulo} disabled={salva.isPending}>
                  {t('salva')}
                </Pulsante>
                <Pulsante
                  type="button"
                  variante="secondario"
                  disabled={mancano.length > 0 || salva.isPending || stampa.isPending}
                  onClick={() => {
                    void stampaDocumento().catch(() => undefined);
                  }}
                >
                  {t('stampa')}
                </Pulsante>
              </div>
            ) : null}
          </section>
          {/* Ripete ciò che si scrive nel modulo: per i lettori di schermo c'è già il modulo. */}
          <div aria-hidden="true" className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-neutro-600 print:hidden">{t('anteprima')}</p>
            <Documento tenantId={tenantId} tipo={tipo} stato={stato} />
          </div>
        </div>
      </div>
    </>
  );
}

function Spunta({
  etichetta,
  attiva,
  disabilitata,
  onCambia,
}: {
  etichetta: string;
  attiva: boolean;
  disabilitata: boolean;
  onCambia: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-tocco items-start gap-3 py-1 md:min-h-9">
      <input
        type="checkbox"
        className="mt-0.5 size-5 shrink-0"
        checked={attiva}
        disabled={disabilitata}
        onChange={(e) => {
          onCambia(e.target.checked);
        }}
      />
      <span>{etichetta}</span>
    </label>
  );
}

function CampoAvviso({
  campo,
  tipo,
  valore,
  disabilitato,
  onCambia,
}: {
  campo: CampoAvvisoRichiamo;
  tipo: TipoAvvisoRichiamo;
  valore: string;
  disabilitato: boolean;
  onCambia: (v: string) => void;
}) {
  const { t } = useTranslation('avvisiRichiamo');
  const id = useId();
  const facoltativo = CAMPI_AVVISO_FACOLTATIVI.includes(campo);
  const etichetta = facoltativo
    ? `${t(`campi.${campo}`)} (${t('facoltativo')})`
    : t(`campi.${campo}`);
  const aiuto =
    campo === 'motivo'
      ? t(tipo === 'revoca' ? 'aiuto.motivoRevoca' : 'aiuto.motivo')
      : campo === 'avvertenze' || campo === 'marchioIdentificazione'
        ? t(`aiuto.${campo}`)
        : undefined;
  if (CAMPI_AVVISO_LUNGHI.includes(campo)) {
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="font-medium md:text-sm">
          {etichetta}
        </label>
        <AreaTesto
          id={id}
          rows={4}
          maxLength={2000}
          value={valore}
          disabled={disabilitato}
          aria-describedby={aiuto ? `${id}-aiuto` : undefined}
          onChange={(e) => {
            onCambia(e.target.value);
          }}
        />
        {aiuto ? (
          <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
            {aiuto}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <Campo
      etichetta={etichetta}
      {...(aiuto ? { aiuto } : {})}
      type={campo === 'data' ? 'date' : 'text'}
      maxLength={300}
      value={valore}
      disabled={disabilitato}
      onChange={(e) => {
        onCambia(e.target.value);
      }}
    />
  );
}

function Foto({
  tenantId,
  sedeId,
  uno,
  due,
  disabilitato,
  onCambia,
}: {
  tenantId: string;
  sedeId: string;
  uno: string | null;
  due: string | null;
  disabilitato: boolean;
  onCambia: (f: { foto1FileId?: string | null; foto2FileId?: string | null }) => void;
}) {
  const { t } = useTranslation('avvisiRichiamo');
  const [caricando, setCaricando] = useState<1 | 2 | null>(null);
  const [errore, setErrore] = useState<unknown>(null);
  async function carica(posto: 1 | 2, ev: ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    setCaricando(posto);
    setErrore(null);
    try {
      const f = await caricaFile(tenantId, file, { funzionalita: 'richiami', sedeId });
      onCambia(posto === 1 ? { foto1FileId: f.id } : { foto2FileId: f.id });
    } catch (err) {
      setErrore(err);
    } finally {
      setCaricando(null);
    }
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-medium md:text-sm">{t('campi.foto')}</legend>
      <p className="text-sm text-neutro-600">{t('aiuto.foto')}</p>
      {errore ? <AvvisoErrore errore={errore} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {([1, 2] as const).map((posto) => {
          const id = posto === 1 ? uno : due;
          return (
            <div key={posto} className="flex flex-col gap-2">
              <span className="text-sm">{t(posto === 1 ? 'fotoUno' : 'fotoDue')}</span>
              {id ? <Immagine tenantId={tenantId} fileId={id} alt={t('campi.foto')} /> : null}
              {!disabilitato ? (
                <div className="flex flex-wrap gap-x-4">
                  <label className={classi(classeLink, 'cursor-pointer')}>
                    {caricando === posto
                      ? t('caricamentoFoto')
                      : t(id ? 'sostituisciFoto' : 'aggiungiFoto')}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      className="sr-only"
                      disabled={caricando !== null}
                      onChange={(x) => {
                        void carica(posto, x);
                      }}
                    />
                  </label>
                  {id ? (
                    <button
                      type="button"
                      className={classeLink}
                      onClick={() => {
                        onCambia(posto === 1 ? { foto1FileId: null } : { foto2FileId: null });
                      }}
                    >
                      {t('togliFoto')}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function Immagine({ tenantId, fileId, alt }: { tenantId: string; fileId: string; alt: string }) {
  const url = useQuery(queryUrlFile(tenantId, fileId));
  return url.data ? (
    <img src={url.data.url} alt={alt} className="max-h-48 w-full rounded object-contain" />
  ) : null;
}

/**
 * Il documento, con i campi nell'ordine visivo del modello ministeriale. A schermo è l'anteprima,
 * rimpicciolita e su fondo «carta» anche nel tema scuro; in stampa occupa il foglio.
 */
function Documento({
  tenantId,
  tipo,
  stato,
}: {
  tenantId: string;
  tipo: TipoAvvisoRichiamo;
  stato: Stato;
}) {
  const { t } = useTranslation('avvisiRichiamo');
  const c = stato.campi;
  const riga = (campo: CampoAvvisoRichiamo, valore: string) => (
    <div className="flex flex-col border-b border-neutro-300 py-1">
      <span className="text-[0.6875rem] text-neutro-600 uppercase print:text-xs">
        {t(`campi.${campo}`)}
      </span>
      {/* Una riga vuota resta alta come una scritta: il foglio non cambia forma. */}
      <span className="min-h-5 [overflow-wrap:anywhere] whitespace-pre-wrap print:min-h-6">
        {valore}
      </span>
    </div>
  );
  return (
    <article className="flex flex-col gap-1.5 rounded-md border border-neutro-300 bg-superficie p-5 text-sm text-neutro-900 tema-chiaro print:visible print:absolute print:inset-x-0 print:top-0 print:gap-2 print:border-0 print:p-0 print:text-base">
      <h1 className="text-center text-lg font-bold print:text-2xl">
        {t(`intestazioneStampa.${tipo}`)}
      </h1>
      <div className="grid grid-cols-2 gap-x-4">
        {riga('data', dataAvvisoLeggibile(c.data))}
        {riga('marchio', c.marchio)}
      </div>
      {(
        [
          'denominazione',
          'operatore',
          'lotto',
          'marchioIdentificazione',
          'produttore',
          'sedeStabilimento',
          'scadenza',
          'pesoVolume',
        ] as const
      ).map((k) => (
        <div key={k}>{riga(k, c[k])}</div>
      ))}
      <div className="min-h-24 border border-neutro-300 p-2">{riga('motivo', c.motivo)}</div>
      <div className="min-h-24 border border-neutro-300 p-2">
        {riga('avvertenze', c.avvertenze)}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {stato.foto1FileId ? (
          <Immagine tenantId={tenantId} fileId={stato.foto1FileId} alt={t('fotoUno')} />
        ) : (
          <span />
        )}
        {stato.foto2FileId ? (
          <Immagine tenantId={tenantId} fileId={stato.foto2FileId} alt={t('fotoDue')} />
        ) : null}
      </div>
      <p className="text-xs text-neutro-600">{t('piePagina')}</p>
    </article>
  );
}
