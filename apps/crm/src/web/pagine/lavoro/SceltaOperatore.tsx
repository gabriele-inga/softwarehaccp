import { useQuery } from '@tanstack/react-query';
import { queryOperatori } from '../../api/query.js';
import { CampoScelta } from '../../componenti/Modulo.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';

/**
 * A chi affidare qualcosa: solo gli operatori attivi, più chi è già scritto anche se non lo è più
 * (il servizio lo lascia, ma non lo accetta come scelta nuova).
 */
export function SceltaOperatore({
  etichetta,
  valore,
  attuale,
  nessuno,
  onCambia,
}: {
  etichetta: string;
  valore: string;
  attuale: { id: string; nome: string } | null;
  /** Testo della voce vuota; senza, una persona ci vuole. */
  nessuno?: string;
  onCambia: (id: string) => void;
}) {
  const operatori = useQuery(queryOperatori);
  const elenco = operatori.data?.operatori ?? [];
  const attivi = elenco.filter((o) => o.attivo);
  const fuori = attuale && !attivi.some((o) => o.id === attuale.id) ? attuale : null;
  return (
    <CampoScelta
      etichetta={etichetta}
      value={valore}
      errore={operatori.error ? lavoro.promemoria.senzaOperatori : undefined}
      aiuto={operatori.isPending ? it.comune.caricamento : undefined}
      onChange={(e) => {
        onCambia(e.target.value);
      }}
    >
      {nessuno === undefined ? null : <option value="">{nessuno}</option>}
      {fuori ? (
        <option value={fuori.id}>
          {operatori.data ? lavoro.comune.nonAttivo(fuori.nome) : fuori.nome}
        </option>
      ) : null}
      {attivi.map((o) => (
        <option key={o.id} value={o.id}>
          {o.nome}
        </option>
      ))}
    </CampoScelta>
  );
}
