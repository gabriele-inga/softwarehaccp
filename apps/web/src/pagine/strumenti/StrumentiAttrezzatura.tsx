import { ElencoRighe } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Thermometer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryStrumenti } from '../../api/strumenti.js';
import { VuotoDettaglio } from '../../componenti/dettaglio/Dettaglio.js';
import { classeCollegamentoScheda, SchedaElenco } from '../../componenti/SchedaElenco.js';
import { BadgeStatoStrumento } from './comune.js';

/** F-221: strumenti di misura collegati, nella scheda dell'attrezzatura. */
export function StrumentiAttrezzatura({
  tenantId,
  sedeId,
  attrezzaturaId,
}: {
  tenantId: string;
  sedeId: string;
  attrezzaturaId: string;
}) {
  const { t } = useTranslation('strumenti');
  const elenco = useQuery(queryStrumenti(tenantId, sedeId, attrezzaturaId));
  const strumenti = elenco.data?.strumenti ?? [];
  return (
    <SchedaElenco
      titolo={t('collegati')}
      Icona={Thermometer}
      inAttesa={elenco.isPending}
      errore={elenco.error}
      collegamento={
        <Link
          to="/t/$tenantId/impostazioni/strumenti"
          params={{ tenantId }}
          aria-label={t('gestisci')}
          className={classeCollegamentoScheda}
        >
          {t('gestisciBreve')}
        </Link>
      }
    >
      {elenco.isSuccess && strumenti.length === 0 ? (
        <VuotoDettaglio>{t('nessunCollegato')}</VuotoDettaglio>
      ) : null}
      <ElencoRighe className="divide-primario/10 empty:hidden">
        {strumenti.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-3 px-4 pb-2 md:py-1">
            <Link
              to="/t/$tenantId/strumenti/$sedeId/$strumentoId"
              params={{ tenantId, sedeId, strumentoId: s.id }}
              className="min-h-tocco min-w-0 flex-1 content-center font-medium [overflow-wrap:anywhere] text-accento hover:underline md:min-h-9 md:text-sm"
            >
              {s.nome}
            </Link>
            {s.attivo ? (
              // L’etichetta si allinea da sé in alto: qui sta al centro della riga.
              <span className="flex">
                <BadgeStatoStrumento stato={s.stato} />
              </span>
            ) : null}
          </li>
        ))}
      </ElencoRighe>
    </SchedaElenco>
  );
}
