import { schemaCodiceDueFattori, type DatiCodiceDueFattori } from '@haccp/shared';
import { useState, type FormEvent } from 'react';
import { Campo } from '../componenti/Campo.js';
import { erroriLocali, InviaModulo, valoriModulo, type ErroriCampi } from './accesso/comune.js';

/** Modulo con il solo campo `codice`, validato con lo schema dell'api. */
export function ModuloCodice({
  etichetta,
  testo,
  testoInCorso,
  inCorso,
  onCodice,
}: {
  etichetta: string;
  testo: string;
  testoInCorso: string;
  inCorso: boolean;
  onCodice: (dati: DatiCodiceDueFattori) => void;
}) {
  const [campi, setCampi] = useState<ErroriCampi>({});
  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const esito = erroriLocali(schemaCodiceDueFattori, valoriModulo(e.currentTarget));
    if ('codice' in esito && typeof esito.codice === 'string') {
      setCampi({});
      onCodice(esito as DatiCodiceDueFattori);
    } else {
      setCampi(esito as ErroriCampi);
    }
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4">
      <Campo
        etichetta={etichetta}
        name="codice"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        errori={campi['codice']}
      />
      <InviaModulo inCorso={inCorso} testo={testo} testoInCorso={testoInCorso} />
    </form>
  );
}
