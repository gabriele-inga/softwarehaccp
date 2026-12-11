/**
 * F-226: planimetria in sola lettura con la legenda (marcatori numerati, frecce, note). Usata
 * nella pagina delle planimetrie, nella modalità ispezione e nella vista dell'organo di
 * controllo. L'URL dell'immagine arriva già firmato (`url`) oppure si chiede (`caricaUrl`).
 */
import { COLORI_FLUSSO, type PlanimetriaLocale } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { DisegnoPlanimetria } from './DisegnoPlanimetria.js';

export type CaricaUrlImmagine = (fileId: string) => Promise<string>;

export function LegendaPlanimetria({
  marcatori,
  flussi,
}: Pick<PlanimetriaLocale, 'marcatori' | 'flussi'>) {
  const { t } = useTranslation('planimetrie');
  return (
    <div className="flex flex-col gap-2 text-sm">
      {marcatori.length > 0 ? (
        <ol className="flex flex-col gap-1">
          {marcatori.map((m, i) => (
            <li key={m.id}>
              {t('voceMarcatore', { numero: i + 1, nome: m.etichetta })}
              <span className="text-neutro-600">
                {' · '}
                {t(`tipiMarcatore.${m.tipo}`)}
                {m.inattivo ? ` · ${t('inattivo')}` : ''}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      {flussi.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {flussi.map((f) => (
            <li key={f.id} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-8 shrink-0 rounded"
                style={{ backgroundColor: COLORI_FLUSSO[f.tipo] }}
              />
              {f.etichetta
                ? t('voceFlusso', {
                    tipo: t(`tipiFlusso.${f.tipo}`),
                    descrizione: f.etichetta,
                  })
                : t(`tipiFlusso.${f.tipo}`)}
            </li>
          ))}
        </ul>
      ) : null}
      {marcatori.length > 0 || flussi.length > 0 ? (
        <p className="text-neutro-600">{t('legendaMarcatori')}</p>
      ) : null}
    </div>
  );
}

export function VistaPlanimetria({
  planimetria: p,
  url,
  caricaUrl,
  chiaveUrl,
}: {
  planimetria: PlanimetriaLocale;
  url?: string | null;
  caricaUrl?: CaricaUrlImmagine;
  /** Chiave di cache per gli URL chiesti con `caricaUrl` (es. il link dell'ispettore). */
  chiaveUrl?: string;
}) {
  const { t } = useTranslation('planimetrie');
  const id = useId();
  const richiesto = useQuery({
    queryKey: ['planimetria-url', chiaveUrl ?? '', p.fileId ?? ''],
    queryFn: () => (caricaUrl && p.fileId ? caricaUrl(p.fileId) : Promise.resolve(null)),
    enabled: Boolean(caricaUrl && p.fileId && url === undefined),
    staleTime: 4 * 60_000,
  });
  const immagine = url !== undefined ? url : (richiesto.data ?? null);
  return (
    <section className="flex flex-col gap-3" aria-labelledby={id}>
      <h3 id={id} className="font-semibold">
        {p.locale}
      </h3>
      <DisegnoPlanimetria
        etichetta={t('pianta', { locale: p.locale })}
        url={immagine}
        proporzione={p.proporzione}
        marcatori={p.marcatori}
        flussi={p.flussi}
      />
      <LegendaPlanimetria marcatori={p.marcatori} flussi={p.flussi} />
      {p.note ? <p className="whitespace-pre-line">{p.note}</p> : null}
    </section>
  );
}

/** Sezione "Planimetrie e flussi" della vista ispezione (F-148, F-172). */
export function SezionePlanimetrie({
  planimetrie,
  urlDi,
  caricaUrl,
  chiaveUrl,
}: {
  planimetrie: readonly PlanimetriaLocale[];
  /** URL già firmati per id di planimetria (app con sessione). */
  urlDi?: (p: PlanimetriaLocale) => string | null;
  caricaUrl?: CaricaUrlImmagine;
  chiaveUrl?: string;
}) {
  const { t } = useTranslation('planimetrie');
  return (
    <section
      className="flex flex-col gap-4 rounded-lg bg-superficie p-4 shadow-scheda"
      aria-labelledby="ispezione-planimetrie"
    >
      <h2 id="ispezione-planimetrie" className="text-titolo-sezione">
        {t('titolo')}
      </h2>
      {planimetrie.length === 0 ? (
        <p className="text-neutro-600">{t('nessunaPlanimetria')}</p>
      ) : null}
      {planimetrie.map((p) => (
        <VistaPlanimetria
          key={p.id}
          planimetria={p}
          {...(urlDi ? { url: urlDi(p) } : {})}
          {...(caricaUrl ? { caricaUrl } : {})}
          {...(chiaveUrl ? { chiaveUrl } : {})}
        />
      ))}
    </section>
  );
}
