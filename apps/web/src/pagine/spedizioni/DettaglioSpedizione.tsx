import type { Spedizione } from '@haccp/shared';
import { CorpoPannello, PannelloLaterale, Pulsante } from '@haccp/ui';
import { useTranslation } from 'react-i18next';
import { useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';
import { Dato } from '../lotti/comune-elenco.js';
import { dataIt, num } from '../lotti/comune-produzione.js';

/** F-270: dettaglio di una spedizione nel pannello, con l'eliminazione per chi approva (F-205). */
export function DettaglioSpedizione({
  spedizione,
  onChiudi,
  onElimina,
}: {
  spedizione: Spedizione;
  onChiudi: () => void;
  /** Chiede la conferma in un altro pannello; senza, la spedizione non si elimina. */
  onElimina?: (() => void) | undefined;
}) {
  const { t } = useTranslation('spedizioni');
  const testi = useTestiPannello();
  const s = spedizione;
  return (
    <PannelloLaterale
      aperto
      onChiudi={onChiudi}
      titolo={t('titoloDettaglio', { cliente: s.cliente })}
      descrizione={s.citta}
      testi={testi}
    >
      <CorpoPannello className="gap-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Dato etichetta={t('speditaIl')}>{dataIt(s.speditaIl)}</Dato>
          {s.documento ? <Dato etichetta={t('colonne.documento')}>{s.documento}</Dato> : null}
          <Dato etichetta={t('colonne.operatore')}>{s.operatore}</Dato>
          {s.note ? (
            <div className="col-span-2">
              <Dato etichetta={t('note')}>{s.note}</Dato>
            </div>
          ) : null}
        </dl>
        <section className="flex flex-col gap-1.5 border-t border-primario/10 pt-4">
          <h3 className="text-titolo-scheda">{t('righe')}</h3>
          <ul className="flex flex-col divide-y divide-primario/10 text-sm">
            {s.righe.map((r) => (
              <li key={r.lottoProduzioneId} className="flex flex-col py-2">
                <span>
                  {t('riga', {
                    prodotto: r.prodotto,
                    codice: r.codice,
                    quantita: num(r.quantita),
                    unita: r.unita,
                  })}
                </span>
                {r.scadenza ? (
                  <span className="text-neutro-600">
                    {t('scadenzaRiga', { data: dataIt(r.scadenza) })}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
        {onElimina ? (
          <div className="border-t border-primario/10 pt-4">
            <Pulsante
              variante="fantasma"
              className="text-tono-critico hover:bg-tono-critico-sfondo/50"
              onClick={onElimina}
            >
              {t('elimina')}
            </Pulsante>
          </div>
        ) : null}
      </CorpoPannello>
    </PannelloLaterale>
  );
}
