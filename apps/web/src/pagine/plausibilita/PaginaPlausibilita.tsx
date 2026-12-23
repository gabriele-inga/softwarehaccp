import {
  ZERO_ASSOLUTO_C,
  type ChiavePlausibilita,
  type Plausibilita,
  type VocePlausibilita,
} from '@haccp/shared';
import { Avviso, ContenitorePagina, IntestazionePagina, Pulsante, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPlausibilita, useSalvaPlausibilita } from '../../api/plausibilita.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/plausibilita');
type Testi = Record<ChiavePlausibilita, { min: string; max: string }>;
const numero = (n: number) => String(n).replace('.', ',').replace('-', '−');

/** Testi dei campi: per le date i giorni prima di oggi si scrivono positivi. */
function testiDa(v: VocePlausibilita): { min: string; max: string } {
  if (!v.azienda) return { min: '', max: '' };
  if (v.chiave === 'date') return { min: numero(-v.azienda.min || 0), max: numero(v.azienda.max) };
  return { min: numero(v.azienda.min), max: numero(v.azienda.max) };
}

function Modulo({ tenantId, dati }: { tenantId: string; dati: Plausibilita }) {
  const { t } = useTranslation('plausibilitaAzienda');
  const numeri = useNumeri();
  const salva = useSalvaPlausibilita(tenantId);
  const [testi, setTesti] = useState<Testi>(
    () => Object.fromEntries(dati.voci.map((v) => [v.chiave, testiDa(v)])) as Testi,
  );
  const [tentato, setTentato] = useState(false);

  /** Valori letti di una voce, o il motivo per cui non vanno bene. */
  function leggi(chiave: ChiavePlausibilita) {
    const { min, max } = testi[chiave];
    const date = chiave === 'date';
    const opzioni = date ? { decimali: 0, negativi: false, massimo: 36_500 } : { decimali: 1 };
    const a = numeri.leggi(min, opzioni);
    const b = numeri.leggi(max, opzioni);
    if (a.errore || b.errore) return { errore: a.errore ?? b.errore };
    if (a.valore === null && b.valore === null) return { min: null, max: null };
    if (a.valore === null || b.valore === null) return { errore: t('entrambi') };
    const lo = date ? -a.valore : a.valore;
    if (lo >= b.valore) return { errore: date ? t('giorni') : t('ordine') };
    if (!date && lo < ZERO_ASSOLUTO_C) return { errore: t('zeroAssoluto') };
    return { min: lo === 0 ? 0 : lo, max: b.valore };
  }

  const letti = dati.voci.map((v) => ({ chiave: v.chiave, ...leggi(v.chiave) }));
  const validi = letti.every((l) => !('errore' in l) || l.errore === undefined);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!validi) return;
    salva.mutate({
      voci: letti.map((l) => ({
        chiave: l.chiave,
        min: 'min' in l ? (l.min ?? null) : null,
        max: 'max' in l ? (l.max ?? null) : null,
      })),
    });
  }

  return (
    <form noValidate aria-label={t('titolo')} onSubmit={invia} className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {dati.voci.map((voce) => {
          const c = voce.chiave;
          const nome = t(`voci.${c}.nome`);
          const date = c === 'date';
          const errore = tentato ? leggi(c).errore : undefined;
          const vuoti = testi[c].min.trim() === '' && testi[c].max.trim() === '';
          const cambia = (campo: 'min' | 'max', valore: string) => {
            setTesti((x) => ({ ...x, [c]: { ...x[c], [campo]: valore } }));
          };
          return (
            <Scheda key={c}>
              <div className="flex flex-1 flex-col gap-1">
                <h2 className="text-titolo-sezione">{nome}</h2>
                <p className="text-sm text-neutro-600">{t(`voci.${c}.descrizione`)}</p>
                <p className="text-sm text-neutro-600">
                  {date
                    ? t('esempioDate', {
                        prima: numero(-voce.esempio.min),
                        dopo: numero(voce.esempio.max),
                      })
                    : t('esempio', {
                        min: numero(voce.esempio.min),
                        max: numero(voce.esempio.max),
                      })}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Campo
                  etichetta={date ? t('giorniPrima') : t('minimo')}
                  aria-label={date ? t('giorniPrimaDi', { nome }) : t('minimoDi', { nome })}
                  inputMode={date ? 'numeric' : 'text'}
                  name={`${c}-min`}
                  placeholder={numero(date ? -voce.esempio.min : voce.esempio.min)}
                  value={testi[c].min}
                  errori={errore ? [errore] : undefined}
                  onChange={(ev) => {
                    cambia('min', ev.target.value);
                  }}
                />
                <Campo
                  etichetta={date ? t('giorniDopo') : t('massimo')}
                  aria-label={date ? t('giorniDopoDi', { nome }) : t('massimoDi', { nome })}
                  inputMode={date ? 'numeric' : 'text'}
                  name={`${c}-max`}
                  placeholder={numero(voce.esempio.max)}
                  value={testi[c].max}
                  onChange={(ev) => {
                    cambia('max', ev.target.value);
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-neutro-600">
                  {voce.azienda ? t('inUsoAzienda') : t('inUsoEsempio')}
                </p>
                {!vuoti ? (
                  <Pulsante
                    type="button"
                    variante="secondario"
                    aria-label={t('tornaEsempioDi', { nome })}
                    onClick={() => {
                      setTesti((x) => ({ ...x, [c]: { min: '', max: '' } }));
                    }}
                  >
                    {t('tornaEsempio')}
                  </Pulsante>
                ) : null}
              </div>
            </Scheda>
          );
        })}
      </div>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {salva.isSuccess ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      <Pulsante
        type="submit"
        className="md:min-w-40 md:self-end"
        disabled={salva.isPending}
        aria-busy={salva.isPending}
      >
        {salva.isPending ? t('salvataggio') : t('salva')}
      </Pulsante>
    </form>
  );
}

/**
 * F-407: intervalli «valore poco plausibile» dell'azienda (F-400). Campi vuoti = valore di
 * esempio. Modifica solo con la configurazione dei registri a livello gestione (verificata
 * dall'api). I valori impossibili restano bloccati sempre.
 */
export function PaginaPlausibilita() {
  const { t } = useTranslation('plausibilitaAzienda');
  const { tenantId } = rotta.useParams();
  const dati = useQuery(queryPlausibilita(tenantId));
  const d = dati.data;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina titolo={t('titolo')} />
      <Avviso>
        <p>{t('spiegazione')}</p>
        <p className="mt-1">{t('esempi')}</p>
        <p className="mt-1">{t('fissi')}</p>
      </Avviso>
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {!d && !dati.error ? <p role="status">{t('caricamento')}</p> : null}
      {d ? <Modulo tenantId={tenantId} dati={d} /> : null}
    </ContenitorePagina>
  );
}
