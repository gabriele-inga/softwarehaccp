import type { DettaglioPiano, VoceVersionePiano } from '@haccp/shared';
import { Avviso, Badge, classiControllo, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryConfronto, useRevisioni } from '../../api/piano.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Firma } from '../../componenti/Firma.js';
import { TONO_VERSIONE } from './comune.js';

const classeCampo = classiControllo();
const dataIt = (iso: string) => new Date(iso).toLocaleDateString('it-IT');

function Esito({
  tenantId,
  pianoId,
  titolo,
  sedeId,
  versione,
}: {
  tenantId: string;
  pianoId: string;
  titolo: string;
  sedeId: string | null;
  versione: VoceVersionePiano;
}) {
  const { t } = useTranslation('revisioni');
  const op = useRevisioni(tenantId, pianoId);
  const [scelta, setScelta] = useState<'approvata' | 'rifiutata' | null>(null);
  const [nota, setNota] = useState('');
  const [firmare, setFirmare] = useState(false);
  if (scelta === null) {
    return (
      <div className="grid grid-cols-2 gap-2">
        <Pulsante
          className="w-full"
          onClick={() => {
            setScelta('approvata');
            setFirmare(true);
          }}
        >
          {t('approva')}
        </Pulsante>
        <Pulsante
          variante="secondario"
          className="w-full"
          onClick={() => {
            setScelta('rifiutata');
          }}
        >
          {t('rifiuta')}
        </Pulsante>
      </div>
    );
  }
  return (
    <div
      // La firma è un modulo lungo: il lato smette di stare fermo e scorre con la pagina.
      data-modulo-lungo=""
      className="flex flex-col gap-3"
    >
      {scelta === 'rifiutata' && !firmare ? (
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (nota.trim()) setFirmare(true);
          }}
        >
          <Campo
            etichetta={t('motivoRifiuto')}
            value={nota}
            maxLength={1000}
            onChange={(e) => {
              setNota(e.target.value);
            }}
          />
          <Pulsante type="submit" disabled={!nota.trim()}>
            {t('continuaFirma')}
          </Pulsante>
        </form>
      ) : null}
      {firmare ? (
        <Firma
          tenantId={tenantId}
          sedeId={sedeId}
          entitaTipo="piano_versione"
          entitaId={versione.id}
          azione={scelta === 'approvata' ? 'approva' : 'rifiuta'}
          riepilogo={t(scelta === 'approvata' ? 'riepilogoApprova' : 'riepilogoRifiuta', {
            titolo,
            n: versione.numero,
          })}
          occupato={op.esito.isPending}
          onFirmata={(f) => {
            op.esito.mutate({
              id: versione.id,
              esito: scelta,
              firmaId: f.id,
              ...(scelta === 'rifiutata' ? { nota: nota.trim() } : {}),
            });
          }}
        />
      ) : null}
      {op.esito.error ? <AvvisoErrore errore={op.esito.error} /> : null}
      <Pulsante
        variante="fantasma"
        className="self-start"
        onClick={() => {
          setScelta(null);
          setFirmare(false);
          setNota('');
        }}
      >
        {t('annulla')}
      </Pulsante>
    </div>
  );
}

function Confronto({
  tenantId,
  pianoId,
  versioni,
  corrente,
}: {
  tenantId: string;
  pianoId: string;
  versioni: readonly VoceVersionePiano[];
  corrente: VoceVersionePiano;
}) {
  const { t } = useTranslation('revisioni');
  const id = useId();
  const [altra, setAltra] = useState('');
  const confronto = useQuery({
    ...queryConfronto(tenantId, pianoId, altra, corrente.id),
    enabled: altra !== '',
  });
  const altre = versioni.filter((v) => v.id !== corrente.id);
  if (altre.length === 0) return null;
  const c = confronto.data;
  const voci = c
    ? (['sezioni', 'fasi', 'pericoli', 'puntiCritici', 'prodotti'] as const).flatMap((k) =>
        (['aggiunte', 'modificate', 'rimosse'] as const).flatMap((tipo) =>
          c[k][tipo].map((voce) => ({ k, tipo, voce })),
        ),
      )
    : [];
  return (
    <div className="flex flex-col gap-1 border-t border-primario/10 pt-3">
      <label htmlFor={id} className="font-medium md:text-sm">
        {t('confrontaCon')}
      </label>
      <select
        id={id}
        className={classeCampo}
        value={altra}
        onChange={(e) => {
          setAltra(e.target.value);
        }}
      >
        <option value="">{t('scegliVersione')}</option>
        {altre.map((v) => (
          <option key={v.id} value={v.id}>
            {t('voce', { n: v.numero, stato: t(`stati.${v.stato}`) })}
          </option>
        ))}
      </select>
      {confronto.error ? <AvvisoErrore errore={confronto.error} /> : null}
      {c && voci.length === 0 ? <p className="text-sm">{t('nessunaDifferenza')}</p> : null}
      {voci.length > 0 ? (
        <ul className="flex flex-col gap-1 text-sm">
          {voci.map((x, i) => (
            <li key={i}>
              {t(`differenza.${x.tipo}`, { ambito: t(`ambiti.${x.k}`), voce: x.voce })}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * F-064: versioni del piano, workflow di revisione (invio, ritiro, approvazione o rifiuto con
 * firma), nuova revisione e confronto. F-270: è il riepilogo della pagina, nel lato; i pulsanti
 * stanno in colonna.
 */
export function Revisioni({
  tenantId,
  dettaglio,
  scrittura,
  approvazione,
  onVersione,
  azioni,
}: {
  tenantId: string;
  dettaglio: DettaglioPiano;
  scrittura: boolean;
  approvazione: boolean;
  onVersione: (id: string) => void;
  /** Altre azioni sulla versione mostrata (il PDF), dopo quelle della revisione. */
  azioni?: ReactNode;
}) {
  const { t } = useTranslation('revisioni');
  const id = useId();
  const pianoId = dettaglio.piano.id;
  const op = useRevisioni(tenantId, pianoId);
  const [note, setNote] = useState('');
  const versioni = dettaglio.versioni ?? [];
  const corrente = versioni.find((v) => v.id === dettaglio.piano.versione?.id);
  const aperta = versioni.some((v) => v.stato === 'bozza' || v.stato === 'in_approvazione');
  if (!corrente) return null;
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
      aria-labelledby={`${id}-titolo`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-titolo`} className="text-titolo-scheda">
          {t('titolo')}
        </h2>
        <Badge tono={TONO_VERSIONE[corrente.stato]}>{t(`stati.${corrente.stato}`)}</Badge>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-versione`} className="font-medium md:text-sm">
          {t('versioneMostrata')}
        </label>
        <select
          id={`${id}-versione`}
          className={classeCampo}
          value={corrente.id}
          onChange={(e) => {
            onVersione(e.target.value);
          }}
        >
          {versioni.map((v) => (
            <option key={v.id} value={v.id}>
              {t('voce', { n: v.numero, stato: t(`stati.${v.stato}`) })}
              {v.id === dettaglio.versioneInVigoreId ? ` ${t('inVigore')}` : ''}
            </option>
          ))}
        </select>
      </div>
      {corrente.noteRevisione ? (
        <p className="text-sm">{t('note', { note: corrente.noteRevisione })}</p>
      ) : null}
      {corrente.stato === 'approvata' && corrente.approvataIl ? (
        <p className="text-sm">
          {t('approvataDa', {
            nome: corrente.approvataDa ?? '',
            data: dataIt(corrente.approvataIl),
            hash: corrente.hashSnapshot?.slice(0, 12) ?? '',
          })}
        </p>
      ) : null}
      {corrente.stato === 'rifiutata' && corrente.notaRifiuto ? (
        <Avviso tono="critico">
          <p>{t('rifiutataPer', { nota: corrente.notaRifiuto })}</p>
        </Avviso>
      ) : null}
      {corrente.stato === 'bozza' && scrittura ? (
        <form
          noValidate
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            op.invia.mutate({ id: corrente.id, note });
          }}
        >
          <Campo
            etichetta={t('noteInvio')}
            value={note}
            maxLength={1000}
            onChange={(e) => {
              setNote(e.target.value);
            }}
          />
          <Pulsante type="submit" disabled={op.invia.isPending} className="w-full">
            {t('invia')}
          </Pulsante>
        </form>
      ) : null}
      {corrente.stato === 'in_approvazione' ? (
        <>
          <p className="text-sm">{t('inAttesa')}</p>
          {approvazione ? (
            <Esito
              tenantId={tenantId}
              pianoId={pianoId}
              titolo={dettaglio.piano.titolo}
              sedeId={dettaglio.piano.sedeId}
              versione={corrente}
            />
          ) : null}
          {scrittura ? (
            <Pulsante
              variante="secondario"
              className="w-full"
              disabled={op.ritira.isPending}
              onClick={() => {
                op.ritira.mutate(corrente.id);
              }}
            >
              {t('ritira')}
            </Pulsante>
          ) : null}
        </>
      ) : null}
      {!aperta && scrittura ? (
        <Pulsante
          className="w-full"
          disabled={op.nuova.isPending}
          onClick={() => {
            op.nuova.mutate('', {
              onSuccess: (v) => {
                onVersione(v.id);
              },
            });
          }}
        >
          {t('nuova')}
        </Pulsante>
      ) : null}
      {azioni}
      {[op.invia.error, op.ritira.error, op.nuova.error].map((e, i) =>
        e ? <AvvisoErrore key={i} errore={e} /> : null,
      )}
      <Confronto tenantId={tenantId} pianoId={pianoId} versioni={versioni} corrente={corrente} />
    </section>
  );
}
