import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useDesktop } from '../useDesktop.js';
import { MenuAzioni, PulsanteAzione, type Azione } from './azioni.js';

/**
 * F-270: azioni nell'intestazione di una pagina di dettaglio o di configurazione, dove una barra
 * strumenti senza ricerca né filtri sarebbe una striscia vuota. Le stesse `Azione` degli elenchi:
 * icone con spiegazione su desktop, menu «⋯» sul telefono; l'azione principale resta un pulsante.
 * Senza azione principale le icone stanno sempre accanto al titolo (`IntestazionePagina`).
 */
export function AzioniPagina({
  azioni = [],
  aiuto,
  children,
}: {
  azioni?: readonly Azione[];
  /** Un `Aiuto`, sempre in vista. */
  aiuto?: ReactNode;
  /** L'azione principale, con il suo testo. */
  children?: ReactNode;
}) {
  const { t } = useTranslation('barraStrumenti');
  const desktop = useDesktop();
  return (
    <span
      data-solo-icone={children ? undefined : ''}
      className="flex items-center gap-2 print:hidden"
    >
      <span className="flex items-center empty:hidden">
        {desktop ? azioni.map((a) => <PulsanteAzione key={a.id} azione={a} />) : null}
        {aiuto}
        {!desktop && azioni.length > 0 ? (
          <MenuAzioni nome={t('altreAzioni')} azioni={azioni} />
        ) : null}
      </span>
      {children}
    </span>
  );
}
