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
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { CircleCheck, CircleOff, ClipboardList, Pencil, Plus } from 'lucide-react';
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
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { ElencoVuoto, TabellaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/qualifica-fornitori');
const classeCampo = classiControllo();
const elenco = (v: string) =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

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

  const numeri = useNumeri();
  const sogliaLetto = numeri.leggi(soglia, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 1000,
  });
  const ogniLetto = numeri.leggi(ogni, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 366,
  });
  const preavvisoLetto = numeri.leggi(preavviso, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 365,
  });
  const numeriValidi = !sogliaLetto.errore && !ogniLetto.errore && !preavvisoLetto.errore;

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!numeriValidi) return;
    const n = ogniLetto.valore;
    configura.mutate({
      attiva,
      tipiFornitore: elenco(tipi),
      conRiserva,
      azioneRicevimento: azione,
      sogliaNcRiesame: sogliaLetto.valore,
      rivalutazioneIntervallo: n ? { ogni: n, unita } : null,
      preavvisoRivalutazioneGiorni: preavvisoLetto.valore,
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
          <label htmlFor={idAzione} className="font-medium md:text-sm">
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
          errori={sogliaLetto.errore ? [sogliaLetto.errore] : undefined}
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
            errori={ogniLetto.errore ? [ogniLetto.errore] : undefined}
            onChange={(e) => {
              setOgni(e.target.value);
            }}
          />
          <div className="flex flex-col gap-1">
            <label htmlFor={idUnita} className="font-medium md:text-sm">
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
          errori={preavvisoLetto.errore ? [preavvisoLetto.errore] : undefined}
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
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  iniziale?: CriterioQualifica | undefined;
  onChiudi: () => void;
  onSalvato: (nome: string) => void;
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
  const maxLetto = useNumeri().leggi(max, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 100,
  });
  const maxValido = tipo !== 'punteggio' || (!maxLetto.errore && maxLetto.valore !== null);
  const categoriaValida = tipo !== 'documento' || categoria !== '';

  function invia() {
    setTentato(true);
    if (!nome.trim() || !maxValido || !categoriaValida) return;
    salvaCriterio.mutate(
      {
        ...(iniziale ? { id: iniziale.id } : {}),
        nome: nome.trim(),
        descrizione,
        tipoRisposta: tipo,
        punteggioMax: tipo === 'punteggio' ? maxLetto.valore : null,
        categoriaDocumentoId: tipo === 'documento' ? categoria : null,
        obbligatorio,
        tipiFornitore: elenco(tipi),
        fonte,
      },
      {
        onSuccess: () => {
          onSalvato(nome.trim());
        },
      },
    );
  }

  return (
    <PannelloModulo
      titolo={iniziale ? t('modificaCriterio', { nome: iniziale.nome }) : t('nuovoCriterio')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salvaCriterio')}
      azioneInCorso={t('salvaCriterio')}
      inCorso={salvaCriterio.isPending}
      avviso={salvaCriterio.error ? <AvvisoErrore errore={salvaCriterio.error} /> : null}
    >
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
        <label htmlFor={idTipo} className="font-medium md:text-sm">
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
          errori={
            maxLetto.errore
              ? [maxLetto.errore]
              : tentato && !maxValido
                ? [t('obbligatoria')]
                : undefined
          }
          onChange={(e) => {
            setMax(e.target.value);
          }}
        />
      ) : null}
      {tipo === 'documento' ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={idCategoria} className="font-medium md:text-sm">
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
    </PannelloModulo>
  );
}

/**
 * F-232: impostazioni della qualifica fornitori e catalogo dei criteri dell'azienda. F-270: criteri
 * in elenco con il modulo nel pannello, impostazioni accanto, modello di esempio nella barra.
 */
export function PaginaQualificaFornitori() {
  const { t } = useTranslation('qualificaFornitori');
  const { tenantId } = rotta.useParams();
  const impostazioni = useQuery(queryImpostazioniQualifica(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const { esempio, salvaCriterio } = useQualificaFornitori(tenantId);
  const livello = contesto.data?.permessi.anagrafica.livello;
  const scrive = livello === 'scrittura' || livello === 'gestione';
  const [aperto, setAperto] = useState<CriterioQualifica | 'nuovo' | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  const dati = impostazioni.data;
  const apri = (c: CriterioQualifica | 'nuovo') => {
    setEsito(null);
    setAperto(c);
  };
  const risposta = (c: CriterioQualifica) =>
    [
      c.tipoRisposta === 'punteggio' && c.punteggioMax
        ? t('scalaBreve', { max: c.punteggioMax })
        : c.tipoRisposta === 'documento' && c.categoriaDocumento
          ? `${t('tipiRisposta.documento')}: ${c.categoriaDocumento.nome}`
          : t(`tipiRisposta.${c.tipoRisposta}`),
      c.tipiFornitore.join(', '),
    ].filter(Boolean);
  const etichette = (c: CriterioQualifica) => (
    <span className="flex flex-wrap items-center gap-1">
      <Badge tono={c.attivo ? 'successo' : 'neutro'}>
        {c.attivo ? t('attivo') : t('disattivato')}
      </Badge>
      {c.esempio ? <Badge tono="info">{t('esempio')}</Badge> : null}
      {c.obbligatorio ? <Badge tono="attenzione">{t('obbligatorioBreve')}</Badge> : null}
    </span>
  );

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titoloImpostazioni')}
        indietro={
          <Indietro
            nome={t('tornaFornitori')}
            collegamento={<Link to="/t/$tenantId/impostazioni/fornitori" params={{ tenantId }} />}
          />
        }
        azioni={
          dati && scrive ? (
            <Pulsante
              onClick={() => {
                apri('nuovo');
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovoCriterio')}
            </Pulsante>
          ) : null
        }
      />
      <Avviso tono="info">
        <p>{t('legge')}</p>
      </Avviso>
      {impostazioni.error ? <AvvisoErrore errore={impostazioni.error} /> : null}
      {dati ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_24rem]">
          <section className="flex min-w-0 flex-col gap-4" aria-label={t('criteri')}>
            <BarraStrumenti
              inizio={<h2 className="pl-3 text-titolo-scheda md:pl-2">{t('criteri')}</h2>}
              azioni={
                scrive
                  ? [
                      [
                        {
                          id: 'esempio',
                          Icona: ClipboardList,
                          etichetta: t('caricaEsempio'),
                          spiegazione: t('spiegazioneEsempio'),
                          disattivata: esempio.isPending,
                          onScegli: () => {
                            setEsito(null);
                            esempio.mutate();
                          },
                        },
                      ],
                    ]
                  : []
              }
              aiuto={
                <Aiuto argomento={t('criteri')}>
                  <p>{t('spiegazione')}</p>
                  <p>{t('notaEsempio')}</p>
                </Aiuto>
              }
            />
            {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
            {esempio.data && !esito ? (
              <AvvisoOk>{t('esempioCaricato', { count: esempio.data.creati })}</AvvisoOk>
            ) : null}
            {esempio.error ? <AvvisoErrore errore={esempio.error} /> : null}
            {salvaCriterio.error ? <AvvisoErrore errore={salvaCriterio.error} /> : null}
            {dati.criteri.length === 0 ? (
              <ElencoVuoto titolo={t('nessunCriterio')} testo={t('notaEsempio')} />
            ) : (
              <TabellaElenco
                etichetta={t('criteri')}
                voci={dati.criteri}
                chiave={(c) => c.id}
                colonne={[
                  {
                    id: 'nome',
                    titolo: t('colonne.criterio'),
                    cella: (c) => (
                      <CellaNome
                        nome={c.nome}
                        sotto={[c.descrizione, c.fonte].filter(Boolean).join(' · ')}
                      />
                    ),
                  },
                  {
                    id: 'risposta',
                    titolo: t('colonne.risposta'),
                    className: 'w-36',
                    cella: (c) => risposta(c).join(' · '),
                  },
                  {
                    id: 'stato',
                    titolo: t('colonne.stato'),
                    className: 'w-36',
                    cella: etichette,
                  },
                ]}
                riga={(c) => (
                  <ContenutoRiga nome={c.nome} stato={etichette(c)} dati={risposta(c)}>
                    {c.descrizione ? <span className="text-sm">{c.descrizione}</span> : null}
                    {c.fonte ? <span className="text-xs text-neutro-600">{c.fonte}</span> : null}
                  </ContenutoRiga>
                )}
                apribile={() => scrive}
                apri={(c, proprieta) => (
                  <button
                    type="button"
                    aria-label={t('modificaCriterio', { nome: c.nome })}
                    onClick={() => {
                      apri(c);
                    }}
                    {...proprieta}
                  />
                )}
                onApri={apri}
                azioni={
                  scrive
                    ? (c, forma) => (
                        <AzioniRiga
                          nome={c.nome}
                          principali={[
                            ...(forma === 'tabella'
                              ? [
                                  {
                                    id: 'modifica',
                                    Icona: Pencil,
                                    etichetta: t('modificaBreve'),
                                    nome: t('modificaCriterio', { nome: c.nome }),
                                    onScegli: () => {
                                      apri(c);
                                    },
                                  },
                                ]
                              : []),
                            {
                              id: 'attivo',
                              Icona: c.attivo ? CircleOff : CircleCheck,
                              etichetta: c.attivo ? t('disattivaBreve') : t('attivaBreve'),
                              nome: t(c.attivo ? 'disattiva_criterio' : 'attiva_criterio', {
                                nome: c.nome,
                              }),
                              disattivata: salvaCriterio.isPending,
                              onScegli: () => {
                                salvaCriterio.mutate({ id: c.id, attivo: !c.attivo });
                              },
                            },
                          ]}
                        />
                      )
                    : undefined
                }
              />
            )}
          </section>
          <Scheda role="region" aria-label={t('configurazione')}>
            <IntestazioneScheda titolo={t('configurazione')} />
            <ModuloConfigurazione
              key={JSON.stringify(dati.configurazione)}
              tenantId={tenantId}
              iniziale={dati.configurazione}
              scrive={scrive}
            />
          </Scheda>
        </div>
      ) : null}
      {aperto ? (
        <ModuloCriterio
          tenantId={tenantId}
          iniziale={aperto === 'nuovo' ? undefined : aperto}
          onChiudi={() => {
            setAperto(null);
          }}
          onSalvato={(nome) => {
            setAperto(null);
            setEsito(t('criterioSalvato', { nome }));
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
