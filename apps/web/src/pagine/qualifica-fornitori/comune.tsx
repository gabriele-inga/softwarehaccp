import type { StatoQualifica } from '@haccp/shared';
import { Badge, type Tono } from '@haccp/ui';
import { useTranslation } from 'react-i18next';

const TONI: Record<StatoQualifica, Tono> = {
  da_valutare: 'info',
  qualificato: 'successo',
  qualificato_con_riserva: 'attenzione',
  sospeso: 'critico',
  non_qualificato: 'critico',
};

/** F-232: stato di qualifica deciso dall'azienda (testo sempre presente, non solo il colore). */
export function BadgeStatoQualifica({ stato }: { stato: StatoQualifica }) {
  const { t } = useTranslation('qualificaFornitori');
  return <Badge tono={TONI[stato]}>{t(`stati.${stato}`)}</Badge>;
}
