import {
  testoNumero,
  type OpzioniNumero,
  type ParametriFoodCost,
  type VoceFoodCost,
} from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryFoodCost, useParametriFoodCost } from '../../api/food-cost.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneScrittura } from '../../componenti/illustrazioni/index.js';
import { useSchermoTabella } from '../../componenti/useDesktop.js';
import { AvvisoOk } from '../accesso/comune.js';
import { SottotitoloElenco } from './comune-elenco.js';
import { contiene, MOSTRA_FOOD_COST, ricercaFoodCost, type RicercaFoodCost } from './ricerca.js';

const rotta = getRouteApi('/t/$tenantId/food-cost');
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
/**
 * F-400 (collaudo B-03, B-18): limiti dei campi come nello schema dei parametri; nessun valore
 * negativo (un «−2» non diventa più 2 in silenzio).
 */
const OPZIONI: Record<(typeof CAMPI)[number], OpzioniNumero> = {
  manodoperaKg: { negativi: false, massimo: 1_000_000 },
  energiaKg: { negativi: false, massimo: 1_000_000 },
  speseGeneraliPerc: { negativi: false, massimo: 1000 },
  imballoPezzo: { negativi: false, massimo: 1_000_000 },
  etichettaPezzo: { negativi: false, massimo: 1_000_000 },
  margineObiettivoPerc: { negativi: false, massimo: 99.99 },
  ivaPerc: { negativi: false, massimo: 100 },
  prezzoAttuale: { negativi: false, massimo: 1_000_000 },
};

/** F-207: parametri di un prodotto; F-270: nel pannello laterale. */
function Parametri({
  tenantId,
  p,
  onChiudi,
  onSalvati,
}: {
  tenantId: string;
  p: VoceFoodCost;
  onChiudi: () => void;
  onSalvati: () => void;
}) {
  const { t } = useTranslation('foodCost');
  const salva = useParametriFoodCost(tenantId);
  const numeri = useNumeri();
  const [tentato, setTentato] = useState(false);
  const [valori, setValori] = useState<Record<(typeof CAMPI)[number], string>>(
    () =>
      Object.fromEntries(CAMPI.map((k) => [k, testoNumero(p.parametri[k])])) as Record<
        (typeof CAMPI)[number],
        string
      >,
  );
  const letti = Object.fromEntries(
    CAMPI.map((k) => [k, numeri.leggi(valori[k], OPZIONI[k])]),
  ) as Record<(typeof CAMPI)[number], ReturnType<typeof numeri.leggi>>;
  function invia() {
    setTentato(true);
    if (CAMPI.some((k) => letti[k].errore)) return;
    const dati = Object.fromEntries(
      CAMPI.map((k) => [k, letti[k].valore]),
    ) as unknown as ParametriFoodCost;
    salva.mutate({ ricettaId: p.ricettaId, ...dati }, { onSuccess: onSalvati });
  }
  return (
    <PannelloModulo
      titolo={t('modificaDi', { nome: p.nome })}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      <p className="text-sm text-neutro-600">{t('aiutoUnita')}</p>
      {/* Etichette di lunghezza diversa: i campi restano allineati in basso. */}
      <div className="grid items-end gap-x-3 gap-y-4 sm:grid-cols-2">
        {CAMPI.map((k, i) => (
          <Campo
            key={k}
            data-autofocus={i === 0 ? '' : undefined}
            etichetta={t(`campi.${k}`)}
            inputMode="decimal"
            value={valori[k]}
            errori={tentato && letti[k].errore ? [letti[k].errore] : undefined}
            onChange={(e) => {
              setValori((v) => ({ ...v, [k]: e.target.value }));
            }}
          />
        ))}
      </div>
    </PannelloModulo>
  );
}

/**
 * F-207: food cost dei prodotti con margine, prezzo consigliato e filtri. F-270: tabella larga con
 * la barra strumenti; i parametri di un prodotto nel pannello laterale.
 */
export function PaginaFoodCost() {
  const { t } = useTranslation('foodCost');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [filtri, setFiltri] = useState<RicercaFoodCost>(rotta.useSearch());
  const cambia = (nuovi: { cerca?: string; mostra?: string }) => {
    const puliti = ricercaFoodCost({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery(queryFoodCost(tenantId));
  const livello = contesto.data?.permessi.food_cost.livello ?? 'nessuno';
  const modifica = livello === 'scrittura' || livello === 'gestione';
  const tabella = useSchermoTabella();
  const [aperto, setAperto] = useState<VoceFoodCost | null>(null);
  const [salvati, setSalvati] = useState(false);

  const tutti = elenco.data?.prodotti;
  const prodotti = tutti?.filter(
    (p) =>
      (filtri.mostra === 'incompleti'
        ? p.incompleto
        : filtri.mostra === 'sottoObiettivo'
          ? p.sottoObiettivo
          : true) && contiene(filtri.cerca ?? '', [p.nome]),
  );
  const apri = (p: VoceFoodCost) => {
    setSalvati(false);
    setAperto(p);
  };
  const unita = (p: VoceFoodCost) => t(`unitaVendita.${p.unitaVendita}`);
  const stato = (p: VoceFoodCost) =>
    p.incompleto || p.sottoObiettivo ? (
      <>
        {p.incompleto ? <Badge tono="attenzione">{t('incompleto')}</Badge> : null}
        {p.sottoObiettivo ? <Badge tono="critico">{t('sottoObiettivo')}</Badge> : null}
      </>
    ) : null;
  const mancano = (p: VoceFoodCost) =>
    p.mancanze.length > 0 ? (
      <span className="block text-sm text-neutro-600">
        {p.mancanze.length === 1 && p.mancanze[0] === p.nome
          ? t('ricettaVuota')
          : t('mancano', { nomi: p.mancanze.join(', ') })}
      </span>
    ) : null;
  const percentuale = (n: number | null) =>
    n === null ? <CellaVuota /> : t('percentuale', { perc: perc(n) });
  const numerica = 'whitespace-nowrap text-right tabular-nums';

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          <SottotitoloElenco
            conteggio={prodotti ? t('conteggio', { count: prodotti.length }) : null}
          />
        }
      />
      {salvati ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca ?? '',
          onCambia: (cerca) => {
            cambia({ cerca });
          },
        }}
        filtri={
          <FiltroBarra etichetta={t('filtro')}>
            <Selezione
              className="md:w-56"
              value={filtri.mostra ?? 'tutti'}
              onChange={(e) => {
                cambia({ mostra: e.target.value });
              }}
            >
              {(['tutti', ...MOSTRA_FOOD_COST] as const).map((f) => (
                <option key={f} value={f}>
                  {t(`filtri.${f}`)}
                </option>
              ))}
            </Selezione>
          </FiltroBarra>
        }
        filtriAttivi={filtri.mostra ? 1 : 0}
        onTogliFiltri={() => {
          cambia({ mostra: '' });
        }}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
            <p>{t('aiutoUnita')}</p>
          </Aiuto>
        }
      />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isPending ? <AttesaElenco /> : null}
      {tutti?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneScrittura className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuno')}
          testo={t('vuoto')}
        />
      ) : prodotti?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunoFiltro')} testo={t('senzaRisultati')} />
      ) : null}
      {prodotti && prodotti.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          idProva="food-cost"
          voci={prodotti}
          chiave={(p) => p.ricettaId}
          colonne={[
            {
              id: 'prodotto',
              titolo: t('colonne.prodotto'),
              cella: (p) => (
                <CellaNome
                  nome={
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {p.nome}
                      {stato(p)}
                    </span>
                  }
                  sotto={mancano(p)}
                />
              ),
            },
            {
              id: 'materie',
              titolo: t('colonne.materie'),
              className: `w-32 ${numerica}`,
              cella: (p) =>
                p.costoMaterieKg === null ? (
                  <CellaVuota />
                ) : (
                  t('alKg', { costo: euro(p.costoMaterieKg) })
                ),
            },
            {
              id: 'costo',
              titolo: t('colonne.costo'),
              className: `w-36 ${numerica}`,
              cella: (p) =>
                p.costoUnita === null ? (
                  <span className="text-neutro-600">{t('nonCalcolabile')}</span>
                ) : (
                  <span className="font-semibold text-neutro-900">
                    {t('perUnita', { costo: euro(p.costoUnita), unita: unita(p) })}
                  </span>
                ),
            },
            {
              id: 'foodCost',
              titolo: t('colonne.foodCost'),
              className: `w-24 ${numerica}`,
              cella: (p) => percentuale(p.foodCostPerc),
            },
            {
              id: 'margine',
              titolo: t('colonne.margine'),
              className: `w-24 ${numerica}`,
              cella: (p) => percentuale(p.margineRealePerc),
            },
            {
              id: 'consigliato',
              titolo: t('colonne.consigliato'),
              className: `w-40 ${numerica}`,
              cella: (p) =>
                p.prezzoConsigliato === null ? <CellaVuota /> : euro(p.prezzoConsigliato),
            },
          ]}
          riga={(p) => (
            <ContenutoRiga
              nome={p.nome}
              stato={stato(p)}
              dati={[
                p.costoUnita === null
                  ? t('costoNonCalcolabile')
                  : t('costoUnita', { unita: unita(p), costo: euro(p.costoUnita) }),
                p.costoMaterieKg !== null && t('materieKg', { costo: euro(p.costoMaterieKg) }),
                p.foodCostPerc !== null && t('foodCostPerc', { perc: perc(p.foodCostPerc) }),
                p.margineRealePerc !== null && t('margine', { perc: perc(p.margineRealePerc) }),
                p.prezzoConsigliato !== null &&
                  t('consigliato', { prezzo: euro(p.prezzoConsigliato) }),
              ]}
            >
              {mancano(p)}
            </ContenutoRiga>
          )}
          apribile={() => modifica}
          apri={(p, proprieta) => (
            <button
              type="button"
              aria-label={t('modificaDi', { nome: p.nome })}
              aria-haspopup="dialog"
              onClick={() => {
                apri(p);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          // Sul telefono tutta la riga apre già i parametri.
          {...(modifica && tabella
            ? {
                azioni: (p: VoceFoodCost) => (
                  <AzioniRiga
                    nome={p.nome}
                    principali={[
                      {
                        id: 'parametri',
                        Icona: SlidersHorizontal,
                        etichetta: t('modifica'),
                        nome: t('modificaDi', { nome: p.nome }),
                        spiegazione: t('spiegazioneModifica'),
                        onScegli: () => {
                          apri(p);
                        },
                      },
                    ]}
                  />
                ),
              }
            : {})}
        />
      ) : null}
      {aperto ? (
        <Parametri
          key={aperto.ricettaId}
          tenantId={tenantId}
          p={aperto}
          onChiudi={() => {
            setAperto(null);
          }}
          onSalvati={() => {
            setAperto(null);
            setSalvati(true);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
