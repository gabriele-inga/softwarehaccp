import {
  dataLocale,
  STATI_INIZIALI_LOTTO,
  UNITA_LOTTO_PRODUZIONE,
  type Fabbisogno,
  type LottoProduzione,
  type UnitaLottoProduzione,
} from '@haccp/shared';
import { Avviso, Badge, Pulsante } from '@haccp/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryConfigCodiceLotto,
  queryFabbisogno,
  queryLottiUtilizzabili,
  useLottiProduzione,
} from '../../api/lotti-produzione.js';
// F-300 (corsia B): composizione della ricetta, per proporre una riga per ingrediente.
import { queryRicetta } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { CampoSelezione, num } from './comune-produzione.js';
import {
  consumiDaRighe,
  nessunaRiga,
  numero,
  righeAMeta,
  righeDaComposizione,
  rigaVuota,
  type RigaConsumo,
} from './consumi.js';
import { ErroreLottoProduzione } from './ErroreLottoProduzione.js';
import { RigheConsumo } from './RigheConsumo.js';

/** Numero da rimettere in un campo (virgola decimale, senza separatore delle migliaia). */
/** F-400: numero di confezioni, intero e non negativo. */
const OPZIONI_CONFEZIONI = { decimali: 0, negativi: false };
const erroreCampo = (errore: string | undefined) => (errore ? [errore] : undefined);
const numCampo = (n: number) =>
  n.toLocaleString('it-IT', { maximumFractionDigits: 3, useGrouping: false });

/** F-243: righe di consumo dalla proposta FEFO (una per lotto proposto, una vuota se nessuno). */
function righeDaFabbisogno(f: Fabbisogno): RigaConsumo[] {
  return f.righe.flatMap((r) => {
    const meta = {
      materiaPrimaId: r.materiaPrimaId ?? undefined,
      sottoRicettaId: r.sottoRicettaId ?? undefined,
      nome: r.nome,
    };
    if (r.prelievi.length === 0) return [{ ...rigaVuota(), ...meta }];
    return r.prelievi.map((p) => ({
      ...meta,
      scelta: `${p.tipo === 'materia' ? 'l' : 'p'}:${p.lottoId}`,
      quantita: numCampo(p.quantita),
    }));
  });
}

/** F-243: dosi, calcolo del fabbisogno e riepilogo per ingrediente con la mancanza. */
function ProposteFefo({
  tenantId,
  sedeId,
  ricettaId,
  quantita,
  unita,
  onProposta,
}: {
  tenantId: string;
  sedeId: string;
  ricettaId: string;
  quantita: number | null;
  unita: string;
  onProposta: (righe: RigaConsumo[]) => void;
}) {
  const { t } = useTranslation('lottiProduzione');
  const numeri = useNumeri();
  const qc = useQueryClient();
  const [dosi, setDosi] = useState('');
  const [esito, setEsito] = useState<Fabbisogno | null>(null);
  const [errore, setErrore] = useState<unknown>(null);
  const [inCorso, setInCorso] = useState(false);
  const titolo = useId();

  function calcola() {
    const d = numero(dosi);
    // F-400: dosi scritte male (es. «-3») non si sostituiscono con la quantità in silenzio.
    if (Number.isNaN(d)) return;
    setInCorso(true);
    setErrore(null);
    qc.fetchQuery(
      queryFabbisogno(tenantId, sedeId, {
        ricettaId,
        ...(d ? { dosi: d } : quantita ? { quantita, unita } : {}),
      }),
    ).then(
      (f) => {
        setInCorso(false);
        setEsito(f);
        if (f.dosi !== null && f.righe.length > 0) onProposta(righeDaFabbisogno(f));
      },
      (e: unknown) => {
        setInCorso(false);
        setEsito(null);
        setErrore(e);
      },
    );
  }

  return (
    <section aria-labelledby={titolo} className="flex flex-col gap-2">
      <div className="flex items-center gap-1">
        <h4 id={titolo} className="font-medium md:text-sm">
          {t('fabbisogno')}
        </h4>
        <Aiuto argomento={t('fabbisogno')}>
          <p>{t('spiegazioneFabbisogno')}</p>
          <p>{t('aiutoDosi')}</p>
        </Aiuto>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Campo
          className="min-w-36 flex-1"
          etichetta={t('dosi')}
          inputMode="decimal"
          value={dosi}
          errori={erroreCampo(numeri.leggi(dosi, { negativi: false, zero: false }).errore)}
          onChange={(e) => {
            setDosi(e.target.value);
          }}
        />
        <Pulsante variante="secondario" disabled={!ricettaId || inCorso} onClick={calcola}>
          {inCorso ? t('calcoloInCorso') : t('proponi')}
        </Pulsante>
      </div>
      {errore ? <AvvisoErrore errore={errore} /> : null}
      {esito ? (
        <div aria-live="polite" className="flex flex-col gap-1 text-sm">
          {esito.righe.length === 0 ? <p>{t('nessunaComposizione')}</p> : null}
          {esito.righe.length > 0 && esito.dosi === null ? (
            <p role="note">{t('dosiNonCalcolabili')}</p>
          ) : null}
          {esito.dosi !== null ? (
            <>
              <p>{t('dosiUsate', { dosi: num(esito.dosi) })}</p>
              {esito.dosiCalcolate && !esito.resaIndicata ? <p>{t('resaNonIndicata')}</p> : null}
              <ul className="flex flex-col gap-1" data-testid="fabbisogno">
                {esito.righe.map((r) => (
                  <li key={r.posizione} className="flex flex-wrap items-center gap-2">
                    <span>
                      {t('riepilogoIngrediente', {
                        nome: r.nome,
                        quantita: num(r.quantita ?? 0),
                        unita: r.unita,
                      })}
                    </span>
                    {r.mancante > 0 ? (
                      <Badge tono="critico">
                        {t('mancante', { quantita: num(r.mancante), unita: r.unita })}
                      </Badge>
                    ) : (
                      <Badge tono="successo">{t('coperto')}</Badge>
                    )}
                    {r.esclusi.scaduti > 0 ? (
                      <span className="text-neutro-600">
                        {t('esclusiScaduti', { count: r.esclusi.scaduti })}
                      </span>
                    ) : null}
                    {r.esclusi.respinti > 0 ? (
                      <span className="text-neutro-600">
                        {t('esclusiRespinti', { count: r.esclusi.respinti })}
                      </span>
                    ) : null}
                    {r.esclusi.unitaDiverse > 0 ? (
                      <span className="text-neutro-600">
                        {t('esclusiUnita', { count: r.esclusi.unitaDiverse })}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/**
 * F-204: nuovo lotto di produzione con i lotti consumati; F-270: nel pannello laterale largo, i
 * dati del lotto a sinistra e i lotti consumati a destra.
 */
export function NuovoLotto({
  tenantId,
  sedeId,
  approva,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  sedeId: string;
  /** Senza approvazione un lotto non nasce «rilasciato» (F-211, verificato dall'api). */
  approva: boolean;
  onChiudi: () => void;
  /** Il lotto appena registrato, con il codice assegnato. */
  onSalvato: (lotto: LottoProduzione) => void;
}) {
  const { t } = useTranslation('lottiProduzione');
  const numeri = useNumeri();
  const idConsumi = useId();
  const config = useQuery(queryConfigCodiceLotto(tenantId));
  const disponibili = useQuery(queryLottiUtilizzabili(tenantId, sedeId));
  const { crea } = useLottiProduzione(tenantId, sedeId);
  const qc = useQueryClient();
  const [ricettaId, setRicettaId] = useState('');
  const [prodottoIl, setProdottoIl] = useState(() => dataLocale(new Date()));
  const [quantita, setQuantita] = useState('');
  const [unita, setUnita] = useState<UnitaLottoProduzione>('kg');
  const [codice, setCodice] = useState('');
  const [scadenza, setScadenza] = useState('');
  const [tipoScadenza, setTipoScadenza] = useState<'scadenza' | 'tmc'>('scadenza');
  const [confezioni, setConfezioni] = useState('');
  const [linea, setLinea] = useState('');
  const [stato, setStato] = useState<(typeof STATI_INIZIALI_LOTTO)[number]>('aperto');
  const [note, setNote] = useState('');
  const [righe, setRighe] = useState<RigaConsumo[]>([rigaVuota()]);
  const ultimaRicetta = useRef('');
  // Collaudo M-08: errori delle righe dopo il primo invio; senza lotti consumati serve la
  // conferma esplicita (la casella), perché la tracciabilità a monte resterebbe vuota.
  const [tentato, setTentato] = useState(false);
  const [senzaConsumiConfermato, setSenzaConsumiConfermato] = useState(false);
  const nessunConsumo = nessunaRiga(righe);

  function scegliProdotto(id: string) {
    setRicettaId(id);
    ultimaRicetta.current = id;
    setRighe([rigaVuota()]);
    if (!id) return;
    void qc.fetchQuery(queryRicetta(tenantId, id)).then(
      (d) => {
        // Una risposta arrivata dopo il cambio di prodotto non vale più.
        if (ultimaRicetta.current !== id || d.composizione.length === 0) return;
        setRighe(righeDaComposizione(d.composizione));
      },
      () => undefined,
    );
  }

  function invia() {
    setTentato(true);
    const q = numero(quantita);
    if (!ricettaId || !q) return;
    if (numeri.leggi(confezioni, OPZIONI_CONFEZIONI).errore) return;
    // Collaudo M-08: niente quantità senza lotto (o lotto senza quantità) ignorata in silenzio.
    if (righeAMeta(righe)) return;
    if (nessunConsumo && !senzaConsumiConfermato) return;
    crea.mutate(
      {
        ricettaId,
        prodottoIl,
        quantita: q,
        unita,
        codice: codice.trim() || null,
        scadenza: scadenza || null,
        tipoScadenza: scadenza ? tipoScadenza : null,
        confezioni: numeri.leggi(confezioni, OPZIONI_CONFEZIONI).valore,
        linea: linea.trim() || null,
        stato,
        note: note.trim() || null,
        consumi: consumiDaRighe(righe),
      },
      {
        onSuccess: (l) => {
          onSalvato(l);
        },
      },
    );
  }

  const prodotti = config.data?.prodotti ?? [];
  const formato = config.data?.formato;
  const consumiMancanti = tentato && Boolean(ricettaId) && nessunConsumo;
  return (
    <PannelloModulo
      titolo={t('nuovo')}
      larghezza="larga"
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={crea.isPending}
      avviso={
        consumiMancanti || crea.error ? (
          <>
            {consumiMancanti ? (
              <Avviso tono="attenzione">
                <p>{t('senzaConsumi')}</p>
                <label className="mt-1 flex min-h-tocco items-center gap-3 font-medium md:min-h-controllo">
                  <input
                    type="checkbox"
                    checked={senzaConsumiConfermato}
                    onChange={(e) => {
                      setSenzaConsumiConfermato(e.target.checked);
                    }}
                  />
                  <span>{t('confermaSenzaConsumi')}</span>
                </label>
              </Avviso>
            ) : null}
            {crea.error ? <ErroreLottoProduzione errore={crea.error} /> : null}
          </>
        ) : null
      }
    >
      {config.isSuccess && prodotti.length === 0 ? (
        <Avviso tono="info">
          <p>{t('nessunProdotto')}</p>
        </Avviso>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-0">
        <div className="flex min-w-0 flex-col gap-4 lg:pr-5">
          <CampoSelezione
            data-autofocus=""
            etichetta={t('prodotto')}
            value={ricettaId}
            errore={tentato && !ricettaId ? t('erroreProdotto') : undefined}
            onChange={scegliProdotto}
          >
            <option value="">{t('scegliProdotto')}</option>
            {prodotti.map((p) => (
              <option key={p.ricettaId} value={p.ricettaId}>
                {p.codice ? `${p.nome} (${p.codice})` : p.nome}
              </option>
            ))}
          </CampoSelezione>
          <div className="grid grid-cols-2 gap-3">
            <Campo
              etichetta={t('quantita')}
              inputMode="decimal"
              value={quantita}
              errori={
                erroreCampo(numeri.leggi(quantita, { negativi: false, zero: false }).errore) ??
                (tentato && !numero(quantita) ? [t('erroreQuantita')] : undefined)
              }
              onChange={(e) => {
                setQuantita(e.target.value);
              }}
            />
            <CampoSelezione
              etichetta={t('unita')}
              value={unita}
              onChange={(v) => {
                setUnita(v as UnitaLottoProduzione);
              }}
            >
              {UNITA_LOTTO_PRODUZIONE.map((u) => (
                <option key={u} value={u}>
                  {t(`unitaValori.${u}`)}
                </option>
              ))}
            </CampoSelezione>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo
              etichetta={t('prodottoIl')}
              type="date"
              value={prodottoIl}
              onChange={(e) => {
                setProdottoIl(e.target.value);
              }}
            />
            <CampoSelezione
              etichetta={t('stato')}
              value={stato}
              onChange={(v) => {
                setStato(v as (typeof STATI_INIZIALI_LOTTO)[number]);
              }}
            >
              {STATI_INIZIALI_LOTTO.filter((s) => approva || s !== 'rilasciato').map((s) => (
                <option key={s} value={s}>
                  {t(`stati.${s}`)}
                </option>
              ))}
            </CampoSelezione>
          </div>
          <Campo
            etichetta={t('codice')}
            aiuto={
              formato
                ? t('aiutoCodiceFormato', {
                    formato: formato.formato,
                    interpolation: { escapeValue: false },
                  })
                : t('aiutoCodiceSenzaFormato')
            }
            value={codice}
            spellCheck={false}
            autoCapitalize="characters"
            onChange={(e) => {
              setCodice(e.target.value);
            }}
          />
          <Campo
            etichetta={t('scadenza')}
            aiuto={t('aiutoScadenza')}
            type="date"
            value={scadenza}
            onChange={(e) => {
              setScadenza(e.target.value);
            }}
          />
          {scadenza ? (
            <CampoSelezione
              etichetta={t('tipoScadenza')}
              value={tipoScadenza}
              onChange={(v) => {
                setTipoScadenza(v as 'scadenza' | 'tmc');
              }}
            >
              <option value="scadenza">{t('tipiScadenza.scadenza')}</option>
              <option value="tmc">{t('tipiScadenza.tmc')}</option>
            </CampoSelezione>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <Campo
              etichetta={t('confezioni')}
              inputMode="numeric"
              value={confezioni}
              errori={erroreCampo(numeri.leggi(confezioni, OPZIONI_CONFEZIONI).errore)}
              onChange={(e) => {
                setConfezioni(e.target.value);
              }}
            />
            <Campo
              etichetta={t('linea')}
              value={linea}
              onChange={(e) => {
                setLinea(e.target.value);
              }}
            />
          </div>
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
          aria-labelledby={idConsumi}
          className="flex min-w-0 flex-col gap-4 border-t border-primario/10 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5"
        >
          <div className="flex flex-col gap-1">
            <h3 id={idConsumi} className="text-titolo-scheda">
              {t('consumi')}
            </h3>
            <p className="text-sm text-neutro-600">{t('spiegazioneConsumi')}</p>
          </div>
          {ricettaId ? (
            <ProposteFefo
              key={ricettaId}
              tenantId={tenantId}
              sedeId={sedeId}
              ricettaId={ricettaId}
              quantita={numero(quantita)}
              unita={unita}
              onProposta={setRighe}
            />
          ) : null}
          <RigheConsumo
            righe={righe}
            onRighe={setRighe}
            disponibili={disponibili.data}
            tentato={tentato}
          />
        </div>
      </div>
    </PannelloModulo>
  );
}
