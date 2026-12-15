import {
  LINGUE_TRADUZIONE,
  type LinguaTraduzione,
  type TestiRicettaTradotti,
  type TraduzioniProdotto,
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
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryTraduzioni, useSalvaTraduzioni } from '../../api/etichette.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/ricette/$ricettaId/traduzioni');

/**
 * F-311: traduzioni dei testi dell'azienda per l'etichetta (denominazione, conservazione,
 * istruzioni, nomi degli ingredienti), una lingua alla volta. Le diciture di legge vengono dai
 * dati ufficiali (docs/ricerche/F-311-etichette-multilingua.md).
 */
export function PaginaTraduzioniEtichetta() {
  const { t } = useTranslation('etichette');
  const { tenantId, ricettaId } = rotta.useParams();
  const [lingua, setLingua] = useState<LinguaTraduzione>('en');
  const traduzioni = useQuery(queryTraduzioni(tenantId, ricettaId, lingua));
  const contesto = useQuery(queryContesto(tenantId));
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina
        titolo={t('traduzioni.titolo', { nome: traduzioni.data?.testiIt.nome ?? '' })}
        indietro={
          <Indietro
            nome={t('traduzioni.torna')}
            collegamento={
              <Link
                to="/t/$tenantId/impostazioni/ricette/$ricettaId/etichetta"
                params={{ tenantId, ricettaId }}
              />
            }
          />
        }
      />
      {/* Cita gli obblighi sulla lingua: resta in vista, non va nell'aiuto. */}
      <Avviso>
        <p className="font-normal">{t('traduzioni.spiegazione')}</p>
      </Avviso>
      <BarraStrumenti
        inizio={
          <label className="flex min-w-0 flex-1 items-center gap-2 px-2 text-sm">
            <span className="font-medium text-neutro-700">{t('traduzioni.linguaTraduzione')}</span>
            <Selezione
              className="min-w-0 md:w-48"
              value={lingua}
              onChange={(e) => {
                setLingua(e.target.value as LinguaTraduzione);
              }}
            >
              {LINGUE_TRADUZIONE.map((l) => (
                <option key={l} value={l}>
                  {t(`traduzioni.lingue.${l}`)}
                </option>
              ))}
            </Selezione>
          </label>
        }
      />
      {traduzioni.error ? <AvvisoErrore errore={traduzioni.error} /> : null}
      {traduzioni.data ? (
        <Modulo
          // Nuovo modulo a ogni lingua: i campi ripartono dai testi salvati.
          key={traduzioni.data.lingua}
          tenantId={tenantId}
          ricettaId={ricettaId}
          iniziale={traduzioni.data}
          scrive={scrive}
        />
      ) : null}
    </ContenitorePagina>
  );
}

function Modulo({
  tenantId,
  ricettaId,
  iniziale,
  scrive,
}: {
  tenantId: string;
  ricettaId: string;
  iniziale: TraduzioniProdotto;
  scrive: boolean;
}) {
  const { t } = useTranslation('etichette');
  const id = useId();
  const salva = useSalvaTraduzioni(tenantId, ricettaId, iniziale.lingua);
  const [ricetta, setRicetta] = useState<TestiRicettaTradotti>(iniziale.ricetta);
  const [voci, setVoci] = useState(() => new Map(iniziale.voci.map((v) => [v.id, v.nome ?? ''])));
  const italiano = (x: string | null) =>
    t('traduzioni.italiano', { testo: x ?? t('traduzioni.vuoto') });
  const campo = (k: keyof TestiRicettaTradotti) => ({
    value: ricetta[k] ?? '',
    readOnly: !scrive,
    lang: iniziale.lingua,
    aiuto: italiano(iniziale.testiIt[k]),
    onChange: (e: { target: { value: string } }) => {
      const v = e.target.value;
      setRicetta((r) => ({ ...r, [k]: v === '' ? null : v }));
      salva.reset();
    },
  });
  function invia(e: FormEvent) {
    e.preventDefault();
    salva.mutate({
      ricetta,
      voci: iniziale.voci.map((v) => ({
        id: v.id,
        tipo: v.tipo,
        nome: (voci.get(v.id) ?? '').trim() || null,
      })),
    });
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Scheda>
          <section aria-labelledby={`${id}-p`} className="flex flex-col gap-3">
            <h2 id={`${id}-p`} className="text-titolo-sezione">
              {t('traduzioni.prodotto')}
            </h2>
            <Campo etichetta={t('traduzioni.denominazione')} maxLength={200} {...campo('nome')} />
            <Campo
              etichetta={t('traduzioni.conservazione')}
              maxLength={500}
              {...campo('conservazione')}
            />
            <Campo
              etichetta={t('traduzioni.istruzioniUso')}
              maxLength={500}
              {...campo('istruzioniUso')}
            />
          </section>
        </Scheda>
        <Scheda>
          <section aria-labelledby={`${id}-v`} className="flex flex-col gap-3">
            <h2 id={`${id}-v`} className="text-titolo-sezione">
              {t('traduzioni.voci')}
            </h2>
            <p className="text-sm text-neutro-700">{t('traduzioni.vociAiuto')}</p>
            {iniziale.voci.length === 0 ? <p>{t('traduzioni.nessunaVoce')}</p> : null}
            {iniziale.voci.map((v) => (
              <Campo
                key={v.id}
                etichetta={v.nomeIt}
                lang={iniziale.lingua}
                maxLength={200}
                readOnly={!scrive}
                value={voci.get(v.id) ?? ''}
                onChange={(e) => {
                  const nome = e.target.value;
                  setVoci((m) => new Map(m).set(v.id, nome));
                  salva.reset();
                }}
              />
            ))}
          </section>
        </Scheda>
      </div>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {salva.isSuccess ? <AvvisoOk>{t('traduzioni.salvate')}</AvvisoOk> : null}
      {scrive ? (
        <Pulsante
          type="submit"
          className="md:min-w-40 md:self-start"
          disabled={salva.isPending}
          aria-busy={salva.isPending}
        >
          {salva.isPending ? t('traduzioni.salvataggio') : t('traduzioni.salva')}
        </Pulsante>
      ) : null}
    </form>
  );
}
