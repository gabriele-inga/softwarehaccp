import { Pulsante } from '@haccp/ui';
import { it } from '../i18n/it.js';
import { AvvisoErrore } from './AvvisoErrore.js';

/** Una lettura non riuscita: che cosa è successo e «Riprova». */
export function ErroreConRiprova({
  errore,
  inCorso,
  onRiprova,
}: {
  errore: unknown;
  inCorso: boolean;
  onRiprova: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-3">
      <AvvisoErrore errore={errore} />
      <Pulsante variante="secondario" disabled={inCorso} onClick={onRiprova}>
        {it.comune.riprova}
      </Pulsante>
    </div>
  );
}
