import type { Documento } from '@haccp/shared';
import { Badge, classi, ElencoRighe, Scheda } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { ChevronRight, Clock } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { formattaData, StatoScadenzaDoc } from './comune.js';

/**
 * Colonne su schermo largo: documento, [tipo], per, versione o caricamento, scadenza, freccia.
 * La colonna del caricamento è più larga, perché porta la data e il nome di chi ha caricato.
 */
const GRIGLIA = {
  tipoVersione:
    'xl:grid-cols-[minmax(10rem,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.3fr)_12rem_1.25rem]',
  tipoCaricato:
    'xl:grid-cols-[minmax(10rem,1.75fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.7fr)_12rem_1.25rem]',
  versione: 'xl:grid-cols-[minmax(10rem,2.6fr)_minmax(0,1fr)_minmax(0,1fr)_12rem_1.25rem]',
  caricato: 'xl:grid-cols-[minmax(10rem,2.2fr)_minmax(0,1fr)_minmax(0,1.6fr)_12rem_1.25rem]',
} as const;

const classeGriglia = 'xl:grid xl:items-center xl:gap-x-3';

/**
 * F-263: elenco dei documenti. Una sola struttura per due forme: su schermo largo righe con le
 * colonne allineate sotto un'intestazione, altrimenti righe con il titolo, una riga di dettaglio
 * e lo stato della scadenza. Ogni riga è il collegamento al documento («Apri …»), descritto dai
 * suoi dettagli per chi usa un lettore di schermo.
 */
export function ElencoDocumenti({
  tenantId,
  documenti,
  conTipo,
  quarta,
  nomeSede,
}: {
  tenantId: string;
  documenti: readonly Documento[];
  /** Colonna del tipo: non serve nell'elenco di un solo tipo. */
  conTipo: boolean;
  /** Quarta colonna: la versione in vigore, oppure quando e da chi è stata caricata. */
  quarta: 'versione' | 'caricato';
  /** Nome di una sede dell'ambito, per la colonna «Per». */
  nomeSede: (sedeId: string) => string | undefined;
}) {
  const { t } = useTranslation('documenti');
  const id = useId();
  const griglia = classi(
    classeGriglia,
    GRIGLIA[conTipo ? (quarta === 'versione' ? 'tipoVersione' : 'tipoCaricato') : quarta],
  );
  // Sotto la soglia delle colonne i dettagli scorrono come testo, separati da un punto.
  const punto = (
    <span aria-hidden="true" className="xl:hidden">
      {' · '}
    </span>
  );

  return (
    <Scheda spaziatura="nessuno" className="gap-0 overflow-hidden">
      {/* Intestazione delle colonne: decorativa, le righe portano già i loro dettagli. */}
      <div
        aria-hidden="true"
        className={classi(
          'hidden border-b border-primario/10 bg-superficie-tenue/60 px-4 py-2.5 text-xs font-semibold tracking-wide text-neutro-600 uppercase',
          griglia,
        )}
      >
        <span>{t('colonne.documento')}</span>
        {conTipo ? <span>{t('colonne.tipo')}</span> : null}
        <span>{t('colonne.per')}</span>
        <span>{t(`colonne.${quarta}`)}</span>
        <span>{t('colonne.scadenza')}</span>
        <span />
      </div>
      <ElencoRighe className="divide-primario/10">
        {documenti.map((d) => {
          const versione = d.versioneCorrente;
          return (
            <li key={d.id}>
              <Link
                to="/t/$tenantId/documenti/$documentoId"
                params={{ tenantId, documentoId: d.id }}
                aria-label={t('apri', { titolo: d.titolo })}
                aria-describedby={`${id}-${d.id}`}
                className={classi(
                  'flex min-h-tocco w-full items-center gap-3 px-4 py-3 text-left hover:bg-superficie-tenue/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento',
                  griglia,
                )}
              >
                <span
                  id={`${id}-${d.id}`}
                  className="flex min-w-0 flex-1 flex-col items-start gap-1 xl:contents"
                >
                  <span className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere] text-neutro-900">
                    {d.titolo}
                  </span>
                  <span className="block min-w-0 text-sm text-neutro-600 xl:contents">
                    {conTipo ? (
                      <>
                        <span className="xl:[overflow-wrap:anywhere]">{d.categoria.nome}</span>
                        {punto}
                      </>
                    ) : null}
                    <span className="xl:truncate">
                      {d.sedeId ? (nomeSede(d.sedeId) ?? t('diSede')) : t('tuttaAzienda')}
                    </span>
                    {/* Con il tipo la riga sarebbe troppo lunga: versione o caricamento vanno a capo. */}
                    {conTipo ? null : punto}
                    <span
                      className={classi('xl:truncate', conTipo && 'max-xl:mt-0.5 max-xl:block')}
                    >
                      {versione === null ? (
                        <Badge tono="info" icona={<Clock className="size-3" />}>
                          {t('inApprovazioneBreve')}
                        </Badge>
                      ) : quarta === 'versione' ? (
                        t('versione', { n: versione.numero })
                      ) : (
                        t('caricatoDa', {
                          data: formattaData(new Date(versione.caricataIl)),
                          nome: versione.caricataDa.nome,
                        })
                      )}
                    </span>
                  </span>
                  <span className="flex min-w-0 items-center">
                    {d.statoScadenza === 'nessuna' || !d.scadenza ? (
                      <span aria-hidden="true" className="text-sm text-neutro-600 max-xl:hidden">
                        —
                      </span>
                    ) : (
                      <StatoScadenzaDoc stato={d.statoScadenza} scadenza={d.scadenza} compatto />
                    )}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
              </Link>
            </li>
          );
        })}
      </ElencoRighe>
    </Scheda>
  );
}
