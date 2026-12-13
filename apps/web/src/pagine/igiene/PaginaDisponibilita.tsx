import {
  dataLocale,
  MOTIVI_NON_DISPONIBILITA,
  RUOLI_IDONEITA,
  type DisponibilitaPersonale,
  type MotivoNonDisponibilita,
} from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryDisponibilita, queryMiaDisponibilita, useDisponibilita } from '../../api/igiene.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';

const rotta = getRouteApi('/t/$tenantId/personale/disponibilita');
const classeCampo =
  'min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3';
const dataIt = (iso: string) => iso.split('-').reverse().join('/');

/**
 * F-220: disponibilità alla manipolazione (Reg. CE 852/2004, All. II, cap. VIII). Ognuno vede la
 * propria e può segnalare; Amministratore e Responsabile HACCP vedono e gestiscono quella degli
 * addetti. Nessun dato clinico: solo un motivo da elenco chiuso e le date.
 */
export function PaginaDisponibilita() {
  const { t } = useTranslation('igiene');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const ruolo = contesto.data?.ruolo;
  const gestore = ruolo !== undefined && (RUOLI_IDONEITA as readonly string[]).includes(ruolo);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('titolo')}</h1>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      <Mia tenantId={tenantId} />
      {gestore ? <Gestione tenantId={tenantId} admin={ruolo === 'admin'} /> : null}
      <p className="text-sm text-neutro-700">{t('registro')}</p>
    </div>
  );
}

function Mia({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('igiene');
  const mia = useQuery(queryMiaDisponibilita(tenantId));
  const { segnala } = useDisponibilita(tenantId);
  const [conferma, setConferma] = useState(false);
  const m = mia.data;
  return (
    <section
      aria-labelledby="igiene-mia"
      className="flex flex-col gap-2 rounded-lg bg-superficie p-4"
    >
      <h2 id="igiene-mia" className="text-lg font-semibold">
        {t('mia')}
      </h2>
      {mia.error ? <AvvisoErrore errore={mia.error} /> : null}
      {m && !m.addetto ? <p>{t('nonCollegato')}</p> : null}
      {m?.addetto && m.nonDisponibileDal ? (
        <p className="font-medium">
          {t('nonDisponibileDal', { data: dataIt(m.nonDisponibileDal) })}
        </p>
      ) : null}
      {m?.addetto && !m.nonDisponibileDal ? (
        <>
          <p>{t('disponibile')}</p>
          <p className="text-sm text-neutro-700">{t('segnalaAiuto')}</p>
          {conferma ? (
            <div className="flex flex-wrap gap-2">
              <span className="w-full font-medium">{t('confermaSegnala')}</span>
              <Pulsante
                onClick={() => {
                  segnala.mutate(undefined, {
                    onSettled: () => {
                      setConferma(false);
                    },
                  });
                }}
                disabled={segnala.isPending}
              >
                {t('conferma')}
              </Pulsante>
              <Pulsante
                variante="secondario"
                onClick={() => {
                  setConferma(false);
                }}
              >
                {t('annulla')}
              </Pulsante>
            </div>
          ) : (
            <Pulsante
              variante="secondario"
              className="self-start"
              onClick={() => {
                setConferma(true);
              }}
            >
              {t('segnala')}
            </Pulsante>
          )}
        </>
      ) : null}
      {segnala.error ? <AvvisoErrore errore={segnala.error} /> : null}
    </section>
  );
}

function Gestione({ tenantId, admin }: { tenantId: string; admin: boolean }) {
  const { t } = useTranslation('igiene');
  const dati = useQuery(queryDisponibilita(tenantId));
  const { cancella } = useDisponibilita(tenantId);
  const d = dati.data;
  return (
    <>
      <section aria-labelledby="igiene-personale" className="flex flex-col gap-3">
        <h2 id="igiene-personale" className="text-lg font-semibold">
          {t('personale')}
        </h2>
        <p className="text-sm font-medium">{t('riservato')}</p>
        {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
        <ul className="flex flex-col gap-3">
          {d?.addetti.map((a) => (
            <li key={a.addettoId} className="flex flex-col gap-2 rounded-lg bg-superficie p-4">
              <Addetto tenantId={tenantId} a={a} />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="igiene-storico" className="flex flex-col gap-2">
        <h2 id="igiene-storico" className="text-lg font-semibold">
          {t('storico')}
        </h2>
        {d?.storico.length === 0 ? <p>{t('nessunoStorico')}</p> : null}
        <ul className="flex flex-col gap-2">
          {d?.storico.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-center gap-2 rounded-lg bg-superficie p-3"
            >
              <span>
                {t('periodo', {
                  nome: p.addetto,
                  dal: dataIt(p.dal),
                  al: p.al ? dataIt(p.al) : '',
                })}{' '}
                · {t(`motivi.${p.motivo}`)}
              </span>
              {p.daCancellare ? (
                <span className="text-sm font-medium">{t('daCancellare')}</span>
              ) : null}
              <button
                type="button"
                className="min-h-tocco underline"
                aria-label={t('cancellaDi', { nome: p.addetto })}
                onClick={() => {
                  cancella.mutate(p.id);
                }}
              >
                {t('cancella')}
              </button>
            </li>
          ))}
        </ul>
        {cancella.error ? <AvvisoErrore errore={cancella.error} /> : null}
      </section>
      {d ? (
        <Conservazione
          key={String(d.impostazioni.conservazioneGiorni)}
          tenantId={tenantId}
          attuale={d.impostazioni.conservazioneGiorni}
          modifica={admin}
        />
      ) : null}
    </>
  );
}

function Addetto({
  tenantId,
  a,
}: {
  tenantId: string;
  a: DisponibilitaPersonale['addetti'][number];
}) {
  const { t } = useTranslation('igiene');
  const id = useId();
  const { segna, chiudi } = useDisponibilita(tenantId);
  const oggi = dataLocale(new Date());
  const [aperto, setAperto] = useState(false);
  const [motivo, setMotivo] = useState<MotivoNonDisponibilita>('sintomi_segnalati');
  const [data, setData] = useState(oggi);
  const p = a.inCorso;
  function invia(e: FormEvent) {
    e.preventDefault();
    const fatto = {
      onSuccess: () => {
        setAperto(false);
        setData(oggi);
      },
    };
    if (p) chiudi.mutate({ id: p.id, al: data }, fatto);
    else segna.mutate({ addettoId: a.addettoId, motivo, dal: data }, fatto);
  }
  const errore = segna.error ?? chiudi.error;
  return (
    <>
      <span className="font-medium">{a.nome}</span>
      <span className="text-sm">
        {p
          ? `${t('stato.nonDisponibile', { data: dataIt(p.dal) })} · ${t(`motivi.${p.motivo}`)}${
              p.segnalataDaAddetto ? ` (${t('segnalatoDallAddetto')})` : ''
            }`
          : t('stato.disponibile')}
      </span>
      {aperto ? (
        <form
          className="flex flex-col gap-2"
          aria-label={
            p ? t('disponibileDi', { nome: a.nome }) : t('segnaNonDisponibileDi', { nome: a.nome })
          }
          onSubmit={invia}
          noValidate
        >
          {p ? null : (
            <>
              <label htmlFor={`${id}-motivo`} className="font-medium">
                {t('motivo')}
              </label>
              <select
                id={`${id}-motivo`}
                className={classeCampo}
                value={motivo}
                onChange={(e) => {
                  const m = MOTIVI_NON_DISPONIBILITA.find((x) => x === e.target.value);
                  if (m) setMotivo(m);
                }}
              >
                {MOTIVI_NON_DISPONIBILITA.map((m) => (
                  <option key={m} value={m}>
                    {t(`motivi.${m}`)}
                  </option>
                ))}
              </select>
            </>
          )}
          <Campo
            etichetta={p ? t('al') : t('dal')}
            type="date"
            max={oggi}
            value={data}
            onChange={(e) => {
              setData(e.target.value);
            }}
          />
          <Pulsante
            type="submit"
            className="self-start"
            disabled={segna.isPending || chiudi.isPending}
          >
            {t('salva')}
          </Pulsante>
        </form>
      ) : (
        <Pulsante
          variante="secondario"
          className="self-start"
          aria-label={
            p ? t('disponibileDi', { nome: a.nome }) : t('segnaNonDisponibileDi', { nome: a.nome })
          }
          onClick={() => {
            setAperto(true);
          }}
        >
          {p ? t('rientro') : t('segnaNonDisponibile')}
        </Pulsante>
      )}
      {errore ? <AvvisoErrore errore={errore} /> : null}
    </>
  );
}

function Conservazione({
  tenantId,
  attuale,
  modifica,
}: {
  tenantId: string;
  attuale: number | null;
  modifica: boolean;
}) {
  const { t } = useTranslation('igiene');
  const { conservazione } = useDisponibilita(tenantId);
  const [giorni, setGiorni] = useState(attuale === null ? '' : String(attuale));
  function invia(e: FormEvent) {
    e.preventDefault();
    conservazione.mutate(giorni === '' ? null : Number(giorni));
  }
  return (
    <section aria-labelledby="igiene-conservazione" className="flex flex-col gap-2">
      <h2 id="igiene-conservazione" className="text-lg font-semibold">
        {t('conservazione')}
      </h2>
      <p className="text-sm text-neutro-700">{t('conservazioneAiuto')}</p>
      {modifica ? (
        <form className="flex flex-col gap-2" onSubmit={invia} noValidate>
          <Campo
            etichetta={t('conservazioneGiorni')}
            type="number"
            min={1}
            max={3650}
            value={giorni}
            onChange={(e) => {
              setGiorni(e.target.value);
            }}
          />
          <Pulsante type="submit" className="self-start" disabled={conservazione.isPending}>
            {t('salvaConservazione')}
          </Pulsante>
          {conservazione.error ? <AvvisoErrore errore={conservazione.error} /> : null}
        </form>
      ) : (
        <p>
          {attuale === null ? t('nessunaConservazione') : t('conservazioneValore', { n: attuale })}
        </p>
      )}
    </section>
  );
}
