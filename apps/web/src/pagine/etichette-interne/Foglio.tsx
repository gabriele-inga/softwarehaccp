import type { EtichettaInterna } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useRistampaEtichette } from '../../api/etichette-interne.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk } from '../accesso/comune.js';
import { Etichetta } from './Etichetta.js';
import { FoglioStampa } from './formati.js';

/** In stampa si vede solo il foglio delle etichette (classe aggiunta al body). */
const CLASSE_BODY_STAMPA = 'print:invisible';

/** Stampa registrata da mandare alla stampante, con i posti da saltare sul primo foglio. */
export interface Stampata {
  e: EtichettaInterna;
  salta: number;
}

/**
 * Foglio da stampare: tutte le copie nel formato scelto; a schermo l'avviso e il pulsante per
 * stampare di nuovo, che registra una ristampa (F-145: ogni stampa lascia traccia).
 */
export function Foglio({
  tenantId,
  e,
  salta,
  scrive,
  onStampata,
}: Stampata & {
  tenantId: string;
  scrive: boolean;
  onStampata: (s: Stampata) => void;
}) {
  const { t } = useTranslation('etichetteInterne');
  const tf = useTranslation('formatiStampa').t;
  const ristampa = useRistampaEtichette(tenantId, e.sedeId);
  // Una sola finestra di stampa anche con il doppio montaggio di StrictMode in sviluppo.
  const stampato = useRef(false);
  useEffect(() => {
    document.body.classList.add(CLASSE_BODY_STAMPA);
    if (!stampato.current) {
      stampato.current = true;
      window.print();
    }
    return () => {
      document.body.classList.remove(CLASSE_BODY_STAMPA);
    };
  }, []);
  return (
    <section className="flex flex-col gap-2">
      <AvvisoOk>
        {e.ristampaDi ? tf('ristampa.fatta', { n: e.copie }) : t('registrate', { n: e.copie })}
      </AvvisoOk>
      {ristampa.error ? <AvvisoErrore errore={ristampa.error} /> : null}
      {scrive ? (
        <Pulsante
          variante="secondario"
          className="self-start"
          disabled={ristampa.isPending}
          onClick={() => {
            ristampa.mutate(
              { etichettaId: e.id, copie: e.copie, formatoId: e.formato?.id ?? null },
              {
                onSuccess: (nuova) => {
                  onStampata({ e: nuova, salta });
                },
              },
            );
          }}
        >
          {t('ristampa')}
        </Pulsante>
      ) : null}
      <FoglioStampa
        formato={e.formato}
        copie={e.copie}
        salta={salta}
        etichetta={(compatta) => <Etichetta e={e} compatta={compatta} />}
      />
    </section>
  );
}
