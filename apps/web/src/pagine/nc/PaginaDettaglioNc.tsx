import {
  ORIGINI_NC,
  STATI_NC,
  type EventoNc,
  type ModificaNc,
  type NonConformita,
  type StatoNc,
} from '@haccp/shared';
import {
  ContenitorePagina,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft, Paperclip } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryGravita,
  queryNc,
  useAllegatoNc,
  useCommentoNc,
  queryVerificaFirma,
  useModificaNc,
  useTransizioneNc,
  useVerificaNc,
} from '../../api/nc.js';
import { Firma } from '../../componenti/Firma.js';
import { Miniatura } from '../compila/CampoFoto.js';
import { queryContesto, querySessione } from '../../api/query.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteFile } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { AreaTesto, SceltaGravita } from './campi.js';
import { dataOraNc, StatoNcIndicatore } from './comune.js';
import { IndicatoreGravita } from './PaginaGravita.js';

const rotta = getRouteApi('/t/$tenantId/nc/$ncId');
type CampoTesto = 'titolo' | 'descrizione' | 'azioneImmediata' | 'causa' | 'azioneCorrettiva';
const CAMPI_NC = [
  'titolo',
  'descrizione',
  'azioneImmediata',
  'gravitaId',
  'causa',
  'azioneCorrettiva',
  'scadenzaAzione',
  'esitoVerifica',
] as const;
/** Valore letto dallo storico (JSON libero) se è uno di quelli attesi. */
const tra = <T extends string>(ammessi: readonly T[], v: unknown): T | undefined =>
  ammessi.find((x) => x === v);

/** Etichetta del pulsante per passare allo stato `a`. */
function useEtichettaAzione() {
  const { t } = useTranslation('nc');
  return (da: StatoNc, a: StatoNc): string => {
    switch (a) {
      case 'in_trattamento':
        return da === 'in_verifica' ? t('azioni.riprendi') : t('azioni.tratta');
      case 'in_verifica':
        return t('azioni.in_verifica');
      case 'chiusa':
        return t('azioni.chiusa');
      default:
        return t('azioni.annullata');
    }
  };
}

function Transizioni({ tenantId, nc }: { tenantId: string; nc: NonConformita }) {
  const { t } = useTranslation('nc');
  const passa = useTransizioneNc(tenantId, nc.id);
  const etichetta = useEtichettaAzione();
  const [nota, setNota] = useState('');
  const [firmando, setFirmando] = useState(false);
  if (nc.permessi.transizioni.length === 0) return null;
  // F-053: la chiusura si offre solo dopo una verifica efficace.
  const transizioni = nc.permessi.transizioni.filter(
    (a) => a !== 'chiusa' || nc.esitoVerifica === 'efficace',
  );
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
      aria-label={t('cambiaStato')}
    >
      <h2 className="text-titolo-sezione">{t('cambiaStato')}</h2>
      <AreaTesto etichetta={t('nota')} valore={nota} onValore={setNota} />
      <div className="flex flex-wrap gap-2">
        {transizioni.map((a) => (
          <Pulsante
            key={a}
            variante={a === 'annullata' ? 'secondario' : 'primario'}
            disabled={passa.isPending}
            onClick={() => {
              if (a === 'chiusa') {
                setFirmando(true);
                return;
              }
              passa.mutate(
                { a, nota: nota.trim() || null },
                {
                  onSuccess: () => {
                    setNota('');
                  },
                },
              );
            }}
          >
            {etichetta(nc.stato, a)}
          </Pulsante>
        ))}
      </div>
      {firmando ? (
        <Firma
          tenantId={tenantId}
          sedeId={nc.sedeId}
          entitaTipo="non_conformita"
          entitaId={nc.id}
          azione="chiude"
          riepilogo={t('riepilogoChiusura', {
            codice: nc.codice,
            titolo: nc.titolo,
            azione: nc.azioneCorrettiva ?? '—',
          })}
          onFirmata={(f) => {
            passa.mutate(
              { a: 'chiusa', nota: nota.trim() || null, firmaId: f.id },
              {
                onSuccess: () => {
                  setFirmando(false);
                },
              },
            );
          }}
        />
      ) : null}
      {passa.error ? <AvvisoErrore errore={passa.error} /> : null}
    </section>
  );
}

/** F-053: verifica di efficacia dell'azione correttiva (in verifica, gestione o flag `A`). */
function Verifica({ tenantId, nc }: { tenantId: string; nc: NonConformita }) {
  const { t } = useTranslation('nc');
  const verifica = useVerificaNc(tenantId, nc.id);
  const [esito, setEsito] = useState<'efficace' | 'non_efficace' | ''>('');
  const [nota, setNota] = useState('');
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
      aria-label={t('verifica')}
    >
      <h2 className="text-titolo-sezione">{t('verifica')}</h2>
      <fieldset className="flex flex-col gap-1">
        <legend className="sr-only">{t('verifica')}</legend>
        {(['efficace', 'non_efficace'] as const).map((e) => (
          <label key={e} className="flex min-h-tocco items-center gap-3">
            <input
              type="radio"
              name="esito-verifica"
              className="size-5"
              checked={esito === e}
              onChange={() => {
                setEsito(e);
              }}
            />
            <span>{t(`esiti.${e}`)}</span>
          </label>
        ))}
      </fieldset>
      <AreaTesto etichetta={t('notaVerifica')} valore={nota} onValore={setNota} />
      <Pulsante
        disabled={!esito || verifica.isPending}
        onClick={() => {
          if (esito) verifica.mutate({ esito, nota: nota.trim() || null });
        }}
      >
        {t('registraVerifica')}
      </Pulsante>
      {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
    </section>
  );
}

/** F-053: esito della verifica e, se chiusa, controllo della firma di chiusura. */
function EsitoVerifica({ tenantId, nc }: { tenantId: string; nc: NonConformita }) {
  const { t } = useTranslation('nc');
  const firma = useQuery({
    ...queryVerificaFirma(tenantId, nc.firmaChiusuraId ?? ''),
    enabled: nc.firmaChiusuraId !== null,
  });
  if (!nc.esitoVerifica && !nc.firmaChiusuraId) return null;
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-superficie shadow-scheda p-4">
      {nc.esitoVerifica ? (
        <p>
          {t('esitoVerifica', {
            esito: t(`esiti.${nc.esitoVerifica}`),
            nome: nc.verificataDa?.nome ?? '',
            quando: nc.verificataIl ? dataOraNc(nc.verificataIl) : '',
          })}
        </p>
      ) : null}
      {firma.data ? (
        firma.data.valida ? (
          <IndicatoreStato stato="ok" className="self-start">
            {t('firmaValida')}
          </IndicatoreStato>
        ) : (
          <IndicatoreStato stato="critico" className="self-start">
            {t('firmaNonValida')}
          </IndicatoreStato>
        )
      ) : null}
    </div>
  );
}

function Modulo({
  tenantId,
  nc,
  completo,
  gestione,
  io,
}: {
  tenantId: string;
  nc: NonConformita;
  /** Gestione o responsabile: tutti i campi; altrimenti solo quelli di chi ha rilevato. */
  completo: boolean;
  gestione: boolean;
  io: string;
}) {
  const { t } = useTranslation('nc');
  const modifica = useModificaNc(tenantId, nc.id);
  const gravita = useQuery(queryGravita(tenantId));
  const [testi, setTesti] = useState<Record<CampoTesto, string>>(() => ({
    titolo: nc.titolo,
    descrizione: nc.descrizione ?? '',
    azioneImmediata: nc.azioneImmediata ?? '',
    causa: nc.causa ?? '',
    azioneCorrettiva: nc.azioneCorrettiva ?? '',
  }));
  const [gravitaId, setGravitaId] = useState(nc.gravita?.id ?? '');
  const [scadenza, setScadenza] = useState(nc.scadenzaAzione ?? '');
  const campo = (k: CampoTesto) => (v: string) => {
    setTesti((x) => ({ ...x, [k]: v }));
    modifica.reset();
  };

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!testi.titolo.trim()) return;
    const dati: ModificaNc = {
      titolo: testi.titolo.trim(),
      descrizione: testi.descrizione.trim() || null,
      azioneImmediata: testi.azioneImmediata.trim() || null,
      ...(completo
        ? {
            causa: testi.causa.trim() || null,
            azioneCorrettiva: testi.azioneCorrettiva.trim() || null,
            gravitaId: gravitaId || null,
            scadenzaAzione: scadenza || null,
          }
        : {}),
    };
    modifica.mutate(dati);
  }

  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-4 rounded-lg bg-superficie shadow-scheda p-4"
    >
      <h2 className="text-titolo-sezione">{t('dettagli')}</h2>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{t('campi.responsabile')}:</span>
        <span>{nc.responsabile?.nome ?? t('nessunResponsabile')}</span>
        {gestione && nc.responsabile?.id !== io ? (
          <Pulsante
            variante="secondario"
            disabled={modifica.isPending}
            onClick={() => {
              modifica.mutate({ responsabileId: io });
            }}
          >
            {t('assegnaAMe')}
          </Pulsante>
        ) : null}
      </div>
      <Campo
        etichetta={t('campi.titolo')}
        value={testi.titolo}
        maxLength={200}
        errori={testi.titolo.trim() ? undefined : [t('obbligatorio')]}
        onChange={(e) => {
          campo('titolo')(e.target.value);
        }}
      />
      <AreaTesto
        etichetta={t('campi.descrizione')}
        valore={testi.descrizione}
        onValore={campo('descrizione')}
      />
      <AreaTesto
        etichetta={t('campi.azioneImmediata')}
        valore={testi.azioneImmediata}
        onValore={campo('azioneImmediata')}
      />
      {completo ? (
        <>
          {gravita.data ? (
            <SceltaGravita
              gravita={gravita.data.gravita}
              valore={gravitaId}
              onValore={setGravitaId}
            />
          ) : null}
          <AreaTesto etichetta={t('campi.causa')} valore={testi.causa} onValore={campo('causa')} />
          <AreaTesto
            etichetta={t('campi.azioneCorrettiva')}
            valore={testi.azioneCorrettiva}
            onValore={campo('azioneCorrettiva')}
          />
          <Campo
            etichetta={t('campi.scadenzaAzione')}
            type="date"
            value={scadenza}
            onChange={(e) => {
              setScadenza(e.target.value);
              modifica.reset();
            }}
          />
        </>
      ) : null}
      {modifica.isSuccess ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
      {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
      <InviaModulo
        inCorso={modifica.isPending}
        testo={t('salva')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}

function SolaLettura({ nc }: { nc: NonConformita }) {
  const { t } = useTranslation('nc');
  const righe: [string, string | null][] = [
    [t('campi.responsabile'), nc.responsabile?.nome ?? null],
    [t('campi.descrizione'), nc.descrizione],
    [t('campi.azioneImmediata'), nc.azioneImmediata],
    [t('campi.causa'), nc.causa],
    [t('campi.azioneCorrettiva'), nc.azioneCorrettiva],
    [t('campi.scadenzaAzione'), nc.scadenzaAzione],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 rounded-lg bg-superficie shadow-scheda p-4">
      {righe
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-neutro-600">{k}:</dt>
            <dd className="whitespace-pre-line">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

function LinkFile({ tenantId, fileId, nome }: { tenantId: string; fileId: string; nome: string }) {
  return (
    <ApriFile
      sorgente={sorgenteFile(tenantId, fileId, nome)}
      className="min-h-tocco content-center self-start text-left font-medium text-accento underline"
    >
      {nome}
    </ApriFile>
  );
}

function Evento({ tenantId, e }: { tenantId: string; e: EventoNc }) {
  const { t } = useTranslation('nc');
  const d = e.dati;
  const stato = (v: unknown) => {
    const x = tra(STATI_NC, v);
    return x ? t(`stati.${x}`) : String(v);
  };
  let testo: string;
  switch (e.tipo) {
    case 'creata': {
      const o = tra(ORIGINI_NC, d.origine);
      testo = t('eventi.creata', { origine: o ? t(`origini.${o}`) : '' });
      break;
    }
    case 'stato':
      testo = t('eventi.stato', { da: stato(d.da), a: stato(d.a) });
      break;
    case 'modificata':
      testo = t('eventi.modificata', {
        campi: (Array.isArray(d.campi) ? d.campi : [])
          .map((c) => {
            const x = tra(CAMPI_NC, c);
            return x ? t(`campi.${x}`) : String(c);
          })
          .join(', '),
      });
      break;
    default:
      testo = t(`eventi.${e.tipo}`);
  }
  return (
    <li className="flex flex-col gap-0.5 border-l-2 border-bordo pl-3">
      <span className="text-sm text-neutro-600">
        {dataOraNc(e.il)} · {e.utente?.nome ?? t('sistema')}
      </span>
      <span>{testo}</span>
      {typeof d.nota === 'string' ? <span className="text-sm italic">{d.nota}</span> : null}
      {e.tipo === 'commento' && typeof d.testo === 'string' ? (
        <span className="whitespace-pre-line">{d.testo}</span>
      ) : null}
      {e.tipo === 'allegato' && typeof d.fileId === 'string' ? (
        typeof d.mime === 'string' && d.mime.startsWith('image/') ? (
          <Miniatura tenantId={tenantId} fileId={d.fileId} etichetta={String(d.nome)} />
        ) : (
          <LinkFile tenantId={tenantId} fileId={d.fileId} nome={String(d.nome)} />
        )
      ) : null}
    </li>
  );
}

/** F-054: commenti e allegati (foto o PDF), finché la NC non è chiusa o annullata. */
function CommentiAllegati({ tenantId, nc }: { tenantId: string; nc: NonConformita }) {
  const { t } = useTranslation('nc');
  const commenta = useCommentoNc(tenantId, nc.id);
  const allega = useAllegatoNc(tenantId, nc.id, nc.sedeId);
  const [testo, setTesto] = useState('');
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
      aria-label={t('commentiAllegati')}
    >
      <h2 className="text-titolo-sezione">{t('commentiAllegati')}</h2>
      <AreaTesto etichetta={t('commento')} valore={testo} onValore={setTesto} />
      <div className="flex flex-wrap gap-2">
        <Pulsante
          variante="secondario"
          disabled={!testo.trim() || commenta.isPending}
          onClick={() => {
            commenta.mutate(testo.trim(), {
              onSuccess: () => {
                setTesto('');
              },
            });
          }}
        >
          {t('aggiungiCommento')}
        </Pulsante>
        <label className="flex min-h-tocco cursor-pointer items-center gap-2 rounded-lg border border-bordo-controllo bg-superficie px-4 font-medium shadow-pulsante hover:bg-superficie-tenue md:min-h-controllo">
          <Paperclip aria-hidden="true" className="size-5" />
          {allega.isPending ? t('caricamento') : t('allegaFile')}
          <input
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            disabled={allega.isPending}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) allega.mutate(f);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {commenta.error ? <AvvisoErrore errore={commenta.error} /> : null}
      {allega.error ? <AvvisoErrore errore={allega.error} /> : null}
    </section>
  );
}

/** F-051: dettaglio della NC (docs/07 W-05): dati, modifica, cambio di stato e storico. */
export function PaginaDettaglioNc() {
  const { t } = useTranslation('nc');
  const { tenantId, ncId } = rotta.useParams();
  const dettaglio = useQuery(queryNc(tenantId, ncId));
  const sessione = useQuery(querySessione);
  const contesto = useQuery(queryContesto(tenantId));
  const nc = dettaglio.data?.nc;
  const io = sessione.data?.utente.id ?? '';
  const gestione = contesto.data?.permessi.nc.livello === 'gestione';
  const scrive = ['scrittura', 'gestione'].includes(contesto.data?.permessi.nc.livello ?? '');

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={nc?.codice ?? t('titoloDettaglio')}
        sottotitolo={
          nc ? <span className="font-medium text-neutro-900">{nc.titolo}</span> : undefined
        }
        indietro={
          <Link
            to="/t/$tenantId/nc"
            params={{ tenantId }}
            aria-label={t('tornaElenco')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {nc && dettaglio.data ? (
        <>
          <Scheda>
            <div className="flex flex-wrap items-center gap-2">
              <StatoNcIndicatore stato={nc.stato} />
              {nc.gravita ? <IndicatoreGravita gravita={nc.gravita} /> : null}
            </div>
            <p className="text-sm text-neutro-600">
              {t('rilevata', {
                quando: dataOraNc(nc.rilevataIl),
                nome: nc.rilevataDa.nome,
                origine: t(`origini.${nc.origine}`),
              })}
              {nc.punto ? ` · ${nc.punto.nome}` : ''}
            </p>
            {nc.registrazioneId ? (
              <Link
                to="/t/$tenantId/registri/$registrazioneId"
                params={{ tenantId, registrazioneId: nc.registrazioneId }}
                className="min-h-tocco content-center self-start font-medium text-accento underline md:min-h-0"
              >
                {t('vediRegistrazione')}
              </Link>
            ) : null}
          </Scheda>
          <EsitoVerifica tenantId={tenantId} nc={nc} />
          {nc.permessi.verifica ? <Verifica tenantId={tenantId} nc={nc} /> : null}
          <Transizioni tenantId={tenantId} nc={nc} />
          {scrive && nc.stato !== 'chiusa' && nc.stato !== 'annullata' ? (
            <CommentiAllegati tenantId={tenantId} nc={nc} />
          ) : null}
          {nc.permessi.modifica ? (
            <Modulo
              key={nc.id}
              tenantId={tenantId}
              nc={nc}
              completo={gestione || nc.responsabile?.id === io}
              gestione={gestione}
              io={io}
            />
          ) : (
            <SolaLettura nc={nc} />
          )}
          <section
            className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
            aria-label={t('storico')}
          >
            <h2 className="text-titolo-sezione">{t('storico')}</h2>
            <ol className="flex flex-col gap-3">
              {dettaglio.data.eventi.map((e) => (
                <Evento key={e.id} tenantId={tenantId} e={e} />
              ))}
            </ol>
          </section>
        </>
      ) : null}
    </ContenitorePagina>
  );
}
