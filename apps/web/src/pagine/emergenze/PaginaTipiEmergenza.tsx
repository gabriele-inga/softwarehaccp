import {
  PROPOSTE_TIPI_EMERGENZA,
  RUOLI,
  type DatiTipoEmergenza,
  type Ruolo,
  type TipoEmergenza,
} from '@haccp/shared';
import {
  Badge,
  classi,
  classiRigaElenco,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryTipiEmergenza, useTipiEmergenza } from '../../api/emergenze.js';
import { queryGravita } from '../../api/nc.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/emergenze/tipi');
const classeLink = 'flex min-h-tocco items-center self-start font-medium text-accento underline';
const classeSelect = 'min-h-tocco rounded-md border border-bordo bg-superficie px-3';
const classeArea = 'min-h-24 rounded-md border border-bordo bg-superficie p-3';

interface Modulo {
  nome: string;
  descrizione: string;
  passi: { testo: string; responsabile: string }[];
  contatti: string;
  gravitaId: string;
  ruoliAvviso: Ruolo[];
  tracciabilita: boolean;
  attivo: boolean;
}

const vuoto: Modulo = {
  nome: '',
  descrizione: '',
  passi: [],
  contatti: '',
  gravitaId: '',
  ruoliAvviso: ['responsabile_haccp'],
  tracciabilita: false,
  attivo: true,
};

const daTipo = (x: TipoEmergenza): Modulo => ({
  nome: x.nome,
  descrizione: x.descrizione ?? '',
  passi: x.passi.map((p) => ({ testo: p.testo, responsabile: p.responsabile ?? '' })),
  contatti: x.contatti ?? '',
  gravitaId: x.gravitaId ?? '',
  ruoliAvviso: x.ruoliAvviso,
  tracciabilita: x.tracciabilita,
  attivo: x.attivo,
});

const datiDi = (m: Modulo): DatiTipoEmergenza => ({
  nome: m.nome,
  descrizione: m.descrizione || null,
  passi: m.passi
    .filter((p) => p.testo.trim())
    .map((p) => ({ testo: p.testo, responsabile: p.responsabile || null })),
  contatti: m.contatti || null,
  gravitaId: m.gravitaId || null,
  ruoliAvviso: m.ruoliAvviso,
  tracciabilita: m.tracciabilita,
  attivo: m.attivo,
});

function Editor({
  tenantId,
  id,
  iniziale,
  chiudi,
}: {
  tenantId: string;
  id: string | null;
  iniziale: Modulo;
  chiudi: () => void;
}) {
  const { t } = useTranslation('emergenze');
  const { t: tr } = useTranslation('invito');
  const gravita = useQuery(queryGravita(tenantId));
  const { crea, modifica } = useTipiEmergenza(tenantId);
  const salva = id ? modifica : crea;
  const [m, setM] = useState(iniziale);
  const cambia = (d: Partial<Modulo>) => {
    setM((x) => ({ ...x, ...d }));
  };
  const cambiaPasso = (i: number, d: Partial<Modulo['passi'][number]>) => {
    cambia({ passi: m.passi.map((p, j) => (j === i ? { ...p, ...d } : p)) });
  };
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!m.nome.trim()) return;
    const dati = datiDi(m);
    if (id) modifica.mutate({ id, d: dati }, { onSuccess: chiudi });
    else crea.mutate(dati, { onSuccess: chiudi });
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={id ? t('tipi.modifica') : t('tipi.nuovo')}
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
    >
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <Campo
        etichetta={t('tipi.nome')}
        value={m.nome}
        maxLength={100}
        required
        onChange={(e) => {
          cambia({ nome: e.target.value });
        }}
      />
      <Campo
        etichetta={t('tipi.descrizione')}
        value={m.descrizione}
        maxLength={1000}
        onChange={(e) => {
          cambia({ descrizione: e.target.value });
        }}
      />
      {m.passi.map((p, i) => (
        <div key={i} className="flex flex-col gap-2 border-l-2 border-bordo pl-3">
          <Campo
            etichetta={t('tipi.passo', { n: i + 1 })}
            value={p.testo}
            maxLength={500}
            onChange={(e) => {
              cambiaPasso(i, { testo: e.target.value });
            }}
          />
          <Campo
            etichetta={t('tipi.responsabilePasso', { n: i + 1 })}
            value={p.responsabile}
            maxLength={100}
            onChange={(e) => {
              cambiaPasso(i, { responsabile: e.target.value });
            }}
          />
          <Pulsante
            variante="fantasma"
            className="self-start"
            onClick={() => {
              cambia({ passi: m.passi.filter((_, j) => j !== i) });
            }}
          >
            {t('tipi.rimuoviPasso', { n: i + 1 })}
          </Pulsante>
        </div>
      ))}
      <Pulsante
        variante="secondario"
        className="self-start"
        disabled={m.passi.length >= 30}
        onClick={() => {
          cambia({ passi: [...m.passi, { testo: '', responsabile: '' }] });
        }}
      >
        {t('tipi.aggiungiPasso')}
      </Pulsante>
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t('tipi.contatti')}</span>
        <textarea
          className={classeArea}
          value={m.contatti}
          maxLength={2000}
          onChange={(e) => {
            cambia({ contatti: e.target.value });
          }}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t('tipi.gravita')}</span>
        <select
          className={classeSelect}
          value={m.gravitaId}
          onChange={(e) => {
            cambia({ gravitaId: e.target.value });
          }}
        >
          <option value="">{t('tipi.nessunaGravita')}</option>
          {(gravita.data?.gravita ?? []).map((g) => (
            <option key={g.id} value={g.id}>
              {g.nome}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium">{t('tipi.ruoli')}</legend>
        {RUOLI.map((r) => (
          <label key={r} className="flex min-h-tocco items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={m.ruoliAvviso.includes(r)}
              onChange={(e) => {
                cambia({
                  ruoliAvviso: e.target.checked
                    ? [...m.ruoliAvviso, r]
                    : m.ruoliAvviso.filter((x) => x !== r),
                });
              }}
            />
            {tr(`ruoli.${r}`)}
          </label>
        ))}
      </fieldset>
      <label className="flex min-h-tocco items-center gap-2">
        <input
          type="checkbox"
          className="size-5"
          checked={m.tracciabilita}
          onChange={(e) => {
            cambia({ tracciabilita: e.target.checked });
          }}
        />
        {t('tipi.tracciabilita')}
      </label>
      <label className="flex min-h-tocco items-center gap-2">
        <input
          type="checkbox"
          className="size-5"
          checked={m.attivo}
          onChange={(e) => {
            cambia({ attivo: e.target.checked });
          }}
        />
        {t('tipi.attivo')}
      </label>
      <div className="flex flex-wrap gap-3">
        <Pulsante type="submit" disabled={salva.isPending || !m.nome.trim()}>
          {t('tipi.salva')}
        </Pulsante>
        <Pulsante variante="secondario" onClick={chiudi}>
          {t('tipi.chiudi')}
        </Pulsante>
      </div>
    </form>
  );
}

/** F-209: tipi di emergenza dell'azienda (passi, contatti, gravità, chi avvisare). */
export function PaginaTipiEmergenza() {
  const { t } = useTranslation('emergenze');
  const { tenantId } = rotta.useParams();
  const tipi = useQuery(queryTipiEmergenza(tenantId));
  const [aperto, setAperto] = useState<{ id: string | null; m: Modulo } | null>(null);
  const [salvato, setSalvato] = useState(false);
  const elenco = tipi.data?.tipi ?? [];
  const nomi = new Set(elenco.map((x) => x.nome));
  const proposte = PROPOSTE_TIPI_EMERGENZA.filter((p) => !nomi.has(p.nome));
  const apri = (id: string | null, m: Modulo) => {
    setSalvato(false);
    setAperto({ id, m });
  };
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('tipi.titolo')} />
      <Link to="/t/$tenantId/emergenze" params={{ tenantId }} className={classeLink}>
        {t('indietro')}
      </Link>
      <p className="text-neutro-600">{t('tipi.spiegazione')}</p>
      {tipi.error ? <AvvisoErrore errore={tipi.error} /> : null}
      {salvato ? <AvvisoOk>{t('tipi.salvato')}</AvvisoOk> : null}
      {aperto ? (
        <Editor
          key={aperto.id ?? 'nuovo'}
          tenantId={tenantId}
          id={aperto.id}
          iniziale={aperto.m}
          chiudi={() => {
            setAperto(null);
            setSalvato(true);
          }}
        />
      ) : (
        <>
          <Pulsante
            className="self-start"
            onClick={() => {
              apri(null, vuoto);
            }}
          >
            {t('tipi.nuovo')}
          </Pulsante>
          {proposte.length > 0 ? (
            <section aria-labelledby="proposte-emergenza" className="flex flex-col gap-2">
              <h2 id="proposte-emergenza" className="text-titolo-sezione">
                {t('tipi.proposte')}
              </h2>
              <div className="flex flex-wrap gap-2">
                {proposte.map((p) => (
                  <Pulsante
                    key={p.nome}
                    variante="secondario"
                    onClick={() => {
                      apri(null, { ...vuoto, nome: p.nome, tracciabilita: p.tracciabilita });
                    }}
                  >
                    {t('tipi.usaProposta', { nome: p.nome })}
                  </Pulsante>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
      {tipi.isSuccess && elenco.length === 0 ? <p>{t('tipi.nessuno')}</p> : null}
      {elenco.length > 0 ? (
        <ul className="flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda">
          {elenco.map((x) => (
            <li
              key={x.id}
              data-testid="tipo-emergenza"
              className={classi(classiRigaElenco, 'flex-wrap justify-between gap-2')}
            >
              <span className="flex flex-col">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  {x.nome}
                  {x.attivo ? null : <Badge tono="neutro">{t('tipi.disattivo')}</Badge>}
                </span>
                <span className="text-sm text-neutro-600">
                  {t('tipi.numeroPassi', { count: x.passi.length })}
                </span>
              </span>
              <Pulsante
                variante="secondario"
                aria-label={`${t('tipi.modifica')}: ${x.nome}`}
                onClick={() => {
                  apri(x.id, daTipo(x));
                }}
              >
                {t('tipi.modifica')}
              </Pulsante>
            </li>
          ))}
        </ul>
      ) : null}
    </ContenitorePagina>
  );
}
