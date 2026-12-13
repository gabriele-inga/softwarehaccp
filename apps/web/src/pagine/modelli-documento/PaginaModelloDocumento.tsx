import {
  TIPI_CAMPO_DOCUMENTO,
  type CampoDocumento,
  type ModelloDocumento,
  type SezioneDocumento,
  type TipoCampoDocumento,
} from '@haccp/shared';
import { classiControllo, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie } from '../../api/documenti.js';
import { queryModelloDocumento, useModelliDocumento } from '../../api/modelli-documento.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/documenti/modelli/$modelloId');
const classeSelect = classiControllo();
const classeArea = `${classiControllo()} py-2`;

/** Identificativo nuovo per un campo (stabile, chiave dei valori compilati). */
const nuovoId = () => `c-${crypto.randomUUID().slice(0, 8)}`;
const elenco = (v: string) =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

function Anteprima({ m }: { m: ModelloDocumento }) {
  const { t } = useTranslation('modelliDocumento');
  return (
    <ol className="flex flex-col gap-3">
      {m.sezioni.map((s, i) => (
        <li key={i} className="flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda">
          <h2 className="text-titolo-sezione">{s.titolo}</h2>
          {s.testo ? <p className="whitespace-pre-line text-sm">{s.testo}</p> : null}
          <ul className="list-disc pl-5 text-sm text-neutro-600">
            {s.campi.map((c) => (
              <li key={c.id}>
                {t('anteprimaCampo', { etichetta: c.etichetta, tipo: t(`tipi.${c.tipo}`) })}
                {c.obbligatorio ? ` · ${t('obbligatorioBreve')}` : ''}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function Editor({ tenantId, m }: { tenantId: string; m: ModelloDocumento }) {
  const { t } = useTranslation('modelliDocumento');
  const op = useModelliDocumento(tenantId);
  const categorie = useQuery(queryCategorie(tenantId));
  const [titolo, setTitolo] = useState(m.titolo);
  const [descrizione, setDescrizione] = useState(m.descrizione ?? '');
  const [categoriaId, setCategoriaId] = useState(m.categoriaId ?? '');
  const [sezioni, setSezioni] = useState<SezioneDocumento[]>(m.sezioni);
  const cambiaSezione = (i: number, s: Partial<SezioneDocumento>) => {
    setSezioni((l) => l.map((x, j) => (j === i ? { ...x, ...s } : x)));
  };
  const cambiaCampo = (i: number, k: number, c: Partial<CampoDocumento>) => {
    setSezioni((l) =>
      l.map((x, j) =>
        j === i ? { ...x, campi: x.campi.map((y, h) => (h === k ? { ...y, ...c } : y)) } : x,
      ),
    );
  };
  const sposta = (i: number, verso: -1 | 1) => {
    setSezioni((l) => {
      const n = [...l];
      const [x] = n.splice(i, 1);
      if (x) n.splice(i + verso, 0, x);
      return n;
    });
  };
  function invia(e: FormEvent) {
    e.preventDefault();
    op.modifica.mutate({
      id: m.id,
      titolo: titolo.trim(),
      descrizione: descrizione.trim() || null,
      categoriaId: categoriaId || null,
      sezioni: sezioni.map((s) => ({ ...s, testo: s.testo?.trim() ? s.testo : null })),
    });
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
        <Campo
          etichetta={t('campoTitolo')}
          value={titolo}
          maxLength={200}
          onChange={(e) => {
            setTitolo(e.target.value);
          }}
        />
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t('descrizione')}</span>
          <textarea
            rows={2}
            className={classeArea}
            value={descrizione}
            maxLength={1000}
            onChange={(e) => {
              setDescrizione(e.target.value);
            }}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t('categoria')}</span>
          <select
            className={classeSelect}
            value={categoriaId}
            onChange={(e) => {
              setCategoriaId(e.target.value);
            }}
          >
            <option value="">{t('nessunaCategoria')}</option>
            {categorie.data?.categorie
              .filter((c) => c.attiva || c.id === categoriaId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
          </select>
        </label>
      </div>
      <h2 className="px-1 text-titolo-sezione">{t('sezioni')}</h2>
      <ol className="flex flex-col gap-4">
        {sezioni.map((s, i) => (
          <li key={i}>
            <fieldset className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
              <legend className="sr-only">{t('sezione', { n: i + 1 })}</legend>
              <Campo
                etichetta={t('titoloSezione', { n: i + 1 })}
                value={s.titolo}
                maxLength={200}
                onChange={(e) => {
                  cambiaSezione(i, { titolo: e.target.value });
                }}
              />
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium">{t('testoSezione', { n: i + 1 })}</span>
                <textarea
                  rows={3}
                  className={classeArea}
                  value={s.testo ?? ''}
                  onChange={(e) => {
                    cambiaSezione(i, { testo: e.target.value });
                  }}
                />
              </label>
              <span className="text-sm font-medium">{t('campi')}</span>
              {s.campi.map((c, k) => {
                const n = `${String(i + 1)}.${String(k + 1)}`;
                return (
                  <div key={c.id} className="flex flex-col gap-2 border-l-4 border-bordo pl-3">
                    <Campo
                      etichetta={t('etichetta', { n })}
                      value={c.etichetta}
                      maxLength={200}
                      onChange={(e) => {
                        cambiaCampo(i, k, { etichetta: e.target.value });
                      }}
                    />
                    <label className="flex flex-col gap-1">
                      <span className="text-sm">{t('tipo', { n })}</span>
                      <select
                        className={classeSelect}
                        value={c.tipo}
                        onChange={(e) => {
                          cambiaCampo(i, k, { tipo: e.target.value as TipoCampoDocumento });
                        }}
                      >
                        {TIPI_CAMPO_DOCUMENTO.map((x) => (
                          <option key={x} value={x}>
                            {t(`tipi.${x}`)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {c.tipo === 'scelta' ? (
                      <Campo
                        etichetta={t('opzioni', { n })}
                        defaultValue={(c.opzioni ?? []).join(', ')}
                        onBlur={(e) => {
                          cambiaCampo(i, k, { opzioni: elenco(e.target.value) });
                        }}
                      />
                    ) : null}
                    {c.tipo === 'tabella' ? (
                      <Campo
                        etichetta={t('colonne', { n })}
                        defaultValue={(c.colonne ?? []).join(', ')}
                        onBlur={(e) => {
                          cambiaCampo(i, k, { colonne: elenco(e.target.value) });
                        }}
                      />
                    ) : null}
                    <span className="flex flex-wrap items-center gap-4">
                      <label className="flex min-h-tocco items-center gap-2">
                        <input
                          type="checkbox"
                          className="size-5"
                          checked={c.obbligatorio}
                          onChange={(e) => {
                            cambiaCampo(i, k, { obbligatorio: e.target.checked });
                          }}
                        />
                        <span>{t('obbligatorio')}</span>
                      </label>
                      <button
                        type="button"
                        className="min-h-tocco font-medium text-accento underline"
                        onClick={() => {
                          cambiaSezione(i, { campi: s.campi.filter((_, h) => h !== k) });
                        }}
                      >
                        {t('togliCampo', { n })}
                      </button>
                    </span>
                  </div>
                );
              })}
              <span className="flex flex-wrap gap-4">
                <button
                  type="button"
                  className="min-h-tocco font-medium text-accento underline"
                  onClick={() => {
                    cambiaSezione(i, {
                      campi: [
                        ...s.campi,
                        { id: nuovoId(), etichetta: '', tipo: 'testo', obbligatorio: false },
                      ],
                    });
                  }}
                >
                  {t('aggiungiCampo')}
                </button>
                {i > 0 ? (
                  <button
                    type="button"
                    className="min-h-tocco font-medium text-accento underline"
                    onClick={() => {
                      sposta(i, -1);
                    }}
                  >
                    {t('su', { n: i + 1 })}
                  </button>
                ) : null}
                {i < sezioni.length - 1 ? (
                  <button
                    type="button"
                    className="min-h-tocco font-medium text-accento underline"
                    onClick={() => {
                      sposta(i, 1);
                    }}
                  >
                    {t('giu', { n: i + 1 })}
                  </button>
                ) : null}
                {sezioni.length > 1 ? (
                  <button
                    type="button"
                    className="min-h-tocco font-medium text-accento underline"
                    onClick={() => {
                      setSezioni((l) => l.filter((_, j) => j !== i));
                    }}
                  >
                    {t('togliSezione', { n: i + 1 })}
                  </button>
                ) : null}
              </span>
            </fieldset>
          </li>
        ))}
      </ol>
      <Pulsante
        type="button"
        variante="secondario"
        className="self-start"
        onClick={() => {
          setSezioni((l) => [
            ...l,
            { titolo: t('sezione', { n: l.length + 1 }), testo: null, campi: [] },
          ]);
        }}
      >
        {t('aggiungiSezione')}
      </Pulsante>
      {op.modifica.isSuccess ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      {op.modifica.error ? <AvvisoErrore errore={op.modifica.error} /> : null}
      <InviaModulo
        inCorso={op.modifica.isPending}
        testo={t('salva')}
        testoInCorso={t('salvataggio')}
      />
      <Pulsante
        type="button"
        variante="fantasma"
        className="self-start"
        onClick={() => {
          op.modifica.mutate({ id: m.id, attivo: !m.attivo });
        }}
      >
        {m.attivo ? t('disattiva') : t('riattiva')}
      </Pulsante>
    </form>
  );
}

/** F-164: anteprima di un modello della piattaforma o modifica di un modello dell'azienda. */
export function PaginaModelloDocumento() {
  const { t } = useTranslation('modelliDocumento');
  const { t: tt } = useTranslation('testi');
  const { tenantId, modelloId } = rotta.useParams();
  const navigate = useNavigate();
  const contesto = useQuery(queryContesto(tenantId));
  const modello = useQuery(queryModelloDocumento(tenantId, modelloId));
  const op = useModelliDocumento(tenantId);
  const m = modello.data;
  const esporta = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.export.livello ?? 'nessuno',
  );
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.documenti.livello ?? 'nessuno',
  );
  return (
    <ContenitorePagina>
      <IntestazionePagina
        titolo={m?.titolo ?? t('titolo')}
        sottotitolo={
          m?.descrizione || m?.categoriaSuggerita ? (
            <>
              {m.descrizione ? <span className="block">{m.descrizione}</span> : null}
              {m.categoriaSuggerita ? (
                <span className="block">
                  {t('categoriaSuggerita', { nome: m.categoriaSuggerita })}
                </span>
              ) : null}
            </>
          ) : undefined
        }
        indietro={
          <Link
            to="/t/$tenantId/documenti/modelli"
            params={{ tenantId }}
            aria-label={t('torna')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {modello.error ? <AvvisoErrore errore={modello.error} /> : null}
      {m?.attivo && esporta && scrive ? (
        <Pulsante asChild className="self-start">
          <Link
            to="/t/$tenantId/documenti/modelli/$modelloId/compila"
            params={{ tenantId, modelloId: m.id }}
          >
            {t('compila')}
          </Link>
        </Pulsante>
      ) : null}
      {m?.attivo && scrive ? (
        <Pulsante asChild variante="secondario" className="self-start">
          {/* F-251: il modello come punto di partenza di un documento scritto nel software. */}
          <Link to="/t/$tenantId/documenti/scrivi" params={{ tenantId }} search={{ modello: m.id }}>
            {tt('scriviDaModello')}
          </Link>
        </Pulsante>
      ) : null}
      {m && esporta ? (
        <ScaricaPdf
          tenantId={tenantId}
          richiesta={{ tipo: 'modulo_vuoto', modelloId: m.id }}
          etichetta={t('scaricaVuoto')}
        />
      ) : null}
      {m && (m.origine === 'piattaforma' || !scrive) ? (
        <>
          {m.origine === 'piattaforma' ? <p>{t('soloLettura')}</p> : null}
          {m.origine === 'piattaforma' && scrive ? (
            <Pulsante
              type="button"
              className="self-start"
              disabled={op.copia.isPending}
              onClick={() => {
                op.copia.mutate(m.id, {
                  onSuccess: (copia) =>
                    void navigate({
                      to: '/t/$tenantId/documenti/modelli/$modelloId',
                      params: { tenantId, modelloId: copia.id },
                    }),
                });
              }}
            >
              {t('usaComeBase')}
            </Pulsante>
          ) : null}
          {op.copia.error ? <AvvisoErrore errore={op.copia.error} /> : null}
          <Anteprima m={m} />
        </>
      ) : null}
      {m && m.origine === 'azienda' && scrive ? (
        <Editor key={`${m.id}-${String(m.attivo)}`} tenantId={tenantId} m={m} />
      ) : null}
    </ContenitorePagina>
  );
}
