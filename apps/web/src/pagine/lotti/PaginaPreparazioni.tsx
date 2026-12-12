import type { DatiPreparazione, Lotto } from '@haccp/shared';
import { classiControllo, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryLotti,
  queryPreparazioni,
  queryRicette,
  useNuovaPreparazione,
} from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
// ── corsia B ── F-315: materie prime proposte dalla composizione della ricetta (F-300).
import { queryRicetta } from '../../api/ricette.js';
// ── fine corsia B ──
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/preparazioni');
const classeSelect = classiControllo();
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

/** Valore di una scelta di ingrediente: `l:<id>` lotto ricevuto, `p:<id>` preparazione. */
type Scelta = string;

function NuovaPreparazione({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('lotti');
  const ricette = useQuery(queryRicette(tenantId));
  const lotti = useQuery(queryLotti(tenantId, sedeId, true));
  const preparazioni = useQuery(queryPreparazioni(tenantId, sedeId));
  const salva = useNuovaPreparazione(tenantId, sedeId);
  const [ricettaId, setRicettaId] = useState('');
  const [nome, setNome] = useState('');
  const [scelte, setScelte] = useState<Scelta[]>(['']);
  const [quantita, setQuantita] = useState('');
  // ── corsia B ── F-315: una riga per ogni ingrediente della composizione; per le materie prime
  // si propongono i loro lotti, per i semilavorati tutte le scelte. Senza composizione, una riga.
  const qc = useQueryClient();
  const [materieProposte, setMaterieProposte] = useState<(string | undefined)[]>([]);
  const ultimaRicetta = useRef('');
  function proponiDaComposizione(id: string) {
    ultimaRicetta.current = id;
    setMaterieProposte([]);
    void qc.fetchQuery(queryRicetta(tenantId, id)).then(
      (d) => {
        // Una risposta arrivata dopo il cambio di ricetta non vale più.
        if (ultimaRicetta.current !== id) return;
        const materie = d.composizione.map((c) => c.materiaPrimaId ?? undefined);
        setMaterieProposte(materie);
        setScelte(materie.length > 0 ? materie.map(() => '') : ['']);
      },
      () => undefined,
    );
  }
  // ── fine corsia B ──
  const lottiDi = (materiaId?: string): Lotto[] =>
    (lotti.data?.lotti ?? []).filter((l) => !materiaId || l.materiaPrimaId === materiaId);
  function scegliRicetta(id: string) {
    setRicettaId(id);
    const r = ricette.data?.ricette.find((x) => x.id === id);
    if (r) {
      setNome(r.nome);
      setScelte(['']);
      proponiDaComposizione(r.id); // corsia B (F-315)
    } else {
      ultimaRicetta.current = ''; // corsia B (F-315)
      setMaterieProposte([]); // corsia B (F-315)
    }
  }
  function invia(e: FormEvent) {
    e.preventDefault();
    const ingredienti: DatiPreparazione['ingredienti'] = scelte
      .filter(Boolean)
      .map((s) => (s.startsWith('l:') ? { lottoId: s.slice(2) } : { preparazioneId: s.slice(2) }));
    if (!nome.trim() || ingredienti.length === 0) return;
    salva.mutate(
      {
        ricettaId: ricettaId || null,
        nome: nome.trim(),
        preparataIl: new Date().toISOString(),
        ingredienti,
        quantita: quantita ? Number(quantita.replace(',', '.')) : null,
      },
      {
        onSuccess: () => {
          setRicettaId('');
          ultimaRicetta.current = ''; // corsia B (F-315)
          setMaterieProposte([]); // corsia B (F-315)
          setNome('');
          setScelte(['']);
          setQuantita('');
        },
      },
    );
  }
  const opzioniLotti = (materiaId?: string) =>
    lottiDi(materiaId).map((l) => (
      <option key={l.id} value={`l:${l.id}`}>
        {t('opzioneLotto', {
          materia: l.materia,
          codice: l.codice,
          scadenza: l.scadenza ? l.scadenza.split('-').reverse().join('/') : '—',
        })}
      </option>
    ));
  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
      aria-labelledby="titolo-nuova-preparazione"
    >
      <h2 id="titolo-nuova-preparazione" className="text-titolo-sezione">
        {t('preparazioni.nuova')}
      </h2>
      {salva.data && salva.isSuccess ? (
        <AvvisoOk>{t('preparazioni.salvata', { lotto: salva.data.lottoInterno })}</AvvisoOk>
      ) : null}
      {ricette.data && ricette.data.ricette.length > 0 ? (
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t('preparazioni.ricetta')}</span>
          <select
            className={classeSelect}
            value={ricettaId}
            onChange={(e) => {
              scegliRicetta(e.target.value);
            }}
          >
            <option value="">{t('preparazioni.senzaRicetta')}</option>
            {ricette.data.ricette.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <Campo
        etichetta={t('preparazioni.nome')}
        value={nome}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium">{t('preparazioni.ingredienti')}</legend>
        {scelte.map((s, i) => {
          const materiaId = materieProposte[i]; // corsia B (F-315)
          return (
            <label key={i} className="flex flex-col gap-1">
              <span className="text-sm">{t('preparazioni.ingrediente', { n: i + 1 })}</span>
              <select
                className={classeSelect}
                value={s}
                onChange={(e) => {
                  const v = e.target.value;
                  setScelte((l) => l.map((x, j) => (j === i ? v : x)));
                }}
              >
                <option value="">{t('scegli')}</option>
                <optgroup label={t('preparazioni.lottiRicevuti')}>
                  {opzioniLotti(materiaId)}
                </optgroup>
                {materiaId ? null : (
                  <optgroup label={t('preparazioni.altrePreparazioni')}>
                    {preparazioni.data?.preparazioni.map((p) => (
                      <option key={p.id} value={`p:${p.id}`}>
                        {t('opzionePreparazione', { nome: p.nome, lotto: p.lottoInterno })}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
          );
        })}
        <button
          type="button"
          className="min-h-tocco self-start font-medium text-accento underline"
          onClick={() => {
            setScelte((l) => [...l, '']);
          }}
        >
          {t('preparazioni.altroIngrediente')}
        </button>
      </fieldset>
      <Campo
        etichetta={t('quantita')}
        inputMode="decimal"
        value={quantita}
        onChange={(e) => {
          setQuantita(e.target.value.replace(/[^\d,.]/g, ''));
        }}
      />
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo
        inCorso={salva.isPending}
        testo={t('preparazioni.salva')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}

/** F-142: preparazioni della sede con il loro lotto interno e i lotti usati. */
export function PaginaPreparazioni() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery({
    ...queryPreparazioni(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.registri.livello ?? 'nessuno',
  );
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('preparazioni.titolo')} sottotitolo={sede?.nome} />
      {scrive && sede ? <NuovaPreparazione tenantId={tenantId} sedeId={sede.id} /> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.data?.preparazioni.length === 0 ? (
        <p className="text-neutro-600">{t('preparazioni.nessuna')}</p>
      ) : null}
      <ul className="flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda empty:hidden">
        {elenco.data?.preparazioni.map((p) => (
          <li key={p.id} className="flex flex-col gap-1 px-4 py-3">
            <span className="font-medium">
              {t('opzionePreparazione', { nome: p.nome, lotto: p.lottoInterno })}
            </span>
            <span className="text-sm text-neutro-600">
              {[
                dataOra(p.preparataIl),
                p.operatore,
                t('preparazioni.numeroIngredienti', { count: p.numeroIngredienti }),
              ].join(' · ')}
            </span>
            <Link
              to="/t/$tenantId/tracciabilita"
              params={{ tenantId }}
              search={{ preparazione: p.id }}
              className="flex min-h-tocco items-center self-start font-medium text-accento underline"
              aria-label={t('tracciabilita.apriDi', {
                nome: t('opzionePreparazione', { nome: p.nome, lotto: p.lottoInterno }),
              })}
            >
              {t('tracciabilita.apri')}
            </Link>
          </li>
        ))}
      </ul>
    </ContenitorePagina>
  );
}
