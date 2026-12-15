/**
 * F-226: planimetrie dei locali della sede corrente. Chi ha `config_registri` in gestione
 * carica l'immagine (o riusa quella della sede, F-042/F-156), posiziona attrezzature, punti e
 * note con un tocco e disegna le frecce dei flussi tappa per tappa; gli altri la consultano.
 * F-270: pianta grande a sinistra, ferma mentre si scorre, strumenti ed elenco a destra.
 */
import {
  MAX_PUNTI_FLUSSO,
  PROPORZIONE_FOGLIO,
  TIPI_FLUSSO,
  TIPI_MARCATORE,
  type Flusso,
  type Marcatore,
  type PlanimetriaLocaleConUrl,
  type PuntoPlanimetria,
  type TipoFlusso,
  type TipoMarcatore,
} from '@haccp/shared';
import {
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Selezione,
  variantiPulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryAttrezzature } from '../../api/attrezzature.js';
import { caricaFile, queryUrlFile } from '../../api/file.js';
import { queryPlanimetrie, useSalvaPlanimetria } from '../../api/planimetrie.js';
import { queryLocali, queryPunti } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { AvvisoOk } from '../accesso/comune.js';
import { DisegnoPlanimetria } from './DisegnoPlanimetria.js';
import { LegendaPlanimetria, VistaPlanimetria } from './VistaPlanimetria.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/planimetrie');
const classeCampo = classiControllo();
const classeScheda = 'flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda';
const bottoneFile = variantiPulsante({ variante: 'secondario', className: 'cursor-pointer' });
const bottoneTesto = 'min-h-tocco px-2 font-medium text-accento underline';

/** Identificativo di un elemento del disegno (unico nella planimetria). */
const nuovoId = () =>
  `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`.slice(0, 40);

/** Proporzione (altezza/larghezza) dell'immagine, letta al caricamento. */
function useProporzioneImmagine(url: string | null): number | null {
  const [proporzione, setProporzione] = useState<{ url: string; valore: number } | null>(null);
  useEffect(() => {
    if (!url) return;
    let attivo = true;
    const img = new Image();
    img.onload = () => {
      if (attivo && img.naturalWidth > 0)
        setProporzione({ url, valore: img.naturalHeight / img.naturalWidth });
    };
    img.src = url;
    return () => {
      attivo = false;
    };
  }, [url]);
  return url && proporzione?.url === url ? proporzione.valore : null;
}

type Modalita =
  | { tipo: 'nessuna' }
  | { tipo: 'marcatore' }
  | { tipo: 'flusso'; punti: PuntoPlanimetria[] }
  | { tipo: 'sposta'; id: string };

function EditorPlanimetria({
  tenantId,
  sedeId,
  localeId,
  locale,
  salvata,
  planimetriaSedeFileId,
}: {
  tenantId: string;
  sedeId: string;
  localeId: string;
  locale: string;
  salvata: PlanimetriaLocaleConUrl | null;
  planimetriaSedeFileId: string | null;
}) {
  const { t } = useTranslation('planimetrie');
  const id = useId();
  const attrezzature = useQuery(queryAttrezzature(tenantId, sedeId));
  const punti = useQuery(queryPunti(tenantId, sedeId));
  const salva = useSalvaPlanimetria(tenantId, sedeId);

  const [fileId, setFileId] = useState<string | null>(salvata?.fileId ?? null);
  const [proporzione, setProporzione] = useState(salvata?.proporzione ?? PROPORZIONE_FOGLIO);
  const [marcatori, setMarcatori] = useState<Marcatore[]>(
    (salvata?.marcatori ?? []).map((m) => ({
      id: m.id,
      tipo: m.tipo,
      riferimentoId: m.riferimentoId,
      etichetta: m.tipo === 'nota' ? m.etichetta : null,
      x: m.x,
      y: m.y,
    })),
  );
  const [flussi, setFlussi] = useState<Flusso[]>(salvata?.flussi ?? []);
  const [note, setNote] = useState(salvata?.note ?? '');
  const [modificata, setModificata] = useState(false);
  const [modalita, setModalita] = useState<Modalita>({ tipo: 'nessuna' });
  const [errore, setErrore] = useState<unknown>(null);
  const [caricamento, setCaricamento] = useState(false);
  // Nuovo marcatore e nuovo flusso.
  const [tipoMarcatore, setTipoMarcatore] = useState<TipoMarcatore>('attrezzatura');
  const [riferimentoId, setRiferimentoId] = useState('');
  const [testoNota, setTestoNota] = useState('');
  const [tipoFlusso, setTipoFlusso] = useState<TipoFlusso>('materie_prime');
  const [etichettaFlusso, setEtichettaFlusso] = useState('');

  // URL dell'immagine: quello già firmato della planimetria salvata, altrimenti chiesto al server.
  const urlSalvato = salvata?.fileId && salvata.fileId === fileId ? salvata.url : null;
  const urlNuovo = useQuery({
    ...queryUrlFile(tenantId, fileId ?? ''),
    enabled: Boolean(fileId) && !urlSalvato,
  });
  const url = fileId ? (urlSalvato ?? urlNuovo.data?.url ?? null) : null;
  const proporzioneImmagine = useProporzioneImmagine(url);
  // Con un'immagine vale la sua proporzione (letta al caricamento), altrimenti quella salvata.
  const proporzioneUsata =
    proporzioneImmagine !== null ? Math.min(10, Math.max(0.1, proporzioneImmagine)) : proporzione;

  const nomi = new Map<string, string>([
    ...(attrezzature.data?.attrezzature ?? []).map((a) => [a.id, a.nome] as const),
    ...(punti.data?.punti ?? []).map((p) => [p.id, p.nome] as const),
  ]);
  const nomeMarcatore = (m: Marcatore) =>
    m.tipo === 'nota'
      ? (m.etichetta ?? '')
      : ((m.riferimentoId ? nomi.get(m.riferimentoId) : undefined) ??
        salvata?.marcatori.find((x) => x.id === m.id)?.etichetta ??
        '');
  const scelte =
    tipoMarcatore === 'attrezzatura'
      ? (attrezzature.data?.attrezzature ?? []).filter((a) => a.attiva)
      : (punti.data?.punti ?? []).filter((p) => p.attivo);

  const cambia = () => {
    setModificata(true);
    salva.reset();
  };

  function tocco(p: PuntoPlanimetria) {
    if (modalita.tipo === 'marcatore') {
      const nota = tipoMarcatore === 'nota';
      setMarcatori((m) => [
        ...m,
        {
          id: nuovoId(),
          tipo: tipoMarcatore,
          riferimentoId: nota ? null : riferimentoId,
          etichetta: nota ? testoNota.trim() : null,
          x: p.x,
          y: p.y,
        },
      ]);
      setRiferimentoId('');
      setTestoNota('');
      setModalita({ tipo: 'nessuna' });
      cambia();
    } else if (modalita.tipo === 'flusso') {
      if (modalita.punti.length < MAX_PUNTI_FLUSSO)
        setModalita({ tipo: 'flusso', punti: [...modalita.punti, p] });
    } else if (modalita.tipo === 'sposta') {
      const daSpostare = modalita.id;
      setMarcatori((m) => m.map((x) => (x.id === daSpostare ? { ...x, x: p.x, y: p.y } : x)));
      setModalita({ tipo: 'nessuna' });
      cambia();
    }
  }

  function terminaFlusso() {
    if (modalita.tipo !== 'flusso' || modalita.punti.length < 2) return;
    setFlussi((f) => [
      ...f,
      {
        id: nuovoId(),
        tipo: tipoFlusso,
        etichetta: etichettaFlusso.trim() || null,
        punti: modalita.punti,
      },
    ]);
    setEtichettaFlusso('');
    setModalita({ tipo: 'nessuna' });
    cambia();
  }

  async function carica(file: File | undefined) {
    if (!file) return;
    setErrore(null);
    setCaricamento(true);
    try {
      // Come la planimetria degli infestanti: file di configurazione della sede.
      const f = await caricaFile(tenantId, file, { funzionalita: 'config_registri', sedeId });
      setFileId(f.id);
      cambia();
    } catch (e) {
      setErrore(e);
    } finally {
      setCaricamento(false);
    }
  }

  const pronto = tipoMarcatore === 'nota' ? testoNota.trim().length > 0 : Boolean(riferimentoId);
  const daSpostare =
    modalita.tipo === 'sposta' ? marcatori.find((m) => m.id === modalita.id) : undefined;
  const istruzione =
    modalita.tipo === 'marcatore'
      ? t('toccaPerPosizionare')
      : modalita.tipo === 'flusso'
        ? t('toccaPercorso', { numero: modalita.punti.length })
        : daSpostare
          ? t('toccaPerSpostare', { nome: nomeMarcatore(daSpostare) })
          : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_24rem]">
      <section
        className={`${classeScheda} lg:sticky lg:top-34 lg:max-h-[calc(100dvh-9.5rem)] lg:overflow-y-auto`}
        aria-labelledby={`${id}-pianta`}
      >
        <h2 id={`${id}-pianta`} className="text-titolo-sezione">
          {locale}
        </h2>
        {istruzione ? (
          <p role="status" className="rounded-md bg-superficie-tenue p-2 font-medium">
            {istruzione}
          </p>
        ) : null}
        <DisegnoPlanimetria
          etichetta={
            modalita.tipo === 'nessuna'
              ? t('pianta', { locale })
              : t('piantaInterattiva', { locale })
          }
          url={url}
          proporzione={proporzioneUsata}
          marcatori={marcatori}
          flussi={flussi}
          {...(modalita.tipo === 'flusso' ? { bozza: modalita.punti, tipoBozza: tipoFlusso } : {})}
          evidenziato={modalita.tipo === 'sposta' ? modalita.id : null}
          {...(modalita.tipo === 'nessuna' ? {} : { onTocco: tocco })}
        />
        {modalita.tipo === 'flusso' ? (
          <div className="flex flex-wrap gap-2">
            <Pulsante type="button" disabled={modalita.punti.length < 2} onClick={terminaFlusso}>
              {t('terminaFlusso')}
            </Pulsante>
            <Pulsante
              type="button"
              variante="secondario"
              onClick={() => {
                setModalita({ tipo: 'nessuna' });
              }}
            >
              {t('annulla')}
            </Pulsante>
          </div>
        ) : modalita.tipo !== 'nessuna' ? (
          <Pulsante
            type="button"
            variante="secondario"
            className="self-start"
            onClick={() => {
              setModalita({ tipo: 'nessuna' });
            }}
          >
            {t('annulla')}
          </Pulsante>
        ) : null}
        <LegendaPlanimetria
          marcatori={marcatori.map((m) => ({
            ...m,
            etichetta: nomeMarcatore(m),
            inattivo: false,
          }))}
          flussi={flussi}
        />
      </section>

      <div className="flex min-w-0 flex-col gap-4">
        <section className={classeScheda} aria-labelledby={`${id}-immagine`}>
          <h2 id={`${id}-immagine`} className="text-titolo-sezione">
            {t('immagine')}
          </h2>
          <p className="text-sm text-neutro-600">{t('immagineNota')}</p>
          {caricamento ? <p role="status">{t('caricamento')}</p> : null}
          {errore ? <AvvisoErrore errore={errore} /> : null}
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`${id}-file`} className={bottoneFile}>
              {t('caricaImmagine')}
            </label>
            <input
              id={`${id}-file`}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={caricamento}
              onChange={(e) => {
                void carica(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            {planimetriaSedeFileId && planimetriaSedeFileId !== fileId ? (
              <Pulsante
                type="button"
                variante="secondario"
                onClick={() => {
                  setFileId(planimetriaSedeFileId);
                  cambia();
                }}
              >
                {t('usaPlanimetriaSede')}
              </Pulsante>
            ) : null}
            {fileId ? (
              <button
                type="button"
                className={bottoneTesto}
                onClick={() => {
                  setFileId(null);
                  setProporzione(PROPORZIONE_FOGLIO);
                  cambia();
                }}
              >
                {t('togliImmagine')}
              </button>
            ) : null}
          </div>
        </section>

        <section className={classeScheda} aria-labelledby={`${id}-aggiungi`}>
          <h2 id={`${id}-aggiungi`} className="text-titolo-sezione">
            {t('aggiungi')}
          </h2>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-tipo`} className="font-medium">
              {t('tipoElemento')}
            </label>
            <select
              id={`${id}-tipo`}
              className={classeCampo}
              value={tipoMarcatore}
              onChange={(e) => {
                setTipoMarcatore(e.target.value as TipoMarcatore);
                setRiferimentoId('');
              }}
            >
              {TIPI_MARCATORE.map((x) => (
                <option key={x} value={x}>
                  {t(`tipiMarcatore.${x}`)}
                </option>
              ))}
            </select>
          </div>
          {tipoMarcatore === 'nota' ? (
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-nota`} className="font-medium">
                {t('testoNota')}
              </label>
              <input
                id={`${id}-nota`}
                className={classeCampo}
                maxLength={120}
                value={testoNota}
                onChange={(e) => {
                  setTestoNota(e.target.value);
                }}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-rif`} className="font-medium">
                {tipoMarcatore === 'attrezzatura' ? t('sceltaAttrezzatura') : t('sceltaPunto')}
              </label>
              <select
                id={`${id}-rif`}
                className={classeCampo}
                value={riferimentoId}
                onChange={(e) => {
                  setRiferimentoId(e.target.value);
                }}
              >
                <option value="">{t('scegli')}</option>
                {scelte.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nome}
                  </option>
                ))}
              </select>
              {scelte.length === 0 && (attrezzature.isSuccess || punti.isSuccess) ? (
                <p className="text-sm text-neutro-600">
                  {tipoMarcatore === 'attrezzatura' ? t('nessunaAttrezzatura') : t('nessunPunto')}
                </p>
              ) : null}
            </div>
          )}
          <Pulsante
            type="button"
            variante="secondario"
            className="self-start"
            disabled={!pronto || modalita.tipo !== 'nessuna'}
            onClick={() => {
              setModalita({ tipo: 'marcatore' });
            }}
          >
            {t('posiziona')}
          </Pulsante>
        </section>

        <section className={classeScheda} aria-labelledby={`${id}-flusso`}>
          <h2 id={`${id}-flusso`} className="text-titolo-sezione">
            {t('flusso')}
          </h2>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-tipo-flusso`} className="font-medium">
              {t('tipoFlusso')}
            </label>
            <select
              id={`${id}-tipo-flusso`}
              className={classeCampo}
              value={tipoFlusso}
              onChange={(e) => {
                setTipoFlusso(e.target.value as TipoFlusso);
              }}
            >
              {TIPI_FLUSSO.map((x) => (
                <option key={x} value={x}>
                  {t(`tipiFlusso.${x}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-etichetta-flusso`} className="font-medium">
              {t('etichettaFlusso')}
            </label>
            <input
              id={`${id}-etichetta-flusso`}
              className={classeCampo}
              maxLength={120}
              value={etichettaFlusso}
              onChange={(e) => {
                setEtichettaFlusso(e.target.value);
              }}
            />
          </div>
          <Pulsante
            type="button"
            variante="secondario"
            className="self-start"
            disabled={modalita.tipo !== 'nessuna'}
            onClick={() => {
              setModalita({ tipo: 'flusso', punti: [] });
            }}
          >
            {t('disegnaFlusso')}
          </Pulsante>
        </section>

        <section className={classeScheda} aria-labelledby={`${id}-elementi`}>
          <h2 id={`${id}-elementi`} className="text-titolo-sezione">
            {t('elementi')}
          </h2>
          {marcatori.length === 0 ? <p className="text-neutro-600">{t('nessunElemento')}</p> : null}
          <ul className="flex flex-col divide-y divide-primario/10">
            {marcatori.map((m, i) => {
              const nome = nomeMarcatore(m);
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {t('voceMarcatore', { numero: i + 1, nome })}
                    <span className="text-sm text-neutro-600">
                      {' · '}
                      {t(`tipiMarcatore.${m.tipo}`)}
                    </span>
                  </span>
                  <span className="flex gap-1">
                    <button
                      type="button"
                      className={bottoneTesto}
                      disabled={modalita.tipo !== 'nessuna'}
                      aria-label={t('sposta', { nome })}
                      onClick={() => {
                        setModalita({ tipo: 'sposta', id: m.id });
                      }}
                    >
                      {t('spostaBreve')}
                    </button>
                    <button
                      type="button"
                      className={bottoneTesto}
                      aria-label={t('elimina', { nome })}
                      onClick={() => {
                        setMarcatori((x) => x.filter((y) => y.id !== m.id));
                        cambia();
                      }}
                    >
                      {t('eliminaBreve')}
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <h3 className="font-semibold">{t('flussi')}</h3>
          {flussi.length === 0 ? <p className="text-neutro-600">{t('nessunFlusso')}</p> : null}
          <ul className="flex flex-col divide-y divide-primario/10">
            {flussi.map((f) => {
              const nome = f.etichetta
                ? t('voceFlusso', { tipo: t(`tipiFlusso.${f.tipo}`), descrizione: f.etichetta })
                : t(`tipiFlusso.${f.tipo}`);
              return (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{nome}</span>
                  <button
                    type="button"
                    className={bottoneTesto}
                    aria-label={t('elimina', { nome })}
                    onClick={() => {
                      setFlussi((x) => x.filter((y) => y.id !== f.id));
                      cambia();
                    }}
                  >
                    {t('eliminaBreve')}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className={classeScheda}>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-note`} className="font-medium">
              {t('note')}
            </label>
            <textarea
              id={`${id}-note`}
              rows={3}
              maxLength={2000}
              className={classeCampo}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                cambia();
              }}
            />
          </div>
          {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
          {salva.isSuccess && !modificata ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
          {modificata ? (
            <p className="text-sm text-neutro-600">{t('modificheNonSalvate')}</p>
          ) : null}
          <Pulsante
            type="button"
            className="w-full"
            disabled={salva.isPending || caricamento || modalita.tipo !== 'nessuna'}
            aria-busy={salva.isPending}
            onClick={() => {
              salva.mutate(
                {
                  localeId,
                  dati: {
                    fileId,
                    proporzione: proporzioneUsata,
                    marcatori,
                    flussi,
                    note: note.trim() || null,
                  },
                },
                {
                  onSuccess: () => {
                    setModificata(false);
                  },
                },
              );
            }}
          >
            {salva.isPending ? t('salvataggio') : t('salva')}
          </Pulsante>
        </section>
      </div>
    </div>
  );
}

/** F-226: planimetrie e flussi dei locali della sede corrente. */
export function PaginaPlanimetrie() {
  const { t } = useTranslation('planimetrie');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const sedeId = sede?.id ?? '';
  const locali = useQuery({ ...queryLocali(tenantId, sedeId), enabled: Boolean(sede) });
  const planimetrie = useQuery({ ...queryPlanimetrie(tenantId, sedeId), enabled: Boolean(sede) });
  const [scelto, setScelto] = useState('');
  const id = useId();

  const elenco = locali.data?.locali ?? [];
  const localeId = elenco.some((l) => l.id === scelto) ? scelto : (elenco[0]?.id ?? '');
  const locale = elenco.find((l) => l.id === localeId);
  const salvata = planimetrie.data?.planimetrie.find((p) => p.localeId === localeId) ?? null;

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede ? sede.nome : undefined} />
      <BarraStrumenti
        inizio={
          elenco.length > 0 ? (
            <>
              <label
                htmlFor={`${id}-locale`}
                className="pl-3 text-sm font-medium text-neutro-700 md:pl-2"
              >
                {t('locale')}
              </label>
              <Selezione
                id={`${id}-locale`}
                className="min-w-0 md:w-64"
                value={localeId}
                onChange={(e) => {
                  setScelto(e.target.value);
                }}
              >
                {elenco.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nome}
                  </option>
                ))}
              </Selezione>
            </>
          ) : undefined
        }
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {caricate && !sede ? <p className="text-neutro-600">{t('nessunaSede')}</p> : null}
      {locali.error ? <AvvisoErrore errore={locali.error} /> : null}
      {planimetrie.error ? <AvvisoErrore errore={planimetrie.error} /> : null}
      {locali.isSuccess && elenco.length === 0 ? (
        <p className="text-neutro-600">{t('nessunLocale')}</p>
      ) : null}
      {sede && locale && planimetrie.data ? (
        planimetrie.data.puoModificare ? (
          <EditorPlanimetria
            key={locale.id}
            tenantId={tenantId}
            sedeId={sede.id}
            localeId={locale.id}
            locale={locale.nome}
            salvata={salvata}
            planimetriaSedeFileId={planimetrie.data.planimetriaSedeFileId}
          />
        ) : salvata ? (
          <div className={classeScheda}>
            <VistaPlanimetria planimetria={salvata} url={salvata.url} />
          </div>
        ) : (
          <p className="text-neutro-600">{t('senzaPlanimetria')}</p>
        )
      ) : null}
    </ContenitorePagina>
  );
}
