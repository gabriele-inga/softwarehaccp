import type { SchedaAttrezzatura } from '@haccp/shared';
import {
  Badge,
  classiControllo,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ListChecks, Pencil, Plus, QrCode } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  querySchedaAttrezzatura,
  urlEtichettaAttrezzatura,
  useCollegaPunto,
  useModificaAttrezzatura,
} from '../../api/attrezzature.js';
import { BASE_API } from '../../api/client.js';
import { queryContesto, queryLocali, queryPunti } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { Campo } from '../../componenti/Campo.js';
import {
  AttesaDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
  VuotoDettaglio,
} from '../../componenti/dettaglio/Dettaglio.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { CellaVuota } from '../../componenti/elenco/TabellaElenco.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { StrumentiAttrezzatura } from '../strumenti/StrumentiAttrezzatura.js';
import {
  NuovoInterventoManutenzione,
  NuovoPianoManutenzione,
  PianiManutenzione,
  StoricoInterventi,
} from './Manutenzioni.js';

const rotta = getRouteApi('/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId');
const classeCampo = classiControllo();

/** Dati dell'attrezzatura, nel pannello laterale (F-270). */
function ModificaDati({
  tenantId,
  scheda,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  scheda: SchedaAttrezzatura;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('attrezzature');
  const idLocale = useId();
  const locali = useQuery(queryLocali(tenantId, scheda.sedeId));
  const modifica = useModificaAttrezzatura(tenantId, scheda.sedeId, scheda.id);
  const [nome, setNome] = useState(scheda.nome);
  const [tipo, setTipo] = useState(scheda.tipo ?? '');
  const [marcaModello, setMarcaModello] = useState(scheda.marcaModello ?? '');
  const [matricola, setMatricola] = useState(scheda.matricola ?? '');
  const [localeId, setLocaleId] = useState(scheda.localeId ?? '');

  function invia() {
    if (!nome.trim()) return;
    modifica.mutate(
      { nome: nome.trim(), tipo, marcaModello, matricola, localeId: localeId || null },
      { onSuccess: onSalvato },
    );
  }
  return (
    <PannelloModulo
      titolo={t('modificaDati')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={modifica.isPending}
      avviso={modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
    >
      <Campo
        etichetta={t('nome')}
        value={nome}
        maxLength={120}
        errori={nome.trim() ? undefined : [t('obbligatorio')]}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('tipo')}
        value={tipo}
        maxLength={80}
        onChange={(e) => {
          setTipo(e.target.value);
        }}
      />
      <Campo
        etichetta={t('marcaModello')}
        value={marcaModello}
        maxLength={120}
        onChange={(e) => {
          setMarcaModello(e.target.value);
        }}
      />
      <Campo
        etichetta={t('matricola')}
        value={matricola}
        maxLength={80}
        onChange={(e) => {
          setMatricola(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idLocale} className="font-medium md:text-sm">
          {t('locale')}
        </label>
        <select
          id={idLocale}
          className={classeCampo}
          value={localeId}
          onChange={(e) => {
            setLocaleId(e.target.value);
          }}
        >
          <option value="">{t('nessunLocale')}</option>
          {(locali.data?.locali ?? []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </div>
    </PannelloModulo>
  );
}

/** Scelta di un punto di controllo libero da collegare, nel pannello laterale (F-270). */
function CollegaPunto({
  tenantId,
  scheda,
  liberi,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  scheda: SchedaAttrezzatura;
  liberi: readonly { id: string; nome: string }[];
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('attrezzature');
  const id = useId();
  const collega = useCollegaPunto(tenantId, scheda.sedeId);
  const [puntoId, setPuntoId] = useState('');
  const [tentato, setTentato] = useState(false);
  const manca = tentato && !puntoId;
  return (
    <PannelloModulo
      titolo={t('collegaPuntoBreve')}
      descrizione={scheda.nome}
      onChiudi={onChiudi}
      onInvia={() => {
        setTentato(true);
        if (!puntoId) return;
        collega.mutate({ puntoId, attrezzaturaId: scheda.id }, { onSuccess: onSalvato });
      }}
      azione={t('collega')}
      azioneInCorso={t('salvataggio')}
      inCorso={collega.isPending}
      avviso={collega.error ? <AvvisoErrore errore={collega.error} /> : null}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="font-medium md:text-sm">
          {t('collegaPunto')}
        </label>
        <select
          id={id}
          className={classeCampo}
          value={puntoId}
          aria-invalid={manca || undefined}
          aria-describedby={manca ? `${id}-errore` : undefined}
          onChange={(e) => {
            setPuntoId(e.target.value);
          }}
        >
          <option value="">{t('scegliPunto')}</option>
          {liberi.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
        {manca ? (
          <p id={`${id}-errore`} className="text-sm font-medium text-tono-critico">
            {t('obbligatorio')}
          </p>
        ) : null}
      </div>
    </PannelloModulo>
  );
}

/** Punti di controllo misurati su questa attrezzatura. */
function PuntiCollegati({
  tenantId,
  scheda,
  gestione,
  onSalvato,
}: {
  tenantId: string;
  scheda: SchedaAttrezzatura;
  gestione: boolean;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('attrezzature');
  const punti = useQuery({ ...queryPunti(tenantId, scheda.sedeId), enabled: gestione });
  const collega = useCollegaPunto(tenantId, scheda.sedeId);
  const [apre, setApre] = useState(false);
  const liberi = (punti.data?.punti ?? []).filter((p) => !p.attrezzaturaId && p.attivo);
  return (
    <SchedaElenco
      titolo={t('punti')}
      Icona={ListChecks}
      inAttesa={false}
      errore={collega.error}
      collegamento={
        gestione && liberi.length > 0 ? (
          <Pulsante
            variante="fantasma"
            aria-label={t('collegaPuntoBreve')}
            onClick={() => {
              setApre(true);
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('collega')}
          </Pulsante>
        ) : null
      }
    >
      {scheda.punti.length === 0 ? <VuotoDettaglio>{t('nessunPunto')}</VuotoDettaglio> : null}
      <ElencoRighe className="divide-primario/10 empty:hidden">
        {scheda.punti.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2 pr-2 pl-4">
            <Link
              to="/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId"
              params={{ tenantId, sedeId: scheda.sedeId, puntoId: p.id }}
              className="min-h-tocco min-w-0 flex-1 content-center font-medium [overflow-wrap:anywhere] text-accento hover:underline md:min-h-11 md:text-sm"
            >
              {p.nome}
            </Link>
            {gestione ? (
              <Pulsante
                variante="fantasma"
                dimensione="compatto"
                className="shrink-0"
                aria-label={t('scollega', { nome: p.nome })}
                onClick={() => {
                  collega.mutate({ puntoId: p.id, attrezzaturaId: null });
                }}
              >
                {t('scollegaBreve')}
              </Pulsante>
            ) : null}
          </li>
        ))}
      </ElencoRighe>
      {apre ? (
        <CollegaPunto
          tenantId={tenantId}
          scheda={scheda}
          liberi={liberi}
          onChiudi={() => {
            setApre(false);
          }}
          onSalvato={() => {
            setApre(false);
            onSalvato();
          }}
        />
      ) : null}
    </SchedaElenco>
  );
}

type Esito = 'dati' | 'punto' | 'piano' | 'intervento';

/**
 * F-047: scheda dell'attrezzatura (aperta anche dal suo QR), con le manutenzioni (F-048). F-270:
 * a sinistra piani e storico degli interventi; a destra il riepilogo con le azioni, i punti di
 * controllo e gli strumenti collegati. I moduli si aprono nel pannello laterale.
 */
export function PaginaAttrezzatura() {
  const { t } = useTranslation(['attrezzature', 'manutenzioni']);
  const { t: tAnteprima } = useTranslation('anteprima');
  const { tenantId, sedeId, attrezzaturaId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const scheda = useQuery(querySchedaAttrezzatura(tenantId, sedeId, attrezzaturaId));
  const modifica = useModificaAttrezzatura(tenantId, sedeId, attrezzaturaId);
  const [pannello, setPannello] = useState<'dati' | 'piano' | 'intervento' | null>(null);
  const [esito, setEsito] = useState<Esito | null>(null);
  const permessi = contesto.data?.permessi;
  const gestione = permessi?.config_registri.livello === 'gestione';
  const livelloManutenzioni = permessi?.manutenzioni.livello;
  const registra = livelloManutenzioni === 'scrittura' || livelloManutenzioni === 'gestione';
  const a = scheda.data;

  const apri = (quale: 'dati' | 'piano' | 'intervento') => () => {
    setEsito(null);
    setPannello(quale);
  };
  const chiudi = () => {
    setPannello(null);
  };
  const salvato = (quale: Esito) => () => {
    setPannello(null);
    setEsito(quale);
  };

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={a?.nome ?? '…'}
        sottotitolo={a?.tipo ?? undefined}
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={
              <Link to="/t/$tenantId/impostazioni/attrezzature" params={{ tenantId }} />
            }
          />
        }
        azioni={
          a && registra ? (
            <Pulsante onClick={apri('intervento')}>
              <Plus aria-hidden="true" className="size-4" />
              {t('manutenzioni:nuovoIntervento')}
            </Pulsante>
          ) : null
        }
      />
      {esito ? <AvvisoOk>{t(`fatto.${esito}`)}</AvvisoOk> : null}
      {scheda.error ? <AvvisoErrore errore={scheda.error} /> : null}
      {scheda.isPending ? <AttesaDettaglio /> : null}
      {a ? (
        <DueColonne
          lato={
            <>
              <Riepilogo
                stato={
                  a.attiva ? (
                    <Badge tono="successo">{t('attiva')}</Badge>
                  ) : (
                    <Badge>{t('disattivata')}</Badge>
                  )
                }
                azioni={
                  <>
                    {gestione ? (
                      <Pulsante variante="secondario" className="w-full" onClick={apri('dati')}>
                        <Pencil aria-hidden="true" className="size-4" />
                        {t('modificaDati')}
                      </Pulsante>
                    ) : null}
                    <Pulsante asChild variante="secondario" className="w-full">
                      <ApriFile
                        sorgente={sorgenteUrl(
                          tAnteprima('nomi.etichettaAttrezzatura'),
                          `${BASE_API}${urlEtichettaAttrezzatura(tenantId, sedeId, a.id)}`,
                        )}
                      >
                        <QrCode aria-hidden="true" className="size-4" />
                        {t('etichetta')}
                      </ApriFile>
                    </Pulsante>
                    {gestione ? (
                      <Pulsante
                        variante="fantasma"
                        className="w-full"
                        disabled={modifica.isPending}
                        onClick={() => {
                          modifica.mutate({ attiva: !a.attiva });
                        }}
                      >
                        {a.attiva ? t('disattiva') : t('riattiva')}
                      </Pulsante>
                    ) : null}
                    {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
                  </>
                }
              >
                <Dato etichetta={t('colonne.tipo')}>{a.tipo ?? <CellaVuota />}</Dato>
                <Dato etichetta={t('matricola')}>{a.matricola ?? <CellaVuota />}</Dato>
                <Dato etichetta={t('marcaModello')} largo>
                  {a.marcaModello ?? <CellaVuota />}
                </Dato>
              </Riepilogo>
              <PuntiCollegati
                tenantId={tenantId}
                scheda={a}
                gestione={gestione}
                onSalvato={salvato('punto')}
              />
              <StrumentiAttrezzatura tenantId={tenantId} sedeId={sedeId} attrezzaturaId={a.id} />
            </>
          }
        >
          <PianiManutenzione
            tenantId={tenantId}
            scheda={a}
            gestione={gestione || livelloManutenzioni === 'gestione'}
            onNuovo={apri('piano')}
          />
          <StoricoInterventi tenantId={tenantId} scheda={a} />
        </DueColonne>
      ) : null}
      {a && pannello === 'dati' ? (
        <ModificaDati
          tenantId={tenantId}
          scheda={a}
          onChiudi={chiudi}
          onSalvato={salvato('dati')}
        />
      ) : null}
      {a && pannello === 'piano' ? (
        <NuovoPianoManutenzione
          tenantId={tenantId}
          scheda={a}
          onChiudi={chiudi}
          onSalvato={salvato('piano')}
        />
      ) : null}
      {a && pannello === 'intervento' ? (
        <NuovoInterventoManutenzione
          tenantId={tenantId}
          scheda={a}
          puoAprireNc={['scrittura', 'gestione'].includes(permessi?.nc.livello ?? '')}
          onChiudi={chiudi}
          onSalvato={salvato('intervento')}
        />
      ) : null}
    </ContenitorePagina>
  );
}
