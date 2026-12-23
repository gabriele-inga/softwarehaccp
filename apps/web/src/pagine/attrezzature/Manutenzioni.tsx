import { dataLocale, UNITA_FREQUENZA_MANUTENZIONE, type SchedaAttrezzatura } from '@haccp/shared';
import { classiControllo, ElencoRighe, IndicatoreStato, Pulsante } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { CalendarClock, Plus, Wrench } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNuovoIntervento, useSalvaPiano } from '../../api/attrezzature.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { RigaDettaglio, VuotoDettaglio } from '../../componenti/dettaglio/Dettaglio.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { CampoAllegato, LinkAllegato } from '../compila/CampoAllegato.js';
import { dataIt } from '../documenti/comune.js';

const classeCampo = classiControllo();
// F-334: il giorno di oggi in Italia, non in UTC (tra mezzanotte e l'una/le due cambia).
const oggi = () => dataLocale(new Date());

interface ProprietaModulo {
  tenantId: string;
  scheda: SchedaAttrezzatura;
  onChiudi: () => void;
  onSalvato: () => void;
}

/** Nuovo piano di manutenzione nel pannello laterale (F-270). */
export function NuovoPianoManutenzione({ tenantId, scheda, onChiudi, onSalvato }: ProprietaModulo) {
  const { t } = useTranslation('manutenzioni');
  const id = useId();
  const salva = useSalvaPiano(tenantId, scheda.sedeId, scheda.id);
  const [descrizione, setDescrizione] = useState('');
  const [ogni, setOgni] = useState('');
  const [unita, setUnita] = useState<(typeof UNITA_FREQUENZA_MANUTENZIONE)[number]>('mesi');
  const [prossimaIl, setProssimaIl] = useState('');
  const [preavviso, setPreavviso] = useState('');
  const [tentato, setTentato] = useState(false);
  const numeri = useNumeri();
  const ogniLetto = numeri.leggi(ogni, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 366,
  });
  const preavvisoLetto = numeri.leggi(preavviso, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 365,
  });
  const n = ogniLetto.valore;
  const ogniValido = n !== null && !ogniLetto.errore;
  const valido =
    descrizione.trim() !== '' && ogniValido && prossimaIl !== '' && !preavvisoLetto.errore;
  const manca = (vuoto: boolean) => (tentato && vuoto ? [t('obbligatorio')] : undefined);

  function invia() {
    setTentato(true);
    if (!valido) return;
    salva.mutate(
      {
        descrizione: descrizione.trim(),
        frequenza: { ogni: n, unita },
        prossimaIl,
        preavvisoGiorni: preavvisoLetto.valore,
      },
      { onSuccess: onSalvato },
    );
  }
  return (
    <PannelloModulo
      titolo={t('nuovoPiano')}
      descrizione={scheda.nome}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('aggiungiPiano')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending}
      avviso={
        <>
          {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
          {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        </>
      }
    >
      <Campo
        etichetta={t('descrizione')}
        value={descrizione}
        maxLength={200}
        errori={manca(!descrizione.trim())}
        onChange={(e) => {
          setDescrizione(e.target.value);
        }}
      />
      <div className="grid grid-cols-2 gap-3">
        <Campo
          etichetta={t('ogni')}
          inputMode="numeric"
          value={ogni}
          maxLength={6}
          errori={ogniLetto.errore ? [ogniLetto.errore] : manca(!ogniValido)}
          onChange={(e) => {
            setOgni(e.target.value);
          }}
        />
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="font-medium md:text-sm">
            {t('unita')}
          </label>
          <select
            id={id}
            className={classeCampo}
            value={unita}
            onChange={(e) => {
              setUnita(e.target.value as typeof unita);
            }}
          >
            {UNITA_FREQUENZA_MANUTENZIONE.map((u) => (
              <option key={u} value={u}>
                {t(`unitaValori.${u}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Campo
        etichetta={t('prossima')}
        type="date"
        value={prossimaIl}
        errori={manca(prossimaIl === '')}
        onChange={(e) => {
          setProssimaIl(e.target.value);
        }}
      />
      <Campo
        etichetta={t('preavviso')}
        inputMode="numeric"
        value={preavviso}
        maxLength={6}
        errori={preavvisoLetto.errore ? [preavvisoLetto.errore] : undefined}
        onChange={(e) => {
          setPreavviso(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}

/** Intervento eseguito, nel pannello laterale (F-270). */
export function NuovoInterventoManutenzione({
  tenantId,
  scheda,
  puoAprireNc,
  onChiudi,
  onSalvato,
}: ProprietaModulo & { puoAprireNc: boolean }) {
  const { t } = useTranslation('manutenzioni');
  const id = useId();
  const registra = useNuovoIntervento(tenantId, scheda.sedeId, scheda.id);
  const piani = scheda.piani.filter((p) => p.attivo);
  const [pianoId, setPianoId] = useState('');
  const [eseguitoIl, setEseguitoIl] = useState(oggi);
  const [esecutore, setEsecutore] = useState('');
  const [esito, setEsito] = useState<'positivo' | 'negativo'>('positivo');
  const [note, setNote] = useState('');
  const [allegati, setAllegati] = useState<string[]>([]);
  const [apriNc, setApriNc] = useState(false);
  const [tentato, setTentato] = useState(false);
  const valido = esecutore.trim() !== '' && eseguitoIl !== '';
  const manca = (vuoto: boolean) => (tentato && vuoto ? [t('obbligatorio')] : undefined);

  function invia() {
    setTentato(true);
    if (!valido) return;
    registra.mutate(
      {
        tipo: pianoId ? 'programmata' : 'straordinaria',
        pianoId: pianoId || null,
        eseguitoIl,
        eseguitoDaTesto: esecutore.trim(),
        esito,
        note,
        allegati,
        apriNc: esito === 'negativo' && apriNc,
      },
      { onSuccess: onSalvato },
    );
  }
  return (
    <PannelloModulo
      titolo={t('nuovoIntervento')}
      descrizione={scheda.nome}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('registra')}
      azioneInCorso={t('salvataggio')}
      inCorso={registra.isPending}
      avviso={
        <>
          {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
          {registra.error ? <AvvisoErrore errore={registra.error} /> : null}
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-piano`} className="font-medium md:text-sm">
          {t('tipo')}
        </label>
        <select
          id={`${id}-piano`}
          className={classeCampo}
          value={pianoId}
          onChange={(e) => {
            setPianoId(e.target.value);
          }}
        >
          <option value="">{t('straordinario')}</option>
          {piani.map((p) => (
            <option key={p.id} value={p.id}>
              {t('programmato', { descrizione: p.descrizione })}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('eseguitoIl')}
        type="date"
        value={eseguitoIl}
        errori={manca(eseguitoIl === '')}
        onChange={(e) => {
          setEseguitoIl(e.target.value);
        }}
      />
      <Campo
        etichetta={t('esecutore')}
        value={esecutore}
        maxLength={200}
        errori={manca(!esecutore.trim())}
        onChange={(e) => {
          setEsecutore(e.target.value);
        }}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium md:text-sm">{t('esito')}</legend>
        {(['positivo', 'negativo'] as const).map((v) => (
          <label key={v} className="flex min-h-tocco items-center gap-3 md:min-h-9">
            <input
              type="radio"
              name={`${id}-esito`}
              className="size-5"
              checked={esito === v}
              onChange={() => {
                setEsito(v);
              }}
            />
            <span>{t(`esiti.${v}`)}</span>
          </label>
        ))}
      </fieldset>
      {esito === 'negativo' && puoAprireNc ? (
        <label className="flex min-h-tocco items-center gap-3 md:min-h-9">
          <input
            type="checkbox"
            className="size-5"
            checked={apriNc}
            onChange={(e) => {
              setApriNc(e.target.checked);
            }}
          />
          <span>{t('apriNc')}</span>
        </label>
      ) : null}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-note`} className="font-medium md:text-sm">
          {t('note')}
        </label>
        <textarea
          id={`${id}-note`}
          rows={2}
          maxLength={2000}
          className={classeCampo}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
          }}
        />
      </div>
      <CampoAllegato
        tenantId={tenantId}
        sedeId={scheda.sedeId}
        etichetta={t('allegati')}
        valore={allegati}
        onValore={setAllegati}
        funzionalita="manutenzioni"
      />
    </PannelloModulo>
  );
}

/** F-048: piani di manutenzione dell'attrezzatura, con la prossima scadenza. */
export function PianiManutenzione({
  tenantId,
  scheda,
  gestione,
  onNuovo,
}: {
  tenantId: string;
  scheda: SchedaAttrezzatura;
  gestione: boolean;
  onNuovo: () => void;
}) {
  const { t } = useTranslation('manutenzioni');
  const salva = useSalvaPiano(tenantId, scheda.sedeId, scheda.id);
  return (
    <SchedaElenco
      titolo={t('piani')}
      Icona={CalendarClock}
      conteggio={scheda.piani.length}
      inAttesa={false}
      errore={salva.error}
      collegamento={
        gestione ? (
          <Pulsante variante="fantasma" aria-label={t('nuovoPiano')} onClick={onNuovo}>
            <Plus aria-hidden="true" className="size-4" />
            {t('nuovoPianoBreve')}
          </Pulsante>
        ) : null
      }
    >
      {scheda.piani.length === 0 ? <VuotoDettaglio>{t('nessunPiano')}</VuotoDettaglio> : null}
      <ElencoRighe className="divide-primario/10 empty:hidden">
        {scheda.piani.map((p) => (
          <RigaDettaglio
            key={p.id}
            titolo={p.descrizione}
            azioni={
              gestione ? (
                <Pulsante
                  variante="secondario"
                  dimensione="compatto"
                  aria-label={t(p.attivo ? 'disattivaPiano' : 'riattivaPiano', {
                    descrizione: p.descrizione,
                  })}
                  onClick={() => {
                    salva.mutate({ id: p.id, attivo: !p.attivo });
                  }}
                >
                  {p.attivo ? t('disattiva') : t('riattiva')}
                </Pulsante>
              ) : null
            }
          >
            <span className="text-sm text-neutro-600 tabular-nums">
              {t('frequenza', {
                ogni: p.frequenza.ogni,
                unita: t(`unitaValori.${p.frequenza.unita}`),
              })}
              {' · '}
              {p.attivo ? t('prossimaIl', { data: dataIt(p.prossimaIl) }) : t('disattivato')}
            </span>
          </RigaDettaglio>
        ))}
      </ElencoRighe>
    </SchedaElenco>
  );
}

/** F-048: storico degli interventi, dal più recente. */
export function StoricoInterventi({
  tenantId,
  scheda,
}: {
  tenantId: string;
  scheda: SchedaAttrezzatura;
}) {
  const { t } = useTranslation('manutenzioni');
  return (
    <SchedaElenco
      titolo={t('interventi')}
      Icona={Wrench}
      conteggio={scheda.interventi.length}
      inAttesa={false}
    >
      {scheda.interventi.length === 0 ? (
        <VuotoDettaglio>{t('nessunIntervento')}</VuotoDettaglio>
      ) : null}
      <ElencoRighe className="divide-primario/10 empty:hidden">
        {scheda.interventi.map((i) => {
          const piano = scheda.piani.find((p) => p.id === i.pianoId);
          return (
            <RigaDettaglio
              key={i.id}
              titolo={`${dataIt(i.eseguitoIl)} · ${piano ? piano.descrizione : t('straordinario')}`}
              stato={
                <IndicatoreStato
                  stato={i.esito === 'positivo' ? 'ok' : 'critico'}
                  className="px-2 text-xs"
                >
                  {t(`esiti.${i.esito}`)}
                </IndicatoreStato>
              }
            >
              <span className="text-sm text-neutro-600">{i.eseguitoDaTesto}</span>
              {i.note ? <span className="text-sm">{i.note}</span> : null}
              {i.allegati.length > 0 || i.ncId ? (
                <span className="flex flex-wrap gap-x-5 text-sm">
                  {i.allegati.map((f, n) => (
                    <LinkAllegato
                      key={f}
                      tenantId={tenantId}
                      fileId={f}
                      testo={t('allegatoN', { n: n + 1 })}
                    />
                  ))}
                  {i.ncId ? (
                    <Link
                      to="/t/$tenantId/nc/$ncId"
                      params={{ tenantId, ncId: i.ncId }}
                      className="min-h-tocco content-center font-medium text-accento hover:underline"
                    >
                      {t('vediNc')}
                    </Link>
                  ) : null}
                </span>
              ) : null}
            </RigaDettaglio>
          );
        })}
      </ElencoRighe>
    </SchedaElenco>
  );
}
