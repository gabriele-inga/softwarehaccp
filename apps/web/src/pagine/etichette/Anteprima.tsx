import {
  nutrizioneInRiga,
  ordineDiStampa,
  SIGLA_UNIONE,
  type Adattamento,
  type BloccoEtichetta,
  type EtichettaComposta,
  type LayoutEtichetta,
} from '@haccp/shared';
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

const mm = (n: number) => `${String(n)}mm`;
const pt = (n: number) => `${String(n)}pt`;

/**
 * Anteprima dell'etichetta con gli stessi blocchi del PDF, nell'ordine dell'azienda. Per i modelli
 * che si adattano (F-336) il riquadro ha le misure vere, in millimetri, e il carattere scelto.
 */
export function Anteprima({
  e,
  layout,
  adattamento: a,
}: {
  e: EtichettaComposta;
  layout: LayoutEtichetta;
  adattamento?: Adattamento | undefined;
}) {
  const { t } = useTranslation('etichette');
  const riga = (x: string | null) => (x ? <p>{x}</p> : null);
  // A misura vera le voci sono in grassetto come nel PDF: cambia dove il testo va a capo.
  const conVoce = (voce: string, x: string) => (
    <p>
      {a ? <strong>{voce}</strong> : voce} {x}
    </p>
  );
  // F-308: stessi blocchi del PDF, nell'ordine dell'azienda.
  const blocchi: Record<BloccoEtichetta, ReactNode> = {
    denominazione: e.denominazione ? (
      <p
        className={a ? 'font-bold' : 'text-[1.15em] font-semibold'}
        style={a ? { fontSize: pt(a.titoloPt) } : undefined}
      >
        {e.denominazione}
      </p>
    ) : null,
    ingredienti:
      e.ingredienti.length > 0 ? (
        <p>
          <strong>{e.intestazioni.ingredienti}</strong>{' '}
          {e.ingredienti.map((s, k) => (s.evidenza ? <strong key={k}>{s.testo}</strong> : s.testo))}
        </p>
      ) : null,
    contiene: e.contiene ? (
      <p>
        <strong>{e.contiene}</strong>
      </p>
    ) : null,
    tracce: riga(e.tracce),
    nutrizione: !e.nutrizione ? null : a?.nutrizioneInRiga ? (
      <p>
        <strong>{e.intestazioni.nutrizione}:</strong> {nutrizioneInRiga(e.nutrizione)}
      </p>
    ) : (
      <table className={`my-1 border-collapse text-left ${a ? 'w-full' : ''}`}>
        <caption className="text-left font-medium">{e.intestazioni.nutrizione}</caption>
        <tbody>
          {e.nutrizione.righe.map((r) => (
            <tr key={r.nome}>
              <th scope="row" className={`border px-1 font-normal ${r.diCui ? 'pl-4' : ''}`}>
                {r.nome}
              </th>
              <td className="border px-1">{r.valore}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ),
    quantitaNetta: riga(e.quantitaNetta),
    prezzo: riga(
      e.prezzo
        ? [
            t('prezzoAlKg', { prezzo: e.prezzo.perKg }),
            e.prezzo.totale ? t('prezzoTotale', { prezzo: e.prezzo.totale }) : null,
          ]
            .filter(Boolean)
            .join(' · ')
        : null,
    ),
    data: e.data ? conVoce(e.data.dicitura, e.data.valore) : null,
    conservazione: riga(e.conservazione),
    istruzioniUso: riga(e.istruzioniUso),
    lotto: riga(e.lotto),
    origine: (
      <>
        {e.produzione ? conVoce(e.produzione.voce, e.produzione.testo) : null}
        {e.origine && e.lingua === 'it'
          ? conVoce(t('pubblica.origine'), e.origine)
          : riga(e.origine)}
        {e.origineIngredienti
          ? conVoce(e.origineIngredienti.voce, e.origineIngredienti.testo)
          : null}
      </>
    ),
    operatore: (
      <>
        {riga(e.operatore)}
        {e.importatore ? conVoce(e.importatore.voce, e.importatore.testo) : null}
      </>
    ),
    stabilimento: e.stabilimento ? conVoce(t('stabilimentoInEtichetta'), e.stabilimento) : null,
    marchio: e.marchio ? (
      <p
        className={`flex flex-col items-center justify-center self-start rounded-[50%] border border-current whitespace-nowrap ${
          a ? '' : 'my-1 min-w-20 px-4 py-1 text-[0.85em] leading-tight'
        }`}
        style={
          a
            ? {
                height: mm(11),
                minWidth: mm(17),
                padding: '0 3mm',
                fontSize: pt(7),
                lineHeight: 1.1,
              }
            : undefined
        }
      >
        <span>{e.marchio.paese}</span>
        <span>{e.marchio.numero}</span>
        <span>{SIGLA_UNIONE}</span>
      </p>
    ) : null,
    codice: e.codice ? (
      <p className="mt-1 break-all font-mono text-[0.85em]">
        <span className="font-sans font-medium">{t(`codici.${e.codice.tipo}`)}:</span>{' '}
        {e.codice.testo}
        <span className="block font-sans text-neutro-700">{t('codiceNelPdf')}</span>
      </p>
    ) : null,
  };
  const indicazioni = ordineDiStampa(layout.ordine, e.mercato).map((b) => (
    <Fragment key={b}>{blocchi[b]}</Fragment>
  ));
  return (
    <section
      className={`flex flex-col gap-1 rounded-md bg-superficie tema-chiaro ${
        a ? 'min-w-0' : 'max-w-md border border-dashed border-neutro-700 p-3'
      }`}
      style={a ? undefined : { fontSize: `${String((0.875 * layout.scala) / 100)}rem` }}
      aria-labelledby="anteprima-etichetta"
    >
      <h3 id="anteprima-etichetta" className="sr-only">
        {t('anteprima')}
      </h3>
      {a ? (
        // Una confezione larga può superare la colonna: si scorre, la misura resta quella vera.
        <div
          role="group"
          aria-label={t('misure.vera')}
          tabIndex={0}
          className="overflow-x-auto p-1"
        >
          <div
            lang={e.lingua}
            className="flex flex-col outline-1 outline-dashed outline-neutro-700"
            style={{
              width: mm(a.larghezzaMm),
              height: mm(a.altezzaMm),
              padding: mm(a.margineMm),
              gap: mm(1),
              fontFamily: 'Arial, sans-serif',
              fontSize: pt(a.pt),
              lineHeight: 1.25,
            }}
          >
            {indicazioni}
          </div>
        </div>
      ) : (
        <div lang={e.lingua} className="flex flex-col gap-1">
          {indicazioni}
        </div>
      )}
      {e.mancanze.length > 0 ? (
        <p className={`mt-2 font-medium text-stato-attenzione ${a ? 'px-1 text-sm' : ''}`}>
          {t('mancano')} {e.mancanze.map((m) => t(`mancanze.${m}`)).join('; ')}
        </p>
      ) : null}
    </section>
  );
}
