import {
  dataLocale,
  dataLontana,
  lottoScaduto,
  scadenzaProposta,
  type Lotto,
  type RigaLotto,
} from '@haccp/shared';
import { Avviso, classiControllo } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMateriePrime, useLotti } from '../../api/lotti.js';
import { useIntervalliPlausibilita } from '../../api/plausibilita.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { InviaModulo } from '../accesso/comune.js';

interface RigaModulo {
  chiave: number;
  materiaPrimaId: string;
  codice: string;
  codiceInterno: string;
  scadenza: string;
  tmc: boolean;
  quantita: string;
  /** F-207: costo d'acquisto per unità. */
  costo: string;
  unitaCosto: 'kg' | 'l' | 'pz';
  /** F-241: giorni di durata da cui è stata proposta la scadenza (finché non la si modifica). */
  proposta: number | null;
}
const erroriCampo = (errore: string | undefined) => (errore ? [errore] : undefined);

const vuota = (chiave: number): RigaModulo => ({
  chiave,
  materiaPrimaId: '',
  codice: '',
  codiceInterno: '',
  scadenza: '',
  tmc: false,
  quantita: '',
  costo: '',
  unitaCosto: 'kg',
  proposta: null,
});

const classeSelect = classiControllo();
/** F-400: quantità (> 0) e costo (≥ 0) con i limiti tecnici dello schema delle righe. */
const OPZIONI_QUANTITA = { negativi: false, zero: false, decimali: 3, massimo: 1_000_000 };
const OPZIONI_COSTO = { negativi: false, decimali: 4, massimo: 1_000_000 };

/**
 * F-139: righe della consegna dopo una registrazione di ricevimento merci: materia prima, lotto,
 * scadenza o TMC, quantità (il fornitore è quello del ricevimento).
 */
export function LottiRicevimento({
  tenantId,
  sedeId,
  registrazioneId,
  scadenza = null,
}: {
  tenantId: string;
  sedeId: string;
  registrazioneId: string;
  /** F-400 (collaudo B-02): scadenza scritta nel ricevimento, di partenza per la prima riga. */
  scadenza?: string | null;
}) {
  const { t } = useTranslation('lotti');
  const materie = useQuery(queryMateriePrime(tenantId));
  const op = useLotti(tenantId, sedeId);
  const [righe, setRighe] = useState<RigaModulo[]>(() => [
    { ...vuota(0), scadenza: scadenza ?? '' },
  ]);
  const [salvati, setSalvati] = useState<Lotto[] | null>(null);
  const numeri = useNumeri();
  const oggi = dataLocale(new Date());
  const intervalli = useIntervalliPlausibilita(tenantId); // F-407
  const cambia = (chiave: number, campi: Partial<RigaModulo>) => {
    setRighe((r) => r.map((x) => (x.chiave === chiave ? { ...x, ...campi } : x)));
  };
  /**
   * F-241: con una materia che ha la durata e la scadenza vuota (o già proposta) si propone
   * oggi + durata, modificabile. I lotti si aggiungono subito dopo il ricevimento, quindi la data
   * di arrivo è quella di oggi.
   */
  function scegliMateria(r: RigaModulo, materiaPrimaId: string) {
    const durata = materie.data?.materie.find((m) => m.id === materiaPrimaId)?.durataGiorni ?? null;
    const libera = r.scadenza === '' || r.proposta !== null;
    if (!libera) {
      cambia(r.chiave, { materiaPrimaId });
      return;
    }
    const proposta = scadenzaProposta(dataLocale(new Date()), durata);
    cambia(r.chiave, {
      materiaPrimaId,
      scadenza: proposta ?? '',
      proposta: proposta ? durata : null,
    });
  }
  function invia(e: FormEvent) {
    e.preventDefault();
    // F-400 (collaudo B-03, B-18): un numero non valido si corregge, non si salva cambiato.
    const conErrori = righe.some(
      (r) =>
        numeri.leggi(r.quantita, OPZIONI_QUANTITA).errore ??
        numeri.leggi(r.costo, OPZIONI_COSTO).errore,
    );
    if (conErrori) return;
    const pronte: RigaLotto[] = righe
      .filter((r) => r.materiaPrimaId && r.codice.trim())
      .map((r) => {
        const quantita = numeri.leggi(r.quantita, OPZIONI_QUANTITA).valore;
        const costo = numeri.leggi(r.costo, OPZIONI_COSTO).valore;
        return {
          materiaPrimaId: r.materiaPrimaId,
          codice: r.codice.trim(),
          codiceInterno: r.codiceInterno.trim() || null,
          scadenza: r.scadenza || null,
          tipoScadenza: r.tmc ? 'tmc' : 'scadenza',
          quantita,
          ...(costo !== null ? { costo: { costoUnitario: costo, unita: r.unitaCosto } } : {}),
        };
      });
    if (pronte.length === 0) return;
    op.aggiungi.mutate(
      { registrazioneId, righe: pronte },
      {
        onSuccess: (d) => {
          setSalvati(d.lotti);
        },
      },
    );
  }
  if (salvati)
    return (
      <section
        className="flex flex-col gap-2 rounded-lg bg-superficie shadow-scheda p-4"
        aria-labelledby="lotti-salvati"
      >
        <h2 id="lotti-salvati" className="text-titolo-sezione">
          {t('salvati')}
        </h2>
        <ul className="flex flex-col gap-1">
          {salvati.map((l) => (
            <li key={l.id}>
              {t('voce', { materia: l.materia, codice: l.codice })}
              {l.codiceInterno ? ` · ${t('interno', { codice: l.codiceInterno })}` : null}
            </li>
          ))}
        </ul>
      </section>
    );
  if (materie.data?.materie.length === 0)
    return <p className="text-sm text-neutro-600">{t('nessunaMateria')}</p>;
  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
      aria-labelledby="titolo-lotti-ricevuti"
    >
      <h2 id="titolo-lotti-ricevuti" className="text-titolo-sezione">
        {t('titoloRicevimento')}
      </h2>
      {righe.map((r, i) => (
        <fieldset key={r.chiave} className="flex flex-col gap-2 border-t border-bordo pt-2">
          <legend className="font-medium">{t('riga', { n: i + 1 })}</legend>
          <label className="flex flex-col gap-1">
            <span>{t('materia')}</span>
            <select
              className={classeSelect}
              value={r.materiaPrimaId}
              onChange={(e) => {
                scegliMateria(r, e.target.value);
              }}
            >
              <option value="">{t('scegli')}</option>
              {materie.data?.materie.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </label>
          <Campo
            etichetta={t('codice')}
            value={r.codice}
            onChange={(e) => {
              cambia(r.chiave, { codice: e.target.value });
            }}
          />
          <Campo
            etichetta={t('codiceInterno')}
            aiuto={t('aiutoCodiceInterno')}
            value={r.codiceInterno}
            spellCheck={false}
            onChange={(e) => {
              cambia(r.chiave, { codiceInterno: e.target.value });
            }}
          />
          <Campo
            etichetta={t('scadenza')}
            type="date"
            value={r.scadenza}
            onChange={(e) => {
              cambia(r.chiave, { scadenza: e.target.value, proposta: null });
            }}
          />
          {r.proposta !== null ? (
            <p className="text-sm text-neutro-600" role="status">
              {t('scadenzaProposta', { count: r.proposta })}
            </p>
          ) : null}
          {/* Collaudo M-04: data già passata ⇒ avviso prima del salvataggio (non bloccante). */}
          {lottoScaduto(r.scadenza || null, oggi) ? (
            <Avviso tono="critico" role="status">
              <p>{t(r.tmc ? 'tmcPassato' : 'scadenzaPassata')}</p>
            </Avviso>
          ) : null}
          {/* F-400 (collaudo B-02): scadenza molto lontana (es. 1990 o 2076): da ricontrollare. */}
          {r.scadenza && dataLontana(r.scadenza, oggi, intervalli) ? (
            <Avviso tono="attenzione" role="status">
              <p>{numeri.dataLontana}</p>
            </Avviso>
          ) : null}
          <label className="flex min-h-tocco items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={r.tmc}
              onChange={(e) => {
                cambia(r.chiave, { tmc: e.target.checked });
              }}
            />
            <span>{t('tmc')}</span>
          </label>
          <Campo
            etichetta={t('quantita')}
            inputMode="decimal"
            value={r.quantita}
            errori={erroriCampo(numeri.leggi(r.quantita, OPZIONI_QUANTITA).errore)}
            onChange={(e) => {
              cambia(r.chiave, { quantita: e.target.value });
            }}
          />
          <div className="grid grid-cols-2 gap-3">
            <Campo
              etichetta={t('costo')}
              aiuto={t('aiutoCosto')}
              inputMode="decimal"
              value={r.costo}
              errori={erroriCampo(numeri.leggi(r.costo, OPZIONI_COSTO).errore)}
              onChange={(e) => {
                cambia(r.chiave, { costo: e.target.value });
              }}
            />
            <label className="flex flex-col gap-1">
              <span>{t('unitaCosto')}</span>
              <select
                className={classeSelect}
                value={r.unitaCosto}
                onChange={(e) => {
                  cambia(r.chiave, { unitaCosto: e.target.value as RigaModulo['unitaCosto'] });
                }}
              >
                <option value="kg">{t('perKg')}</option>
                <option value="l">{t('perL')}</option>
                <option value="pz">{t('perPz')}</option>
              </select>
            </label>
          </div>
        </fieldset>
      ))}
      <button
        type="button"
        className="min-h-tocco self-start font-medium text-accento underline"
        onClick={() => {
          setRighe((rr) => [...rr, vuota((rr.at(-1)?.chiave ?? 0) + 1)]);
        }}
      >
        {t('altraRiga')}
      </button>
      {op.aggiungi.error ? <AvvisoErrore errore={op.aggiungi.error} /> : null}
      <InviaModulo
        inCorso={op.aggiungi.isPending}
        testo={t('salva')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}
