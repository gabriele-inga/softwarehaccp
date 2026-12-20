import type { AlberoTracciabilita } from '@haccp/shared';
import { Badge, classi, classiRigaElenco, type Tono } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import {
  Ban,
  Check,
  CircleDashed,
  Lock,
  PackageCheck,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

const classeVoce = classi(classiRigaElenco, 'flex-col items-start justify-center gap-0.5');
const classeGruppo =
  'flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda';
export const data = (giorno: string | null) =>
  giorno ? giorno.slice(0, 10).split('-').reverse().join('/') : '—';
export const giornoDi = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });
export const numero = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 3 });
export const quantita = (q: readonly { quantita: number; unita: string }[]) =>
  q.map((x) => `${numero(x.quantita)} ${x.unita}`).join(' + ');

const TONI: Record<string, Tono> = {
  bloccato: 'critico',
  richiamato: 'critico',
  esaurito: 'neutro',
  in_giacenza: 'successo',
  rilasciato: 'successo',
  aperto: 'info',
};

/** F-286: lo stato si riconosce anche dal simbolo, non solo dal colore. */
const ICONE: Record<string, LucideIcon> = {
  bloccato: Lock,
  richiamato: TriangleAlert,
  esaurito: Ban,
  in_giacenza: PackageCheck,
  rilasciato: Check,
  aperto: CircleDashed,
};

export function StatoLotto({ stato }: { stato: string }) {
  const { t } = useTranslation('richiamo');
  const Icona = ICONE[stato];
  return (
    <Badge
      tono={TONI[stato] ?? 'neutro'}
      icona={Icona ? <Icona className="size-3.5" /> : undefined}
    >
      {t(`stati.${stato}`, { defaultValue: stato })}
    </Badge>
  );
}

/**
 * Rientro per livello: l'albero si legge anche da smartphone (massimo 4 rientri). A schermo si
 * aggiunge il margine della scheda; sulla carta resta quello di prima.
 */
const classeRientro = 'pl-[calc(1rem+var(--rientro))] print:pl-[var(--rientro)]';
const rientro = (livello: number) =>
  ({ '--rientro': `${String(Math.min(livello - 1, 4))}rem` }) as CSSProperties;

/**
 * Report stampabile dell'albero; F-244 lo riusa nel registro con la testata del richiamo. F-270: a
 * schermo, se c'è posto, riepilogo e sezioni stanno su due colonne; in stampa è una colonna sola,
 * nello stesso ordine di sempre.
 */
export function Report({
  a,
  simulazione,
  tenantId,
  testa,
  generatoIl,
  affiancato = false,
}: {
  a: AlberoTracciabilita;
  simulazione: boolean;
  tenantId: string;
  testa?: ReactNode;
  /** Data del report (per il registro: l'apertura); vuota = adesso. */
  generatoIl?: string;
  /** Due colonne da 1024 px, dove il report occupa tutta la pagina. */
  affiancato?: boolean;
}) {
  const { t } = useTranslation('richiamo');
  const r = a.riepilogo;
  const intera = affiancato && 'lg:col-span-2';
  return (
    <article
      data-stampa
      className={classi(
        'flex flex-col gap-4',
        affiancato && 'lg:grid lg:grid-cols-2 lg:items-start print:flex print:items-stretch',
      )}
      aria-labelledby="titolo-report"
    >
      {simulazione ? (
        <p
          role="note"
          className={classi(
            'rounded-lg border-2 border-dashed border-tono-attenzione p-3 text-center font-bold text-tono-attenzione',
            intera,
          )}
        >
          {t('bannerSimulazione')}
        </p>
      ) : null}
      {testa}
      <section
        className={classi(
          'flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda',
          // Accanto alla testata del registro, se c'è; altrimenti su tutta la riga.
          !testa && intera,
        )}
      >
        <h2 id="titolo-report" className="text-titolo-sezione">
          {a.origine.tipo === 'materia'
            ? t('voceMateria', { materia: a.origine.nome, codice: a.origine.codice })
            : t('voceProduzione', { prodotto: a.origine.nome, codice: a.origine.codice })}
        </h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-neutro-600">
          {a.origine.tipo === 'materia'
            ? t('dettaglioMateria', {
                fornitore: a.origine.fornitore ?? '—',
                ricevuto: giornoDi(a.origine.data),
                scadenza: data(a.origine.scadenza),
              })
            : t('dettaglioProduzione', {
                data: data(a.origine.data),
                scadenza: data(a.origine.scadenza),
              })}
          <StatoLotto stato={a.origine.stato} />
        </p>
        <p className="text-sm text-neutro-600">
          {t('generatoIl', {
            data: (generatoIl ? new Date(generatoIl) : new Date()).toLocaleString('it-IT'),
          })}
        </p>
      </section>

      <section
        className={classi(
          'flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda',
          intera,
          affiancato &&
            r.clienti.length > 0 &&
            'lg:grid lg:grid-cols-2 lg:gap-x-6 print:flex print:gap-2',
        )}
      >
        <div className="flex flex-col gap-2">
          <h2 className="text-titolo-sezione">{t('riepilogo')}</h2>
          <p>{t('lottiCoinvolti', { n: r.lotti.length })}</p>
          <p>{t('clientiDaAvvisare', { n: r.clienti.length })}</p>
          <p>
            {r.fornitori.length > 0
              ? t('fornitori', { elenco: r.fornitori.join(', ') })
              : t('nessunFornitore')}
          </p>
          <p>
            {r.quantitaSpedita.length > 0
              ? t('quantitaSpedita', { elenco: quantita(r.quantitaSpedita) })
              : t('nessunaQuantita')}
          </p>
        </div>
        {r.clienti.length > 0 ? (
          <ul className="flex flex-col divide-y divide-bordo">
            {r.clienti.map((c) => {
              const contatti = [c.email, c.telefono, c.citta].filter(Boolean).join(' · ');
              return (
                <li key={c.clienteId} className="flex flex-col py-2">
                  <span className="font-medium">
                    {t('voceCliente', {
                      cliente: c.cliente,
                      count: c.spedizioni,
                      quantita: quantita(c.quantita),
                    })}
                  </span>
                  <span className="text-sm text-neutro-600">
                    {contatti ? t('contatti', { contatti }) : t('senzaContatti')}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      {a.direzione !== 'valle' ? (
        <section className="flex min-w-0 flex-col gap-2" aria-labelledby="monte">
          <h2 id="monte" className="text-titolo-sezione">
            {t('aMonte')}
          </h2>
          {a.monte.length === 0 ? <p className="text-neutro-600">{t('nessunoAMonte')}</p> : null}
          <ul className={classi(classeGruppo, 'empty:hidden')}>
            {a.monte.map((m) => (
              <li
                key={`${m.padreId}-${m.id}`}
                className={classi(classeVoce, classeRientro)}
                style={rientro(m.livello)}
              >
                <Link
                  to="/t/$tenantId/tracciabilita/clienti"
                  params={{ tenantId }}
                  search={m.tipo === 'materia' ? { lotto: m.id } : { produzione: m.id }}
                  className="font-medium text-accento underline"
                >
                  {m.tipo === 'materia'
                    ? t('voceMonteMateria', {
                        nome: m.nome,
                        codice: m.codice,
                        fornitore: m.fornitore ?? '—',
                      })
                    : t('voceMonteProduzione', { nome: m.nome, codice: m.codice })}
                </Link>
                <span className="flex flex-wrap items-center gap-2 text-sm text-neutro-600">
                  {t('livello', { n: m.livello })} ·{' '}
                  {t('quantitaUsata', { quantita: numero(m.quantita), unita: m.unita ?? '' })}
                  <StatoLotto stato={m.stato} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {a.direzione !== 'monte' ? (
        <section className="flex min-w-0 flex-col gap-2" aria-labelledby="valle">
          <h2 id="valle" className="text-titolo-sezione">
            {t('aValle')}
          </h2>
          {a.valle.length === 0 ? <p className="text-neutro-600">{t('nessunoAValle')}</p> : null}
          <ul className={classi(classeGruppo, 'empty:hidden')}>
            {a.valle.map((v) => (
              <li
                key={v.id}
                className={classi(classeVoce, classeRientro)}
                style={rientro(v.livello)}
              >
                <Link
                  to="/t/$tenantId/tracciabilita/clienti"
                  params={{ tenantId }}
                  search={{ produzione: v.id }}
                  className="font-medium text-accento underline"
                >
                  {t('voceProduzione', { prodotto: v.prodotto, codice: v.codice })}
                </Link>
                <span className="flex flex-wrap items-center gap-2 text-sm text-neutro-600">
                  {t('livello', { n: v.livello })} ·{' '}
                  {t('dettaglioProduzione', {
                    data: data(v.prodottoIl),
                    scadenza: data(v.scadenza),
                  })}
                  <StatoLotto stato={v.stato} />
                </span>
              </li>
            ))}
          </ul>
          {a.preparazioni.length > 0 ? (
            <>
              <h3 className="font-semibold">{t('preparazioni')}</h3>
              <ul className={classeGruppo}>
                {a.preparazioni.map((p) => (
                  <li key={p.id} className={classeVoce}>
                    {t('vocePreparazione', {
                      nome: p.nome,
                      lotto: p.lottoInterno,
                      data: giornoDi(p.preparataIl),
                    })}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}

      {a.direzione !== 'monte' ? (
        <section
          // Con «a monte» e «a valle» sulla stessa riga le spedizioni prendono la successiva.
          className={classi('flex flex-col gap-2', a.direzione === 'entrambe' && intera)}
          aria-labelledby="spedizioni"
        >
          <h2 id="spedizioni" className="text-titolo-sezione">
            {t('spedizioni')}
          </h2>
          {a.spedizioni.length === 0 ? (
            <p className="text-neutro-600">{t('nessunaSpedizione')}</p>
          ) : (
            <ul className={classeGruppo}>
              {a.spedizioni.map((s) => (
                <li key={`${s.spedizioneId}-${s.lottoProduzioneId}`} className={classeVoce}>
                  <span className="font-medium">
                    {t('voceSpedizione', {
                      data: data(s.speditaIl),
                      cliente: s.cliente,
                      lotto: s.codiceLotto,
                      quantita: numero(s.quantita),
                      unita: s.unita,
                    })}
                  </span>
                  {s.documento ? (
                    <span className="text-sm text-neutro-600">
                      {t('documento', { documento: s.documento })}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section
        className={classi('flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda', intera)}
        aria-labelledby="firme"
      >
        <h2 id="firme" className="text-titolo-sezione">
          {t('firme')}
        </h2>
        {[t('firmaResponsabile'), t('firmaVerifica')].map((ruolo) => (
          <div key={ruolo} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <span className="sm:col-span-2">{ruolo}: ____________________________</span>
            <span>{t('dataFirma')}: ____________</span>
          </div>
        ))}
      </section>
    </article>
  );
}
