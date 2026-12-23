import {
  ESEMPI_REGIONALI,
  TIPI_ADEMPIMENTO_REGIONALE,
  type CodiceRegione,
  type TipoAdempimentoRegionale,
} from '@haccp/shared';
import {
  AreaTesto,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { CircleCheck, CircleOff, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProfiloRegionale, useRegionale } from '../../api/regionale.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { PulsanteAzione } from '../../componenti/elenco/azioni.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { BarraStrumenti, FiltroCasella } from '../../componenti/elenco/BarraStrumenti.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { AttesaElenco, ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { CampoAllegato } from '../compila/CampoAllegato.js';
import { nomeRegione, SceltaRegione, VoceAdempimento } from './comune.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/regione');

/**
 * F-230: Regione dell'azienda e requisiti formativi o adempimenti regionali. Nessun contenuto
 * precaricato: gli esempi della ricerca si aggiungono a mano, dopo averli verificati. F-270:
 * requisiti in elenco, Regione ed esempi accanto, «Nuovo requisito» nel pannello.
 */
export function PaginaRegionale() {
  const { t } = useTranslation('regionale');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const gestisce = contesto.data?.permessi.config_registri.livello === 'gestione';
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { casella: tutti } = filtri;
  const [nuovo, setNuovo] = useState(false);
  const [salvato, setSalvato] = useState(false);
  const profilo = useQuery(queryProfiloRegionale(tenantId, tutti));
  const { modifica } = useRegionale(tenantId);
  const p = profilo.data;
  const aiuto = (
    <Aiuto argomento={t('titolo')}>
      <p>{t('spiegazione')}</p>
    </Aiuto>
  );
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={p ? (nomeRegione(p.regione) ?? t('nessunaRegione')) : undefined}
        azioni={
          gestisce ? (
            <Pulsante
              onClick={() => {
                setSalvato(false);
                setNuovo(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovo')}
            </Pulsante>
          ) : (
            <AzioniPagina aiuto={aiuto} />
          )
        }
      />
      {gestisce ? (
        <BarraStrumenti
          filtri={
            <FiltroCasella
              etichetta={t('mostraDisattivati')}
              attivo={tutti}
              onCambia={(casella) => {
                filtri.cambia({ casella });
              }}
            />
          }
          filtriAttivi={tutti ? 1 : 0}
          aiuto={aiuto}
        />
      ) : null}
      {salvato ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      {profilo.error ? <AvvisoErrore errore={profilo.error} /> : null}
      {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
      <div
        className={
          gestisce
            ? 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_26rem]'
            : 'flex flex-col gap-4'
        }
      >
        <div className="flex min-w-0 flex-col gap-4">
          {profilo.isPending ? <AttesaElenco /> : null}
          {p?.adempimenti.length === 0 ? (
            <ElencoVuoto titolo={t('nessunRequisito')} testo={t('vuoto')} />
          ) : null}
          {p && p.adempimenti.length > 0 ? (
            <Scheda spaziatura="nessuno">
              <ul className="flex flex-col divide-y divide-primario/10">
                {p.adempimenti.map((a) => (
                  <li key={a.id} className="flex items-start gap-2 py-3 pr-2 pl-4">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <VoceAdempimento tenantId={tenantId} a={a} />
                      {a.attivo ? null : (
                        <span className="text-sm font-medium">{t('disattivato')}</span>
                      )}
                    </div>
                    {gestisce ? (
                      <PulsanteAzione
                        azione={{
                          id: 'attivo',
                          Icona: a.attivo ? CircleOff : CircleCheck,
                          etichetta: t(a.attivo ? 'disattiva' : 'riattiva'),
                          nome: t(a.attivo ? 'disattivaDi' : 'riattivaDi', { titolo: a.titolo }),
                          disattivata: modifica.isPending,
                          onScegli: () => {
                            modifica.mutate({ id: a.id, attivo: !a.attivo });
                          },
                        }}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            </Scheda>
          ) : null}
        </div>
        {p && gestisce ? (
          <div className="flex min-w-0 flex-col gap-4">
            <Scheda>
              <SceltaRegione key={p.regione} tenantId={tenantId} attuale={p.regione} />
            </Scheda>
            {p.regione ? (
              <Esempi
                tenantId={tenantId}
                regione={p.regione}
                presenti={p.adempimenti.map((a) => a.titolo)}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {nuovo ? (
        <NuovoAdempimento
          tenantId={tenantId}
          onChiudi={() => {
            setNuovo(false);
          }}
          onSalvato={() => {
            setNuovo(false);
            setSalvato(true);
          }}
        />
      ) : null}
    </ContenitorePagina>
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
    <Scheda role="region" aria-labelledby="esempi-regionali">
      <h2 id="esempi-regionali" className="text-titolo-sezione">
        {t('esempi', { regione: nomeRegione(regione) })}
      </h2>
      <p className="text-sm text-neutro-600">
        {esempi.length > 0 ? t('esempiSpiegazione') : t('nessunEsempio')}
      </p>
      <ul className="-mx-4 flex flex-col divide-y divide-primario/10 empty:hidden">
        {esempi.map((e) => (
          <li key={e.titolo} className="flex flex-col gap-1 px-4 py-3">
            <span className="font-medium">
              {e.titolo}
              <span className="text-sm font-normal text-neutro-600"> · {t(`tipi.${e.tipo}`)}</span>
            </span>
            <p className="text-sm">{e.descrizione}</p>
            <span className="text-sm text-neutro-600">{t('fonteDi', { fonte: e.fonte })}</span>
            <a
              href={e.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-tocco items-center self-start font-medium text-accento underline md:min-h-8"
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
    </Scheda>
  );
}

function NuovoAdempimento({
  tenantId,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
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
  const numeri = useNumeri();
  const preavvisoLetto = numeri.leggi(preavviso, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 365,
  });
  const [tentato, setTentato] = useState(false);
  const valido = titolo.trim() !== '' && !preavvisoLetto.errore;

  function invia() {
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
        preavvisoGiorni: preavvisoLetto.valore,
      },
      { onSuccess: onSalvato },
    );
  }
  return (
    <PannelloModulo
      titolo={t('nuovo')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('aggiungi')}
      azioneInCorso={t('salvataggio')}
      inCorso={crea.isPending}
      avviso={crea.error ? <AvvisoErrore errore={crea.error} /> : null}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-tipo`} className="font-medium md:text-sm">
          {t('tipo')}
        </label>
        <Selezione
          id={`${id}-tipo`}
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
        </Selezione>
      </div>
      <Campo
        etichetta={t('titoloCampo')}
        value={titolo}
        onChange={(e) => {
          setTitolo(e.target.value);
        }}
        errori={tentato && !valido ? [t('incompleto')] : undefined}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-descrizione`} className="font-medium md:text-sm">
          {t('descrizione')}
        </label>
        <AreaTesto
          id={`${id}-descrizione`}
          rows={4}
          value={descrizione}
          onChange={(e) => {
            setDescrizione(e.target.value);
          }}
        />
      </div>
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
        errori={preavvisoLetto.errore ? [preavvisoLetto.errore] : undefined}
        onChange={(e) => {
          setPreavviso(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}
