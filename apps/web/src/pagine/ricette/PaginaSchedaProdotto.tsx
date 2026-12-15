import {
  ALLERGENI_UE,
  CAMPI_SCHEDA_PRODOTTO,
  type CampiSchedaProdotto,
  type SchedaProdotto,
} from '@haccp/shared';
import {
  AreaTesto,
  ContenitorePagina,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { FileText } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { queryContesto } from '../../api/query.js';
import { querySchedaProdotto, useSalvaSchedaProdotto } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { useEsportaPdf } from '../../componenti/elenco/useEsportaPdf.js';
import { AvvisoOk } from '../accesso/comune.js';
import { useCollegamentiRicetta } from './collegamenti.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/ricette/$ricettaId/scheda');
const nomi = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

/**
 * F-322: scheda del prodotto finito per il piano e il manuale (Comunicazione 2022/C 355/01,
 * All. II punti 4.2–4.3): testi dell'operatore, composizione e allergeni dalle ricette, durata
 * e conservazione dall'etichetta.
 */
export function PaginaSchedaProdotto() {
  const { t } = useTranslation('ricette');
  const { tenantId, ricettaId } = rotta.useParams();
  const scheda = useQuery(querySchedaProdotto(tenantId, ricettaId));
  const contesto = useQuery(queryContesto(tenantId));
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.config_registri.livello ?? 'nessuno');
  const esporta = (permessi?.export.livello ?? 'nessuno') !== 'nessuno';
  const pdf = useEsportaPdf(tenantId);
  const collegamenti = useCollegamentiRicetta(tenantId);
  const nonProdotto = scheda.error instanceof ErroreApi && scheda.error.codice === 'NON_PRODOTTO';
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('scheda.titolo', { nome: scheda.data?.nome ?? '' })}
        indietro={
          <Indietro
            nome={t('scheda.torna')}
            collegamento={<Link to="/t/$tenantId/impostazioni/ricette" params={{ tenantId }} />}
          />
        }
        azioni={
          scheda.data ? (
            <AzioniPagina
              azioni={collegamenti({ id: ricettaId, tipo: 'prodotto' }).filter(
                (a) => a.id !== 'scheda',
              )}
              aiuto={
                <Aiuto argomento={t('schedaProdotto')}>
                  <p>{t('scheda.spiegazione')}</p>
                </Aiuto>
              }
            >
              {esporta ? (
                <Pulsante
                  variante="secondario"
                  disabled={pdf.inCorso}
                  onClick={() => {
                    pdf.chiedi(
                      { tipo: 'scheda_prodotto', ricettaId },
                      t('scheda.titolo', { nome: scheda.data.nome }),
                    );
                  }}
                >
                  <FileText aria-hidden="true" className="size-4" />
                  {t('scheda.pdf')}
                </Pulsante>
              ) : null}
            </AzioniPagina>
          ) : null
        }
      />
      {pdf.esito}
      {nonProdotto ? <p role="alert">{t('scheda.nonProdotto')}</p> : null}
      {scheda.error && !nonProdotto ? <AvvisoErrore errore={scheda.error} /> : null}
      {scheda.data ? (
        // F-266: il riepilogo viene prima nel documento e sta a destra, fermo, da 1024 px.
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0 lg:sticky lg:top-22 lg:col-start-2 lg:row-start-1">
            <Calcolati s={scheda.data} />
          </div>
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <Modulo tenantId={tenantId} ricettaId={ricettaId} s={scheda.data} scrive={scrive} />
          </div>
        </div>
      ) : null}
    </ContenitorePagina>
  );
}

function Calcolati({ s }: { s: SchedaProdotto }) {
  const { t } = useTranslation('ricette');
  const e = s.etichetta;
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 text-sm shadow-scheda"
      aria-labelledby="calcolati"
    >
      <h2 id="calcolati" className="text-titolo-sezione">
        {t('scheda.calcolati')}
      </h2>
      <p>
        <strong>{t('scheda.composizione')}</strong>{' '}
        {s.ingredienti.length > 0
          ? s.ingredienti
              .map((i) => (i.via.length > 0 ? `${i.nome} (${i.via.join(' → ')})` : i.nome))
              .join(', ')
          : t('scheda.nessunIngrediente')}
      </p>
      <p>
        <strong>{t('scheda.allergeni')}</strong>{' '}
        {s.contiene.length > 0
          ? s.contiene.map((a) => nomi.get(a) ?? a).join(', ')
          : s.completo
            ? t('scheda.nessunAllergene')
            : t('scheda.incompleti')}
        {s.tracce.length > 0
          ? ` · ${t('scheda.tracce', { elenco: s.tracce.map((a) => nomi.get(a) ?? a).join(', ') })}`
          : ''}
      </p>
      <p>
        <strong>{t('scheda.durata')}</strong>{' '}
        {e?.giorniDurata !== null && e?.giorniDurata !== undefined
          ? t('scheda.giorni', { n: e.giorniDurata })
          : t('scheda.daEtichetta')}
      </p>
      <p>
        <strong>{t('scheda.conservazione')}</strong> {e?.conservazione ?? t('scheda.daEtichetta')}
      </p>
    </section>
  );
}

function Modulo({
  tenantId,
  ricettaId,
  s,
  scrive,
}: {
  tenantId: string;
  ricettaId: string;
  s: SchedaProdotto;
  scrive: boolean;
}) {
  const { t } = useTranslation('ricette');
  const id = useId();
  const salva = useSalvaSchedaProdotto(tenantId, ricettaId);
  const [campi, setCampi] = useState<Record<keyof CampiSchedaProdotto, string>>(
    () =>
      Object.fromEntries(CAMPI_SCHEDA_PRODOTTO.map((c) => [c, s.campi[c] ?? ''])) as Record<
        keyof CampiSchedaProdotto,
        string
      >,
  );
  function invia(e: FormEvent) {
    e.preventDefault();
    salva.mutate(
      Object.fromEntries(CAMPI_SCHEDA_PRODOTTO.map((c) => [c, campi[c].trim() || null])),
    );
  }
  return (
    <form noValidate onSubmit={invia} aria-label={t('scheda.descrizione')}>
      <Scheda className="gap-4">
        <IntestazioneScheda titolo={t('scheda.descrizione')} />
        <fieldset disabled={!scrive} className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          {CAMPI_SCHEDA_PRODOTTO.map((c) => (
            <div key={c} className="flex flex-col gap-1">
              <label htmlFor={`${id}-${c}`} className="font-medium md:text-sm">
                {t(`scheda.campi.${c}`)}
              </label>
              <AreaTesto
                id={`${id}-${c}`}
                rows={2}
                maxLength={2000}
                aria-describedby={`${id}-${c}-aiuto`}
                value={campi[c]}
                onChange={(e) => {
                  setCampi((v) => ({ ...v, [c]: e.target.value }));
                }}
              />
              <p id={`${id}-${c}-aiuto`} className="text-sm text-neutro-600">
                {t(`scheda.aiuti.${c}`)}
              </p>
            </div>
          ))}
        </fieldset>
        {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        {salva.isSuccess ? <AvvisoOk>{t('scheda.salvata')}</AvvisoOk> : null}
        {scrive ? (
          <Pulsante
            type="submit"
            className="md:min-w-40 md:self-start"
            disabled={salva.isPending}
            aria-busy={salva.isPending}
          >
            {salva.isPending ? t('scheda.salvataggio') : t('scheda.salva')}
          </Pulsante>
        ) : null}
      </Scheda>
    </form>
  );
}
