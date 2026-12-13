import { TIPI_RICHIAMO, type AlberoTracciabilita, type TipoRichiamo } from '@haccp/shared';
import {
  Avviso,
  Badge,
  classi,
  classiRigaElenco,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Selezione,
  type Tono,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import {
  queryAlberoTracciabilita,
  queryCercaLottiTracciabili,
  urlCsvAlbero,
  useBloccoLotti,
  type OrigineAlbero,
} from '../../api/richiamo.js';
import { useRichiami } from '../../api/richiami.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/tracciabilita/clienti');
const classeVoce = classi(classiRigaElenco, 'flex-col items-start justify-center gap-0.5');
const classeGruppo =
  'flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda';
/** Classe aggiunta al body durante la stampa: resta visibile solo il report. */
const CLASSE_BODY_STAMPA = 'print:invisible';
const classeLink = 'flex min-h-tocco items-center self-start font-medium text-accento underline';
const data = (giorno: string | null) =>
  giorno ? giorno.slice(0, 10).split('-').reverse().join('/') : '—';
const giornoDi = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });
const numero = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 3 });
const quantita = (q: readonly { quantita: number; unita: string }[]) =>
  q.map((x) => `${numero(x.quantita)} ${x.unita}`).join(' + ');

const TONI: Record<string, Tono> = {
  bloccato: 'critico',
  richiamato: 'critico',
  esaurito: 'neutro',
  in_giacenza: 'successo',
  rilasciato: 'successo',
  aperto: 'info',
};

function Stato({ stato }: { stato: string }) {
  const { t } = useTranslation('richiamo');
  return (
    <Badge tono={TONI[stato] ?? 'neutro'}>{t(`stati.${stato}`, { defaultValue: stato })}</Badge>
  );
}

function Ricerca({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('richiamo');
  const [testo, setTesto] = useState('');
  const [cercato, setCercato] = useState('');
  const r = useQuery({
    ...queryCercaLottiTracciabili(tenantId, sedeId, cercato),
    enabled: cercato !== '',
  });
  function invia(e: FormEvent) {
    e.preventDefault();
    setCercato(testo.trim().slice(0, 100));
  }
  const vuoto = r.data?.lottiMateria.length === 0 && r.data.lottiProduzione.length === 0;
  return (
    <>
      <form
        noValidate
        onSubmit={invia}
        role="search"
        className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
      >
        <Campo
          etichetta={t('cerca')}
          type="search"
          value={testo}
          onChange={(e) => {
            setTesto(e.target.value);
          }}
        />
        <Pulsante type="submit" className="self-start">
          {t('bottoneCerca')}
        </Pulsante>
      </form>
      {r.error ? <AvvisoErrore errore={r.error} /> : null}
      {vuoto ? <p className="text-neutro-600">{t('nessunRisultato')}</p> : null}
      {r.data && r.data.lottiMateria.length > 0 ? (
        <section className="flex flex-col gap-2" aria-labelledby="trovati-materia">
          <h2 id="trovati-materia" className="text-titolo-sezione">
            {t('lottiMateria')}
          </h2>
          <div className={classeGruppo}>
            {r.data.lottiMateria.map((l) => (
              <Link
                key={l.id}
                to="/t/$tenantId/tracciabilita/clienti"
                params={{ tenantId }}
                search={{ lotto: l.id }}
                className={classeVoce}
              >
                <span className="font-medium text-accento underline">
                  {t('voceMateria', { materia: l.materia, codice: l.codice })}
                </span>
                <span className="flex flex-wrap items-center gap-2 text-sm text-neutro-600">
                  {t('dettaglioMateria', {
                    fornitore: l.fornitore ?? '—',
                    ricevuto: giornoDi(l.ricevutoIl),
                    scadenza: data(l.scadenza),
                  })}
                  <Stato stato={l.stato} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {r.data && r.data.lottiProduzione.length > 0 ? (
        <section className="flex flex-col gap-2" aria-labelledby="trovati-produzione">
          <h2 id="trovati-produzione" className="text-titolo-sezione">
            {t('lottiProduzione')}
          </h2>
          <div className={classeGruppo}>
            {r.data.lottiProduzione.map((l) => (
              <Link
                key={l.id}
                to="/t/$tenantId/tracciabilita/clienti"
                params={{ tenantId }}
                search={{ produzione: l.id }}
                className={classeVoce}
              >
                <span className="font-medium text-accento underline">
                  {t('voceProduzione', { prodotto: l.prodotto, codice: l.codice })}
                </span>
                <span className="flex flex-wrap items-center gap-2 text-sm text-neutro-600">
                  {t('dettaglioProduzione', {
                    data: data(l.prodottoIl),
                    scadenza: data(l.scadenza),
                  })}
                  <Stato stato={l.stato} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

/** Rientro per livello: l'albero si legge anche da smartphone (massimo 4 rientri). */
const rientro = (livello: number) => ({ paddingLeft: `${String(Math.min(livello - 1, 4))}rem` });

/** Report stampabile dell'albero; F-244 lo riusa nel registro con la testata del richiamo. */
export function Report({
  a,
  simulazione,
  tenantId,
  testa,
  generatoIl,
}: {
  a: AlberoTracciabilita;
  simulazione: boolean;
  tenantId: string;
  testa?: ReactNode;
  /** Data del report (per il registro: l'apertura); vuota = adesso. */
  generatoIl?: string;
}) {
  const { t } = useTranslation('richiamo');
  const r = a.riepilogo;
  return (
    <article
      className="flex flex-col gap-4 print:visible print:absolute print:inset-x-0 print:top-0"
      aria-labelledby="titolo-report"
    >
      {simulazione ? (
        <p
          role="note"
          className="rounded-lg border-2 border-dashed border-tono-attenzione p-3 text-center font-bold text-tono-attenzione"
        >
          {t('bannerSimulazione')}
        </p>
      ) : null}
      {testa}
      <section className="flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda">
        <h2 id="titolo-report" className="text-titolo-sezione">
          {a.origine.tipo === 'materia'
            ? t('voceMateria', { materia: a.origine.nome, codice: a.origine.codice })
            : t('voceProduzione', { prodotto: a.origine.nome, codice: a.origine.codice })}
        </h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-neutro-600">
          {a.origine.tipo === 'materia'
            ? t('dettaglioMateria', {
                fornitore: a.origine.fornitore ?? '—',
                ricevuto: giornoDi(a.origine.data),
                scadenza: data(a.origine.scadenza),
              })
            : t('dettaglioProduzione', {
                data: data(a.origine.data),
                scadenza: data(a.origine.scadenza),
              })}
          <Stato stato={a.origine.stato} />
        </p>
        <p className="text-sm text-neutro-600">
          {t('generatoIl', {
            data: (generatoIl ? new Date(generatoIl) : new Date()).toLocaleString('it-IT'),
          })}
        </p>
      </section>

      <section className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda">
        <h2 className="text-titolo-sezione">{t('riepilogo')}</h2>
        <p>{t('lottiCoinvolti', { n: r.lotti.length })}</p>
        <p>{t('clientiDaAvvisare', { n: r.clienti.length })}</p>
        <p>
          {r.fornitori.length > 0
            ? t('fornitori', { elenco: r.fornitori.join(', ') })
            : t('nessunFornitore')}
        </p>
        <p>
          {r.quantitaSpedita.length > 0
            ? t('quantitaSpedita', { elenco: quantita(r.quantitaSpedita) })
            : t('nessunaQuantita')}
        </p>
        {r.clienti.length > 0 ? (
          <ul className="flex flex-col divide-y divide-bordo">
            {r.clienti.map((c) => {
              const contatti = [c.email, c.telefono, c.citta].filter(Boolean).join(' · ');
              return (
                <li key={c.clienteId} className="flex flex-col py-2">
                  <span className="font-medium">
                    {t('voceCliente', {
                      cliente: c.cliente,
                      spedizioni: c.spedizioni,
                      quantita: quantita(c.quantita),
                    })}
                  </span>
                  <span className="text-sm text-neutro-600">
                    {contatti ? t('contatti', { contatti }) : t('senzaContatti')}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      {a.direzione !== 'valle' ? (
        <section className="flex flex-col gap-2" aria-labelledby="monte">
          <h2 id="monte" className="text-titolo-sezione">
            {t('aMonte')}
          </h2>
          {a.monte.length === 0 ? <p className="text-neutro-600">{t('nessunoAMonte')}</p> : null}
          <ul className={classi(classeGruppo, 'empty:hidden')}>
            {a.monte.map((m) => (
              <li key={`${m.padreId}-${m.id}`} className={classeVoce} style={rientro(m.livello)}>
                <Link
                  to="/t/$tenantId/tracciabilita/clienti"
                  params={{ tenantId }}
                  search={m.tipo === 'materia' ? { lotto: m.id } : { produzione: m.id }}
                  className="font-medium text-accento underline"
                >
                  {m.tipo === 'materia'
                    ? t('voceMonteMateria', {
                        nome: m.nome,
                        codice: m.codice,
                        fornitore: m.fornitore ?? '—',
                      })
                    : t('voceMonteProduzione', { nome: m.nome, codice: m.codice })}
                </Link>
                <span className="flex flex-wrap items-center gap-2 text-sm text-neutro-600">
                  {t('livello', { n: m.livello })} ·{' '}
                  {t('quantitaUsata', { quantita: numero(m.quantita), unita: m.unita ?? '' })}
                  <Stato stato={m.stato} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {a.direzione !== 'monte' ? (
        <section className="flex flex-col gap-2" aria-labelledby="valle">
          <h2 id="valle" className="text-titolo-sezione">
            {t('aValle')}
          </h2>
          {a.valle.length === 0 ? <p className="text-neutro-600">{t('nessunoAValle')}</p> : null}
          <ul className={classi(classeGruppo, 'empty:hidden')}>
            {a.valle.map((v) => (
              <li key={v.id} className={classeVoce} style={rientro(v.livello)}>
                <Link
                  to="/t/$tenantId/tracciabilita/clienti"
                  params={{ tenantId }}
                  search={{ produzione: v.id }}
                  className="font-medium text-accento underline"
                >
                  {t('voceProduzione', { prodotto: v.prodotto, codice: v.codice })}
                </Link>
                <span className="flex flex-wrap items-center gap-2 text-sm text-neutro-600">
                  {t('livello', { n: v.livello })} ·{' '}
                  {t('dettaglioProduzione', {
                    data: data(v.prodottoIl),
                    scadenza: data(v.scadenza),
                  })}
                  <Stato stato={v.stato} />
                </span>
              </li>
            ))}
          </ul>
          {a.preparazioni.length > 0 ? (
            <>
              <h3 className="font-semibold">{t('preparazioni')}</h3>
              <ul className={classeGruppo}>
                {a.preparazioni.map((p) => (
                  <li key={p.id} className={classeVoce}>
                    {t('vocePreparazione', {
                      nome: p.nome,
                      lotto: p.lottoInterno,
                      data: giornoDi(p.preparataIl),
                    })}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}

      {a.direzione !== 'monte' ? (
        <section className="flex flex-col gap-2" aria-labelledby="spedizioni">
          <h2 id="spedizioni" className="text-titolo-sezione">
            {t('spedizioni')}
          </h2>
          {a.spedizioni.length === 0 ? (
            <p className="text-neutro-600">{t('nessunaSpedizione')}</p>
          ) : (
            <ul className={classeGruppo}>
              {a.spedizioni.map((s) => (
                <li key={`${s.spedizioneId}-${s.lottoProduzioneId}`} className={classeVoce}>
                  <span className="font-medium">
                    {t('voceSpedizione', {
                      data: data(s.speditaIl),
                      cliente: s.cliente,
                      lotto: s.codiceLotto,
                      quantita: numero(s.quantita),
                      unita: s.unita,
                    })}
                  </span>
                  {s.documento ? (
                    <span className="text-sm text-neutro-600">
                      {t('documento', { documento: s.documento })}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section
        className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
        aria-labelledby="firme"
      >
        <h2 id="firme" className="text-titolo-sezione">
          {t('firme')}
        </h2>
        {[t('firmaResponsabile'), t('firmaVerifica')].map((ruolo) => (
          <div key={ruolo} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <span className="sm:col-span-2">{ruolo}: ____________________________</span>
            <span>{t('dataFirma')}: ____________</span>
          </div>
        ))}
      </section>
    </article>
  );
}

function BloccoLotti({
  tenantId,
  sedeId,
  albero,
}: {
  tenantId: string;
  sedeId: string;
  albero: AlberoTracciabilita;
}) {
  const { t } = useTranslation('richiamo');
  const { bloccaTutti } = useBloccoLotti(tenantId, sedeId);
  const [motivo, setMotivo] = useState('');
  const [esito, setEsito] = useState<number | null>(null);
  const bloccabili = albero.riepilogo.lotti.filter((l) => l.bloccabile);
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!motivo.trim() || !window.confirm(t('conferma', { n: bloccabili.length }))) return;
    bloccaTutti.mutate(
      {
        lotti: bloccabili.map((l) =>
          l.tipo === 'materia' ? { lottoId: l.id } : { lottoProduzioneId: l.id },
        ),
        motivo: motivo.trim(),
      },
      {
        onSuccess: (r) => {
          setEsito(r.modificati);
          setMotivo('');
        },
      },
    );
  }
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda print:hidden"
      aria-labelledby="blocco"
    >
      <h2 id="blocco" className="text-titolo-sezione">
        {t('blocco')}
      </h2>
      <p className="text-sm text-neutro-600">{t('aiutoBlocco')}</p>
      {esito !== null ? <AvvisoOk>{t('bloccati', { n: esito })}</AvvisoOk> : null}
      {bloccaTutti.error ? <AvvisoErrore errore={bloccaTutti.error} /> : null}
      {bloccabili.length === 0 ? (
        <p>{t('nienteDaBloccare')}</p>
      ) : (
        <form noValidate onSubmit={invia} className="flex flex-col gap-3">
          <Campo
            etichetta={t('motivo')}
            value={motivo}
            maxLength={500}
            required
            onChange={(e) => {
              setMotivo(e.target.value);
            }}
          />
          <Pulsante
            type="submit"
            variante="critico"
            className="self-start"
            disabled={bloccaTutti.isPending || !motivo.trim()}
          >
            {t('bloccaTutti', { n: bloccabili.length })}
          </Pulsante>
        </form>
      )}
    </section>
  );
}

/** F-244: apre una simulazione, un ritiro o un richiamo da questo lotto e va al registro. */
function ApriNelRegistro({
  tenantId,
  sedeId,
  origine,
}: {
  tenantId: string;
  sedeId: string;
  origine: OrigineAlbero;
}) {
  const { t } = useTranslation('richiami');
  const navigate = useNavigate();
  const { apri } = useRichiami(tenantId, sedeId);
  const [tipo, setTipo] = useState<TipoRichiamo>('simulazione');
  const [motivo, setMotivo] = useState('');
  const idTipo = useId();
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!motivo.trim()) return;
    if (tipo !== 'simulazione' && !window.confirm(t('conferma', { tipo: t(`tipi.${tipo}`) })))
      return;
    apri.mutate(
      { tipo, ...origine, motivo: motivo.trim() },
      {
        onSuccess: (r) => {
          void navigate({
            to: '/t/$tenantId/richiami/$richiamoId',
            params: { tenantId, richiamoId: r.id },
          });
        },
      },
    );
  }
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda print:hidden"
      aria-labelledby="apri-registro"
    >
      <h2 id="apri-registro" className="text-titolo-sezione">
        {t('apri')}
      </h2>
      <p className="text-sm text-neutro-600">{t('aiutoApri')}</p>
      {apri.error ? <AvvisoErrore errore={apri.error} /> : null}
      <form noValidate onSubmit={invia} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={idTipo} className="font-medium md:text-sm">
            {t('tipo')}
          </label>
          <Selezione
            id={idTipo}
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value as TipoRichiamo);
            }}
          >
            {TIPI_RICHIAMO.map((x) => (
              <option key={x} value={x}>
                {t(`tipi.${x}`)}
              </option>
            ))}
          </Selezione>
          <p className="text-sm text-neutro-600">{t(`aiutoTipi.${tipo}`)}</p>
        </div>
        <Campo
          etichetta={t('motivo')}
          value={motivo}
          maxLength={500}
          required
          onChange={(e) => {
            setMotivo(e.target.value);
          }}
        />
        <Pulsante
          type="submit"
          variante={tipo === 'simulazione' ? 'secondario' : 'critico'}
          className="self-start"
          disabled={apri.isPending || !motivo.trim()}
        >
          {t('bottoneApri')}
        </Pulsante>
      </form>
    </section>
  );
}

function SbloccoMateria({
  tenantId,
  sedeId,
  albero,
}: {
  tenantId: string;
  sedeId: string;
  albero: AlberoTracciabilita;
}) {
  const { t } = useTranslation('richiamo');
  const { sbloccaLotto } = useBloccoLotti(tenantId, sedeId);
  const o = albero.origine;
  if (o.tipo !== 'materia' || o.stato !== 'bloccato') return null;
  return (
    <div className="flex flex-col gap-2 print:hidden">
      {sbloccaLotto.error ? <AvvisoErrore errore={sbloccaLotto.error} /> : null}
      <Pulsante
        variante="secondario"
        className="self-start"
        disabled={sbloccaLotto.isPending}
        onClick={() => {
          if (window.confirm(t('confermaSblocco', { codice: o.codice }))) sbloccaLotto.mutate(o.id);
        }}
      >
        {t('sblocca')}
      </Pulsante>
    </div>
  );
}

function Albero({
  tenantId,
  sedeId,
  origine,
}: {
  tenantId: string;
  sedeId: string;
  origine: OrigineAlbero;
}) {
  const { t } = useTranslation('richiamo');
  const contesto = useQuery(queryContesto(tenantId));
  const albero = useQuery(queryAlberoTracciabilita(tenantId, sedeId, origine));
  const [simulazione, setSimulazione] = useState(false);
  const approva = contesto.data?.permessi.registri.approvazione ?? false;
  const a = albero.data;
  return (
    <>
      <div className="flex flex-wrap gap-x-4 print:hidden">
        <Link to="/t/$tenantId/tracciabilita/clienti" params={{ tenantId }} className={classeLink}>
          {t('altraRicerca')}
        </Link>
        {'lottoId' in origine ? (
          <Link
            to="/t/$tenantId/tracciabilita"
            params={{ tenantId }}
            search={{ lotto: origine.lottoId }}
            className={classeLink}
          >
            {t('vaiCatenaPreparazioni')}
          </Link>
        ) : null}
      </div>
      {albero.error ? <AvvisoErrore errore={albero.error} /> : null}
      {a ? (
        <>
          <div className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda print:hidden">
            <label className="flex min-h-tocco items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={simulazione}
                onChange={(e) => {
                  setSimulazione(e.target.checked);
                }}
              />
              {t('simulazione')}
            </label>
            <p className="text-sm text-neutro-600">{t('aiutoSimulazione')}</p>
            <div className="flex flex-wrap gap-3">
              <Pulsante asChild variante="secondario">
                <ApriFile
                  sorgente={sorgenteUrl(
                    simulazione ? t('nomeCsvSimulazione') : t('nomeCsv'),
                    urlCsvAlbero(tenantId, sedeId, origine, simulazione),
                  )}
                >
                  {t('scaricaCsv')}
                </ApriFile>
              </Pulsante>
              <Pulsante
                variante="secondario"
                onClick={() => {
                  // In stampa si vede solo il report (con il riquadro delle firme).
                  document.body.classList.add(CLASSE_BODY_STAMPA);
                  try {
                    window.print();
                  } finally {
                    document.body.classList.remove(CLASSE_BODY_STAMPA);
                  }
                }}
              >
                {t('stampa')}
              </Pulsante>
            </div>
            {a.origine.tipo === 'materia' && a.origine.stato === 'bloccato' ? (
              <Avviso tono="critico">
                <p>{t('stati.bloccato')}</p>
              </Avviso>
            ) : null}
          </div>
          <Report a={a} simulazione={simulazione} tenantId={tenantId} />
          {approva && !simulazione ? (
            <>
              <ApriNelRegistro tenantId={tenantId} sedeId={sedeId} origine={origine} />
              <BloccoLotti tenantId={tenantId} sedeId={sedeId} albero={a} />
              <SbloccoMateria tenantId={tenantId} sedeId={sedeId} albero={a} />
            </>
          ) : null}
        </>
      ) : null}
    </>
  );
}

/** F-206: albero di tracciabilità di un lotto fino ai clienti, simulazione di richiamo e blocco. */
export function PaginaRichiamo() {
  const { t } = useTranslation('richiamo');
  const { tenantId } = rotta.useParams();
  const search = rotta.useSearch();
  const { sede } = useSedeCorrente(tenantId);
  const origine: OrigineAlbero | null = search.lotto
    ? { lottoId: search.lotto }
    : search.produzione
      ? { lottoProduzioneId: search.produzione }
      : null;
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
      {origine ? null : <p className="text-neutro-600">{t('spiegazione')}</p>}
      {sede && origine ? <Albero tenantId={tenantId} sedeId={sede.id} origine={origine} /> : null}
      {sede && !origine ? <Ricerca tenantId={tenantId} sedeId={sede.id} /> : null}
    </ContenitorePagina>
  );
}
