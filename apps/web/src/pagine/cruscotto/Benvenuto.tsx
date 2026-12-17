import { classi, RiquadroIcona, Scheletro } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto, querySessione } from '../../api/query.js';
import { useDesktop } from '../../componenti/useDesktop.js';
import { azioniConsentite, type AzioneRapida, type IdAzione } from './azioni.js';
import { fasciaOraria, fraseDelGiorno, type NumeriDelGiorno } from './saluto.js';

/** Le azioni rapide hanno solo `$tenantId` come parametro: al `Link` basta un percorso tipo. */
type PercorsoAzienda = '/t/$tenantId/oggi';

const classePulsanteBanner =
  'inline-flex min-h-[2.625rem] items-center gap-2 rounded-[0.8125rem] px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-150 ease-uscita focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-barra-testo';

/** Pulsanti dentro il banner (desktop): il primo è l'azione principale, bianco; gli altri in vetro scuro. */
function AzioniBanner({ tenantId, azioni }: { tenantId: string; azioni: readonly AzioneRapida[] }) {
  const { t } = useTranslation('dashboard');
  return (
    <ul className="mt-5 flex flex-wrap gap-2.5">
      {azioni.map((a, i) => (
        <li key={a.id}>
          <Link
            to={a.to as PercorsoAzienda}
            params={{ tenantId }}
            className={classi(
              classePulsanteBanner,
              i === 0
                ? 'bg-barra-testo/95 text-barra shadow-[0_8px_18px_-10px_rgb(16_41_74/0.6)] hover:bg-barra-testo'
                : 'vetro-scuro text-barra-testo hover:[--vetro-scuro-opacita:0.44]',
            )}
          >
            <a.Icona aria-hidden="true" className="size-[1.125rem]" />
            {t(`azioni.${a.id}.estesa`)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Griglia di riquadri con icona (telefono): quattro per riga, ognuno alto più di 48 px. */
function GrigliaAzioni({
  tenantId,
  azioni,
}: {
  tenantId: string;
  azioni: readonly AzioneRapida[];
}) {
  const { t } = useTranslation('dashboard');
  const idTitolo = useId();
  return (
    <section aria-labelledby={idTitolo} data-giro="azioni" className="flex flex-col gap-2">
      <h2
        id={idTitolo}
        className="px-0.5 text-xs font-bold tracking-[0.08em] text-neutro-600 uppercase"
      >
        {t('azioni.titolo')}
      </h2>
      <ul className="grid grid-cols-4 gap-2">
        {azioni.map((a) => (
          <li key={a.id} className="min-w-0">
            <Link
              to={a.to as PercorsoAzienda}
              params={{ tenantId }}
              className="flex h-full min-h-[5.25rem] flex-col items-center gap-1.5 rounded-lg bg-superficie px-0.5 pt-2.5 pb-2 text-center text-xs leading-[1.2] font-semibold text-neutro-900 shadow-scheda transition-colors duration-150 ease-uscita focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento active:bg-superficie-tenue"
            >
              <RiquadroIcona colore={a.colore}>
                <a.Icona />
              </RiquadroIcona>
              <span className="max-w-full text-balance hyphens-auto">
                {t(`azioni.${a.id}.breve`)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * F-262: apertura della pagina iniziale. Banner a sfumatura con il saluto per fascia oraria e una
 * frase con i numeri veri del giorno; le azioni rapide filtrate dai permessi stanno nel banner su
 * desktop e in una griglia di riquadri su telefono (una sola copia nel documento).
 */
export function Benvenuto({
  tenantId,
  numeri,
  inAttesa,
  escluse,
}: {
  tenantId: string;
  numeri: NumeriDelGiorno;
  /** I numeri stanno ancora arrivando: al posto della frase c'è una sagoma. */
  inAttesa: boolean;
  /** Azioni da non offrire (es. «Controlli di oggi» quando la pagina è già quella). */
  escluse?: readonly IdAzione[];
}) {
  const { t } = useTranslation('dashboard');
  const { t: tComune } = useTranslation('comune');
  const idSaluto = useId();
  const desktop = useDesktop();
  const sessione = useQuery(querySessione);
  const contesto = useQuery(queryContesto(tenantId));
  const azioni = azioniConsentite(contesto.data, escluse);
  const nelBanner = azioni.filter((a) => a.nelBanner);
  const nome = sessione.data?.utente.nome;
  const saluto = t(`saluti.${fasciaOraria(new Date())}`);
  const frase = fraseDelGiorno(t, numeri);

  return (
    <>
      <section
        aria-labelledby={idSaluto}
        data-testid="benvenuto"
        data-giro="benvenuto"
        // F-270: qui si richiude la schermata di caricamento.
        data-arrivo-avvio=""
        className="banner px-4 pt-4 pb-4 md:px-7 md:pt-6 md:pb-7"
      >
        <h2
          id={idSaluto}
          className="max-w-[88%] text-xl/7 font-[750] tracking-tight md:text-titolo-banner"
        >
          {nome ? t('salutoConNome', { saluto, nome }) : saluto}
        </h2>
        {frase ? (
          <p className="mt-1 max-w-3xl text-sm text-barra-testo/90 md:mt-1.5 md:text-[0.90625rem] md:leading-[1.375rem]">
            {frase}
          </p>
        ) : inAttesa ? (
          <p className="mt-2 md:mt-2.5" aria-busy="true">
            <span className="sr-only">{tComune('caricamento')}</span>
            <Scheletro className="h-4 w-64 max-w-[70%] bg-barra-testo/25" />
          </p>
        ) : null}
        {desktop && nelBanner.length > 0 ? (
          <AzioniBanner tenantId={tenantId} azioni={nelBanner} />
        ) : null}
      </section>
      {!desktop && azioni.length > 0 ? <GrigliaAzioni tenantId={tenantId} azioni={azioni} /> : null}
    </>
  );
}
