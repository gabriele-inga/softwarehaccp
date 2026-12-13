/** F-231: elementi comuni delle pagine delle procedure operative. */
import type { StatoProcedura } from '@haccp/shared';
import { Badge } from '@haccp/ui';
import { useTranslation } from 'react-i18next';

/** Data (GG/MM/AAAA) di un istante ISO, nel fuso del dispositivo. */
export const dataDi = (iso: string) => new Date(iso).toLocaleDateString('it-IT');

/** Stato del testo di lavoro: bozza (con o senza una versione in vigore) o approvata. */
export function BadgeStatoProcedura({
  stato,
  inVigore,
}: {
  stato: StatoProcedura;
  inVigore: boolean;
}) {
  const { t } = useTranslation('procedure');
  if (stato === 'approvata') return <Badge tono="successo">{t('stati.approvata')}</Badge>;
  return <Badge tono="attenzione">{inVigore ? t('modificheDaApprovare') : t('stati.bozza')}</Badge>;
}
