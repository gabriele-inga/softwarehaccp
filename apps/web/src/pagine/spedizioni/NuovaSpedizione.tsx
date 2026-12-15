import { dataLocale, type DatiSpedizione } from '@haccp/shared';
import { Avviso, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryLottiUtilizzabili } from '../../api/lotti-produzione.js';
import { queryClientiSpedizioni, useSpedizioni } from '../../api/spedizioni.js';
import { Campo } from '../../componenti/Campo.js';
import { PulsanteAzione } from '../../componenti/elenco/azioni.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { CampoSelezione, num } from '../lotti/comune-produzione.js';
import { ErroreSpedizione, numero } from './comune.js';

interface RigaLotto {
  lottoProduzioneId: string;
  quantita: string;
}
const rigaVuota = (): RigaLotto => ({ lottoProduzioneId: '', quantita: '' });

/**
 * F-205: nuova spedizione di uno o più lotti di produzione a un cliente; F-270: nel pannello
 * laterale largo, i dati della spedizione a sinistra e i lotti a destra.
 */
export function NuovaSpedizione({
  tenantId,
  sedeId,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  sedeId: string;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('spedizioni');
  const idRighe = useId();
  const clienti = useQuery(queryClientiSpedizioni(tenantId));
  const lotti = useQuery(queryLottiUtilizzabili(tenantId, sedeId));
  const { crea } = useSpedizioni(tenantId, sedeId);
  const [clienteId, setClienteId] = useState('');
  const [speditaIl, setSpeditaIl] = useState(() => dataLocale(new Date()));
  const [documento, setDocumento] = useState('');
  const [note, setNote] = useState('');
  const [righe, setRighe] = useState<RigaLotto[]>([rigaVuota()]);
  const [tentato, setTentato] = useState(false);
  const cambiaRiga = (i: number, v: Partial<RigaLotto>) => {
    setRighe((r) => r.map((x, j) => (j === i ? { ...x, ...v } : x)));
  };

  // F-270: il pannello si chiude appena salvato, quindi ciò che manca si dice prima: un lotto
  // senza quantità non sparisce in silenzio dalla spedizione (come M-08 nei lotti di produzione).
  const nessunLotto = !righe.some((r) => r.lottoProduzioneId && numero(r.quantita));
  const erroriRiga = (r: RigaLotto, i: number) => {
    const vuota = !r.lottoProduzioneId && !numero(r.quantita);
    if (!tentato || (vuota && !(nessunLotto && i === 0))) return {};
    return {
      lotto: r.lottoProduzioneId ? undefined : t('erroreLotto'),
      quantita: numero(r.quantita) ? undefined : t('erroreQuantita'),
    };
  };

  function invia() {
    setTentato(true);
    const complete: DatiSpedizione['righe'] = righe
      .filter((r) => r.lottoProduzioneId && numero(r.quantita))
      .map((r) => ({ lottoProduzioneId: r.lottoProduzioneId, quantita: numero(r.quantita) ?? 0 }));
    if (!clienteId || complete.length === 0) return;
    if (righe.some((r) => Boolean(r.lottoProduzioneId) !== Boolean(numero(r.quantita)))) return;
    crea.mutate(
      { clienteId, speditaIl, documento, note, righe: complete },
      { onSuccess: onSalvata },
    );
  }

  const disponibili = lotti.data?.produzioni ?? [];
  return (
    <PannelloModulo
      titolo={t('nuova')}
      larghezza="larga"
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={crea.isPending}
      avviso={crea.error ? <ErroreSpedizione errore={crea.error} /> : null}
    >
      {clienti.isSuccess && clienti.data.clienti.length === 0 ? (
        <Avviso tono="info">
          <p>{t('nessunCliente')}</p>
        </Avviso>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-0">
        <div className="flex min-w-0 flex-col gap-4 lg:pr-5">
          <CampoSelezione
            data-autofocus=""
            etichetta={t('cliente')}
            value={clienteId}
            errore={tentato && !clienteId ? t('erroreCliente') : undefined}
            onChange={setClienteId}
          >
            <option value="">{t('scegliCliente')}</option>
            {clienti.data?.clienti.map((c) => (
              <option key={c.id} value={c.id}>
                {c.citta ? `${c.ragioneSociale} (${c.citta})` : c.ragioneSociale}
              </option>
            ))}
          </CampoSelezione>
          <Campo
            className="sm:max-w-xs"
            etichetta={t('speditaIl')}
            type="date"
            value={speditaIl}
            onChange={(e) => {
              setSpeditaIl(e.target.value);
            }}
          />
          <Campo
            etichetta={t('documento')}
            aiuto={t('aiutoDocumento')}
            value={documento}
            onChange={(e) => {
              setDocumento(e.target.value);
            }}
          />
          <Campo
            etichetta={t('note')}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
            }}
          />
        </div>
        <div
          role="group"
          aria-labelledby={idRighe}
          className="flex min-w-0 flex-col gap-4 border-t border-primario/10 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5"
        >
          <div className="flex flex-col gap-1">
            <h3 id={idRighe} className="text-titolo-scheda">
              {t('righe')}
            </h3>
            <p className="text-sm text-neutro-600">{t('spiegazioneRighe')}</p>
          </div>
          {lotti.isSuccess && disponibili.length === 0 ? (
            <Avviso tono="info">
              <p>{t('nessunLotto')}</p>
            </Avviso>
          ) : null}
          <div className="flex flex-col divide-y divide-primario/10 border-y border-primario/10">
            {righe.map((r, i) => {
              const scelto = disponibili.find((l) => l.id === r.lottoProduzioneId);
              const errori = erroriRiga(r, i);
              return (
                <div
                  key={i}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_9.5rem_auto]"
                  data-testid="riga-spedizione"
                >
                  <div className="col-span-2 min-w-0 sm:col-span-1">
                    <CampoSelezione
                      etichetta={t('lotto', { n: i + 1 })}
                      value={r.lottoProduzioneId}
                      errore={errori.lotto}
                      onChange={(v) => {
                        cambiaRiga(i, { lottoProduzioneId: v });
                      }}
                    >
                      <option value="">{t('scegliLotto')}</option>
                      {disponibili.map((l) => (
                        <option key={l.id} value={l.id}>
                          {t('opzioneLotto', {
                            prodotto: l.prodotto,
                            codice: l.codice,
                            residuo: num(l.residuo),
                            unita: l.unita,
                          })}
                        </option>
                      ))}
                    </CampoSelezione>
                  </div>
                  <Campo
                    etichetta={scelto ? `${t('quantita')} (${scelto.unita})` : t('quantita')}
                    inputMode="decimal"
                    value={r.quantita}
                    errori={errori.quantita ? [errori.quantita] : undefined}
                    onChange={(e) => {
                      cambiaRiga(i, { quantita: e.target.value.replace(/[^\d,.]/g, '') });
                    }}
                  />
                  {righe.length > 1 ? (
                    // All'altezza del campo, sotto la riga dell'etichetta.
                    <span className="pt-7 md:pt-6">
                      <PulsanteAzione
                        azione={{
                          id: 'togli',
                          Icona: X,
                          etichetta: t('togli'),
                          onScegli: () => {
                            setRighe((x) => x.filter((_, j) => j !== i));
                          },
                        }}
                      />
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <Pulsante
            variante="secondario"
            className="self-start"
            onClick={() => {
              setRighe((x) => [...x, rigaVuota()]);
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('altroLotto')}
          </Pulsante>
        </div>
      </div>
    </PannelloModulo>
  );
}
