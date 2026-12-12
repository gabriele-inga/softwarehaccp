import {
  UNITA_FREQUENZA_MANUTENZIONE,
  TIPI_RISPOSTA_CRITERIO,
  type ConfigurazioneQualifica,
  type CriterioQualifica,
  type TipoRispostaCriterio,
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
import { ArrowLeft } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie } from '../../api/documenti.js';
import { queryContesto } from '../../api/query.js';
import {
  queryImpostazioniQualifica,
  useQualificaFornitori,
} from '../../api/qualifica-fornitori.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/qualifica-fornitori');
const classeCampo = classiControllo();
const elenco = (v: string) =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
const intero = (v: string) => (v.trim() === '' ? null : Number.parseInt(v, 10));

function ModuloConfigurazione({
  tenantId,
  iniziale,
  scrive,
}: {
  tenantId: string;
  iniziale: ConfigurazioneQualifica;
  scrive: boolean;
}) {
  const { t } = useTranslation('qualificaFornitori');
  const { configura } = useQualificaFornitori(tenantId);
  const idAzione = useId();
  const idUnita = useId();
  const [attiva, setAttiva] = useState(iniziale.attiva);
  const [tipi, setTipi] = useState(iniziale.tipiFornitore.join(', '));
  const [conRiserva, setConRiserva] = useState(iniziale.conRiserva);
  const [azione, setAzione] = useState(iniziale.azioneRicevimento);
  const [soglia, setSoglia] = useState(iniziale.sogliaNcRiesame?.toString() ?? '');
  const [ogni, setOgni] = useState(iniziale.rivalutazioneIntervallo?.ogni.toString() ?? '');
  const [unita, setUnita] = useState(iniziale.rivalutazioneIntervallo?.unita ?? 'mesi');
  const [preavviso, setPreavviso] = useState(
    iniziale.preavvisoRivalutazioneGiorni?.toString() ?? '',
  );

  function invia(e: FormEvent) {
    e.preventDefault();
    const n = intero(ogni);
    configura.mutate({
      attiva,
      tipiFornitore: elenco(tipi),
      conRiserva,
      azioneRicevimento: azione,
      sogliaNcRiesame: intero(soglia),
      rivalutazioneIntervallo: n ? { ogni: n, unita } : null,
      preavvisoRivalutazioneGiorni: intero(preavviso),
    });
  }

  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4">
      <fieldset disabled={!scrive} className="flex flex-col gap-4">
        <label className="flex min-h-tocco items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={attiva}
            onChange={(e) => {
              setAttiva(e.target.checked);
            }}
          />
          <span className="font-medium">{t('attiva')}</span>
        </label>
        <Campo
          etichetta={t('tipiFornitore')}
          aiuto={t('aiutoTipi')}
          value={tipi}
          onChange={(e) => {
            setTipi(e.target.value);
          }}
        />
        <label className="flex min-h-tocco items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={conRiserva}
            onChange={(e) => {
              setConRiserva(e.target.checked);
            }}
          />
          <span>{t('conRiserva')}</span>
        </label>
        <div className="flex flex-col gap-1">
          <label htmlFor={idAzione} className="font-medium">
            {t('azioneRicevimento')}
          </label>
          <select
            id={idAzione}
            className={classeCampo}
            value={azione}
            onChange={(e) => {
              setAzione(e.target.value === 'blocco' ? 'blocco' : 'avviso');
            }}
          >
            <option value="avviso">{t('azioni.avviso')}</option>
            <option value="blocco">{t('azioni.blocco')}</option>
          </select>
        </div>
        <Campo
          etichetta={t('sogliaNc')}
          aiuto={t('aiutoSogliaNc')}
          type="number"
          inputMode="numeric"
          min={1}
          value={soglia}
          onChange={(e) => {
            setSoglia(e.target.value);
          }}
        />
        <div className="grid grid-cols-2 gap-3">
          <Campo
            etichetta={t('rivalutazione')}
            aiuto={t('aiutoRivalutazione')}
            type="number"
            inputMode="numeric"
            min={1}
            value={ogni}
            onChange={(e) => {
              setOgni(e.target.value);
            }}
          />
          <div className="flex flex-col gap-1">
            <label htmlFor={idUnita} className="font-medium">
              {t('unita')}
            </label>
            <select
              id={idUnita}
              className={classeCampo}
              value={unita}
              onChange={(e) => {
                const u = UNITA_FREQUENZA_MANUTENZIONE.find((x) => x === e.target.value);
                if (u) setUnita(u);
              }}
            >
              {UNITA_FREQUENZA_MANUTENZIONE.map((u) => (
                <option key={u} value={u}>
                  {t(`unitaValori.${u}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Campo
          etichetta={t('preavviso')}
          type="number"
          inputMode="numeric"
          min={1}
          max={365}
          value={preavviso}
          onChange={(e) => {
            setPreavviso(e.target.value);
          }}
        />
      </fieldset>
      {configura.error ? <AvvisoErrore errore={configura.error} /> : null}
      {configura.isSuccess ? (
        <p role="status" className="text-sm text-tono-successo">
          {t('salvato')}
        </p>
      ) : null}
      {scrive ? (
        <InviaModulo
          inCorso={configura.isPending}
          testo={t('salvaConfigurazione')}
          testoInCorso={t('salvaConfigurazione')}
        />
      ) : null}
    </form>
  );
}

function ModuloCriterio({
  tenantId,
  iniziale,
  onFatto,
}: {
  tenantId: string;
  iniziale?: CriterioQualifica;
  onFatto: () => void;
}) {
  const { t } = useTranslation('qualificaFornitori');
  const { salvaCriterio } = useQualificaFornitori(tenantId);
  const categorie = useQuery(queryCategorie(tenantId));
  const idTipo = useId();
  const idCategoria = useId();
  const [nome, setNome] = useState(iniziale?.nome ?? '');
  const [descrizione, setDescrizione] = useState(iniziale?.descrizione ?? '');
  const [tipo, setTipo] = useState<TipoRispostaCriterio>(iniziale?.tipoRisposta ?? 'si_no');
  const [max, setMax] = useState(iniziale?.punteggioMax?.toString() ?? '');
  const [categoria, setCategoria] = useState(iniziale?.categoriaDocumento?.id ?? '');
  const [obbligatorio, setObbligatorio] = useState(iniziale?.obbligatorio ?? false);
  const [tipi, setTipi] = useState(iniziale?.tipiFornitore.join(', ') ?? '');
  const [fonte, setFonte] = useState(iniziale?.fonte ?? '');
  const [tentato, setTentato] = useState(false);
  const attive = categorie.data?.categorie.filter((c) => c.attiva) ?? [];
  const maxValido = tipo !== 'punteggio' || (intero(max) ?? 0) >= 1;
  const categoriaValida = tipo !== 'documento' || categoria !== '';

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!nome.trim() || !maxValido || !categoriaValida) return;
    salvaCriterio.mutate(
      {
        ...(iniziale ? { id: iniziale.id } : {}),
        nome: nome.trim(),
        descrizione,
        tipoRisposta: tipo,
        punteggioMax: tipo === 'punteggio' ? intero(max) : null,
        categoriaDocumentoId: tipo === 'documento' ? categoria : null,
        obbligatorio,
        tipiFornitore: elenco(tipi),
        fonte,
      },
      { onSuccess: onFatto },
    );
  }

  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-3">
      <Campo
        etichetta={t('nome')}
        value={nome}
        maxLength={200}
        errori={tentato && !nome.trim() ? [t('obbligatoria')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('descrizione')}
        value={descrizione}
        maxLength={2000}
        onChange={(e) => {
          setDescrizione(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idTipo} className="font-medium">
          {t('tipoRisposta')}
        </label>
        <select
          id={idTipo}
          className={classeCampo}
          value={tipo}
          onChange={(e) => {
            const v = TIPI_RISPOSTA_CRITERIO.find((x) => x === e.target.value);
            if (v) setTipo(v);
          }}
        >
          {TIPI_RISPOSTA_CRITERIO.map((x) => (
            <option key={x} value={x}>
              {t(`tipiRisposta.${x}`)}
            </option>
          ))}
        </select>
      </div>
      {tipo === 'punteggio' ? (
        <Campo
          etichetta={t('punteggioMax')}
          type="number"
          inputMode="numeric"
          min={1}
          max={100}
          value={max}
          errori={tentato && !maxValido ? [t('obbligatoria')] : undefined}
          onChange={(e) => {
            setMax(e.target.value);
          }}
        />
      ) : null}
      {tipo === 'documento' ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={idCategoria} className="font-medium">
            {t('categoriaDocumento')}
          </label>
          <select
            id={idCategoria}
            className={classeCampo}
            value={categoria}
            onChange={(e) => {
              setCategoria(e.target.value);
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
          {tentato && !categoriaValida ? (
            <p className="text-sm text-tono-critico">{t('obbligatoria')}</p>
          ) : null}
        </div>
      ) : null}
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={obbligatorio}
          onChange={(e) => {
            setObbligatorio(e.target.checked);
          }}
        />
        <span>{t('obbligatorio')}</span>
      </label>
      <Campo
        etichetta={t('perTipi')}
        aiuto={t('aiutoTipi')}
        value={tipi}
        onChange={(e) => {
          setTipi(e.target.value);
        }}
      />
      <Campo
        etichetta={t('fonte')}
        value={fonte}
        maxLength={500}
        onChange={(e) => {
          setFonte(e.target.value);
        }}
      />
      {salvaCriterio.error ? <AvvisoErrore errore={salvaCriterio.error} /> : null}
      <InviaModulo
        inCorso={salvaCriterio.isPending}
        testo={t('salvaCriterio')}
        testoInCorso={t('salvaCriterio')}
      />
    </form>
  );
}

function RigaCriterio({
  tenantId,
  c,
  scrive,
}: {
  tenantId: string;
  c: CriterioQualifica;
  scrive: boolean;
}) {
  const { t } = useTranslation('qualificaFornitori');
  const { salvaCriterio } = useQualificaFornitori(tenantId);
  const [aperto, setAperto] = useState(false);
  return (
    <li className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{c.nome}</span>
        <Badge tono={c.attivo ? 'successo' : 'neutro'}>
          {c.attivo ? t('attivo') : t('disattivato')}
        </Badge>
        {c.esempio ? <Badge tono="info">{t('esempio')}</Badge> : null}
        {c.obbligatorio ? <Badge tono="attenzione">{t('obbligatorioBreve')}</Badge> : null}
      </div>
      <span className="text-sm text-neutro-600">
        {c.tipoRisposta === 'punteggio' && c.punteggioMax
          ? t('scalaBreve', { max: c.punteggioMax })
          : c.tipoRisposta === 'documento' && c.categoriaDocumento
            ? `${t('tipiRisposta.documento')}: ${c.categoriaDocumento.nome}`
            : t(`tipiRisposta.${c.tipoRisposta}`)}
        {c.tipiFornitore.length > 0 ? ` · ${c.tipiFornitore.join(', ')}` : ''}
      </span>
      {c.descrizione ? <span className="text-sm">{c.descrizione}</span> : null}
      {c.fonte ? <span className="text-xs text-neutro-600">{c.fonte}</span> : null}
      {scrive ? (
        aperto ? (
          <>
            <ModuloCriterio
              tenantId={tenantId}
              iniziale={c}
              onFatto={() => {
                setAperto(false);
              }}
            />
            <Pulsante
              variante="fantasma"
              className="self-start"
              onClick={() => {
                setAperto(false);
              }}
            >
              {t('annulla')}
            </Pulsante>
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Pulsante
              variante="secondario"
              disabled={salvaCriterio.isPending}
              onClick={() => {
                salvaCriterio.mutate({ id: c.id, attivo: !c.attivo });
              }}
            >
              {c.attivo
                ? t('disattiva_criterio', { nome: c.nome })
                : t('attiva_criterio', { nome: c.nome })}
            </Pulsante>
            <Pulsante
              variante="fantasma"
              onClick={() => {
                setAperto(true);
              }}
            >
              {t('modificaCriterio', { nome: c.nome })}
            </Pulsante>
          </div>
        )
      ) : null}
      {salvaCriterio.error ? <AvvisoErrore errore={salvaCriterio.error} /> : null}
    </li>
  );
}

/** F-232: impostazioni della qualifica fornitori e catalogo dei criteri dell'azienda. */
export function PaginaQualificaFornitori() {
  const { t } = useTranslation('qualificaFornitori');
  const { tenantId } = rotta.useParams();
  const impostazioni = useQuery(queryImpostazioniQualifica(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const { esempio } = useQualificaFornitori(tenantId);
  const livello = contesto.data?.permessi.anagrafica.livello;
  const scrive = livello === 'scrittura' || livello === 'gestione';
  const [nuovo, setNuovo] = useState(false);
  const dati = impostazioni.data;

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('titoloImpostazioni')}
        sottotitolo={t('spiegazione')}
        indietro={
          <Link
            to="/t/$tenantId/impostazioni/fornitori"
            params={{ tenantId }}
            aria-label={t('tornaFornitori')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      <Avviso tono="info">
        <p>{t('legge')}</p>
      </Avviso>
      {impostazioni.error ? <AvvisoErrore errore={impostazioni.error} /> : null}
      {dati ? (
        <>
          <Scheda>
            <h2 className="text-titolo-sezione">{t('configurazione')}</h2>
            <ModuloConfigurazione
              key={JSON.stringify(dati.configurazione)}
              tenantId={tenantId}
              iniziale={dati.configurazione}
              scrive={scrive}
            />
          </Scheda>
          <section className="flex flex-col gap-3" aria-label={t('criteri')}>
            <h2 className="text-titolo-sezione">{t('criteri')}</h2>
            <p className="text-sm text-neutro-600">{t('notaEsempio')}</p>
            {scrive ? (
              <div className="flex flex-wrap gap-2">
                <Pulsante
                  onClick={() => {
                    setNuovo(true);
                  }}
                >
                  {t('nuovoCriterio')}
                </Pulsante>
                <Pulsante
                  variante="secondario"
                  disabled={esempio.isPending}
                  onClick={() => {
                    esempio.mutate();
                  }}
                >
                  {t('caricaEsempio')}
                </Pulsante>
              </div>
            ) : null}
            {esempio.data ? (
              <p role="status" className="text-sm">
                {t('esempioCaricato', { count: esempio.data.creati })}
              </p>
            ) : null}
            {esempio.error ? <AvvisoErrore errore={esempio.error} /> : null}
            {nuovo ? (
              <Scheda>
                <h3 className="font-semibold">{t('nuovoCriterio')}</h3>
                <ModuloCriterio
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
              </Scheda>
            ) : null}
            {dati.criteri.length === 0 ? (
              <p className="text-neutro-600">{t('nessunCriterio')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {dati.criteri.map((c) => (
                  <RigaCriterio key={c.id} tenantId={tenantId} c={c} scrive={scrive} />
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </ContenitorePagina>
  );
}
