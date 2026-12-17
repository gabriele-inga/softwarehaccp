import {
  STATI_LOTTO_PRODUZIONE,
  type StatoLottoProduzione,
  type VoceLottoProduzione,
} from '@haccp/shared';
import { Avviso, Badge, CorpoPannello, PannelloLaterale, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronRight, GitBranch, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryLottoProduzione, useLottiProduzione } from '../../api/lotti-produzione.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';
import { Dato } from './comune-elenco.js';
import { CampoSelezione, dataIt, num, TONI_LOTTO } from './comune-produzione.js';
import { ErroreLottoProduzione } from './ErroreLottoProduzione.js';

/**
 * F-204: dettaglio del lotto: lotti consumati a monte, spedizioni a valle e, a chi approva, il
 * cambio di stato e l'eliminazione. F-270: nel pannello laterale, con l'elenco che resta dietro.
 */
export function DettaglioLottoProduzione({
  tenantId,
  sedeId,
  lotto,
  approva,
  onCompleta,
  onChiudi,
  onEliminato,
}: {
  tenantId: string;
  sedeId: string;
  lotto: VoceLottoProduzione;
  approva: boolean;
  /** F-273: apre l'aggiunta dei lotti consumati; assente senza il permesso di scrivere. */
  onCompleta: (() => void) | undefined;
  onChiudi: () => void;
  onEliminato: () => void;
}) {
  const { t } = useTranslation('lottiProduzione');
  const testi = useTestiPannello();
  const dettaglio = useQuery(queryLottoProduzione(tenantId, sedeId, lotto.id));
  const { stato, elimina } = useLottiProduzione(tenantId, sedeId);
  const [nuovoStato, setNuovoStato] = useState<StatoLottoProduzione>(lotto.stato);
  const [chiedeElimina, setChiedeElimina] = useState(false);
  const unita = t(`unitaValori.${lotto.unita}`);
  return (
    <PannelloLaterale
      aperto
      onChiudi={onChiudi}
      titolo={t('titoloDettaglio', { codice: lotto.codice })}
      descrizione={
        lotto.codiceProdotto ? `${lotto.prodotto} (${lotto.codiceProdotto})` : lotto.prodotto
      }
      accessori={
        <Badge tono={TONI_LOTTO[lotto.statoEffettivo]}>{t(`stati.${lotto.statoEffettivo}`)}</Badge>
      }
      testi={testi}
    >
      <CorpoPannello className="gap-5">
        <dl aria-label={t('dati.titolo')} className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Dato etichetta={t('dati.prodottoIl')}>{dataIt(lotto.prodottoIl)}</Dato>
          {lotto.scadenza ? (
            <Dato etichetta={lotto.tipoScadenza === 'tmc' ? t('dati.tmc') : t('dati.scadenza')}>
              {dataIt(lotto.scadenza)}
            </Dato>
          ) : null}
          <Dato etichetta={t('dati.quantita')}>{`${num(lotto.quantita)} ${unita}`}</Dato>
          <Dato etichetta={t('dati.residuo')}>{`${num(lotto.residuo)} ${unita}`}</Dato>
          {lotto.confezioni ? (
            <Dato etichetta={t('dati.confezioni')}>{num(lotto.confezioni)}</Dato>
          ) : null}
          {lotto.linea ? <Dato etichetta={t('dati.linea')}>{lotto.linea}</Dato> : null}
          <Dato etichetta={t('dati.operatore')}>{lotto.operatore}</Dato>
          {lotto.note ? (
            <div className="col-span-2">
              <Dato etichetta={t('dati.note')}>{lotto.note}</Dato>
            </div>
          ) : null}
        </dl>

        <section className="flex flex-col gap-1.5 border-t border-primario/10 pt-4">
          <h3 className="text-titolo-scheda">{t('consumiDi')}</h3>
          {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
          {lotto.daCompletare ? (
            <Avviso tono="attenzione">
              <p>{t('completa.avviso')}</p>
            </Avviso>
          ) : null}
          <ul className="flex flex-col gap-1 text-sm empty:hidden">
            {dettaglio.data?.consumi.map((c) => (
              <li key={`${c.lottoId ?? ''}${c.lottoProduzioneId ?? ''}`}>
                {t('consumo', {
                  nome: c.nome,
                  codice: c.codice,
                  quantita: num(c.quantita),
                  unita: c.unita ?? '',
                })}
                {c.fornitore ? ` · ${t('fornitore', { nome: c.fornitore })}` : null}
              </li>
            ))}
          </ul>
          {onCompleta ? (
            <Pulsante variante="secondario" className="my-1 self-start" onClick={onCompleta}>
              <Plus aria-hidden="true" className="size-4" />
              {lotto.daCompletare ? t('completa.apri') : t('completa.apriAltri')}
            </Pulsante>
          ) : null}
          {/* F-207: costo effettivo dai lotti consumati (solo a chi vede i costi). */}
          {dettaglio.data?.costoEffettivo !== undefined && !lotto.daCompletare ? (
            <p className="text-sm text-neutro-600">
              {dettaglio.data.costoEffettivo === null
                ? t('costoEffettivoIncompleto')
                : t('costoEffettivo', {
                    costo: dettaglio.data.costoEffettivo.toLocaleString('it-IT', {
                      style: 'currency',
                      currency: 'EUR',
                    }),
                    unita: lotto.unita,
                  })}
            </p>
          ) : null}
        </section>

        {/* F-205: spedizioni del lotto ai clienti (a valle). */}
        <section className="flex flex-col gap-1.5 border-t border-primario/10 pt-4">
          <h3 className="text-titolo-scheda">{t('spedizioniDi')}</h3>
          {dettaglio.data?.spedizioni.length === 0 ? (
            <p className="text-sm text-neutro-600">{t('nessunaSpedizione')}</p>
          ) : null}
          <ul className="flex flex-col gap-1 text-sm empty:hidden">
            {dettaglio.data?.spedizioni.map((s) => (
              <li key={s.spedizioneId}>
                {t('spedizione', {
                  data: dataIt(s.speditaIl),
                  cliente: s.citta ? `${s.cliente} (${s.citta})` : s.cliente,
                  quantita: num(s.quantita),
                  unita,
                })}
                {s.documento ? ` · ${t('documentoSpedizione', { documento: s.documento })}` : null}
              </li>
            ))}
          </ul>
        </section>

        {/* F-206: albero completo fino ai clienti, simulazione di richiamo e blocco. */}
        <Link
          to="/t/$tenantId/tracciabilita/clienti"
          params={{ tenantId }}
          search={{ produzione: lotto.id }}
          className="flex min-h-tocco items-center gap-3 rounded-md bg-primario/10 px-3 font-medium text-neutro-900 hover:bg-primario-tenue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:text-sm"
        >
          <GitBranch aria-hidden="true" className="size-5 shrink-0 text-accento" />
          <span className="min-w-0 flex-1">{t('alberoClienti')}</span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
        </Link>

        {approva ? (
          <section className="flex flex-col gap-3 border-t border-primario/10 pt-4">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <CampoSelezione
                  etichetta={t('cambiaStato')}
                  value={nuovoStato}
                  onChange={(v) => {
                    setNuovoStato(v as StatoLottoProduzione);
                  }}
                >
                  {STATI_LOTTO_PRODUZIONE.map((s) => (
                    <option key={s} value={s}>
                      {t(`stati.${s}`)}
                    </option>
                  ))}
                </CampoSelezione>
              </div>
              <Pulsante
                disabled={stato.isPending || nuovoStato === lotto.stato}
                onClick={() => {
                  stato.mutate({ id: lotto.id, stato: nuovoStato });
                }}
              >
                {t('applicaStato')}
              </Pulsante>
            </div>
            {stato.error ? <ErroreLottoProduzione errore={stato.error} /> : null}
            {lotto.riusi > 0 || lotto.numeroSpedizioni > 0 ? (
              <p className="text-sm text-neutro-600">
                {lotto.riusi > 0 ? t('nonEliminabile') : t('nonEliminabileSpedito')}
              </p>
            ) : chiedeElimina ? (
              <Avviso tono="critico" role="alert">
                <p>{t('confermaElimina', { codice: lotto.codice })}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Pulsante
                    variante="critico"
                    disabled={elimina.isPending}
                    onClick={() => {
                      elimina.mutate(lotto.id, { onSuccess: onEliminato });
                    }}
                  >
                    {t('elimina')}
                  </Pulsante>
                  <Pulsante
                    autoFocus
                    variante="secondario"
                    onClick={() => {
                      setChiedeElimina(false);
                    }}
                  >
                    {t('annulla')}
                  </Pulsante>
                </div>
              </Avviso>
            ) : (
              <Pulsante
                variante="fantasma"
                className="self-start text-tono-critico hover:bg-tono-critico-sfondo/50"
                onClick={() => {
                  setChiedeElimina(true);
                }}
              >
                {t('elimina')}
              </Pulsante>
            )}
            {elimina.error ? <ErroreLottoProduzione errore={elimina.error} /> : null}
          </section>
        ) : null}
      </CorpoPannello>
    </PannelloLaterale>
  );
}
