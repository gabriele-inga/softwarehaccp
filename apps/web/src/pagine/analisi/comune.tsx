/** F-222: pezzi comuni delle analisi di laboratorio (stato della voce, criteri, esiti). */
import type { CriterioAnalisi, EsitoAnalisi, StatoVoceAnalisi } from '@haccp/shared';
import { Badge, type Tono } from '@haccp/ui';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { numeroIt } from '../strumenti/comune.js';

const TONO_STATO: Record<StatoVoceAnalisi, Tono> = {
  non_soddisfacente: 'critico',
  da_valutare: 'attenzione',
  scaduto: 'critico',
  in_scadenza: 'attenzione',
  in_corso: 'successo',
  non_programmato: 'neutro',
};

export const TONO_ESITO: Record<EsitoAnalisi, Tono> = {
  soddisfacente: 'successo',
  accettabile: 'attenzione',
  non_soddisfacente: 'critico',
  da_valutare: 'attenzione',
};

export function BadgeStatoVoce({ stato }: { stato: StatoVoceAnalisi }) {
  const { t } = useTranslation('analisi');
  return (
    <Badge tono={TONO_STATO[stato]} className="self-start">
      {t(`stati.${stato}`)}
    </Badge>
  );
}

export function BadgeEsito({ esito }: { esito: EsitoAnalisi }) {
  const { t } = useTranslation('analisi');
  return (
    <Badge tono={TONO_ESITO[esito]} className="self-start">
      {t(`esiti.${esito}`)}
    </Badge>
  );
}

/** Criterio leggibile (es. "≤ 100 ufc/g", "assente in 25 g"). */
export function testoCriterio(t: TFunction<'analisi'>, c: CriterioAnalisi | null): string {
  if (!c) return t('criterioNessuno');
  if (c.tipo === 'assenza') return t('criterioAssenza', { quantita: c.quantita ?? '' }).trim();
  return c.limiteMassimo == null
    ? t('criterioLimite', { limite: numeroIt(c.limite), unita: c.unita })
    : t('criterioTreClassi', {
        m: numeroIt(c.limite),
        M: numeroIt(c.limiteMassimo),
        unita: c.unita,
      });
}
