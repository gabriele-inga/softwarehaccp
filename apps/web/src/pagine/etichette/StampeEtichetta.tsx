import {
  interoTra,
  LIMITI_STAMPA_ETICHETTE,
  MISURE_FORMATO_ETICHETTA,
  etichettaEntra,
  etichettaNelPosto,
  etichettaVuota,
  formatoAdattabile,
  postiPerPagina,
  type Export,
  type EtichettaComposta,
  type FormatoStampa,
  type StampaEtichetta,
} from '@haccp/shared';
import { Avviso, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { queryEsportazione, urlEsportazione } from '../../api/export.js';
import {
  queryStampeEtichette,
  useRistampaEtichetteProdotto,
  useStampaEtichetteProdotto,
} from '../../api/stampe-etichetta.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { Campo } from '../../componenti/Campo.js';
import { useFormatiAttivi } from '../etichette-interne/formati.js';

const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });

/**
 * F-307: stampa delle etichette del prodotto su fogli o rotoli (formati F-145): registro con
 * ristampa; il PDF lo prepara il worker. Si offrono solo i formati con posti abbastanza grandi.
 */
export function StampeEtichetta({
  tenantId,
  ricettaId,
  parametri,
  etichetta,
  opzioni,
  puoStampare,
}: {
  tenantId: string;
  ricettaId: string;
  parametri: StampaEtichetta & { lotto?: string; dataProduzione?: string };
  /** F-336: etichetta composta e impaginazione, per sapere in quali posti entra il testo. */
  etichetta: EtichettaComposta;
  opzioni: { ordine: readonly string[]; scala: number; confezionePiccola: boolean };
  puoStampare: boolean;
}) {
  const { t } = useTranslation('formatiStampa');
  const { t: tEtichetta } = useTranslation('etichette');
  const id = useId();
  const { formati, errore } = useFormatiAttivi(tenantId);
  // Un modello ancora senza dati non si stampa: si dice che cosa manca al posto del modulo.
  const vuota = etichettaVuota(etichetta);
  const entra = (f: FormatoStampa) => etichettaNelPosto(etichetta, f, opzioni)?.entra ?? false;
  const adatti = formati.filter(entra);
  const esclusi = formati.filter((f) => !entra(f));
  const [scelto, setScelto] = useState('');
  const formato = adatti.find((f) => f.id === scelto) ?? null;
  const [copie, setCopie] = useState('1');
  const [salta, setSalta] = useState('0');
  const stampa = useStampaEtichetteProdotto(tenantId, ricettaId);
  const [exportId, setExportId] = useState<string | null>(null);
  const adattabile = formatoAdattabile(etichetta.formato);
  const misure = MISURE_FORMATO_ETICHETTA[etichetta.formato];
  const nelPosto = adattabile && formato ? etichettaNelPosto(etichetta, formato, opzioni) : null;
  const posti = formato ? postiPerPagina(formato) : 1;
  // F-408: interi letti con il lettore unico dei numeri; posti da saltare vuoti = nessuno.
  const copieLette = interoTra(copie, 1, LIMITI_STAMPA_ETICHETTE.copieMax);
  const saltaLetto = formato?.tipo === 'foglio' ? interoTra(salta.trim() || '0', 0, posti - 1) : 0;
  const nCopie = copieLette ?? 1;
  const nSalta = saltaLetto ?? 0;
  const copieValide = copieLette !== null;
  const saltaValido = saltaLetto !== null;
  const [inviato, setInviato] = useState(false);
  function invia(ev: FormEvent) {
    ev.preventDefault();
    setInviato(true);
    if (!formato || !copieValide || !saltaValido) return;
    stampa.mutate(
      {
        ...parametri,
        confezionePiccola: opzioni.confezionePiccola,
        formatoStampaId: formato.id,
        copie: nCopie,
        salta: nSalta,
      },
      {
        onSuccess: (e) => {
          setExportId(e.export.id);
        },
      },
    );
  }
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
      aria-labelledby={`${id}-titolo`}
    >
      <h2 id={`${id}-titolo`} className="text-titolo-sezione">
        {t('prodotto.titolo')}
      </h2>
      <p className="text-sm text-neutro-600">{t('prodotto.spiegazione')}</p>
      {errore ? <AvvisoErrore errore={errore} /> : null}
      {vuota ? <p role="status">{tEtichetta('misure.vuota')}</p> : null}
      {!vuota && formati.length > 0 && adatti.length === 0 ? (
        <p role="status">
          {adattabile
            ? t('prodotto.nessunoEntra')
            : t('prodotto.nessunoAdatto', { l: misure.larghezzaMm, a: misure.altezzaMm })}
        </p>
      ) : null}
      {formati.length === 0 ? <p>{t('nessunFormato')}</p> : null}
      {!vuota && esclusi.length > 0 && adatti.length > 0 ? (
        <p className="text-sm text-neutro-600">
          {t('prodotto.esclusi', { nomi: esclusi.map((f) => f.nome).join(', ') })}
        </p>
      ) : null}
      {!puoStampare ? <p className="text-sm">{t('prodotto.senzaPermesso')}</p> : null}
      {puoStampare && !vuota && adatti.length > 0 ? (
        <form noValidate onSubmit={invia} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_10rem_14rem]">
            <SceltaFormatoAdatto
              formati={adatti}
              valore={formato?.id ?? ''}
              errore={inviato && !formato}
              onCambia={setScelto}
            />
            <Campo
              etichetta={t('prodotto.copie')}
              type="number"
              inputMode="numeric"
              min={1}
              max={LIMITI_STAMPA_ETICHETTE.copieMax}
              value={copie}
              errori={
                inviato && !copieValide
                  ? [t('prodotto.copieNonValide', { max: LIMITI_STAMPA_ETICHETTE.copieMax })]
                  : undefined
              }
              onChange={(e) => {
                setCopie(e.target.value);
              }}
            />
            {formato?.tipo === 'foglio' ? (
              <Campo
                etichetta={t('prodotto.saltaPosti')}
                type="number"
                inputMode="numeric"
                min={0}
                max={posti - 1}
                value={salta}
                aiuto={t('prodotto.aiutoSaltaPosti', { max: posti - 1 })}
                errori={
                  inviato && !saltaValido
                    ? [t('prodotto.saltaNonValido', { max: posti - 1 })]
                    : undefined
                }
                onChange={(e) => {
                  setSalta(e.target.value);
                }}
              />
            ) : null}
          </div>
          {nelPosto?.entra ? (
            <p role="status" className="text-sm text-neutro-600">
              {tEtichetta('misure.carattere', {
                pt: String(nelPosto.adattamento.pt).replace('.', ','),
              })}
              {nelPosto.adattamento.nutrizioneInRiga ? ` ${tEtichetta('misure.inRiga')}` : null}
            </p>
          ) : null}
          {stampa.error ? <ErroreStampa errore={stampa.error} /> : null}
          <Pulsante type="submit" className="self-start" disabled={stampa.isPending}>
            {stampa.isPending ? t('prodotto.inCorso') : t('prodotto.registra')}
          </Pulsante>
        </form>
      ) : null}
      {exportId ? <StatoPdf tenantId={tenantId} exportId={exportId} /> : null}
      <Registro
        tenantId={tenantId}
        ricettaId={ricettaId}
        formati={formati}
        puoStampare={puoStampare}
        onPdf={setExportId}
      />
    </section>
  );
}

/** F-336: se il testo non ci sta lo si dice, con che cosa resta da fare. */
function ErroreStampa({ errore }: { errore: unknown }) {
  const { t } = useTranslation('formatiStampa');
  return errore instanceof ErroreApi && errore.codice === 'ETICHETTA_NON_ENTRA' ? (
    <Avviso tono="critico" role="alert">
      <p>{t('prodotto.nonEntra')}</p>
    </Avviso>
  ) : (
    <AvvisoErrore errore={errore} />
  );
}

function SceltaFormatoAdatto({
  formati,
  valore,
  errore,
  onCambia,
}: {
  formati: readonly FormatoStampa[];
  valore: string;
  errore?: boolean;
  onCambia: (id: string) => void;
}) {
  const { t } = useTranslation('formatiStampa');
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {t('prodotto.formato')}
      </label>
      <Selezione
        id={id}
        value={valore}
        errore={errore ?? false}
        onChange={(e) => {
          onCambia(e.target.value);
        }}
      >
        <option value="">{t('prodotto.scegli')}</option>
        {formati.map((f) => (
          <option key={f.id} value={f.id}>
            {f.nome}
          </option>
        ))}
      </Selezione>
    </div>
  );
}

/** Stato del PDF in preparazione (come `ScaricaPdf`). */
function StatoPdf({ tenantId, exportId }: { tenantId: string; exportId: string }) {
  const { t } = useTranslation('moduli');
  const { t: tAnteprima } = useTranslation('anteprima');
  const q = useQuery(queryEsportazione(tenantId, exportId));
  const e: Export | undefined = q.data;
  if (!e || e.stato === 'in_coda' || e.stato === 'in_corso')
    return (
      <span className="text-sm text-neutro-600" role="status">
        {t('inPreparazione')}
      </span>
    );
  if (e.stato === 'completato' && e.url)
    return (
      <ApriFile
        sorgente={sorgenteUrl(tAnteprima('nomi.stampaEtichette'), () =>
          urlEsportazione(tenantId, e.id),
        )}
        className="min-h-tocco self-start text-left font-medium underline"
      >
        {t('apriPdf')}
      </ApriFile>
    );
  return e.stato === 'errore' ? (
    <span className="text-sm text-tono-critico">{t('errore')}</span>
  ) : null;
}

function Registro({
  tenantId,
  ricettaId,
  formati,
  puoStampare,
  onPdf,
}: {
  tenantId: string;
  ricettaId: string;
  formati: readonly FormatoStampa[];
  puoStampare: boolean;
  onPdf: (exportId: string) => void;
}) {
  const { t } = useTranslation('formatiStampa');
  const { t: tEtichetta } = useTranslation('etichette');
  const id = useId();
  const q = useQuery(queryStampeEtichette(tenantId, ricettaId));
  const [aperta, setAperta] = useState<string | null>(null);
  return (
    <section
      className="flex flex-col gap-2 border-t border-primario/10 pt-4"
      aria-labelledby={`${id}-registro`}
    >
      <h3 id={`${id}-registro`} className="text-titolo-scheda">
        {t('prodotto.registro')}
      </h3>
      {q.error ? <AvvisoErrore errore={q.error} /> : null}
      {q.data && q.data.stampe.length === 0 ? <p>{t('prodotto.nessunaStampa')}</p> : null}
      <ul className="flex flex-col divide-y divide-primario/10 text-sm empty:hidden">
        {q.data?.stampe.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 py-1.5">
            <span className="min-w-48 flex-1">
              {t('prodotto.voce', {
                quando: dataOra(s.stampataIl),
                copie: s.copie,
                formato: s.formatoStampa.nome,
                modello: tEtichetta(`modelli.${s.formato}`),
                lotto: s.lotto ?? t('prodotto.senzaLotto'),
                operatore: s.operatore,
              })}
              {s.mercato !== 'ue'
                ? ` ${t('prodotto.vocePaese', { paese: tEtichetta(`vendita.mercati.${s.mercato}`) })}`
                : null}
              {s.ristampaDi ? ` ${t('prodotto.voceRistampa')}` : null}
            </span>
            {puoStampare && aperta !== s.id ? (
              <Pulsante
                type="button"
                variante="secondario"
                dimensione="compatto"
                aria-label={t('prodotto.ristampaDi', { quando: dataOra(s.stampataIl) })}
                onClick={() => {
                  setAperta(s.id);
                }}
              >
                {t('prodotto.ristampa')}
              </Pulsante>
            ) : null}
            {puoStampare && aperta === s.id ? (
              <ModuloRistampa
                tenantId={tenantId}
                ricettaId={ricettaId}
                stampaId={s.id}
                copieIniziali={s.copie}
                formatoIniziale={s.formatoStampa.id}
                // Il testo lo controlla l'api: qui bastano i posti abbastanza grandi.
                formati={formati.filter((f) => etichettaEntra(s.formato, f))}
                onChiudi={() => {
                  setAperta(null);
                }}
                onPdf={(e) => {
                  setAperta(null);
                  onPdf(e);
                }}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ModuloRistampa(props: {
  tenantId: string;
  ricettaId: string;
  stampaId: string;
  copieIniziali: number;
  formatoIniziale: string;
  formati: readonly FormatoStampa[];
  onChiudi: () => void;
  onPdf: (exportId: string) => void;
}) {
  const { t } = useTranslation('formatiStampa');
  const ristampa = useRistampaEtichetteProdotto(props.tenantId, props.ricettaId);
  const [copie, setCopie] = useState(String(props.copieIniziali));
  const [scelto, setScelto] = useState<string | null>(null);
  // Proposto il formato della stampa originale finché si può usare.
  const formatoId =
    scelto ??
    (props.formati.some((f) => f.id === props.formatoIniziale) ? props.formatoIniziale : '');
  const copieLette = interoTra(copie, 1, LIMITI_STAMPA_ETICHETTE.copieMax);
  const n = copieLette ?? 1;
  const valide = copieLette !== null;
  function invia(ev: FormEvent) {
    ev.preventDefault();
    if (!valide || !formatoId) return;
    ristampa.mutate(
      { stampaId: props.stampaId, copie: n, formatoStampaId: formatoId },
      {
        onSuccess: (e) => {
          props.onPdf(e.export.id);
        },
      },
    );
  }
  return (
    <form
      className="flex w-full flex-col gap-3 rounded-md bg-primario/5 p-3"
      onSubmit={invia}
      noValidate
    >
      <Campo
        etichetta={t('prodotto.copie')}
        type="number"
        inputMode="numeric"
        min={1}
        max={LIMITI_STAMPA_ETICHETTE.copieMax}
        value={copie}
        onChange={(e) => {
          setCopie(e.target.value);
        }}
      />
      <SceltaFormatoAdatto formati={props.formati} valore={formatoId} onCambia={setScelto} />
      {ristampa.error ? <ErroreStampa errore={ristampa.error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Pulsante type="submit" disabled={ristampa.isPending || !valide || !formatoId}>
          {ristampa.isPending ? t('prodotto.inCorso') : t('prodotto.conferma')}
        </Pulsante>
        <Pulsante type="button" variante="secondario" onClick={props.onChiudi}>
          {t('prodotto.annulla')}
        </Pulsante>
      </div>
    </form>
  );
}
