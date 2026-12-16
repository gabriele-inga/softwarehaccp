import { Pulsante } from './Pulsante.js';

/** Testi della domanda «Vuoi uscire senza salvare?»: le primitive non ne hanno di propri. */
export interface TestiUscita {
  /** Domanda mostrata se si chiude con dati non salvati, e che cosa succede. */
  conferma: string;
  spiegazione: string;
  /** Torna al modulo. */
  resta: string;
  /** Chiude e perde i dati. */
  esci: string;
}

/**
 * Domanda che sale dal basso sopra un pannello o una finestra quando si chiude con dati non
 * salvati (F-270). Chi la contiene è `relative` (o un `<dialog>`) e rende inerte il resto.
 */
export function DomandaUscita({
  id,
  testi,
  onEsci,
  onResta,
}: {
  id: string;
  testi: TestiUscita;
  onEsci: () => void;
  onResta: () => void;
}) {
  return (
    <div className="absolute inset-0 z-20 flex animate-dissolvenza flex-col justify-end bg-velo">
      <div
        role="alertdialog"
        aria-labelledby={`${id}-conferma`}
        aria-describedby={`${id}-spiegazione`}
        className="flex animate-comparsa flex-col gap-3 rounded-t-xl bg-superficie px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-pannello motion-reduce:animate-dissolvenza md:px-5"
      >
        <div className="flex flex-col gap-1">
          <p id={`${id}-conferma`} className="text-titolo-scheda">
            {testi.conferma}
          </p>
          <p id={`${id}-spiegazione`} className="text-sm text-neutro-600">
            {testi.spiegazione}
          </p>
        </div>
        <div className="flex flex-col justify-end gap-2 md:flex-row">
          <Pulsante variante="critico" onClick={onEsci}>
            {testi.esci}
          </Pulsante>
          <Pulsante
            // La scelta che non perde nulla riceve il focus e resta la più vicina al pollice.
            autoFocus
            variante="secondario"
            onClick={onResta}
          >
            {testi.resta}
          </Pulsante>
        </div>
      </div>
    </div>
  );
}
