import {
  ESEMPI_REGIONALI,
  TIPI_ADEMPIMENTO_REGIONALE,
  type CodiceRegione,
  type TipoAdempimentoRegionale,
} from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProfiloRegionale, useRegionale } from '../../api/regionale.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { CampoAllegato } from '../compila/CampoAllegato.js';
import { classeCampo, nomeRegione, SceltaRegione, VoceAdempimento } from './comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/regione');

/**
 * F-230: Regione dell'azienda e requisiti formativi o adempimenti regionali. Nessun contenuto
 * precaricato: gli esempi della ricerca si aggiungono a mano, dopo averli verificati.
 */
export function PaginaRegionale() {
  const { t } = useTranslation('regionale');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const gestisce = contesto.data?.permessi.config_registri.livello === 'gestione';
  const [tutti, setTutti] = useState(false);
  const profilo = useQuery(queryProfiloRegionale(tenantId, tutti));
  const { modifica } = useRegionale(tenantId);
  const p = profilo.data;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        {p ? (
          <p className="text-neutro-700">{nomeRegione(p.regione) ?? t('nessunaRegione')}</p>
        ) : null}
      </header>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      {profilo.error ? <AvvisoErrore errore={profilo.error} /> : null}
      {p && gestisce ? (
        <SceltaRegione key={p.regione} tenantId={tenantId} attuale={p.regione} />
      ) : null}
      {gestisce ? (
        <label className="flex min-h-tocco items-center gap-2">
          <input
            type="checkbox"
            checked={tutti}
            onChange={(e) => {
              setTutti(e.target.checked);
            }}
          />
          {t('mostraDisattivati')}
        </label>
      ) : null}
      {p?.adempimenti.length === 0 ? <p>{t('nessunRequisito')}</p> : null}
      <ul className="flex flex-col gap-3">
        {p?.adempimenti.map((a) => (
          <li key={a.id} className="flex flex-col gap-1 rounded-lg bg-superficie p-4">
            <VoceAdempimento tenantId={tenantId} a={a} />
            {a.attivo ? null : <span className="text-sm font-medium">{t('disattivato')}</span>}
            {gestisce ? (
              <button
                type="button"
                className="min-h-tocco self-start underline"
                aria-label={t(a.attivo ? 'disattivaDi' : 'riattivaDi', { titolo: a.titolo })}
                onClick={() => {
                  modifica.mutate({ id: a.id, attivo: !a.attivo });
                }}
              >
                {t(a.attivo ? 'disattiva' : 'riattiva')}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
      {p?.regione && gestisce ? (
        <Esempi
          tenantId={tenantId}
          regione={p.regione}
          presenti={p.adempimenti.map((a) => a.titolo)}
        />
      ) : null}
      {gestisce ? <NuovoAdempimento tenantId={tenantId} /> : null}
    </div>
  );
}

function Esempi({
  tenantId,
  regione,
  presenti,
}: {
  tenantId: string;
  regione: CodiceRegione;
  presenti: string[];
}) {
  const { t } = useTranslation('regionale');
  const { crea } = useRegionale(tenantId);
  const esempi = ESEMPI_REGIONALI[regione] ?? [];
  return (
    <section aria-labelledby="esempi-regionali" className="flex flex-col gap-2">
      <h2 id="esempi-regionali" className="text-lg font-semibold">
        {t('esempi', { regione: nomeRegione(regione) })}
      </h2>
      <p className="text-sm text-neutro-700">
        {esempi.length > 0 ? t('esempiSpiegazione') : t('nessunEsempio')}
      </p>
      <ul className="flex flex-col gap-3">
        {esempi.map((e) => (
          <li
            key={e.titolo}
            className="flex flex-col gap-1 rounded-lg border border-neutro-300 p-4"
          >
            <span className="font-medium">
              {e.titolo}
              <span className="text-sm font-normal text-neutro-700"> · {t(`tipi.${e.tipo}`)}</span>
            </span>
            <p className="text-sm">{e.descrizione}</p>
            <span className="text-sm text-neutro-700">{t('fonteDi', { fonte: e.fonte })}</span>
            <a
              href={e.link}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-tocco inline-flex items-center self-start underline"
            >
              {t('apriLink')}
            </a>
            {presenti.includes(e.titolo) ? (
              <span className="text-sm font-medium">{t('giaAggiunto')}</span>
            ) : (
              <Pulsante
                variante="secondario"
                className="self-start"
                onClick={() => {
                  crea.mutate({ ...e });
                }}
              >
                {t('aggiungiEsempio', { titolo: e.titolo })}
              </Pulsante>
            )}
          </li>
        ))}
      </ul>
      {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
    </section>
  );
}

function NuovoAdempimento({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('regionale');
  const id = useId();
  const { crea } = useRegionale(tenantId);
  const [tipo, setTipo] = useState<TipoAdempimentoRegionale>('formazione');
  const [titolo, setTitolo] = useState('');
  const [descrizione, setDescrizione] = useState('');
  const [link, setLink] = useState('');
  const [fonte, setFonte] = useState('');
  const [file, setFile] = useState<string[]>([]);
  const [scadeIl, setScadeIl] = useState('');
  const [preavviso, setPreavviso] = useState('');
  const [tentato, setTentato] = useState(false);
  const valido = titolo.trim() !== '';

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!valido) return;
    crea.mutate(
      {
        tipo,
        titolo: titolo.trim(),
        descrizione,
        link,
        fonte,
        fileId: file[0] ?? null,
        scadeIl: scadeIl || null,
        preavvisoGiorni: preavviso ? Number(preavviso) : null,
      },
      {
        onSuccess: () => {
          setTitolo('');
          setDescrizione('');
          setLink('');
          setFonte('');
          setFile([]);
          setScadeIl('');
          setPreavviso('');
          setTentato(false);
        },
      },
    );
  }
  return (
    <section aria-labelledby={`${id}-titolo`} className="flex flex-col gap-2">
      <h2 id={`${id}-titolo`} className="text-lg font-semibold">
        {t('nuovo')}
      </h2>
      <form
        className="flex flex-col gap-3"
        aria-labelledby={`${id}-titolo`}
        onSubmit={invia}
        noValidate
      >
        <label htmlFor={`${id}-tipo`} className="font-medium">
          {t('tipo')}
        </label>
        <select
          id={`${id}-tipo`}
          className={classeCampo}
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value === 'adempimento' ? 'adempimento' : 'formazione');
          }}
        >
          {TIPI_ADEMPIMENTO_REGIONALE.map((x) => (
            <option key={x} value={x}>
              {t(`tipi.${x}`)}
            </option>
          ))}
        </select>
        <Campo
          etichetta={t('titoloCampo')}
          value={titolo}
          onChange={(e) => {
            setTitolo(e.target.value);
          }}
          errori={tentato && !valido ? [t('incompleto')] : undefined}
        />
        <label htmlFor={`${id}-descrizione`} className="font-medium">
          {t('descrizione')}
        </label>
        <textarea
          id={`${id}-descrizione`}
          className="min-h-24 w-full rounded-md border border-bordo-controllo bg-superficie p-3"
          value={descrizione}
          onChange={(e) => {
            setDescrizione(e.target.value);
          }}
        />
        <Campo
          etichetta={t('link')}
          type="url"
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
          }}
        />
        <Campo
          etichetta={t('fonte')}
          value={fonte}
          onChange={(e) => {
            setFonte(e.target.value);
          }}
        />
        <CampoAllegato
          tenantId={tenantId}
          sedeId={null}
          etichetta={t('allegato')}
          valore={file}
          onValore={(v) => {
            setFile(v.slice(-1));
          }}
          funzionalita="documenti"
        />
        <Campo
          etichetta={t('scadenza')}
          type="date"
          value={scadeIl}
          onChange={(e) => {
            setScadeIl(e.target.value);
          }}
        />
        <Campo
          etichetta={t('preavviso')}
          type="number"
          min={1}
          max={365}
          value={preavviso}
          onChange={(e) => {
            setPreavviso(e.target.value);
          }}
        />
        <Pulsante type="submit" className="self-start" disabled={crea.isPending}>
          {t('aggiungi')}
        </Pulsante>
        {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
      </form>
    </section>
  );
}
