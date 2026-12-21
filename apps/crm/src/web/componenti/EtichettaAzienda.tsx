import { Badge, type Tono } from '@haccp/ui';
import { Tag } from 'lucide-react';
import type { Etichetta } from '../api/schemi.js';

const TONI: readonly Tono[] = ['successo', 'attenzione', 'critico', 'info', 'neutro'];

/** Un'etichetta nostra con il suo colore; un colore sconosciuto è neutro. */
export function EtichettaAzienda({ etichetta: e }: { etichetta: Etichetta }) {
  return (
    <Badge
      tono={TONI.find((tono) => tono === e.colore) ?? 'neutro'}
      icona={<Tag className="size-3" />}
    >
      {e.nome}
    </Badge>
  );
}
