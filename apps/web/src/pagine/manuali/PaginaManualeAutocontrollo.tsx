/**
 * F-210: manuale di autocontrollo della sede corrente. Si sceglie la tipologia di attività
 * (indicazione di partenza), si leggono i capitoli composti con i dati del software, si
 * modificano i testi e si genera il PDF, che diventa una nuova versione del manuale HACCP (F-174)
 * da approvare con la firma. Le voci mancanti restano «da completare», mai inventate. Prima di
 * generare si può aprire l'anteprima: la stessa pagina del PDF (composta dall'api con il modello
 * del worker) in un iframe `sandbox=""` dentro un dialogo a tutto schermo.
 */
import {
  PARTI_MANUALE,
  TIPOLOGIE_ATTIVITA,
  type CapitoloComposto,
  type DatiManuale,
  type ManualeAutocontrollo,
  type TipologiaAttivita,
} from '@haccp/shared';
import {
  AreaTesto,
  Avviso,
  Badge,
  ContenitorePagina,
  Dialogo,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryAnteprimaManuale,
  queryManualeAutocontrollo,
  useManualeAutocontrollo,
} from '../../api/manuale-autocontrollo.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk } from '../accesso/comune.js';
import { formattaData } from '../documenti/comune.js';

const rotta = getRouteApi('/t/$tenantId/documenti/manuale/autocontrollo');

const classiLink = 'flex min-h-tocco items-center font-medium text-accento underline';

const tipologiaValida = (t: string | null | undefined): TipologiaAttivita | '' => {
  const v = (t ?? '').trim().toLowerCase();
  return (TIPOLOGIE_ATTIVITA as readonly string[]).includes(v) ? (v as TipologiaAttivita) : '';
};

function SceltaTipologia({
  valore,
  onCambia,
}: {
  valore: TipologiaAttivita | '';
  onCambia: (t: TipologiaAttivita | '') => void;
}) {
  const { t } = useTranslation('manualeAutocontrollo');
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {t('tipologia')}
      </label>
      <Selezione
        id={id}
        value={valore}
        aria-describedby={`${id}-nota`}
        onChange={(e) => {
          onCambia(tipologiaValida(e.target.value));
        }}
      >
        <option value="">{t('scegli')}</option>
        {TIPOLOGIE_ATTIVITA.map((x) => (
          <option key={x} value={x}>
            {t(`tipologie.${x}`)}
          </option>
        ))}
      </Selezione>
      <p id={`${id}-nota`} className="text-sm text-neutro-600">
        {t('tipologiaNota')}
      </p>
    </div>
  );
}

/** Collegamento alla pagina da cui vengono i dati di un capitolo. */
function LinkDati({
  tenantId,
  blocco,
  pianoId,
}: {
  tenantId: string;
  blocco: CapitoloComposto['dati'];
  pianoId: string | null;
}) {
  const { t } = useTranslation('manualeAutocontrollo');
  const testo = t('apriDati');
  const p = { tenantId };
  switch (blocco) {
    case 'impresa':
      return (
        <Link to="/t/$tenantId/impostazioni/dati-legali" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'locali':
      return (
        <Link to="/t/$tenantId/impostazioni/attrezzature" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'organigramma':
      return (
        <Link to="/t/$tenantId/impostazioni/addetti" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'prodotti':
      return (
        <Link to="/t/$tenantId/impostazioni/ricette" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'diagramma':
    case 'pericoli':
      return pianoId ? (
        <Link
          to="/t/$tenantId/piano/$pianoId"
          params={{ tenantId, pianoId }}
          className={classiLink}
        >
          {testo}
        </Link>
      ) : (
        <Link to="/t/$tenantId/piano" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'riesame':
      return pianoId ? (
        <Link
          to="/t/$tenantId/piano/$pianoId/riesame"
          params={{ tenantId, pianoId }}
          className={classiLink}
        >
          {testo}
        </Link>
      ) : (
        <Link to="/t/$tenantId/piano" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'pulizie':
      return (
        <Link to="/t/$tenantId/impostazioni/piano-pulizie" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'strumenti':
      return (
        <Link to="/t/$tenantId/impostazioni/strumenti" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'fornitori':
      return (
        <Link to="/t/$tenantId/impostazioni/fornitori" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'analisi':
      return (
        <Link to="/t/$tenantId/analisi" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'formazione':
      return (
        <Link to="/t/$tenantId/formazione" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'procedure':
      return (
        <Link to="/t/$tenantId/procedure" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    case 'registri':
      return (
        <Link to="/t/$tenantId/impostazioni/punti-controllo" params={p} className={classiLink}>
          {testo}
        </Link>
      );
    default:
      return null;
  }
}

/** Sintesi dei dati del software riportati nel capitolo (il dettaglio è nel PDF). */
function righeDati(
  blocco: CapitoloComposto['dati'],
  d: DatiManuale,
  t: (k: string, o?: Record<string, unknown>) => string,
): string[] {
  const vuoto = t('impresa.vuoto');
  switch (blocco) {
    case 'impresa': {
      const i = d.impresa;
      return [
        `${t('impresa.ragioneSociale')}: ${i.ragioneSociale || vuoto}`,
        `${t('impresa.piva')}: ${i.piva ?? i.codiceFiscale ?? vuoto}`,
        `${t('impresa.sedeLegale')}: ${i.sedeLegale ?? vuoto}`,
        `${t('impresa.rea')}: ${i.numeroRea ?? vuoto}`,
        `${t('impresa.titolare')}: ${i.titolare ?? vuoto}`,
        `${t('impresa.sede')}: ${i.sede.nome}`,
        `${t('impresa.indirizzo')}: ${i.sede.indirizzo ?? vuoto}`,
        `${t('impresa.scia')}: ${i.scia?.numeroProtocollo ?? i.sede.numeroRegistrazione ?? vuoto}`,
      ];
    }
    case 'locali':
      return [
        ...(d.locali.length > 0 ? [t('conteggi.locali', { elenco: d.locali.join(', ') })] : []),
        t('conteggi.attrezzature', { n: d.attrezzature.length }),
      ];
    case 'organigramma':
      return [
        ...(d.organigramma.responsabili.length > 0
          ? [
              t('conteggi.responsabili', {
                elenco: d.organigramma.responsabili.map((r) => r.nome).join(', '),
              }),
            ]
          : []),
        t('conteggi.addetti', { n: d.organigramma.addetti.length }),
      ];
    case 'prodotti':
      return [
        t('conteggi.prodotti', {
          n: d.prodotti.length,
          compilate: d.prodotti.filter((p) => p.aggiornatoIl !== null).length,
        }),
        ...(d.prodotti.length > 0
          ? [t('conteggi.prodottiElenco', { elenco: d.prodotti.map((p) => p.nome).join(', ') })]
          : []),
      ];
    case 'diagramma':
      return d.piano
        ? [
            t('conteggi.piano', { titolo: d.piano.titolo, numero: d.piano.numero }),
            t('conteggi.fasi', { n: d.piano.fasi.length }),
          ]
        : [];
    case 'pericoli':
      return d.piano
        ? [
            t('conteggi.pericoli', {
              n: d.piano.pericoli.length,
              punti: d.piano.puntiCritici.length,
            }),
          ]
        : [];
    case 'pulizie':
      return [t('conteggi.pulizie', { n: d.pulizie.length })];
    case 'strumenti':
      return [t('conteggi.strumenti', { n: d.strumenti.length })];
    case 'fornitori':
      return [t('conteggi.fornitori', { n: d.fornitori.length })];
    case 'analisi':
      return [t('conteggi.analisi', { n: d.analisi.length })];
    case 'formazione':
      return [
        t('conteggi.formazione', {
          addetti: d.formazione.addetti,
          attestati: d.formazione.attestati,
          scaduti: d.formazione.scaduti,
          senza: d.formazione.addettiSenzaAttestato,
        }),
      ];
    case 'procedure':
      return [
        t('conteggi.procedure', {
          n: d.procedure.length,
          inVigore: d.procedure.filter((p) => p.versione !== null).length,
        }),
      ];
    case 'registri':
      return [
        t('conteggi.registri', { n: d.registri.punti.length, modelli: d.registri.modelli.length }),
      ];
    case 'riesame':
      return d.riesame
        ? [t('conteggi.riesame', { data: d.riesame.eseguitoIl.split('-').reverse().join('/') })]
        : [];
    default:
      return [];
  }
}

function Sottosezione({ titolo, children }: { titolo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h4 className="font-medium">{titolo}</h4>
      {children}
    </div>
  );
}

function Capitolo({
  tenantId,
  sedeId,
  tipologia,
  numero,
  c,
  d,
  onModificato,
}: {
  tenantId: string;
  sedeId: string;
  tipologia: TipologiaAttivita;
  numero: number;
  c: CapitoloComposto;
  d: DatiManuale;
  /** Il testo differisce da quello salvato (l'anteprima e il PDF riportano solo i salvati). */
  onModificato: (chiave: string, modificato: boolean) => void;
}) {
  const { t } = useTranslation('manualeAutocontrollo');
  const { salva } = useManualeAutocontrollo(tenantId, sedeId);
  const id = useId();
  const [testo, setTesto] = useState(c.testo);
  const [salvato, setSalvato] = useState(false);
  const modificato = testo !== c.testo;
  useEffect(() => {
    onModificato(c.chiave, modificato);
    return () => {
      onModificato(c.chiave, false);
    };
  }, [onModificato, c.chiave, modificato]);
  const righe = righeDati(c.dati, d, t as (k: string, o?: Record<string, unknown>) => string);

  function invia(e: FormEvent) {
    e.preventDefault();
    setSalvato(false);
    salva.mutate(
      { tipologia, capitoli: { [c.chiave]: testo } },
      {
        onSuccess: () => {
          setSalvato(true);
        },
      },
    );
  }

  return (
    <details className="group rounded-lg border border-bordo bg-superficie">
      <summary className="flex min-h-tocco cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3">
        <h3 className="font-semibold">{`${String(numero)}. ${c.titolo}`}</h3>
        {c.daCompletare.length > 0 ? (
          <Badge tono="attenzione">{t('badgeDaCompletare', { n: c.daCompletare.length })}</Badge>
        ) : (
          <Badge tono="successo">{t('badgeCompleto')}</Badge>
        )}
      </summary>
      <div className="flex flex-col gap-4 border-t border-bordo px-4 py-4">
        {c.dati ? (
          <Sottosezione titolo={t('datiSistema')}>
            {righe.length > 0 ? (
              <ul className="list-disc pl-6 text-sm">
                {righe.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-neutro-600">{t('nessunDato')}</p>
            )}
            <LinkDati tenantId={tenantId} blocco={c.dati} pianoId={d.piano?.id ?? null} />
          </Sottosezione>
        ) : null}
        {c.procedure.length > 0 ? (
          <Sottosezione titolo={t('procedureCollegate')}>
            <ul className="flex flex-col gap-1">
              {c.procedure.map((p) => (
                <li key={p.codice} className="flex flex-wrap items-center gap-2">
                  {p.proceduraId ? (
                    <Link
                      to="/t/$tenantId/procedure/$proceduraId"
                      params={{ tenantId, proceduraId: p.proceduraId }}
                      className={classiLink}
                    >
                      {p.titolo}
                    </Link>
                  ) : (
                    <span>{p.titolo}</span>
                  )}
                  <Badge
                    tono={
                      p.stato === 'in_vigore'
                        ? 'successo'
                        : p.stato === 'bozza'
                          ? 'attenzione'
                          : 'neutro'
                    }
                  >
                    {t(`statiProcedura.${p.stato}`)}
                  </Badge>
                </li>
              ))}
            </ul>
            {c.procedure.some((p) => p.stato === 'da_adottare') ? (
              <Link to="/t/$tenantId/procedure" params={{ tenantId }} className={classiLink}>
                {t('adotta')}
              </Link>
            ) : null}
          </Sottosezione>
        ) : null}
        {c.daCompletare.length > 0 ? (
          <Avviso tono="attenzione">
            <p className="font-medium">{t('daCompletare')}</p>
            <ul className="list-disc pl-6">
              {c.daCompletare.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </Avviso>
        ) : null}
        <form noValidate onSubmit={invia} className="flex flex-col gap-2">
          <label htmlFor={id} className="font-medium">
            {t('testo')}
          </label>
          <AreaTesto
            id={id}
            rows={Math.min(14, Math.max(4, testo.split('\n').length + 1))}
            value={testo}
            maxLength={20_000}
            aria-describedby={`${id}-nota`}
            onChange={(e) => {
              setTesto(e.target.value);
              setSalvato(false);
            }}
          />
          <p id={`${id}-nota`} className="text-sm text-neutro-600">
            {t('testoNota')}
          </p>
          {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
          {salvato ? <AvvisoOk>{t('capitoloSalvato')}</AvvisoOk> : null}
          <Pulsante
            type="submit"
            variante="secondario"
            className="self-start"
            disabled={salva.isPending || testo === c.testo}
            aria-busy={salva.isPending}
          >
            {salva.isPending ? t('salvataggio') : t('salvaCapitolo')}
          </Pulsante>
        </form>
      </div>
    </details>
  );
}

/** Pagina del PDF in un iframe senza permessi (niente script, origine opaca). */
function ContenutoAnteprima({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('manualeAutocontrollo');
  const anteprima = useQuery(queryAnteprimaManuale(tenantId, sedeId));
  if (anteprima.error)
    return (
      <div className="p-4">
        <AvvisoErrore errore={anteprima.error} />
      </div>
    );
  if (anteprima.data === undefined)
    return (
      <p role="status" className="p-4">
        {t('anteprimaCaricamento')}
      </p>
    );
  return (
    <iframe
      title={t('anteprimaContenuto')}
      sandbox=""
      referrerPolicy="no-referrer"
      srcDoc={anteprima.data}
      className="min-h-0 w-full flex-1 border-0 bg-neutro-200"
    />
  );
}

function Riepilogo({
  tenantId,
  m,
  nonSalvati,
}: {
  tenantId: string;
  m: ManualeAutocontrollo;
  nonSalvati: boolean;
}) {
  const { t } = useTranslation('manualeAutocontrollo');
  const { salva, genera } = useManualeAutocontrollo(tenantId, m.sedeId);
  const bozza = m.bozza;
  const [tipologia, setTipologia] = useState<TipologiaAttivita | ''>(bozza?.tipologia ?? '');
  const [richiesta, setRichiesta] = useState(false);
  const [anteprima, setAnteprima] = useState(false);
  if (!bozza) return null;
  const voci = m.capitoli.reduce((n, c) => n + c.daCompletare.length, 0);
  const capitoli = m.capitoli.filter((c) => c.daCompletare.length > 0).length;
  const inAttesa = m.manuale?.versioneInAttesa ?? null;
  const stato = m.ultimaGenerazione?.stato;
  function richiediPdf() {
    genera.mutate(undefined, {
      onSuccess: () => {
        setRichiesta(true);
        setAnteprima(false);
      },
    });
  }

  return (
    <Scheda className="flex flex-col gap-3">
      <IntestazioneScheda titolo={t('riepilogo')} />
      <p className="text-sm text-neutro-600">
        {t('aggiornata', {
          nome: bozza.aggiornatoDa,
          data: formattaData(new Date(bozza.aggiornatoIl)),
        })}
      </p>
      {bozza.generatoIl ? (
        <p className="text-sm text-neutro-600">
          {t('generata', {
            nome: bozza.generatoDa ?? '',
            data: formattaData(new Date(bozza.generatoIl)),
          })}
        </p>
      ) : null}
      <form
        noValidate
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (tipologia) salva.mutate({ tipologia });
        }}
      >
        <SceltaTipologia valore={tipologia} onCambia={setTipologia} />
        {tipologia !== bozza.tipologia ? (
          <Pulsante
            type="submit"
            variante="secondario"
            className="self-start"
            disabled={!tipologia || salva.isPending}
          >
            {salva.isPending ? t('salvataggio') : t('cambiaTipologia')}
          </Pulsante>
        ) : null}
        {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      </form>
      {voci === 0 ? (
        <p>{t('completo')}</p>
      ) : (
        <p className="font-medium">{t('vociDaCompletare', { n: voci, capitoli })}</p>
      )}
      {inAttesa !== null ? (
        <Avviso tono="attenzione">
          <p>{t('inAttesa', { n: inAttesa })}</p>
          <Link to="/t/$tenantId/documenti/manuale" params={{ tenantId }} className={classiLink}>
            {t('vaiAlManuale')}
          </Link>
        </Avviso>
      ) : null}
      {stato ? (
        <p role="status" className="font-medium">
          {t(`stati.${stato}`)}
        </p>
      ) : richiesta ? (
        <p role="status">{t('richiesta')}</p>
      ) : null}
      {nonSalvati ? (
        <Avviso tono="attenzione">
          <p>{t('anteprimaNonSalvati')}</p>
        </Avviso>
      ) : null}
      {m.puoGenerare && inAttesa === null ? (
        <p className="text-sm text-neutro-600">{t('generaNota')}</p>
      ) : null}
      {genera.error && !anteprima ? <AvvisoErrore errore={genera.error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Pulsante
          variante="secondario"
          onClick={() => {
            setAnteprima(true);
          }}
        >
          {t('anteprima')}
        </Pulsante>
        {m.puoGenerare && inAttesa === null ? (
          <Pulsante disabled={genera.isPending} aria-busy={genera.isPending} onClick={richiediPdf}>
            {genera.isPending ? t('generazione') : t('genera')}
          </Pulsante>
        ) : null}
      </div>
      {m.puoGenerare ? null : <p className="text-sm text-neutro-600">{t('noGenera')}</p>}
      <Dialogo
        aperto={anteprima}
        onChiudi={() => {
          setAnteprima(false);
        }}
        titolo={t('anteprimaTitolo')}
        descrizione={t('anteprimaNota')}
        azioni={
          <>
            {m.puoGenerare ? (
              <Pulsante
                disabled={genera.isPending || inAttesa !== null}
                aria-busy={genera.isPending}
                onClick={richiediPdf}
              >
                {genera.isPending ? t('generazione') : t('genera')}
              </Pulsante>
            ) : null}
            <Pulsante
              variante="secondario"
              data-autofocus
              onClick={() => {
                setAnteprima(false);
              }}
            >
              {t('chiudi')}
            </Pulsante>
          </>
        }
      >
        {nonSalvati || inAttesa !== null || genera.error || !m.puoGenerare ? (
          <div className="flex flex-col gap-2 px-4 pt-3">
            {nonSalvati ? (
              <Avviso tono="attenzione">
                <p>{t('anteprimaNonSalvati')}</p>
              </Avviso>
            ) : null}
            {inAttesa !== null ? (
              <Avviso tono="attenzione">
                <p>{t('inAttesa', { n: inAttesa })}</p>
              </Avviso>
            ) : null}
            {m.puoGenerare ? null : <p className="text-sm text-neutro-600">{t('noGenera')}</p>}
            {genera.error ? <AvvisoErrore errore={genera.error} /> : null}
          </div>
        ) : null}
        <ContenutoAnteprima tenantId={tenantId} sedeId={m.sedeId} />
      </Dialogo>
    </Scheda>
  );
}

function Prepara({ tenantId, m }: { tenantId: string; m: ManualeAutocontrollo }) {
  const { t } = useTranslation('manualeAutocontrollo');
  const { salva } = useManualeAutocontrollo(tenantId, m.sedeId);
  const [tipologia, setTipologia] = useState<TipologiaAttivita | ''>(
    tipologiaValida(m.tipologiaAzienda),
  );
  return (
    <Scheda className="flex flex-col gap-3">
      <p>{t('nessuna')}</p>
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (tipologia) salva.mutate({ tipologia });
        }}
      >
        <SceltaTipologia valore={tipologia} onCambia={setTipologia} />
        {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        <Pulsante type="submit" className="self-start" disabled={!tipologia || salva.isPending}>
          {salva.isPending ? t('preparazione') : t('prepara')}
        </Pulsante>
      </form>
    </Scheda>
  );
}

function Manuale({ tenantId, m }: { tenantId: string; m: ManualeAutocontrollo }) {
  const { t } = useTranslation('manualeAutocontrollo');
  const [nonSalvati, setNonSalvati] = useState<ReadonlySet<string>>(new Set());
  const segnaModifica = useCallback((chiave: string, modificato: boolean) => {
    setNonSalvati((prima) => {
      if (prima.has(chiave) === modificato) return prima;
      const dopo = new Set(prima);
      if (modificato) dopo.add(chiave);
      else dopo.delete(chiave);
      return dopo;
    });
  }, []);
  if (!m.bozza || !m.dati) return <Prepara tenantId={tenantId} m={m} />;
  const { tipologia } = m.bozza;
  const dati = m.dati;
  return (
    <>
      <Riepilogo
        key={m.bozza.tipologia}
        tenantId={tenantId}
        m={m}
        nonSalvati={nonSalvati.size > 0}
      />
      <section aria-label={t('capitoli')} className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t('capitoli')}</h2>
        {PARTI_MANUALE.map((p) => {
          const capitoli = m.capitoli.filter((c) => c.parte === p.chiave);
          if (capitoli.length === 0) return null;
          return (
            <div key={p.chiave} className="flex flex-col gap-2">
              <h3 className="font-medium text-neutro-600">{t(`parti.${p.chiave}`)}</h3>
              {capitoli.map((c) => (
                <Capitolo
                  key={c.chiave}
                  tenantId={tenantId}
                  sedeId={m.sedeId}
                  tipologia={tipologia}
                  numero={m.capitoli.indexOf(c) + 1}
                  c={c}
                  d={dati}
                  onModificato={segnaModifica}
                />
              ))}
            </div>
          );
        })}
      </section>
    </>
  );
}

export function PaginaManualeAutocontrollo() {
  const { t } = useTranslation('manualeAutocontrollo');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const manuale = useQuery({
    ...queryManualeAutocontrollo(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={sede?.nome}
        indietro={
          <Link
            to="/t/$tenantId/documenti/manuale"
            params={{ tenantId }}
            aria-label={t('torna')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      {caricate && !sede ? (
        <Avviso>
          <p>{t('scegliSede')}</p>
        </Avviso>
      ) : null}
      {manuale.error ? <AvvisoErrore errore={manuale.error} /> : null}
      {manuale.data ? (
        <Manuale key={manuale.data.sedeId} tenantId={tenantId} m={manuale.data} />
      ) : null}
    </ContenitorePagina>
  );
}
