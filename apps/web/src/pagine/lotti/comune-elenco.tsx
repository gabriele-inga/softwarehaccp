/** F-270: pezzi comuni degli elenchi di «Produzione e lotti» e dei loro pannelli. */
import { CampoTesto, classi, classiRigaElenco, Pulsante } from '@haccp/ui';
import { ChevronRight, Search } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

/** Riga sotto il titolo: la sede, se l'elenco è della sede, e quante voci si vedono. */
export function SottotitoloElenco({
  sede,
  conteggio,
}: {
  sede?: string | undefined;
  conteggio: string | null;
}) {
  return (
    <>
      {sede}
      {sede && conteggio ? <span aria-hidden="true"> · </span> : null}
      {/* Sempre presente: i lettori di schermo annunciano il numero quando cambia. */}
      <span role="status" className="tabular-nums">
        {conteggio}
      </span>
    </>
  );
}

/** Una voce della `dl` di un pannello di dettaglio. */
export function Dato({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-sm text-neutro-600">{etichetta}</dt>
      <dd className="font-medium [overflow-wrap:anywhere] tabular-nums md:text-sm">{children}</dd>
    </div>
  );
}

/**
 * F-143 e F-206: la ricerca in testa alle pagine di tracciabilità. Etichetta e aiuto sopra, campo e
 * pulsante su una riga; resta al suo posto anche con un lotto aperto, così la ricerca successiva
 * parte da lì.
 */
export function ModuloRicerca({
  etichetta,
  azione,
  iniziale,
  aiuto,
  onCerca,
}: {
  etichetta: string;
  azione: string;
  /** La ricerca già fatta, dall'URL. */
  iniziale: string;
  /** Un `Aiuto` con la spiegazione della pagina. */
  aiuto: ReactNode;
  onCerca: (testo: string) => void;
}) {
  const id = useId();
  const [testo, setTesto] = useState(iniziale);
  return (
    <form
      noValidate
      role="search"
      className="flex flex-col rounded-lg bg-superficie px-3 pt-1 pb-3 shadow-scheda md:px-4 md:pt-2 md:pb-4"
      onSubmit={(e) => {
        e.preventDefault();
        onCerca(testo.trim());
      }}
    >
      <div className="flex items-center justify-between gap-2 md:max-w-2xl">
        <label htmlFor={id} className="min-w-0 font-medium md:text-sm">
          {etichetta}
        </label>
        {aiuto}
      </div>
      <div className="flex items-center gap-2 md:max-w-2xl">
        <CampoTesto
          id={id}
          type="search"
          className="min-w-0 flex-1"
          value={testo}
          onChange={(e) => {
            setTesto(e.target.value);
          }}
        />
        <Pulsante type="submit" className="shrink-0">
          <Search aria-hidden="true" className="size-4" />
          {azione}
        </Pulsante>
      </div>
    </form>
  );
}

/** Classi di una riga che porta a un'altra scheda, con `ContenutoVoce` dentro il collegamento. */
export const classeVoceCollegata = classi(classiRigaElenco, 'md:min-h-11 md:py-2');

/** Nome della voce, una riga di dettagli, lo stato se c'è e la freccia. */
export function ContenutoVoce({
  nome,
  dettaglio,
  stato,
}: {
  nome: string;
  dettaglio?: string;
  stato?: ReactNode;
}) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold [overflow-wrap:anywhere] text-accento md:text-sm">
          {nome}
        </span>
        {dettaglio ? <span className="text-sm text-neutro-600">{dettaglio}</span> : null}
      </span>
      {stato}
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
    </>
  );
}

/** Classe aggiunta al body durante la stampa: resta visibile solo ciò che ha `print:visible`. */
const CLASSE_BODY_STAMPA = 'print:invisible';

/** Stampa solo il report o la tabella della pagina, senza guscio, filtri e comandi. */
export function stampaSoloContenuto() {
  document.body.classList.add(CLASSE_BODY_STAMPA);
  try {
    window.print();
  } finally {
    document.body.classList.remove(CLASSE_BODY_STAMPA);
  }
}
