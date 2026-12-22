import { ORIGINI_NC, STATI_NC, type EventoNc, type NonConformita } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { Paperclip } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { leggiBozza, togliBozza, useBozzaLocale, useChiaveBozza } from '../../api/bozza-locale.js';
import { useInvioUnico } from '../../api/invio-unico.js';
import { useAllegatoNc, useCommentoNc } from '../../api/nc.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteFile } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Miniatura } from '../compila/CampoFoto.js';
import { AreaTesto } from './campi.js';
import { classeSchedaNc, dataOraNc } from './comune.js';

/** F-401: commento non ancora inviato, con la chiave che lo rende unico. */
const schemaBozzaCommento = z.object({ chiave: z.uuid(), testo: z.string() });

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

function LinkFile({ tenantId, fileId, nome }: { tenantId: string; fileId: string; nome: string }) {
  return (
    <ApriFile
      sorgente={sorgenteFile(tenantId, fileId, nome)}
      className="min-h-tocco min-w-tocco content-center self-start text-left font-medium text-accento underline"
    >
      {nome}
    </ApriFile>
  );
}

function Evento({ tenantId, e, ultimo }: { tenantId: string; e: EventoNc; ultimo: boolean }) {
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
    <li className="relative flex gap-3 pb-4 last:pb-0">
      {ultimo ? null : (
        <span
          aria-hidden="true"
          className="absolute top-4 bottom-0 left-[0.3125rem] w-px bg-primario/20"
        />
      )}
      <span
        aria-hidden="true"
        className="relative mt-1.5 size-[0.6875rem] shrink-0 rounded-full border-2 border-primario bg-superficie"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm text-neutro-600 tabular-nums">
          {dataOraNc(e.il)} · {e.utente?.nome ?? t('sistema')}
        </span>
        <span className="font-medium text-neutro-900">{testo}</span>
        {typeof d.nota === 'string' ? <span className="text-sm italic">{d.nota}</span> : null}
        {e.tipo === 'commento' && typeof d.testo === 'string' ? (
          <span className="[overflow-wrap:anywhere] whitespace-pre-line">{d.testo}</span>
        ) : null}
        {e.tipo === 'allegato' && typeof d.fileId === 'string' ? (
          typeof d.mime === 'string' && d.mime.startsWith('image/') ? (
            <Miniatura tenantId={tenantId} fileId={d.fileId} etichetta={String(d.nome)} />
          ) : (
            <LinkFile tenantId={tenantId} fileId={d.fileId} nome={String(d.nome)} />
          )
        ) : null}
      </div>
    </li>
  );
}

/** F-054: commenti e allegati (foto o PDF), finché la NC non è chiusa o annullata. */
export function CommentiAllegati({ tenantId, nc }: { tenantId: string; nc: NonConformita }) {
  const { t } = useTranslation('nc');
  const commenta = useCommentoNc(tenantId, nc.id);
  const allega = useAllegatoNc(tenantId, nc.id, nc.sedeId);
  const invio = useInvioUnico();
  const invioFile = useInvioUnico();
  const chiaveBozza = useChiaveBozza(tenantId, 'nc-commento', nc.id);
  const [ripresa] = useState(() => leggiBozza(chiaveBozza, schemaBozzaCommento));
  const [testo, setTesto] = useState(ripresa?.testo ?? '');
  // Stessa chiave per i nuovi tentativi dello stesso commento: l'api non lo ripete.
  const [chiave, setChiave] = useState(() => ripresa?.chiave ?? crypto.randomUUID());
  useBozzaLocale(chiaveBozza, { chiave, testo }, testo.trim() !== '');
  return (
    <section className={classeSchedaNc} aria-label={t('commentiAllegati')}>
      <h2 className="text-titolo-sezione">{t('commentiAllegati')}</h2>
      <AreaTesto etichetta={t('commento')} valore={testo} onValore={setTesto} />
      <div className="flex flex-wrap gap-2">
        <Pulsante
          variante="secondario"
          disabled={!testo.trim() || commenta.isPending}
          onClick={() => {
            void invio(async () => {
              await commenta.mutateAsync({ testo: testo.trim(), chiave });
              togliBozza(chiaveBozza);
              setTesto('');
              setChiave(crypto.randomUUID());
            });
          }}
        >
          {t('aggiungiCommento')}
        </Pulsante>
        <label className="flex min-h-tocco cursor-pointer items-center gap-2 rounded-md bg-superficie px-4 text-base font-semibold text-neutro-900 shadow-pulsante hover:bg-superficie-tenue has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accento md:min-h-controllo md:px-3 md:text-sm">
          <Paperclip aria-hidden="true" className="size-4" />
          {allega.isPending ? t('caricamento') : t('allegaFile')}
          <input
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            disabled={allega.isPending}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void invioFile(() => allega.mutateAsync(f));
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

/** F-051: lo storico della non conformità, dal primo evento all'ultimo. */
export function StoricoNc({ tenantId, eventi }: { tenantId: string; eventi: readonly EventoNc[] }) {
  const { t } = useTranslation('nc');
  return (
    <section className={classeSchedaNc} aria-label={t('storico')}>
      <h2 className="text-titolo-sezione">{t('storico')}</h2>
      <ol className="flex flex-col">
        {eventi.map((e, i) => (
          <Evento key={e.id} tenantId={tenantId} e={e} ultimo={i === eventi.length - 1} />
        ))}
      </ol>
    </section>
  );
}
