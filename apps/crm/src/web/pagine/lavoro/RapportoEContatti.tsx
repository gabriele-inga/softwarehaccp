import { IntestazioneScheda, Scheda } from '@haccp/ui';
import type { Ref } from 'react';
import type { SchedaAzienda } from '../../api/schemi.js';
import { Voce } from '../../componenti/Voce.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import { giorno } from '../clienti/testi-riga.js';
import { Contatto } from '../scheda/PrimaDiChiamare.js';
import { Parte } from '../scheda/DatiAzienda.js';
import { ModificaCommerciale } from './Commerciale.js';
import { EtichetteDellAzienda } from './EtichetteAzienda.js';
import { AggiungiReferente, AzioniReferente } from './Referenti.js';

const t = lavoro.commerciale;

/**
 * Ciò che della scheda si può cambiare: rapporto con noi, referenti ed etichette. Sta fuori da
 * «Prima di chiamare», che riparte da capo con i numeri nuovi e chiuderebbe un modulo aperto.
 */
export function RapportoEContatti({
  scheda,
  ref,
}: {
  scheda: SchedaAzienda;
  ref?: Ref<HTMLElement>;
}) {
  const { azienda, commerciale: c, referenti, etichette } = scheda;
  return (
    <section ref={ref} tabIndex={-1} aria-label={t.titolo} className="scroll-mt-24 rounded-lg">
      <Scheda className="gap-5">
        <IntestazioneScheda titolo={t.titolo} />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Voce nome={t.stato}>{it.azienda.statiCommerciali[c.statoCommerciale]}</Voce>
          <Voce nome={t.fineProva}>
            {c.fineProva === null ? it.comune.nonIndicato : giorno(c.fineProva)}
          </Voce>
          <Voce nome={t.assegnatario} className="col-span-2">
            {c.assegnatario === null
              ? t.nessuno
              : c.assegnatario.attivo
                ? c.assegnatario.nome
                : lavoro.comune.nonAttivo(c.assegnatario.nome)}
          </Voce>
        </dl>
        <ModificaCommerciale scheda={scheda} />
        <Parte titolo={lavoro.referenti.titolo}>
          {referenti.length === 0 ? null : (
            <ul aria-label={lavoro.referenti.titolo} className="flex flex-col gap-5">
              {referenti.map((r, n) => (
                // Chi cambia posto resta lo stesso elemento: il suo modulo aperto non si chiude.
                <li key={r.id} className="flex flex-col gap-2">
                  {n === 0 ? (
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="text-base font-semibold">{r.nome}</span>
                      <span className="block text-sm text-neutro-600">
                        {lavoro.referenti.inAlto}
                      </span>
                    </p>
                  ) : (
                    <Contatto referente={r} secondario />
                  )}
                  <AzioniReferente aziendaId={azienda.id} referente={r} />
                </li>
              ))}
            </ul>
          )}
          <AggiungiReferente aziendaId={azienda.id} primo={referenti.length === 0} />
        </Parte>
        <Parte titolo={lavoro.etichette.titolo}>
          <EtichetteDellAzienda aziendaId={azienda.id} etichette={etichette} />
        </Parte>
      </Scheda>
    </section>
  );
}
