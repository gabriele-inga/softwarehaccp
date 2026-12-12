import {
  LAYOUT_STANDARD,
  SCALE_ETICHETTA,
  spostaBlocco,
  type BloccoEtichetta,
  type LayoutEtichetta,
} from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryLayoutEtichetta, useSalvaLayoutEtichetta } from '../../api/etichette.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/etichette/impaginazione');
const classeSelect =
  'min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3';
const classeFreccia =
  'min-h-tocco min-w-tocco rounded-md border border-bordo-controllo bg-superficie px-2 disabled:opacity-40';

/**
 * F-308: editor dell'impaginazione delle etichette di prodotto: ordine dei blocchi con «su» e
 * «giù» (tocco e tastiera) e carattere solo più grande, con lo schema dal vivo. Nessun blocco
 * si nasconde (docs/ricerche/F-308-editor-etichette.md).
 */
export function PaginaImpaginazioneEtichetta() {
  const { t } = useTranslation('etichette');
  const { tenantId } = rotta.useParams();
  const layout = useQuery(queryLayoutEtichetta(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('impaginazione.titolo')}</h1>
      <Link
        to="/t/$tenantId/impostazioni/ricette"
        params={{ tenantId }}
        className="min-h-tocco self-start underline"
      >
        {t('impaginazione.torna')}
      </Link>
      <p className="text-neutro-700">{t('impaginazione.spiegazione')}</p>
      {layout.error ? <AvvisoErrore errore={layout.error} /> : null}
      {layout.data ? <Editor tenantId={tenantId} iniziale={layout.data} scrive={scrive} /> : null}
    </div>
  );
}

function Editor({
  tenantId,
  iniziale,
  scrive,
}: {
  tenantId: string;
  iniziale: LayoutEtichetta;
  scrive: boolean;
}) {
  const { t } = useTranslation('etichette');
  const id = useId();
  const salva = useSalvaLayoutEtichetta(tenantId);
  const [ordine, setOrdine] = useState<BloccoEtichetta[]>(iniziale.ordine);
  const [scala, setScala] = useState(iniziale.scala);
  const nome = (b: BloccoEtichetta) => t(`impaginazione.nomi.${b}`);
  function sposta(b: BloccoEtichetta, delta: number) {
    setOrdine((o) => spostaBlocco(o, b, delta));
    salva.reset();
  }
  function invia(e: FormEvent) {
    e.preventDefault();
    salva.mutate({ ordine, scala });
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby={`${id}-b`} className="flex flex-col gap-2">
          <h2 id={`${id}-b`} className="text-lg font-semibold">
            {t('impaginazione.blocchi')}
          </h2>
          <ol className="flex flex-col gap-1">
            {ordine.map((b, i) => (
              <li
                key={b}
                className="flex items-center gap-2 rounded-md border border-neutro-200 bg-superficie p-1 pl-3"
              >
                <span className="flex-1">
                  {t('impaginazione.posizione', { n: i + 1, nome: nome(b) })}
                </span>
                {scrive ? (
                  <>
                    <button
                      type="button"
                      className={classeFreccia}
                      aria-label={t('impaginazione.su', { nome: nome(b) })}
                      disabled={i === 0}
                      onClick={() => {
                        sposta(b, -1);
                      }}
                    >
                      <ArrowUp aria-hidden="true" className="size-5" />
                    </button>
                    <button
                      type="button"
                      className={classeFreccia}
                      aria-label={t('impaginazione.giu', { nome: nome(b) })}
                      disabled={i === ordine.length - 1}
                      onClick={() => {
                        sposta(b, 1);
                      }}
                    >
                      <ArrowDown aria-hidden="true" className="size-5" />
                    </button>
                  </>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
        <section aria-labelledby={`${id}-a`} className="flex flex-col gap-2">
          <h2 id={`${id}-a`} className="text-lg font-semibold">
            {t('impaginazione.anteprima')}
          </h2>
          <div
            className="flex max-w-xs flex-col gap-0.5 rounded-md border border-dashed border-neutro-700 bg-superficie p-3 tema-chiaro"
            style={{ fontSize: `${String((0.875 * scala) / 100)}rem` }}
          >
            {ordine.map((b) => (
              <p key={b} className={b === 'denominazione' ? 'font-semibold' : 'text-neutro-700'}>
                {nome(b)}
              </p>
            ))}
          </div>
        </section>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-s`} className="font-medium">
          {t('impaginazione.scala')}
        </label>
        <select
          id={`${id}-s`}
          className={classeSelect}
          disabled={!scrive}
          value={scala}
          onChange={(e) => {
            setScala(Number(e.target.value));
            salva.reset();
          }}
        >
          {SCALE_ETICHETTA.map((n) => (
            <option key={n} value={n}>
              {t('impaginazione.percento', { n })}
            </option>
          ))}
        </select>
      </div>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {salva.isSuccess ? <AvvisoOk>{t('impaginazione.salvata')}</AvvisoOk> : null}
      {scrive ? (
        <div className="flex flex-wrap gap-2">
          <InviaModulo
            inCorso={salva.isPending}
            testo={t('impaginazione.salva')}
            testoInCorso={t('impaginazione.salvataggio')}
          />
          <Pulsante
            type="button"
            variante="secondario"
            onClick={() => {
              setOrdine([...LAYOUT_STANDARD.ordine]);
              setScala(LAYOUT_STANDARD.scala);
              salva.reset();
            }}
          >
            {t('impaginazione.standard')}
          </Pulsante>
        </div>
      ) : null}
    </form>
  );
}
