import {
  STATI_QUALIFICA,
  TRASPORTI_FORNITORE,
  formattaData,
  type CriterioQualifica,
  type Fornitore,
  type SchedaQualifica,
  type StatoQualifica,
} from '@haccp/shared';
import {
  Avviso,
  Badge,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie, useNuovoDocumento } from '../../api/documenti.js';
import { queryContesto } from '../../api/query.js';
import {
  queryFornitore,
  querySchedaQualifica,
  useSchedaFornitore,
} from '../../api/qualifica-fornitori.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { Campo } from '../../componenti/Campo.js';
import { dataIt, StatoScadenzaDoc } from '../documenti/comune.js';
import { BadgeStatoQualifica } from './comune.js';

const rotta = getRouteApi('/t/$tenantId/fornitori/$fornitoreId');
const classeCampo = classiControllo();

function ModuloAnagrafica({
  tenantId,
  f,
  tipi,
  onChiudi,
  onFatto,
}: {
  tenantId: string;
  f: Fornitore;
  tipi: readonly string[];
  onChiudi: () => void;
  onFatto: () => void;
}) {
  const { t } = useTranslation('qualificaFornitori');
  const { anagrafica } = useSchedaFornitore(tenantId, f.id);
  const idTipo = useId();
  const idTrasporto = useId();
  const [tipo, setTipo] = useState(f.tipo ?? '');
  const [indirizzo, setIndirizzo] = useState(f.indirizzo ?? '');
  const [stabilimento, setStabilimento] = useState(f.stabilimento ?? '');
  const [registrazione, setRegistrazione] = useState(f.numeroRegistrazione ?? '');
  const [riconoscimento, setRiconoscimento] = useState(f.numeroRiconoscimento ?? '');
  const [verificato, setVerificato] = useState(f.numeroVerificatoIl ?? '');
  const [dove, setDove] = useState(f.numeroVerificatoDove ?? '');
  const [origine, setOrigine] = useState(f.origineAnimale);
  const [trasporto, setTrasporto] = useState<string>(f.trasporto ?? '');
  const [temperatura, setTemperatura] = useState(f.temperaturaControllata ?? false);
  const [occasionale, setOccasionale] = useState(f.acquistoOccasionale);
  const opzioniTipo = tipo && !tipi.includes(tipo) ? [tipo, ...tipi] : tipi;

  function invia() {
    anagrafica.mutate(
      {
        tipo,
        indirizzo,
        stabilimento,
        numeroRegistrazione: registrazione,
        numeroRiconoscimento: riconoscimento,
        numeroVerificatoIl: verificato || null,
        numeroVerificatoDove: dove,
        origineAnimale: origine,
        trasporto: TRASPORTI_FORNITORE.find((x) => x === trasporto) ?? null,
        temperaturaControllata: temperatura,
        acquistoOccasionale: occasionale,
      },
      { onSuccess: onFatto },
    );
  }
  const spunta = (etichetta: string, valore: boolean, imposta: (v: boolean) => void) => (
    <label className="flex min-h-tocco items-center gap-3">
      <input
        type="checkbox"
        className="size-5"
        checked={valore}
        onChange={(e) => {
          imposta(e.target.checked);
        }}
      />
      <span>{etichetta}</span>
    </label>
  );
  return (
    <PannelloModulo
      titolo={t('modificaAnagrafica')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('modificaAnagrafica')}
      azioneInCorso={t('modificaAnagrafica')}
      inCorso={anagrafica.isPending}
      avviso={anagrafica.error ? <AvvisoErrore errore={anagrafica.error} /> : null}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={idTipo} className="font-medium md:text-sm">
          {t('dati.tipo')}
        </label>
        <select
          id={idTipo}
          className={classeCampo}
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value);
          }}
        >
          <option value="">{t('nonIndicato')}</option>
          {opzioniTipo.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('dati.indirizzo')}
        value={indirizzo}
        maxLength={300}
        onChange={(e) => {
          setIndirizzo(e.target.value);
        }}
      />
      <Campo
        etichetta={t('dati.stabilimento')}
        value={stabilimento}
        maxLength={300}
        onChange={(e) => {
          setStabilimento(e.target.value);
        }}
      />
      <Campo
        etichetta={t('dati.registrazione')}
        value={registrazione}
        maxLength={80}
        onChange={(e) => {
          setRegistrazione(e.target.value);
        }}
      />
      <Campo
        etichetta={t('dati.riconoscimento')}
        value={riconoscimento}
        maxLength={80}
        onChange={(e) => {
          setRiconoscimento(e.target.value);
        }}
      />
      <Campo
        etichetta={t('dati.verificato')}
        type="date"
        value={verificato}
        onChange={(e) => {
          setVerificato(e.target.value);
        }}
      />
      <Campo
        etichetta={t('dati.dove')}
        value={dove}
        maxLength={300}
        onChange={(e) => {
          setDove(e.target.value);
        }}
      />
      {spunta(t('dati.origineAnimale'), origine, setOrigine)}
      <div className="flex flex-col gap-1">
        <label htmlFor={idTrasporto} className="font-medium md:text-sm">
          {t('dati.trasporto')}
        </label>
        <select
          id={idTrasporto}
          className={classeCampo}
          value={trasporto}
          onChange={(e) => {
            setTrasporto(e.target.value);
          }}
        >
          <option value="">{t('nonIndicato')}</option>
          {TRASPORTI_FORNITORE.map((x) => (
            <option key={x} value={x}>
              {t(`trasporti.${x}`)}
            </option>
          ))}
        </select>
      </div>
      {spunta(t('dati.temperatura'), temperatura, setTemperatura)}
      {spunta(t('dati.occasionale'), occasionale, setOccasionale)}
    </PannelloModulo>
  );
}

function DatiFornitore({ f }: { f: Fornitore }) {
  const { t } = useTranslation('qualificaFornitori');
  const siNo = (v: boolean | null) => (v === null ? t('nonIndicato') : v ? t('si') : t('no'));
  const righe: [string, string][] = [
    [t('dati.tipo'), f.tipo ?? t('nonIndicato')],
    [t('dati.partitaIva'), f.partitaIva ?? t('nonIndicato')],
    [t('dati.indirizzo'), f.indirizzo ?? t('nonIndicato')],
    [t('dati.stabilimento'), f.stabilimento ?? t('nonIndicato')],
    [t('dati.registrazione'), f.numeroRegistrazione ?? t('nonIndicato')],
    [t('dati.riconoscimento'), f.numeroRiconoscimento ?? t('nonIndicato')],
    [
      t('dati.verificato'),
      f.numeroVerificatoIl
        ? `${dataIt(f.numeroVerificatoIl)}${f.numeroVerificatoDove ? ` · ${f.numeroVerificatoDove}` : ''}`
        : t('nonIndicato'),
    ],
    [t('dati.origineAnimale'), siNo(f.origineAnimale)],
    [t('dati.trasporto'), f.trasporto ? t(`trasporti.${f.trasporto}`) : t('nonIndicato')],
    [t('dati.temperatura'), siNo(f.temperaturaControllata)],
    [t('dati.occasionale'), siNo(f.acquistoOccasionale)],
    [
      t('dati.contatti'),
      [f.contatti.referente, f.contatti.telefono, f.contatti.email].filter(Boolean).join(' · ') ||
        t('nonIndicato'),
    ],
  ];
  return (
    <dl className="grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-[auto_1fr]">
      {righe.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-neutro-600">{k}:</dt>
          <dd className="break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

type Risposta = 'si' | 'no' | 'na' | '';

function ModuloValutazione({
  tenantId,
  fornitoreId,
  scheda,
  onChiudi,
  onFatto,
}: {
  tenantId: string;
  fornitoreId: string;
  scheda: SchedaQualifica;
  onChiudi: () => void;
  onFatto: () => void;
}) {
  const { t } = useTranslation('qualificaFornitori');
  const { valuta } = useSchedaFornitore(tenantId, fornitoreId);
  const idStato = useId();
  const idMotivazione = useId();
  const stati = STATI_QUALIFICA.filter(
    (s) => s !== 'qualificato_con_riserva' || scheda.configurazione.conRiserva,
  );
  const [stato, setStato] = useState<StatoQualifica>(scheda.stato ?? 'da_valutare');
  const [motivazione, setMotivazione] = useState('');
  const [prossima, setProssima] = useState('');
  const [risposte, setRisposte] = useState<Record<string, { valore: string; nota: string }>>({});
  const [tentato, setTentato] = useState(false);
  const imposta = (id: string, campo: 'valore' | 'nota', v: string) => {
    setRisposte((r) => ({ ...r, [id]: { valore: '', nota: '', ...r[id], [campo]: v } }));
  };
  const daRispondere = scheda.criteri.filter((c) => c.tipoRisposta !== 'documento');

  const numeri = useNumeri();
  /** F-408: punteggio intero da 0 al massimo del criterio, letto con il lettore unico. */
  const punteggioLetto = (c: CriterioQualifica) =>
    numeri.leggi(risposte[c.id]?.valore ?? '', {
      decimali: 0,
      negativi: false,
      massimo: c.punteggioMax ?? 0,
    });
  const punteggiValidi = daRispondere.every(
    (c) => c.tipoRisposta !== 'punteggio' || !punteggioLetto(c).errore,
  );

  function valoreDi(c: CriterioQualifica): 'si' | 'no' | 'na' | number | null {
    const v = risposte[c.id]?.valore ?? '';
    if (v === '') return null;
    if (c.tipoRisposta === 'punteggio') return punteggioLetto(c).valore;
    return v === 'si' || v === 'no' || v === 'na' ? v : null;
  }

  function invia() {
    setTentato(true);
    if (!motivazione.trim() || !punteggiValidi) return;
    valuta.mutate(
      {
        stato,
        motivazione: motivazione.trim(),
        esiti: daRispondere.map((c) => ({
          criterioId: c.id,
          valore: valoreDi(c),
          nota: risposte[c.id]?.nota ?? '',
        })),
        ...(prossima ? { prossimaRivalutazioneIl: prossima } : {}),
      },
      { onSuccess: onFatto },
    );
  }

  return (
    <PannelloModulo
      titolo={t('valuta')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salvaValutazione')}
      azioneInCorso={t('salvaValutazione')}
      inCorso={valuta.isPending}
      avviso={valuta.error ? <AvvisoErrore errore={valuta.error} /> : null}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={idStato} className="font-medium md:text-sm">
          {t('nuovoStato')}
        </label>
        <select
          id={idStato}
          className={classeCampo}
          value={stato}
          onChange={(e) => {
            const s = STATI_QUALIFICA.find((x) => x === e.target.value);
            if (s) setStato(s);
          }}
        >
          {stati.map((s) => (
            <option key={s} value={s}>
              {t(`stati.${s}`)}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">{t('esitiCriteri')}</legend>
        {scheda.criteri.length === 0 ? (
          <p className="text-sm text-neutro-600">{t('nessunCriterioApplicabile')}</p>
        ) : null}
        {scheda.criteri.map((c) => {
          const doc = scheda.documentiRichiesti.find((d) => d.criterioId === c.id);
          return (
            <div key={c.id} className="flex flex-col gap-1 border-t border-bordo pt-2">
              <span className="font-medium md:text-sm">
                {c.nome}
                {c.obbligatorio ? ` · ${t('obbligatorioBreve')}` : ''}
              </span>
              {c.tipoRisposta === 'documento' ? (
                <span className="text-sm">
                  {doc ? t(`statiDocumento.${doc.stato}`) : t('statiDocumento.mancante')}
                </span>
              ) : c.tipoRisposta === 'punteggio' ? (
                <Campo
                  etichetta={t('punteggio', { max: c.punteggioMax ?? 0 })}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={c.punteggioMax ?? 0}
                  value={risposte[c.id]?.valore ?? ''}
                  errori={(() => {
                    const e = punteggioLetto(c).errore;
                    return e ? [e] : undefined;
                  })()}
                  onChange={(e) => {
                    imposta(c.id, 'valore', e.target.value);
                  }}
                />
              ) : (
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={c.nome}>
                  {(['si', 'no', 'na'] as const).map((r) => (
                    <label
                      key={r}
                      className="flex min-h-tocco items-center gap-2 rounded-lg border border-bordo px-2"
                    >
                      <input
                        type="radio"
                        name={`esito-${c.id}`}
                        className="size-5"
                        checked={(risposte[c.id]?.valore as Risposta | undefined) === r}
                        onChange={() => {
                          imposta(c.id, 'valore', r);
                        }}
                      />
                      <span>{t(`risposte.${r}`)}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </fieldset>
      <div className="flex flex-col gap-1">
        <label htmlFor={idMotivazione} className="font-medium md:text-sm">
          {t('motivazione')}
        </label>
        <p className="text-sm text-neutro-600">{t('aiutoMotivazione')}</p>
        <textarea
          id={idMotivazione}
          rows={3}
          maxLength={2000}
          className={`${classeCampo} py-2`}
          value={motivazione}
          onChange={(e) => {
            setMotivazione(e.target.value);
          }}
        />
        {tentato && !motivazione.trim() ? (
          <p className="text-sm font-medium text-tono-critico">{t('obbligatoria')}</p>
        ) : null}
      </div>
      <Campo
        etichetta={t('prossimaIl')}
        aiuto={t('aiutoProssima')}
        type="date"
        value={prossima}
        onChange={(e) => {
          setProssima(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}

function CaricaDocumento({
  tenantId,
  fornitoreId,
  onChiudi,
  onFatto,
}: {
  tenantId: string;
  fornitoreId: string;
  onChiudi: () => void;
  onFatto: () => void;
}) {
  const { t } = useTranslation('qualificaFornitori');
  const categorie = useQuery(queryCategorie(tenantId));
  const salva = useNuovoDocumento(tenantId);
  const idCategoria = useId();
  const idFile = useId();
  const [titolo, setTitolo] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [scadenza, setScadenza] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [tentato, setTentato] = useState(false);
  const attive = categorie.data?.categorie.filter((c) => c.attiva) ?? [];

  function invia() {
    setTentato(true);
    if (!titolo.trim() || !categoriaId || !file) return;
    // Stesso archivio documenti (F-055): file, versioni, antivirus, download e scadenze.
    salva.mutate(
      {
        titolo: titolo.trim(),
        categoriaId,
        sedeId: null,
        scadenza: scadenza || null,
        fornitoreId,
        file,
      },
      { onSuccess: onFatto },
    );
  }
  const obbligatorio = (vuoto: boolean) =>
    tentato && vuoto ? <p className="text-sm text-tono-critico">{t('obbligatoria')}</p> : null;
  return (
    <PannelloModulo
      titolo={t('caricaDocumento')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salvaDocumento')}
      azioneInCorso={t('caricamento')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      <Campo
        etichetta={t('titoloDocumento')}
        value={titolo}
        maxLength={200}
        errori={tentato && !titolo.trim() ? [t('obbligatoria')] : undefined}
        onChange={(e) => {
          setTitolo(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idCategoria} className="font-medium md:text-sm">
          {t('categoria')}
        </label>
        <select
          id={idCategoria}
          className={classeCampo}
          value={categoriaId}
          onChange={(e) => {
            setCategoriaId(e.target.value);
          }}
        >
          <option value="">{t('scegliCategoria')}</option>
          {attive.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
        {categorie.isSuccess && attive.length === 0 ? (
          <p className="text-sm text-neutro-600">{t('nessunaCategoria')}</p>
        ) : null}
        {obbligatorio(!categoriaId)}
      </div>
      <Campo
        etichetta={t('scadenzaDocumento')}
        type="date"
        value={scadenza}
        onChange={(e) => {
          setScadenza(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idFile} className="font-medium md:text-sm">
          {t('file')}
        </label>
        <input
          id={idFile}
          type="file"
          accept="application/pdf,image/*"
          className="min-h-tocco"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
          }}
        />
        {obbligatorio(!file)}
      </div>
    </PannelloModulo>
  );
}

const TONO_DOCUMENTO = {
  presente: 'successo',
  in_scadenza: 'attenzione',
  scaduto: 'critico',
  mancante: 'critico',
} as const;

/**
 * F-232: scheda del fornitore con anagrafica ampliata, qualifica, documenti e storico. F-270: a
 * tutta larghezza, stato e documenti a destra.
 */
export function PaginaFornitore() {
  const { t } = useTranslation('qualificaFornitori');
  const { tenantId, fornitoreId } = rotta.useParams();
  const fornitore = useQuery(queryFornitore(tenantId, fornitoreId));
  const scheda = useQuery(querySchedaQualifica(tenantId, fornitoreId));
  const contesto = useQuery(queryContesto(tenantId));
  const livelloDoc = contesto.data?.permessi.documenti.livello;
  const scriveDoc = livelloDoc === 'scrittura' || livelloDoc === 'gestione';
  const [modifica, setModifica] = useState(false);
  const [valuta, setValuta] = useState(false);
  const [carica, setCarica] = useState(false);
  const f = fornitore.data;
  const s = scheda.data;

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={f?.ragioneSociale ?? '…'}
        sottotitolo={t('scheda')}
        indietro={
          <Indietro
            nome={t('tornaFornitori')}
            collegamento={<Link to="/t/$tenantId/impostazioni/fornitori" params={{ tenantId }} />}
          />
        }
      />
      {fornitore.error ? <AvvisoErrore errore={fornitore.error} /> : null}
      {scheda.error ? <AvvisoErrore errore={scheda.error} /> : null}

      {s && f ? (
        // Stato e documenti prima nel documento (in testa sul telefono), a destra su desktop (F-266).
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_25rem]">
          <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-1">
            <Scheda>
              <h2 className="text-titolo-sezione">{t('statoAttuale')}</h2>
              {s.stato ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <BadgeStatoQualifica stato={s.stato} />
                    {s.statoIl ? (
                      <span className="text-sm text-neutro-600">
                        {t('dal', { data: formattaData(new Date(s.statoIl)) })}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm text-neutro-600">{t('notaStato')}</p>
                  {s.prossimaRivalutazioneIl ? (
                    <p>{t('prossimaRivalutazione', { data: dataIt(s.prossimaRivalutazioneIl) })}</p>
                  ) : null}
                  {s.riesameConsigliato ? (
                    <Avviso tono="attenzione">
                      <p>{t('riesameConsigliato', { count: s.ncDallUltimaValutazione })}</p>
                    </Avviso>
                  ) : null}
                  {s.modificabile ? (
                    <Pulsante
                      className="self-start"
                      onClick={() => {
                        setValuta(true);
                      }}
                    >
                      {t('valuta')}
                    </Pulsante>
                  ) : null}
                </>
              ) : (
                <p className="text-sm text-neutro-600">{t('qualificaSpenta')}</p>
              )}
              <Link
                to="/t/$tenantId/impostazioni/qualifica-fornitori"
                params={{ tenantId }}
                className="self-start font-medium text-accento hover:underline"
              >
                {t('impostazioni')}
              </Link>
            </Scheda>
            <Scheda>
              <h2 className="text-titolo-sezione">{t('documenti')}</h2>
              {s.documentiRichiesti.length > 0 ? (
                <div className="flex flex-col gap-1">
                  <h3 className="font-semibold">{t('documentiRichiesti')}</h3>
                  <ul className="flex flex-col gap-1">
                    {s.documentiRichiesti.map((d) => (
                      <li key={d.criterioId} className="flex flex-wrap items-center gap-2">
                        <span>{d.categoria.nome}</span>
                        <Badge tono={TONO_DOCUMENTO[d.stato]}>
                          {t(`statiDocumento.${d.stato}`)}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {s.documenti.length === 0 ? (
                <p className="text-sm text-neutro-600">{t('nessunDocumento')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {s.documenti.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center gap-2">
                      {/* Il download passa dalla pagina del documento (stesso meccanismo F-055). */}
                      <Link
                        to="/t/$tenantId/documenti/$documentoId"
                        params={{ tenantId, documentoId: d.id }}
                        aria-label={t('apriDocumento', { titolo: d.titolo })}
                        className="font-medium text-accento hover:underline"
                      >
                        {d.titolo}
                      </Link>
                      <span className="text-sm text-neutro-600">{d.categoria.nome}</span>
                      <StatoScadenzaDoc stato={d.statoScadenza} scadenza={d.scadenza} />
                    </li>
                  ))}
                </ul>
              )}
              {scriveDoc ? (
                <Pulsante
                  variante="secondario"
                  className="self-start"
                  onClick={() => {
                    setCarica(true);
                  }}
                >
                  {t('caricaDocumento')}
                </Pulsante>
              ) : null}
            </Scheda>
          </div>
          <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
            <Scheda>
              <h2 className="text-titolo-sezione">{t('anagrafica')}</h2>
              <DatiFornitore f={f} />
              {s.modificabile ? (
                <Pulsante
                  variante="secondario"
                  className="self-start"
                  onClick={() => {
                    setModifica(true);
                  }}
                >
                  {t('modificaAnagrafica')}
                </Pulsante>
              ) : null}
            </Scheda>
            <Scheda>
              <h2 className="text-titolo-sezione">{t('valutazioni')}</h2>
              {s.valutazioni.length === 0 ? (
                <p className="text-sm text-neutro-600">{t('nessunaValutazione')}</p>
              ) : (
                <ol className="flex flex-col gap-3">
                  {s.valutazioni.map((v) => (
                    <li key={v.id} className="flex flex-col gap-1 border-t border-bordo pt-2">
                      <span className="font-medium">
                        {t('passaggio', {
                          da: v.statoPrecedente ? t(`stati.${v.statoPrecedente}`) : '—',
                          a: t(`stati.${v.stato}`),
                        })}
                      </span>
                      <span className="text-sm text-neutro-600">
                        {t('valutataDa', {
                          data: formattaData(new Date(v.valutatoIl)),
                          nome: v.valutatoDa ?? '—',
                        })}
                        {v.ncPeriodo !== null ? ` · ${t('ncPeriodo', { count: v.ncPeriodo })}` : ''}
                      </span>
                      <span className="whitespace-pre-line">{v.motivazione}</span>
                      {v.esiti.length > 0 ? (
                        <ul className="text-sm text-neutro-600">
                          {v.esiti.map((e) => (
                            <li key={e.criterioId}>
                              {e.nome}:{' '}
                              {e.valore === null
                                ? '—'
                                : typeof e.valore === 'number'
                                  ? `${String(e.valore)}/${String(e.punteggioMax ?? '')}`
                                  : e.valore === 'si' || e.valore === 'no' || e.valore === 'na'
                                    ? t(`risposte.${e.valore}`)
                                    : t(`statiDocumento.${e.valore}`)}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </Scheda>

            <Scheda>
              <h2 className="text-titolo-sezione">{t('nc')}</h2>
              {s.nc.length === 0 ? (
                <p className="text-sm text-neutro-600">{t('nessunaNc')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {s.nc.map((n) => (
                    <li key={n.id} className="flex flex-wrap items-center gap-2">
                      <Link
                        to="/t/$tenantId/nc/$ncId"
                        params={{ tenantId, ncId: n.id }}
                        className="font-medium text-accento hover:underline"
                      >
                        {n.codice}
                      </Link>
                      <span>{n.titolo}</span>
                      <Badge
                        tono={
                          n.stato === 'chiusa' || n.stato === 'annullata' ? 'neutro' : 'attenzione'
                        }
                      >
                        {t(`statiNc.${n.stato}`)}
                      </Badge>
                      <span className="text-sm text-neutro-600">
                        {formattaData(new Date(n.rilevataIl))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Scheda>
          </div>
        </div>
      ) : null}
      {valuta && s ? (
        <ModuloValutazione
          tenantId={tenantId}
          fornitoreId={fornitoreId}
          scheda={s}
          onChiudi={() => {
            setValuta(false);
          }}
          onFatto={() => {
            setValuta(false);
          }}
        />
      ) : null}
      {modifica && s && f ? (
        <ModuloAnagrafica
          tenantId={tenantId}
          f={f}
          tipi={s.configurazione.tipiFornitore}
          onChiudi={() => {
            setModifica(false);
          }}
          onFatto={() => {
            setModifica(false);
          }}
        />
      ) : null}
      {carica ? (
        <CaricaDocumento
          tenantId={tenantId}
          fornitoreId={fornitoreId}
          onChiudi={() => {
            setCarica(false);
          }}
          onFatto={() => {
            setCarica(false);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
