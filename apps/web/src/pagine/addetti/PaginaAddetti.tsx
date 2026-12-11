import { dataLocale, type Addetto } from '@haccp/shared';
import {
  classiControllo,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryAddetti, useNominaResponsabile, useSalvaAddetto } from '../../api/addetti.js';
import { queryPersone } from '../../api/persone.js';
import { queryContesto, querySedi } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { formattaData } from '../documenti/comune.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/addetti');
const classeCampo = classiControllo();
const data = (iso: string) => formattaData(new Date(`${iso}T12:00:00`));

function ModuloAddetto({
  tenantId,
  iniziale,
  onFatto,
}: {
  tenantId: string;
  iniziale?: Addetto;
  onFatto: () => void;
}) {
  const { t } = useTranslation('addetti');
  const salva = useSalvaAddetto(tenantId);
  const sedi = useQuery(querySedi(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const vedePersone = (contesto.data?.permessi.utenti.livello ?? 'nessuno') !== 'nessuno';
  const persone = useQuery({ ...queryPersone(tenantId), enabled: vedePersone });
  const idUtente = useId();
  const [nome, setNome] = useState(iniziale?.nome ?? '');
  const [cognome, setCognome] = useState(iniziale?.cognome ?? '');
  const [mansione, setMansione] = useState(iniziale?.mansione ?? '');
  const [scelte, setScelte] = useState<string[]>(iniziale?.sedi ?? []);
  const [utenteId, setUtenteId] = useState(iniziale?.utente?.id ?? '');
  const [cessazione, setCessazione] = useState(iniziale?.dataCessazione ?? '');
  const [tentato, setTentato] = useState(false);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!nome.trim() || !cognome.trim()) return;
    salva.mutate(
      {
        ...(iniziale ? { id: iniziale.id } : {}),
        nome: nome.trim(),
        cognome: cognome.trim(),
        mansione,
        sedi: scelte,
        ...(vedePersone ? { utenteId: utenteId || null } : {}),
        dataCessazione: cessazione || null,
        ...(iniziale ? { attivo: !cessazione } : {}),
      },
      { onSuccess: onFatto },
    );
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-3">
      <Campo
        etichetta={t('nome')}
        value={nome}
        maxLength={80}
        errori={tentato && !nome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('cognome')}
        value={cognome}
        maxLength={80}
        errori={tentato && !cognome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setCognome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('mansione')}
        value={mansione}
        maxLength={120}
        onChange={(e) => {
          setMansione(e.target.value);
        }}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium">{t('sedi')}</legend>
        {(sedi.data?.sedi ?? []).map((s) => (
          <label key={s.id} className="flex min-h-tocco items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={scelte.includes(s.id)}
              onChange={(e) => {
                setScelte((v) => (e.target.checked ? [...v, s.id] : v.filter((x) => x !== s.id)));
              }}
            />
            <span>{s.nome}</span>
          </label>
        ))}
      </fieldset>
      {vedePersone ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={idUtente} className="font-medium">
            {t('utente')}
          </label>
          <select
            id={idUtente}
            className={classeCampo}
            value={utenteId}
            onChange={(e) => {
              setUtenteId(e.target.value);
            }}
          >
            <option value="">{t('nessunUtente')}</option>
            {(persone.data?.membri ?? [])
              .filter((m) => m.stato === 'attivo')
              .map((m) => (
                <option key={m.utenteId} value={m.utenteId}>
                  {m.nome} ({m.email})
                </option>
              ))}
          </select>
        </div>
      ) : null}
      {iniziale ? (
        <Campo
          etichetta={t('cessazione')}
          type="date"
          value={cessazione}
          onChange={(e) => {
            setCessazione(e.target.value);
          }}
        />
      ) : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
    </form>
  );
}

function Responsabili({
  tenantId,
  addetti,
  storico,
  scrive,
}: {
  tenantId: string;
  addetti: Addetto[];
  storico: {
    id: string;
    sedeId: string | null;
    addetto: { nome: string };
    dal: string;
    al: string | null;
  }[];
  scrive: boolean;
}) {
  const { t } = useTranslation('addetti');
  const sedi = useQuery(querySedi(tenantId));
  const nomina = useNominaResponsabile(tenantId);
  const idAddetto = useId();
  const idAmbito = useId();
  const [addettoId, setAddettoId] = useState('');
  const [ambito, setAmbito] = useState('');
  const [dal, setDal] = useState(dataLocale(new Date()));
  const nomeAmbito = (sedeId: string | null) =>
    sedeId ? (sedi.data?.sedi.find((s) => s.id === sedeId)?.nome ?? '') : t('aziendale');

  return (
    <section className="flex flex-col gap-3" aria-label={t('responsabili')}>
      <h2 className="px-1 text-titolo-sezione">{t('responsabili')}</h2>
      {storico.length === 0 ? <p className="text-neutro-600">{t('nessunResponsabile')}</p> : null}
      {storico.length > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            {storico.map((r) => (
              <li key={r.id} className="flex min-h-tocco flex-col justify-center px-4 py-2.5">
                <span className="font-medium">
                  {r.addetto.nome} · {nomeAmbito(r.sedeId)}
                </span>
                <span className="text-sm text-neutro-600">
                  {r.al
                    ? t('periodo', { dal: data(r.dal), al: data(r.al) })
                    : t('inCarica', { dal: data(r.dal) })}
                </span>
              </li>
            ))}
          </ElencoRighe>
        </Scheda>
      ) : null}
      {scrive ? (
        <form
          noValidate
          className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
          onSubmit={(e) => {
            e.preventDefault();
            if (!addettoId || !dal) return;
            nomina.mutate({ addettoId, sedeId: ambito || null, dal });
          }}
        >
          <h3 className="text-titolo-sezione">{t('nomina')}</h3>
          <div className="flex flex-col gap-1">
            <label htmlFor={idAddetto} className="font-medium">
              {t('addetto')}
            </label>
            <select
              id={idAddetto}
              className={classeCampo}
              value={addettoId}
              onChange={(e) => {
                setAddettoId(e.target.value);
              }}
            >
              <option value="">{t('scegli')}</option>
              {addetti
                .filter((a) => a.attivo)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nome} {a.cognome}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={idAmbito} className="font-medium">
              {t('ambito')}
            </label>
            <select
              id={idAmbito}
              className={classeCampo}
              value={ambito}
              onChange={(e) => {
                setAmbito(e.target.value);
              }}
            >
              <option value="">{t('aziendale')}</option>
              {(sedi.data?.sedi ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </div>
          <Campo
            etichetta={t('dal')}
            type="date"
            value={dal}
            onChange={(e) => {
              setDal(e.target.value);
            }}
          />
          <p className="text-sm text-neutro-600">{t('spiegazioneNomina')}</p>
          {nomina.error ? <AvvisoErrore errore={nomina.error} /> : null}
          {nomina.isSuccess ? <AvvisoOk>{t('nominato')}</AvvisoOk> : null}
          <InviaModulo
            inCorso={nomina.isPending}
            testo={t('salvaNomina')}
            testoInCorso={t('salvataggio')}
          />
        </form>
      ) : null}
    </section>
  );
}

/** F-019: addetti dell'azienda e storico dei Responsabili HACCP. */
export function PaginaAddetti() {
  const { t } = useTranslation('addetti');
  const { tenantId } = rotta.useParams();
  const [tutti, setTutti] = useState(false);
  const elenco = useQuery(queryAddetti(tenantId, tutti));
  const contesto = useQuery(queryContesto(tenantId));
  const livello = contesto.data?.permessi.anagrafica.livello;
  const scrive = livello === 'scrittura' || livello === 'gestione';
  const sedi = useQuery(querySedi(tenantId));
  const [aperto, setAperto] = useState<string | null>(null);
  const [nuovo, setNuovo] = useState(false);
  const nomiSedi = (ids: string[]) =>
    ids.map((id) => sedi.data?.sedi.find((s) => s.id === id)?.nome ?? '').filter(Boolean);

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('spiegazione')} />
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={tutti}
          onChange={(e) => {
            setTutti(e.target.checked);
          }}
        />
        <span>{t('ancheCessati')}</span>
      </label>
      {scrive ? (
        nuovo ? (
          <section
            className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
            aria-label={t('nuovo')}
          >
            <h2 className="text-titolo-sezione">{t('nuovo')}</h2>
            <ModuloAddetto
              tenantId={tenantId}
              onFatto={() => {
                setNuovo(false);
              }}
            />
            <Pulsante
              variante="fantasma"
              className="self-start"
              onClick={() => {
                setNuovo(false);
              }}
            >
              {t('annulla')}
            </Pulsante>
          </section>
        ) : (
          <Pulsante
            className="self-start"
            onClick={() => {
              setNuovo(true);
            }}
          >
            {t('nuovo')}
          </Pulsante>
        )
      ) : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.data?.addetti.length === 0 ? <p className="text-neutro-600">{t('nessuno')}</p> : null}
      <ul className="flex flex-col gap-2">
        {elenco.data?.addetti.map((a) => (
          <li key={a.id}>
            <Scheda className="gap-1">
              <span className="font-medium">
                {a.nome} {a.cognome}
                {a.attivo ? '' : ` · ${t('cessato')}`}
              </span>
              {a.mansione ? <span className="text-sm">{a.mansione}</span> : null}
              <span className="text-sm text-neutro-600">
                {a.sedi.length > 0 ? nomiSedi(a.sedi).join(' · ') : t('senzaSede')}
                {a.utente ? ` · ${t('conAccount', { nome: a.utente.nome })}` : ''}
              </span>
              {scrive ? (
                aperto === a.id ? (
                  <ModuloAddetto
                    tenantId={tenantId}
                    iniziale={a}
                    onFatto={() => {
                      setAperto(null);
                    }}
                  />
                ) : (
                  <Pulsante
                    variante="secondario"
                    className="self-start"
                    onClick={() => {
                      setAperto(a.id);
                    }}
                  >
                    {t('modifica', { nome: `${a.nome} ${a.cognome}` })}
                  </Pulsante>
                )
              ) : null}
            </Scheda>
          </li>
        ))}
      </ul>
      {elenco.data ? (
        <Responsabili
          tenantId={tenantId}
          addetti={elenco.data.addetti}
          storico={elenco.data.responsabili}
          scrive={scrive}
        />
      ) : null}
    </ContenitorePagina>
  );
}
