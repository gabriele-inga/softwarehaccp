import { Badge, IndicatoreStato, type Stato, type Tono } from '@haccp/ui';
import { Ban, CircleCheck, Hourglass, PauseCircle, type LucideIcon } from 'lucide-react';
import { it } from '../i18n/it.js';
import type { Indicatore, StatoAzienda as Valore } from '../pagine/clienti/ricerca.js';

const STATI: Record<Valore, { tono: Tono; Icona: LucideIcon }> = {
  prova: { tono: 'info', Icona: Hourglass },
  attivo: { tono: 'successo', Icona: CircleCheck },
  sospeso: { tono: 'attenzione', Icona: PauseCircle },
  disdetto: { tono: 'neutro', Icona: Ban },
};

/** Stato dell'azienda: icona e parola, mai solo il colore. */
export function StatoAzienda({ stato }: { stato: Valore }) {
  const { tono, Icona } = STATI[stato];
  return (
    <Badge tono={tono} icona={<Icona className="size-3.5" />}>
      {it.azienda.stati[stato]}
    </Badge>
  );
}

const LIVELLI: Record<Indicatore, Stato> = {
  buono: 'ok',
  da_seguire: 'attenzione',
  a_rischio: 'critico',
  non_valutato: 'neutro',
};

/** Livello di utilizzo: simbolo e parola; il motivo lo scrive accanto chi lo usa. */
export function IndicatoreUtilizzo({
  livello,
}: {
  livello: Exclude<Indicatore, 'non_valutato'> | null;
}) {
  const valore = livello ?? 'non_valutato';
  return <IndicatoreStato stato={LIVELLI[valore]}>{it.azienda.indicatori[valore]}</IndicatoreStato>;
}
