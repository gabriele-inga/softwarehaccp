import { classi, IndicatoreStato, RiquadroIcona, Scheletro } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { Plus, Settings2 } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { TIPO_TUTTI } from './ricerca.js';
import {
  aspettoTipo,
  ASPETTO_TUTTI,
  type AspettoTipo,
  type ConteggioTipo,
  type SchedaTipo,
} from './tipi.js';

/** Collegamento che copre la card (tutta cliccabile, un solo nome accessibile). */
const copri =
  'absolute inset-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento';

const classeGriglia =
  'grid grid-cols-2 gap-2 md:grid-cols-[repeat(auto-fill,minmax(10.75rem,1fr))] md:gap-4';

/**
 * Card di un tipo (linee guida §7.3, «card di categoria»): riquadro dell'icona, nome, numero di
 * documenti e, se serve, le etichette di stato «scaduti» (rosso, ✕) e «in scadenza» (giallo, !).
 * Il tipo senza documenti resta visibile ma attenuato: a chi può scrivere dice di caricare il
 * primo. Tutta la card apre l'elenco del tipo.
 */
function CardTipo({
  tenantId,
  tipo,
  nome,
  aspetto,
  conteggio,
  invito,
}: {
  tenantId: string;
  tipo: string;
  nome: string;
  aspetto: AspettoTipo;
  conteggio: ConteggioTipo;
  /** Chi guarda può caricare documenti. */
  invito: boolean;
}) {
  const { t } = useTranslation('documenti');
  const vuoto = conteggio.totale === 0;
  const quanti = vuoto ? t('nessunDocumento') : t('conteggio', { count: conteggio.totale });
  const scaduti = conteggio.scaduti > 0 ? t('perTipo.scaduti', { count: conteggio.scaduti }) : null;
  const inScadenza =
    conteggio.inScadenza > 0 ? t('perTipo.inScadenza', { count: conteggio.inScadenza }) : null;
  const { Icona } = aspetto;

  return (
    <li
      data-tipo={aspetto.id}
      data-vuoto={vuoto ? '' : undefined}
      className={classi(
        'scheda-viva relative flex min-w-0 flex-col gap-2.5 rounded-lg p-3 md:gap-3 md:p-4',
        vuoto
          ? 'border border-dashed border-bordo-controllo/70 bg-superficie/35'
          : 'bg-superficie shadow-scheda',
      )}
    >
      <RiquadroIcona
        colore={aspetto.colore}
        dimensione="grande"
        className={classi(
          'max-md:size-9.5 max-md:[&>svg]:size-[1.1875rem]',
          vuoto && 'bg-neutro-200/70 text-neutro-600 shadow-none',
        )}
      >
        <Icona />
      </RiquadroIcona>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="text-titolo-scheda [overflow-wrap:anywhere]">{nome}</h3>
        <p className="text-sm text-neutro-600 tabular-nums">{quanti}</p>
      </div>
      {scaduti || inScadenza ? (
        <div className="mt-auto flex flex-wrap gap-1.5">
          {scaduti ? (
            <IndicatoreStato stato="critico" className="px-2 text-xs">
              {scaduti}
            </IndicatoreStato>
          ) : null}
          {inScadenza ? (
            <IndicatoreStato stato="attenzione" className="px-2 text-xs">
              {inScadenza}
            </IndicatoreStato>
          ) : null}
        </div>
      ) : null}
      {vuoto && invito ? (
        <p className="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-accento">
          <Plus aria-hidden="true" className="size-4" />
          {t('perTipo.invito')}
        </p>
      ) : null}
      <Link
        to="/t/$tenantId/documenti"
        params={{ tenantId }}
        search={{ tipo }}
        aria-label={t('perTipo.nomeCard', {
          nome,
          dettaglio: [quanti, scaduti, inScadenza].filter(Boolean).join(', '),
        })}
        className={copri}
      />
    </li>
  );
}

/**
 * F-263: «Per tipo». Una card per ogni categoria dell'azienda, preceduta da «Tutti i documenti».
 * Su telefono due colonne; su desktop quante ne stanno. Finché categorie e documenti non
 * arrivano, al loro posto ci sono le sagome.
 */
export function CardTipi({
  tenantId,
  schede,
  tutti,
  inAttesa,
  scrive,
  gestisce,
}: {
  tenantId: string;
  schede: readonly SchedaTipo[];
  tutti: ConteggioTipo;
  inAttesa: boolean;
  scrive: boolean;
  /** Chi gestisce i documenti arriva da qui alle categorie (i tipi li decide l'azienda). */
  gestisce: boolean;
}) {
  const { t } = useTranslation('documenti');
  const { t: tAltro } = useTranslation('altro');
  const { t: tComune } = useTranslation('comune');
  const idTitolo = useId();

  return (
    <section aria-labelledby={idTitolo} className="flex min-w-0 flex-col gap-2 md:gap-3">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 px-0.5">
        <h2 id={idTitolo} className="text-titolo-sezione">
          {t('perTipo.titolo')}
        </h2>
        {gestisce ? (
          <Link
            to="/t/$tenantId/impostazioni/categorie-documento"
            params={{ tenantId }}
            className="inline-flex min-h-tocco items-center gap-1.5 rounded-md text-sm font-semibold text-accento hover:text-accento-scuro focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-8"
          >
            <Settings2 aria-hidden="true" className="size-4" />
            {tAltro('categorieDocumento')}
          </Link>
        ) : null}
      </div>
      {inAttesa ? (
        <ul aria-busy="true" className={classeGriglia}>
          <li className="sr-only">{tComune('caricamento')}</li>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <li
              key={i}
              aria-hidden="true"
              className="flex flex-col gap-3 rounded-lg bg-superficie p-3 shadow-scheda md:p-4"
            >
              <Scheletro className="size-9.5 md:size-11" />
              <Scheletro className="h-4 w-3/4" />
              <Scheletro className="h-3.5 w-1/2" />
            </li>
          ))}
        </ul>
      ) : (
        <ul className={classeGriglia}>
          <CardTipo
            tenantId={tenantId}
            tipo={TIPO_TUTTI}
            nome={t('perTipo.tutti')}
            aspetto={ASPETTO_TUTTI}
            conteggio={tutti}
            invito={false}
          />
          {schede.map((s) => (
            <CardTipo
              key={s.id}
              tenantId={tenantId}
              tipo={s.id}
              nome={s.nome}
              aspetto={aspettoTipo(s.nome)}
              conteggio={s.conteggio}
              invito={scrive}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
