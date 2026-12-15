import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  IllustrazioneModelli,
  IllustrazionePiano,
  IllustrazioneScrittura,
  IllustrazioneStampa,
  type ProprietaIllustrazione,
} from '../../componenti/illustrazioni/index.js';

/** Gli strumenti portano a pagine con il solo `$tenantId`: al `Link` basta un percorso tipo. */
type PercorsoAzienda = '/t/$tenantId/moduli';

/** Collegamento che copre la card: il nome accessibile è quello dello strumento, e basta. */
const copri =
  'absolute inset-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento';

interface Strumento {
  id: 'manuale' | 'modelli' | 'moduli' | 'scrivi';
  nome: string;
  to: PercorsoAzienda;
  Illustrazione: (p: ProprietaIllustrazione) => ReactNode;
}

/**
 * F-263: «Strumenti». Le pagine che prima erano una fila di pulsanti nell'intestazione, come card
 * con una piccola illustrazione, il nome e una riga che dice a che cosa servono: manuale HACCP,
 * modelli di documento, moduli da stampare (a chi può esportare, come nel menu) e il documento
 * scritto nel software (a chi può scrivere). I nomi dei collegamenti sono quelli di sempre.
 */
export function Strumenti({
  tenantId,
  scrive,
  esporta,
}: {
  tenantId: string;
  scrive: boolean;
  esporta: boolean;
}) {
  const { t } = useTranslation('documenti');
  const { t: tTesti } = useTranslation('testi');
  const idTitolo = useId();
  const strumenti: Strumento[] = [
    {
      id: 'manuale',
      nome: t('manualeHaccp'),
      to: '/t/$tenantId/documenti/manuale' as PercorsoAzienda,
      Illustrazione: IllustrazionePiano,
    },
    {
      id: 'modelli',
      nome: t('modelli'),
      to: '/t/$tenantId/documenti/modelli' as PercorsoAzienda,
      Illustrazione: IllustrazioneModelli,
    },
    ...(esporta
      ? [
          {
            id: 'moduli' as const,
            nome: t('moduli'),
            to: '/t/$tenantId/moduli' as const,
            Illustrazione: IllustrazioneStampa,
          },
        ]
      : []),
    // F-238 (corsia A): documento scritto nel software.
    ...(scrive
      ? [
          {
            id: 'scrivi' as const,
            nome: tTesti('scrivi'),
            to: '/t/$tenantId/documenti/scrivi' as PercorsoAzienda,
            Illustrazione: IllustrazioneScrittura,
          },
        ]
      : []),
  ];

  return (
    <section aria-labelledby={idTitolo} className="flex min-w-0 flex-col gap-2 md:gap-3">
      <h2 id={idTitolo} className="px-0.5 text-titolo-sezione">
        {t('strumenti.titolo')}
      </h2>
      <ul className="grid gap-2 md:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] md:gap-4">
        {strumenti.map(({ id, nome, to, Illustrazione }) => (
          <li
            key={id}
            data-strumento={id}
            // Telefono: illustrazione a sinistra. Desktop: illustrazione in alto su una fascia
            // tenue, come le card di suggerimento del cruscotto.
            className="scheda-viva relative flex min-w-0 items-center gap-3 overflow-hidden rounded-lg bg-superficie p-3 shadow-scheda md:flex-col md:items-stretch md:gap-0 md:p-0"
          >
            <div className="flex shrink-0 items-center md:bg-primario/6 md:px-4 md:py-1.5">
              <Illustrazione className="w-[4.5rem] md:w-24" />
            </div>
            <div className="flex min-w-0 flex-col gap-0.5 md:px-4 md:pt-3 md:pb-4">
              <h3 className="flex items-center gap-1.5 text-titolo-scheda">
                {nome}
                <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-accento" />
              </h3>
              <p className="text-sm text-neutro-600">{t(`strumenti.${id}`)}</p>
            </div>
            <Link to={to} params={{ tenantId }} aria-label={nome} className={copri} />
          </li>
        ))}
      </ul>
    </section>
  );
}
