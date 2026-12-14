import { dataLocale, UNITA_FREQUENZA_MANUTENZIONE, type SchedaAttrezzatura } from '@haccp/shared';
import { classiControllo, ElencoRighe, Pulsante } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNuovoIntervento, useSalvaPiano } from '../../api/attrezzature.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';
import { CampoAllegato, LinkAllegato } from '../compila/CampoAllegato.js';
import { dataIt } from '../documenti/comune.js';

const classeCampo = classiControllo();
// F-334: il giorno di oggi in Italia, non in UTC (tra mezzanotte e l'una/le due cambia).
const oggi = () => dataLocale(new Date());

function NuovoPiano({ tenantId, scheda }: { tenantId: string; scheda: SchedaAttrezzatura }) {
  const { t } = useTranslation('manutenzioni');
  const id = useId();
  const salva = useSalvaPiano(tenantId, scheda.sedeId, scheda.id);
  const [descrizione, setDescrizione] = useState('');
  const [ogni, setOgni] = useState('');
  const [unita, setUnita] = useState<(typeof UNITA_FREQUENZA_MANUTENZIONE)[number]>('mesi');
  const [prossimaIl, setProssimaIl] = useState('');
  const [preavviso, setPreavviso] = useState('');
  const [tentato, setTentato] = useState(false);
  const n = Number(ogni);
  const p = Number(preavviso);
  const valido =
    descrizione.trim() !== '' &&
    Number.isInteger(n) &&
    n >= 1 &&
    prossimaIl !== '' &&
    (preavviso === '' || (p >= 1 && p <= 365));

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!valido) return;
    salva.mutate(
      {
        descrizione: descrizione.trim(),
        frequenza: { ogni: n, unita },
        prossimaIl,
        preavvisoGiorni: preavviso ? Number(preavviso) : null,
      },
      {
        onSuccess: () => {
          setDescrizione('');
          setOgni('');
          setProssimaIl('');
          setPreavviso('');
          setTentato(false);
        },
      },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('nuovoPiano')}
      className="flex flex-col gap-3 border-t border-bordo pt-3"
    >
      <Campo
        etichetta={t('descrizione')}
        value={descrizione}
        maxLength={200}
        onChange={(e) => {
          setDescrizione(e.target.value);
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <Campo
          etichetta={t('ogni')}
          inputMode="numeric"
          value={ogni}
          onChange={(e) => {
            setOgni(e.target.value.replace(/\D/g, ''));
          }}
        />
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="font-medium">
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
        onChange={(e) => {
          setProssimaIl(e.target.value);
        }}
      />
      <Campo
        etichetta={t('preavviso')}
        inputMode="numeric"
        value={preavviso}
        onChange={(e) => {
          setPreavviso(e.target.value.replace(/\D/g, '').slice(0, 3));
        }}
      />
      {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo
        inCorso={salva.isPending}
        testo={t('aggiungiPiano')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}

function NuovoIntervento({
  tenantId,
  scheda,
  puoAprireNc,
}: {
  tenantId: string;
  scheda: SchedaAttrezzatura;
  puoAprireNc: boolean;
}) {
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

  function invia(e: FormEvent) {
    e.preventDefault();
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
      {
        onSuccess: () => {
          setPianoId('');
          setEsecutore('');
          setNote('');
          setAllegati([]);
          setApriNc(false);
          setEsito('positivo');
          setTentato(false);
        },
      },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('nuovoIntervento')}
      className="flex flex-col gap-3 border-t border-bordo pt-3"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-piano`} className="font-medium">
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
        onChange={(e) => {
          setEseguitoIl(e.target.value);
        }}
      />
      <Campo
        etichetta={t('esecutore')}
        value={esecutore}
        maxLength={200}
        onChange={(e) => {
          setEsecutore(e.target.value);
        }}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium">{t('esito')}</legend>
        {(['positivo', 'negativo'] as const).map((v) => (
          <label key={v} className="flex min-h-tocco items-center gap-3">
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
        <label className="flex min-h-tocco items-center gap-3">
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
        <label htmlFor={`${id}-note`} className="font-medium">
          {t('note')}
        </label>
        <textarea
          id={`${id}-note`}
          rows={2}
          maxLength={2000}
          className={classiControllo()}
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
      {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
      {registra.error ? <AvvisoErrore errore={registra.error} /> : null}
      <InviaModulo
        inCorso={registra.isPending}
        testo={t('registra')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}

/** F-048: piani di manutenzione e storico degli interventi nella scheda dell'attrezzatura. */
export function Manutenzioni({
  tenantId,
  scheda,
  gestionePiani,
  scrittura,
  puoAprireNc,
}: {
  tenantId: string;
  scheda: SchedaAttrezzatura;
  gestionePiani: boolean;
  scrittura: boolean;
  puoAprireNc: boolean;
}) {
  const { t } = useTranslation('manutenzioni');
  const salva = useSalvaPiano(tenantId, scheda.sedeId, scheda.id);
  return (
    <>
      <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
        <h2 className="text-titolo-sezione">{t('piani')}</h2>
        {scheda.piani.length === 0 ? <p className="text-neutro-600">{t('nessunPiano')}</p> : null}
        <ElencoRighe className="-mx-4 border-y border-bordo empty:hidden">
          {scheda.piani.map((p) => (
            <li key={p.id} className="flex flex-col gap-1 px-4 py-3">
              <span className="font-medium">{p.descrizione}</span>
              <span className="text-sm">
                {t('frequenza', {
                  ogni: p.frequenza.ogni,
                  unita: t(`unitaValori.${p.frequenza.unita}`),
                })}
                {' · '}
                {p.attivo ? t('prossimaIl', { data: dataIt(p.prossimaIl) }) : t('disattivato')}
              </span>
              {gestionePiani ? (
                <Pulsante
                  variante="secondario"
                  dimensione="compatto"
                  className="self-start"
                  aria-label={t(p.attivo ? 'disattivaPiano' : 'riattivaPiano', {
                    descrizione: p.descrizione,
                  })}
                  onClick={() => {
                    salva.mutate({ id: p.id, attivo: !p.attivo });
                  }}
                >
                  {p.attivo ? t('disattiva') : t('riattiva')}
                </Pulsante>
              ) : null}
            </li>
          ))}
        </ElencoRighe>
        {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        {gestionePiani ? <NuovoPiano tenantId={tenantId} scheda={scheda} /> : null}
      </section>
      <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
        <h2 className="text-titolo-sezione">{t('interventi')}</h2>
        {scheda.interventi.length === 0 ? (
          <p className="text-neutro-600">{t('nessunIntervento')}</p>
        ) : null}
        <ElencoRighe className="-mx-4 border-y border-bordo empty:hidden">
          {scheda.interventi.map((i) => {
            const piano = scheda.piani.find((p) => p.id === i.pianoId);
            return (
              <li key={i.id} className="flex flex-col gap-1 px-4 py-3">
                <span className="font-medium">
                  {dataIt(i.eseguitoIl)} · {piano ? piano.descrizione : t('straordinario')}
                </span>
                <span className="text-sm">
                  {t(`esiti.${i.esito}`)} · {i.eseguitoDaTesto}
                </span>
                {i.note ? <span className="text-sm text-neutro-600">{i.note}</span> : null}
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
              </li>
            );
          })}
        </ElencoRighe>
        {scrittura ? (
          <NuovoIntervento tenantId={tenantId} scheda={scheda} puoAprireNc={puoAprireNc} />
        ) : null}
      </section>
    </>
  );
}
