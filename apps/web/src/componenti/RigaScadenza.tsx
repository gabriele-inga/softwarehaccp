import type { Scadenza } from '@haccp/shared';
import { classi, classiRigaElenco, IndicatoreStato, RiquadroIcona } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import {
  FileText,
  FlaskConical,
  Gauge,
  GraduationCap,
  ShieldCheck,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Data `YYYY-MM-DD` in formato italiano senza passare dal fuso orario. */
const dataIt = (d: string) => d.split('-').reverse().join('/');

export const ICONE_SCADENZA: Record<Scadenza['tipo'], LucideIcon> = {
  documento: FileText,
  manutenzione: Wrench,
  formazione: GraduationCap,
  strumento: Gauge,
  riesame: ShieldCheck,
  analisi: FlaskConical,
};

/**
 * Collegamento alla pagina della scadenza secondo il tipo: documento (F-057), scheda
 * dell'attrezzatura per le manutenzioni (F-157), attestati di formazione (F-059), strumento di
 * misura (F-221), voce del piano delle analisi (F-222), riesame del piano (F-228).
 */
function CollegamentoScadenza({
  tenantId,
  scadenza: s,
  children,
}: {
  tenantId: string;
  scadenza: Scadenza;
  children: ReactNode;
}) {
  const className = classi(classiRigaElenco, 'justify-start');
  if (s.tipo === 'manutenzione' && s.attrezzaturaId && s.sedeId)
    return (
      <Link
        to="/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId"
        params={{ tenantId, sedeId: s.sedeId, attrezzaturaId: s.attrezzaturaId }}
        className={className}
      >
        {children}
      </Link>
    );
  if (s.tipo === 'strumento' && s.sedeId)
    return (
      <Link
        to="/t/$tenantId/strumenti/$sedeId/$strumentoId"
        params={{ tenantId, sedeId: s.sedeId, strumentoId: s.id }}
        className={className}
      >
        {children}
      </Link>
    );
  if (s.tipo === 'analisi' && s.sedeId)
    return (
      <Link
        to="/t/$tenantId/analisi/$sedeId/$voceId"
        params={{ tenantId, sedeId: s.sedeId, voceId: s.id }}
        className={className}
      >
        {children}
      </Link>
    );
  if (s.tipo === 'riesame')
    return (
      <Link
        to="/t/$tenantId/piano/$pianoId/riesame"
        params={{ tenantId, pianoId: s.id }}
        className={className}
      >
        {children}
      </Link>
    );
  if (s.tipo === 'formazione')
    return (
      <Link to="/t/$tenantId/formazione" params={{ tenantId }} className={className}>
        {children}
      </Link>
    );
  if (s.tipo === 'documento')
    return (
      <Link
        to="/t/$tenantId/documenti/$documentoId"
        params={{ tenantId, documentoId: s.id }}
        className={className}
      >
        {children}
      </Link>
    );
  // Tipo senza una pagina propria da qui: l'elenco completo è in Documenti.
  return (
    <Link to="/t/$tenantId/documenti" params={{ tenantId }} className={className}>
      {children}
    </Link>
  );
}

/**
 * Riga di una scadenza unificata (cruscotto F-262, Documenti F-263): riquadro dell'icona del
 * tipo, titolo, tipo in piccolo e la data in etichetta di stato, rosso con ✕ se già passata e
 * giallo con ! se in arrivo. Tutta la riga è il collegamento alla sua pagina. Va dentro un `<li>`
 * di `ElencoRighe`. Nel cruscotto il titolo sta su una riga; con `titoloIntero` va a capo (in
 * Documenti, dove l'elenco è quello completo).
 */
export function RigaScadenza({
  tenantId,
  scadenza: s,
  titoloIntero = false,
}: {
  tenantId: string;
  scadenza: Scadenza;
  titoloIntero?: boolean;
}) {
  const { t } = useTranslation('dashboard');
  const Icona = ICONE_SCADENZA[s.tipo];
  return (
    <CollegamentoScadenza tenantId={tenantId} scadenza={s}>
      <RiquadroIcona colore="ambra" dimensione="piccolo">
        <Icona />
      </RiquadroIcona>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={classi(
            'text-sm font-semibold',
            titoloIntero ? '[overflow-wrap:anywhere]' : 'truncate',
          )}
        >
          {s.titolo}
        </span>
        <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="text-xs text-neutro-600">{t(`inScadenza.tipi.${s.tipo}`)}</span>
          {s.stato === 'scaduto' ? (
            <IndicatoreStato stato="critico" className="px-2 text-xs">
              {t('inScadenza.scaduto', { data: dataIt(s.scadenza) })}
            </IndicatoreStato>
          ) : (
            <IndicatoreStato stato="attenzione" className="px-2 text-xs">
              {t('inScadenza.scade', { data: dataIt(s.scadenza) })}
            </IndicatoreStato>
          )}
        </span>
      </span>
    </CollegamentoScadenza>
  );
}
