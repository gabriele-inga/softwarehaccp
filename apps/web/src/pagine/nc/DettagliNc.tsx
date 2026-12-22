import type { ModificaNc, NonConformita } from '@haccp/shared';
import { Avviso, classi, Pulsante } from '@haccp/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { leggiBozza, togliBozza, useBozzaLocale, useChiaveBozza } from '../../api/bozza-locale.js';
import { ErroreApi } from '../../api/errori.js';
import { useInvioUnico } from '../../api/invio-unico.js';
import { chiaviNc, queryGravita, queryNc, useModificaNc } from '../../api/nc.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { AreaTesto, SceltaGravita } from './campi.js';
import { classeSchedaNc } from './comune.js';

type CampoTesto = 'titolo' | 'descrizione' | 'azioneImmediata' | 'causa' | 'azioneCorrettiva';
const CAMPI = [
  'titolo',
  'descrizione',
  'azioneImmediata',
  'causa',
  'azioneCorrettiva',
  'gravitaId',
  'scadenzaAzione',
] as const;
type CampoNc = (typeof CAMPI)[number];
type Valori = Record<CampoNc, string | null>;

/** Valori della NC così come li ha letti chi modifica (per riconoscere le modifiche altrui). */
const valoriDi = (nc: NonConformita): Valori => ({
  titolo: nc.titolo,
  descrizione: nc.descrizione,
  azioneImmediata: nc.azioneImmediata,
  causa: nc.causa,
  azioneCorrettiva: nc.azioneCorrettiva,
  gravitaId: nc.gravita?.id ?? null,
  scadenzaAzione: nc.scadenzaAzione,
});

const valore = z.string().nullable();
/** F-401: modifiche non ancora salvate, con i valori letti all'apertura. */
const schemaBozza = z.object({
  testi: z.record(z.string(), z.string()),
  gravitaId: z.string(),
  scadenza: z.string(),
  letti: z.object(
    Object.fromEntries(CAMPI.map((k) => [k, valore])) as Record<CampoNc, typeof valore>,
  ),
});

/**
 * F-051: i dati della non conformità, modificabili finché è aperta. Chi l'ha rilevata cambia
 * titolo, descrizione e azione immediata; chi la gestisce o ne è responsabile anche gravità,
 * causa, azione correttiva e scadenza. F-266: l'assegnazione del responsabile sta nel riepilogo.
 * F-401: si inviano solo i campi cambiati, con il valore letto: se un'altra scheda o persona ha
 * cambiato lo stesso campo nel frattempo il salvataggio è rifiutato e lo si dice; si riparte dai
 * dati aggiornati solo quando lo si chiede.
 */
export function ModuloNc(props: {
  tenantId: string;
  nc: NonConformita;
  /** Gestione o responsabile: tutti i campi; altrimenti solo quelli di chi ha rilevato. */
  completo: boolean;
}) {
  const [giro, setGiro] = useState(0);
  // La NC appena riletta: la pagina la riceve dalla cache un attimo dopo il nuovo modulo.
  const [riletta, setRiletta] = useState<NonConformita | null>(null);
  const queryClient = useQueryClient();
  const chiaveBozza = useChiaveBozza(props.tenantId, 'nc-dettagli', props.nc.id);
  const nc = riletta && riletta.aggiornataIl > props.nc.aggiornataIl ? riletta : props.nc;
  return (
    <Modulo
      key={giro}
      {...props}
      nc={nc}
      chiaveBozza={chiaveBozza}
      onAggiorna={async () => {
        togliBozza(chiaveBozza);
        const d = await queryClient.fetchQuery({
          ...queryNc(props.tenantId, props.nc.id),
          staleTime: 0,
        });
        setRiletta(d.nc);
        setGiro((g) => g + 1);
        void queryClient.invalidateQueries({ queryKey: chiaviNc.tutte(props.tenantId) });
      }}
    />
  );
}

function Modulo({
  tenantId,
  nc,
  completo,
  chiaveBozza,
  onAggiorna,
}: {
  tenantId: string;
  nc: NonConformita;
  completo: boolean;
  chiaveBozza: string | null;
  onAggiorna: () => Promise<void>;
}) {
  const { t } = useTranslation('nc');
  const modifica = useModificaNc(tenantId, nc.id);
  const gravita = useQuery(queryGravita(tenantId));
  const invio = useInvioUnico();
  const [ripresa] = useState(() => leggiBozza(chiaveBozza, schemaBozza));
  const [letti, setLetti] = useState<Valori>(() => ripresa?.letti ?? valoriDi(nc));
  const [testi, setTesti] = useState<Record<CampoTesto, string>>(() => ({
    titolo: ripresa?.testi.titolo ?? nc.titolo,
    descrizione: ripresa?.testi.descrizione ?? nc.descrizione ?? '',
    azioneImmediata: ripresa?.testi.azioneImmediata ?? nc.azioneImmediata ?? '',
    causa: ripresa?.testi.causa ?? nc.causa ?? '',
    azioneCorrettiva: ripresa?.testi.azioneCorrettiva ?? nc.azioneCorrettiva ?? '',
  }));
  const [gravitaId, setGravitaId] = useState(ripresa?.gravitaId ?? nc.gravita?.id ?? '');
  const [scadenza, setScadenza] = useState(ripresa?.scadenza ?? nc.scadenzaAzione ?? '');
  const campo = (k: CampoTesto) => (v: string) => {
    setTesti((x) => ({ ...x, [k]: v }));
    modifica.reset();
  };

  const attuali: Partial<Valori> = {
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
  const cambiati = CAMPI.filter((k) => k in attuali && attuali[k] !== letti[k]);
  useBozzaLocale(chiaveBozza, { testi, gravitaId, scadenza, letti }, cambiati.length > 0);

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!testi.titolo.trim()) return;
    const scelti = (v: Partial<Valori>) => Object.fromEntries(cambiati.map((k) => [k, v[k]]));
    const dati = { ...scelti(attuali), prima: scelti(letti) } as ModificaNc;
    void invio(async () => {
      const r = await modifica.mutateAsync(dati);
      setLetti(valoriDi(r));
      togliBozza(chiaveBozza);
    });
  }

  const conflitto = modifica.error instanceof ErroreApi && modifica.error.stato === 409;
  // F-401 (B-35): il «salvato» vale finché la NC resta quella salvata qui.
  const salvata = modifica.isSuccess && modifica.data.aggiornataIl === nc.aggiornataIl;
  return (
    <form noValidate onSubmit={invia} className={classi(classeSchedaNc, 'gap-4')}>
      <h2 className="text-titolo-sezione">{t('dettagli')}</h2>
      {ripresa && cambiati.length > 0 ? (
        <Avviso role="status">
          <p>{t('bozzaRipresa')}</p>
        </Avviso>
      ) : null}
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
            <div className="sm:max-w-xs">
              <SceltaGravita
                gravita={gravita.data.gravita}
                valore={gravitaId}
                onValore={(v) => {
                  setGravitaId(v);
                  modifica.reset();
                }}
              />
            </div>
          ) : null}
          <h3 className="border-t border-primario/10 pt-4 text-titolo-scheda">
            {t('sezioneCorrettiva')}
          </h3>
          <AreaTesto etichetta={t('campi.causa')} valore={testi.causa} onValore={campo('causa')} />
          <AreaTesto
            etichetta={t('campi.azioneCorrettiva')}
            valore={testi.azioneCorrettiva}
            onValore={campo('azioneCorrettiva')}
          />
          <Campo
            className="sm:max-w-xs"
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
      {salvata ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
      {conflitto ? (
        <Avviso tono="critico" role="alert" className="flex-wrap items-center">
          <p className="flex-1">{t('conflitto')}</p>
          <Pulsante
            type="button"
            variante="secondario"
            onClick={() => {
              void onAggiorna();
            }}
          >
            {t('caricaAggiornati')}
          </Pulsante>
        </Avviso>
      ) : modifica.error ? (
        <AvvisoErrore errore={modifica.error} />
      ) : null}
      <div className="md:min-w-40 md:self-start">
        <InviaModulo
          inCorso={modifica.isPending}
          testo={t('salva')}
          testoInCorso={t('salvataggio')}
        />
      </div>
    </form>
  );
}

/** I dati della non conformità per chi non la può modificare (chiusa, annullata, sola lettura). */
export function SolaLetturaNc({ nc }: { nc: NonConformita }) {
  const { t } = useTranslation('nc');
  const righe: [string, string | null][] = [
    [t('campi.descrizione'), nc.descrizione],
    [t('campi.azioneImmediata'), nc.azioneImmediata],
    [t('campi.causa'), nc.causa],
    [t('campi.azioneCorrettiva'), nc.azioneCorrettiva],
  ];
  const presenti = righe.filter(([, v]) => v);
  return (
    <section className={classeSchedaNc}>
      <h2 className="text-titolo-sezione">{t('dettagli')}</h2>
      {presenti.length > 0 ? (
        <dl className="flex flex-col gap-3">
          {presenti.map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5">
              <dt className="text-sm font-medium text-neutro-600">{k}:</dt>
              <dd className="whitespace-pre-line">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-neutro-600">{t('nessunDettaglio')}</p>
      )}
    </section>
  );
}
