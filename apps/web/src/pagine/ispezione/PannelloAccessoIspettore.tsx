/**
 * F-172: generazione e revoca del link con QR in sola lettura per l'organo di controllo (Admin e
 * Responsabile HACCP; l'api verifica comunque ruolo e permessi). Il link si vede solo alla
 * generazione: nel DB c'è solo l'hash del token.
 */
import {
  DURATA_ACCESSO_ISPETTORE_PREDEFINITA_ORE,
  DURATE_ACCESSO_ISPETTORE_ORE,
  SEZIONI_ACCESSO_ISPETTORE,
  SEZIONI_ACCESSO_ISPETTORE_PREDEFINITE,
  SEZIONI_CON_DATI_PERSONALI,
  type AccessoIspettoreCreato,
  type SezioneAccessoIspettore,
} from '@haccp/shared';
import { Avviso, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryAccessoIspettore,
  useGeneraAccessoIspettore,
  useRevocaAccessoIspettore,
} from '../../api/accesso-ispettore.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { data } from './sezioni.js';

const quando = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

function LinkGenerato({ creato }: { creato: AccessoIspettoreCreato }) {
  const { t } = useTranslation('accessoIspettore');
  const [copiato, setCopiato] = useState(false);
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-bordo p-4">
      <Avviso tono="successo" role="status">
        {t('generato')}
      </Avviso>
      <img
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(creato.qrSvg)}`}
        alt={t('qr')}
        className="tema-chiaro size-64 max-w-full bg-superficie"
        data-testid="qr-ispettore"
      />
      <label className="flex w-full flex-col gap-1">
        <span className="font-medium md:text-sm">{t('link')}</span>
        <input
          readOnly
          value={creato.url}
          className="w-full rounded-lg border border-bordo bg-superficie-tenue px-3 py-2 text-sm"
          data-testid="link-ispettore"
          onFocus={(e) => {
            e.target.select();
          }}
        />
      </label>
      {typeof navigator !== 'undefined' && 'clipboard' in navigator ? (
        <Pulsante
          type="button"
          variante="secondario"
          onClick={() => {
            void navigator.clipboard.writeText(creato.url).then(() => {
              setCopiato(true);
            });
          }}
        >
          {copiato ? t('copiato') : t('copia')}
        </Pulsante>
      ) : null}
    </div>
  );
}

export function PannelloAccessoIspettore({
  tenantId,
  sedeId,
  dal,
  al,
}: {
  tenantId: string;
  sedeId: string;
  dal: string;
  al: string;
}) {
  const { t } = useTranslation('accessoIspettore');
  const id = useId();
  const stato = useQuery(queryAccessoIspettore(tenantId, sedeId));
  const genera = useGeneraAccessoIspettore(tenantId, sedeId);
  const revoca = useRevocaAccessoIspettore(tenantId, sedeId);
  const [sezioni, setSezioni] = useState<readonly SezioneAccessoIspettore[]>(
    SEZIONI_ACCESSO_ISPETTORE_PREDEFINITE,
  );
  const [durata, setDurata] = useState<number>(DURATA_ACCESSO_ISPETTORE_PREDEFINITA_ORE);
  const attivo = stato.data?.attivo ?? null;
  const elenco = (s: readonly SezioneAccessoIspettore[]) =>
    s.map((x) => t(`sezioni.${x}`)).join(', ');

  return (
    <details
      className="rounded-lg bg-superficie p-4 shadow-scheda"
      data-testid="pannello-ispettore"
    >
      <summary className="flex min-h-tocco cursor-pointer items-center text-titolo-sezione">
        {t('titolo')}
      </summary>
      {/* F-270: stato e link generato a sinistra, scelte a destra; una colonna sul telefono. */}
      <div className="mt-3 grid gap-4 *:min-w-0 lg:grid-cols-2 lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-neutro-600">{t('spiegazione')}</p>
          {stato.isPending ? <p>{t('caricamento')}</p> : null}
          {stato.error ? <AvvisoErrore errore={stato.error} /> : null}
          {stato.data ? (
            attivo ? (
              <div className="flex flex-col gap-1 text-sm" data-testid="link-attivo">
                <p className="font-medium">
                  {attivo.scaduto
                    ? t('scaduto', { data: quando(attivo.scadeIl) })
                    : t('attivo', { data: quando(attivo.scadeIl) })}
                </p>
                <p>{t('sezioniIncluse', { elenco: elenco(attivo.sezioni) })}</p>
                <p>{t('periodo', { dal: data(attivo.dal), al: data(attivo.al) })}</p>
                {attivo.pacchetto ? (
                  <p>{t('pacchettoStato', { stato: t(`statiPacchetto.${attivo.pacchetto}`) })}</p>
                ) : null}
                <div className="mt-2">
                  <Pulsante
                    type="button"
                    variante="critico"
                    disabled={revoca.isPending}
                    onClick={() => {
                      genera.reset();
                      revoca.mutate();
                    }}
                  >
                    {revoca.isPending ? t('revocaInCorso') : t('revoca')}
                  </Pulsante>
                </div>
              </div>
            ) : (
              <p className="text-sm text-neutro-600">{t('nessunLink')}</p>
            )
          ) : null}
          {revoca.isSuccess && !attivo ? (
            <Avviso tono="info" role="status">
              {t('revocato')}
            </Avviso>
          ) : null}
          {revoca.error ? <AvvisoErrore errore={revoca.error} /> : null}

          {genera.data ? <LinkGenerato creato={genera.data} /> : null}
        </div>

        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            revoca.reset();
            genera.mutate({ sezioni: [...sezioni], durataOre: durata, dal, al });
          }}
        >
          <fieldset className="flex flex-col gap-1">
            <legend className="font-medium md:text-sm">{t('sceltaSezioni')}</legend>
            <p className="text-sm text-neutro-600">{t('sceltaSezioniAiuto')}</p>
            {SEZIONI_ACCESSO_ISPETTORE.map((s) => (
              <label key={s} className="flex min-h-tocco items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5"
                  name="sezione"
                  value={s}
                  checked={sezioni.includes(s)}
                  onChange={(e) => {
                    setSezioni((v) => (e.target.checked ? [...v, s] : v.filter((x) => x !== s)));
                  }}
                />
                <span>
                  {t(`sezioni.${s}`)}
                  {SEZIONI_CON_DATI_PERSONALI.includes(s) ? (
                    <span className="ml-2 text-sm text-tono-attenzione">
                      ({t('datiPersonali')})
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-durata`} className="font-medium md:text-sm">
              {t('durata')}
            </label>
            <Selezione
              id={`${id}-durata`}
              value={String(durata)}
              onChange={(e) => {
                setDurata(Number(e.target.value));
              }}
            >
              {DURATE_ACCESSO_ISPETTORE_ORE.map((o) => (
                <option key={o} value={String(o)}>
                  {t(`durate.${String(o) as `${typeof o}`}`)}
                </option>
              ))}
            </Selezione>
            <p className="text-sm text-neutro-600">
              {t('periodoAiuto')} {t('periodo', { dal: data(dal), al: data(al) })}
            </p>
          </div>
          {genera.error ? <AvvisoErrore errore={genera.error} /> : null}
          <div>
            <Pulsante type="submit" disabled={genera.isPending || sezioni.length === 0}>
              {genera.isPending ? t('generazione') : attivo ? t('rigenera') : t('genera')}
            </Pulsante>
          </div>
        </form>
      </div>
    </details>
  );
}
