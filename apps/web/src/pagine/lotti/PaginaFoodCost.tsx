import type { ParametriFoodCost, VoceFoodCost } from '@haccp/shared';
import {
  Badge,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryFoodCost, useParametriFoodCost } from '../../api/food-cost.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/food-cost');
const FILTRI = ['tutti', 'incompleti', 'sottoObiettivo'] as const;
type Filtro = (typeof FILTRI)[number];
const CAMPI = [
  'manodoperaKg',
  'energiaKg',
  'speseGeneraliPerc',
  'imballoPezzo',
  'etichettaPezzo',
  'margineObiettivoPerc',
  'ivaPerc',
  'prezzoAttuale',
] as const satisfies readonly (keyof ParametriFoodCost)[];

const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
const perc = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 1 });
const campo = (n: number | null) =>
  n === null ? '' : n.toLocaleString('it-IT', { maximumFractionDigits: 4, useGrouping: false });
const numero = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : null);

function Parametri({ tenantId, p }: { tenantId: string; p: VoceFoodCost }) {
  const { t } = useTranslation('foodCost');
  const salva = useParametriFoodCost(tenantId);
  const [valori, setValori] = useState<Record<(typeof CAMPI)[number], string>>(
    () =>
      Object.fromEntries(CAMPI.map((k) => [k, campo(p.parametri[k])])) as Record<
        (typeof CAMPI)[number],
        string
      >,
  );
  function invia(e: FormEvent) {
    e.preventDefault();
    const dati = Object.fromEntries(
      CAMPI.map((k) => [k, numero(valori[k])]),
    ) as unknown as ParametriFoodCost;
    salva.mutate({ ricettaId: p.ricettaId, ...dati });
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      className="mt-2 flex flex-col gap-3"
      aria-label={t('modifica')}
    >
      <p className="text-sm text-neutro-600">{t('aiutoUnita')}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {CAMPI.map((k) => (
          <Campo
            key={k}
            etichetta={t(`campi.${k}`)}
            inputMode="decimal"
            value={valori[k]}
            onChange={(e) => {
              setValori((v) => ({ ...v, [k]: e.target.value.replace(/[^\d,.]/g, '') }));
            }}
          />
        ))}
      </div>
      {salva.isSuccess ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
    </form>
  );
}

function Prodotto({
  tenantId,
  p,
  modifica,
}: {
  tenantId: string;
  p: VoceFoodCost;
  modifica: boolean;
}) {
  const { t } = useTranslation('foodCost');
  const [aperto, setAperto] = useState(false);
  const unita = t(`unitaVendita.${p.unitaVendita}`);
  return (
    <li data-testid="food-cost" className="flex flex-col gap-1 p-4">
      <p className="flex flex-wrap items-center gap-2 font-medium">
        {p.nome}
        {p.incompleto ? <Badge tono="attenzione">{t('incompleto')}</Badge> : null}
        {p.sottoObiettivo ? <Badge tono="critico">{t('sottoObiettivo')}</Badge> : null}
      </p>
      <p>
        {p.costoUnita === null
          ? t('costoNonCalcolabile')
          : t('costoUnita', { unita, costo: euro(p.costoUnita) })}
      </p>
      <p className="flex flex-wrap gap-x-3 text-sm text-neutro-600">
        {p.costoMaterieKg !== null ? (
          <span>{t('materieKg', { costo: euro(p.costoMaterieKg) })}</span>
        ) : null}
        {p.foodCostPerc !== null ? (
          <span>{t('foodCostPerc', { perc: perc(p.foodCostPerc) })}</span>
        ) : null}
        {p.margineRealePerc !== null ? (
          <span>{t('margine', { perc: perc(p.margineRealePerc) })}</span>
        ) : null}
        {p.prezzoConsigliato !== null ? (
          <span>{t('consigliato', { prezzo: euro(p.prezzoConsigliato) })}</span>
        ) : null}
      </p>
      {p.mancanze.length > 0 ? (
        <p className="text-sm">{t('mancano', { nomi: p.mancanze.join(', ') })}</p>
      ) : null}
      {modifica ? (
        <Pulsante
          variante="fantasma"
          className="self-start"
          aria-expanded={aperto}
          onClick={() => {
            setAperto((a) => !a);
          }}
        >
          {aperto ? t('chiudi') : t('modifica')}
        </Pulsante>
      ) : null}
      {aperto ? <Parametri tenantId={tenantId} p={p} /> : null}
    </li>
  );
}

/** F-207: food cost dei prodotti con margine, prezzo consigliato e filtri. */
export function PaginaFoodCost() {
  const { t } = useTranslation('foodCost');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery(queryFoodCost(tenantId));
  const [filtro, setFiltro] = useState<Filtro>('tutti');
  const idFiltro = useId();
  const livello = contesto.data?.permessi.anagrafica.livello ?? 'nessuno';
  const modifica = livello === 'scrittura' || livello === 'gestione';
  const prodotti = (elenco.data?.prodotti ?? []).filter((p) =>
    filtro === 'incompleti' ? p.incompleto : filtro === 'sottoObiettivo' ? p.sottoObiettivo : true,
  );
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      <div className="flex flex-col gap-1">
        <label htmlFor={idFiltro} className="font-medium md:text-sm">
          {t('filtro')}
        </label>
        <Selezione
          id={idFiltro}
          value={filtro}
          onChange={(e) => {
            setFiltro(e.target.value as Filtro);
          }}
        >
          {FILTRI.map((f) => (
            <option key={f} value={f}>
              {t(`filtri.${f}`)}
            </option>
          ))}
        </Selezione>
      </div>
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isSuccess && elenco.data.prodotti.length === 0 ? <p>{t('nessuno')}</p> : null}
      {elenco.isSuccess && elenco.data.prodotti.length > 0 && prodotti.length === 0 ? (
        <p>{t('nessunoFiltro')}</p>
      ) : null}
      {prodotti.length > 0 ? (
        <Scheda>
          <ul className="flex flex-col divide-y divide-bordo">
            {prodotti.map((p) => (
              <Prodotto key={p.ricettaId} tenantId={tenantId} p={p} modifica={modifica} />
            ))}
          </ul>
        </Scheda>
      ) : null}
    </ContenitorePagina>
  );
}
