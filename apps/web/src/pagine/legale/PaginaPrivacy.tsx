import { schemaInfoLegali } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { PaginaLegale, Sezione } from './comune.js';

const SEZIONI = ['titolare', 'dati', 'finalita', 'conservazione', 'ruoli'] as const;

/** F-083: informativa privacy segnaposto, con i sub-responsabili configurati sull'api. */
export function PaginaPrivacy() {
  const { t } = useTranslation('legale');
  const info = useQuery({
    queryKey: ['info', 'legali'],
    queryFn: ({ signal }) => api.get('/info/legali', schemaInfoLegali, signal),
  });
  const elenco = info.data?.subResponsabili ?? [];
  return (
    <PaginaLegale titolo={t('privacy')}>
      {SEZIONI.map((s) => (
        <Sezione key={s} titolo={t(`privacySezioni.${s}`)}>
          <p>{t(`privacySezioni.${s}Testo`)}</p>
        </Sezione>
      ))}
      <Sezione titolo={t('privacySezioni.subResponsabili')}>
        {info.data && elenco.length === 0 ? (
          <p>{t('privacySezioni.subResponsabiliVuoto')}</p>
        ) : (
          <>
            <p>{t('privacySezioni.subResponsabiliTesto')}</p>
            <ul className="list-disc pl-5">
              {elenco.map((v) => (
                <li key={v.nome}>{t('privacySezioni.subResponsabile', v)}</li>
              ))}
            </ul>
          </>
        )}
      </Sezione>
      <Sezione titolo={t('privacySezioni.diritti')}>
        <p>{t('privacySezioni.dirittiTesto')}</p>
      </Sezione>
      <Sezione titolo={t('privacySezioni.cookie')}>
        <p>{t('privacySezioni.cookieTesto')}</p>
      </Sezione>
    </PaginaLegale>
  );
}
