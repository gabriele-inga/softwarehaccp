import {
  LAYOUT_STANDARD,
  SCALE_ETICHETTA,
  spostaBlocco,
  type BloccoEtichetta,
  type LayoutEtichetta,
} from '@haccp/shared';
import {
  Avviso,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryLayoutEtichetta, useSalvaLayoutEtichetta } from '../../api/etichette.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { classePulsanteIcona } from '../../componenti/elenco/azioni.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/etichette/impaginazione');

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
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina
        titolo={t('impaginazione.titolo')}
        indietro={
          <Indietro
            nome={t('impaginazione.torna')}
            collegamento={<Link to="/t/$tenantId/impostazioni/ricette" params={{ tenantId }} />}
          />
        }
      />
      {/* Cita la regola sul campo visivo: resta in vista, non va nell'aiuto. */}
      <Avviso>
        <p className="font-normal">{t('impaginazione.spiegazione')}</p>
      </Avviso>
      {layout.error ? <AvvisoErrore errore={layout.error} /> : null}
      {layout.data ? <Editor tenantId={tenantId} iniziale={layout.data} scrive={scrive} /> : null}
    </ContenitorePagina>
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
    <form noValidate onSubmit={invia}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <Scheda>
          <section aria-labelledby={`${id}-b`} className="flex flex-col gap-2">
            <h2 id={`${id}-b`} className="text-titolo-sezione">
              {t('impaginazione.blocchi')}
            </h2>
            <ol className="flex flex-col divide-y divide-primario/10">
              {ordine.map((b, i) => (
                <li
                  key={b}
                  className="flex min-h-tocco items-center gap-2 py-0.5 md:min-h-controllo"
                >
                  <span className="flex-1">
                    {t('impaginazione.posizione', { n: i + 1, nome: nome(b) })}
                  </span>
                  {scrive ? (
                    <>
                      <button
                        type="button"
                        className={classePulsanteIcona}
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
                        className={classePulsanteIcona}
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
        </Scheda>
        <Scheda className="gap-4 lg:sticky lg:top-22">
          <section aria-labelledby={`${id}-a`} className="flex flex-col gap-2">
            <h2 id={`${id}-a`} className="text-titolo-sezione">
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
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-s`} className="font-medium md:text-sm">
              {t('impaginazione.scala')}
            </label>
            <Selezione
              id={`${id}-s`}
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
            </Selezione>
          </div>
          {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
          {salva.isSuccess ? <AvvisoOk>{t('impaginazione.salvata')}</AvvisoOk> : null}
          {scrive ? (
            <div className="flex flex-wrap gap-2">
              <Pulsante type="submit" disabled={salva.isPending} aria-busy={salva.isPending}>
                {salva.isPending ? t('impaginazione.salvataggio') : t('impaginazione.salva')}
              </Pulsante>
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
        </Scheda>
      </div>
    </form>
  );
}
