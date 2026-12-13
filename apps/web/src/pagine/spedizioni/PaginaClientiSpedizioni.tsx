import type { ClienteSpedizioni, DatiClienteSpedizioni } from '@haccp/shared';
import {
  Badge,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import {
  queryClientiSpedizioni,
  urlCsvClientiSpedizioni,
  useClientiSpedizioni,
} from '../../api/spedizioni.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/spedizioni/clienti');

const CAMPI = [
  'ragioneSociale',
  'partitaIva',
  'indirizzo',
  'cap',
  'citta',
  'provincia',
  'nazione',
  'email',
  'telefono',
  'referente',
  'note',
] as const;
type Campi = Record<(typeof CAMPI)[number], string>;
const vuoto = (): Campi => Object.fromEntries(CAMPI.map((c) => [c, ''])) as unknown as Campi;
const daCliente = (c: ClienteSpedizioni): Campi =>
  Object.fromEntries(CAMPI.map((k) => [k, c[k] ?? ''])) as unknown as Campi;

function ModuloCliente({
  tenantId,
  cliente,
  onFine,
}: {
  tenantId: string;
  cliente?: ClienteSpedizioni;
  onFine?: () => void;
}) {
  const { t } = useTranslation('clientiSpedizioni');
  const { crea, modifica } = useClientiSpedizioni(tenantId);
  const [v, setV] = useState<Campi>(() => (cliente ? daCliente(cliente) : vuoto()));
  const mutazione = cliente ? modifica : crea;
  const idTitolo = cliente ? `titolo-cliente-${cliente.id}` : 'titolo-nuovo-cliente';

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!v.ragioneSociale.trim()) return;
    const dati: DatiClienteSpedizioni = v;
    if (cliente)
      modifica.mutate(
        { id: cliente.id, ...dati },
        {
          onSuccess: () => {
            onFine?.();
          },
        },
      );
    else
      crea.mutate(dati, {
        onSuccess: () => {
          setV(vuoto());
        },
      });
  }
  const campo = (k: (typeof CAMPI)[number], extra: Record<string, string> = {}) => (
    <Campo
      etichetta={t(k)}
      value={v[k]}
      onChange={(e) => {
        setV((x) => ({ ...x, [k]: e.target.value }));
      }}
      {...extra}
    />
  );
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-3" aria-labelledby={idTitolo}>
      <h2 id={idTitolo} className={cliente ? 'font-medium' : 'text-titolo-sezione'}>
        {cliente ? `${t('modifica')}: ${cliente.ragioneSociale}` : t('nuovo')}
      </h2>
      {!cliente && crea.isSuccess ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      {campo('ragioneSociale', { required: 'required' })}
      {campo('partitaIva')}
      {campo('indirizzo')}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {campo('cap', { inputMode: 'numeric' })}
        {campo('citta')}
        {campo('provincia')}
        {campo('nazione')}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {campo('email', { type: 'email', inputMode: 'email' })}
        {campo('telefono', { type: 'tel', inputMode: 'tel' })}
      </div>
      {campo('referente')}
      {campo('note')}
      {mutazione.error ? <AvvisoErrore errore={mutazione.error} /> : null}
      <div className="flex flex-wrap gap-2">
        <InviaModulo
          inCorso={mutazione.isPending}
          testo={t('salva')}
          testoInCorso={t('salvataggio')}
        />
        {cliente ? (
          <Pulsante type="button" variante="fantasma" onClick={onFine}>
            {t('annulla')}
          </Pulsante>
        ) : null}
      </div>
    </form>
  );
}

function RigaCliente({
  tenantId,
  cliente,
  scrive,
}: {
  tenantId: string;
  cliente: ClienteSpedizioni;
  scrive: boolean;
}) {
  const { t } = useTranslation('clientiSpedizioni');
  const { modifica } = useClientiSpedizioni(tenantId);
  const [inModifica, setInModifica] = useState(false);
  const c = cliente;
  const luogo = [c.indirizzo, [c.cap, c.citta].filter(Boolean).join(' '), c.provincia, c.nazione]
    .filter(Boolean)
    .join(', ');
  const contatti = [c.referente, c.email, c.telefono].filter(Boolean).join(' · ');
  if (inModifica)
    return (
      <li className="px-4 py-3">
        <ModuloCliente
          tenantId={tenantId}
          cliente={c}
          onFine={() => {
            setInModifica(false);
          }}
        />
      </li>
    );
  return (
    <li className="flex flex-col gap-1 px-4 py-3" data-testid="cliente-spedizioni">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{c.ragioneSociale}</span>
        {c.attivo ? null : <Badge tono="neutro">{t('disattivato')}</Badge>}
      </div>
      {luogo ? <span className="text-sm text-neutro-600">{luogo}</span> : null}
      {contatti ? <span className="text-sm text-neutro-600">{contatti}</span> : null}
      {c.partitaIva ? <span className="text-sm text-neutro-600">{c.partitaIva}</span> : null}
      <span className="text-sm">{t('spedizioni', { count: c.spedizioni })}</span>
      {scrive ? (
        <div className="flex flex-wrap gap-2">
          <Pulsante
            type="button"
            variante="secondario"
            onClick={() => {
              setInModifica(true);
            }}
          >
            {t('modifica')}
          </Pulsante>
          <Pulsante
            type="button"
            variante="fantasma"
            disabled={modifica.isPending}
            onClick={() => {
              modifica.mutate({ id: c.id, attivo: !c.attivo });
            }}
          >
            {c.attivo ? t('disattiva') : t('riattiva')}
          </Pulsante>
        </div>
      ) : null}
      {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
    </li>
  );
}

/** F-205: clienti delle spedizioni (anagrafica aziendale, contatti per i richiami). */
export function PaginaClientiSpedizioni() {
  const { t } = useTranslation('clientiSpedizioni');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const [cerca, setCerca] = useState('');
  const [tutti, setTutti] = useState(false);
  const elenco = useQuery(
    queryClientiSpedizioni(tenantId, { cerca: cerca.trim() || undefined, tutti }),
  );
  const livello = contesto.data?.permessi.anagrafica.livello ?? 'nessuno';
  const scrive = livello === 'scrittura' || livello === 'gestione';
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} />
      <p>{t('spiegazione')}</p>
      <Link
        to="/t/$tenantId/spedizioni"
        params={{ tenantId }}
        className="flex min-h-tocco items-center self-start font-medium text-accento underline"
      >
        {t('vaiSpedizioni')}
      </Link>
      {scrive ? (
        <Scheda>
          <ModuloCliente tenantId={tenantId} />
        </Scheda>
      ) : null}
      <Scheda spaziatura="nessuno" className="overflow-hidden">
        <div className="flex flex-col gap-3 p-4">
          <IntestazioneScheda titolo={t('titolo')} />
          <Campo
            etichetta={t('cerca')}
            type="search"
            value={cerca}
            onChange={(e) => {
              setCerca(e.target.value);
            }}
          />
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
          {livello !== 'nessuno' ? (
            <ApriFile
              sorgente={sorgenteUrl(t('nomeCsv'), urlCsvClientiSpedizioni(tenantId))}
              className="flex min-h-tocco items-center self-start font-medium text-accento underline"
            >
              {t('scaricaCsv')}
            </ApriFile>
          ) : null}
        </div>
        {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
        {elenco.data?.clienti.length === 0 ? (
          <p className="px-4 pb-4 text-neutro-600">
            {cerca.trim() ? t('nessunoFiltro') : t('nessuno')}
          </p>
        ) : null}
        <ElencoRighe>
          {elenco.data?.clienti.map((c) => (
            <RigaCliente key={c.id} tenantId={tenantId} cliente={c} scrive={scrive} />
          ))}
        </ElencoRighe>
      </Scheda>
    </ContenitorePagina>
  );
}
