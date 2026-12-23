import {
  dataLocale,
  schemaScadenzeConsulente,
  TIPI_SCADENZA_CONSULENTE,
  type Cliente,
  type TipoScadenzaConsulente,
  type VoceScadenzaConsulente,
} from '@haccp/shared';
import { IndicatoreStato, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { percorsoSicuro } from '../../accesso.js';
import { api } from '../../api/client.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';

/** Periodi dello scadenziario: lo scaduto c'è sempre, poi i prossimi giorni. */
export const PERIODI = ['scadute', '30', '90', '365'] as const;
type Periodo = (typeof PERIODI)[number];

/** Data `a` (YYYY-MM-DD, ora italiana) del periodo scelto, a partire da `adesso`. */
export function finePeriodo(periodo: Periodo, adesso = new Date()): string {
  const giorni = periodo === 'scadute' ? 0 : Number(periodo);
  return dataLocale(new Date(adesso.getTime() + giorni * 86_400_000));
}

const dataIt = (d: string) => d.split('-').reverse().join('/');
const meseDi = (d: string) => d.slice(0, 7);
const STATO_INDICATORE = {
  scaduta: 'critico',
  in_scadenza: 'attenzione',
  prevista: 'neutro',
} as const;

/**
 * F-431: scadenziario unico di tutte le aziende in cui si è Consulente. Elenco per data, diviso
 * per mese (la vista «calendario» dell'elenco), con filtro per azienda e periodo; un tocco apre
 * la scadenza nell'azienda giusta (stesso login, contesto dell'azienda della voce).
 * F-435: filtro per tipo, applicato qui sulle voci già ricevute.
 */
export function ScadenziarioClienti({
  clienti,
  tenantIniziale = '',
}: {
  clienti: readonly Cliente[];
  /** F-434: azienda già scelta quando lo si apre da «Da fare». */
  tenantIniziale?: string;
}) {
  const { t, i18n } = useTranslation('clienti');
  const router = useRouter();
  const [periodo, setPeriodo] = useState<Periodo>('90');
  const [tenantId, setTenantId] = useState(tenantIniziale);
  const [tipo, setTipo] = useState<TipoScadenzaConsulente | ''>('');
  const a = finePeriodo(periodo);
  const scadenze = useQuery({
    queryKey: ['consulente', 'scadenze', a, tenantId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/consulente/scadenze?${new URLSearchParams({ a, ...(tenantId ? { tenantId } : {}) }).toString()}`,
        schemaScadenzeConsulente,
        signal,
      ),
  });
  const voci =
    scadenze.data?.scadenze.filter(
      (v) => (periodo !== 'scadute' || v.stato === 'scaduta') && (!tipo || v.tipo === tipo),
    ) ?? [];
  const mese = (d: string) =>
    new Intl.DateTimeFormat(i18n.language, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${meseDi(d)}-01T00:00:00Z`));
  const apri = (v: VoceScadenzaConsulente) => {
    const percorso = percorsoSicuro(v.percorso);
    if (percorso) router.history.push(percorso);
  };
  const stato = (v: VoceScadenzaConsulente) => (
    <IndicatoreStato stato={STATO_INDICATORE[v.stato]}>
      {t(`scadenziario.stati.${v.stato}`, { data: dataIt(v.scadenza) })}
    </IndicatoreStato>
  );
  return (
    <>
      <BarraStrumenti
        filtri={
          <>
            <FiltroBarra etichetta={t('scadenziario.periodo')}>
              <Selezione
                className="md:w-56"
                value={periodo}
                onChange={(e) => {
                  setPeriodo(PERIODI.find((p) => p === e.target.value) ?? '90');
                }}
              >
                {PERIODI.map((p) => (
                  <option key={p} value={p}>
                    {t(`scadenziario.periodi.${p}`)}
                  </option>
                ))}
              </Selezione>
            </FiltroBarra>
            <FiltroBarra etichetta={t('scadenziario.azienda')}>
              <Selezione
                className="md:w-56"
                value={tenantId}
                onChange={(e) => {
                  setTenantId(e.target.value);
                }}
              >
                <option value="">{t('scadenziario.tutte')}</option>
                {clienti.map((c) => (
                  <option key={c.tenantId} value={c.tenantId}>
                    {c.ragioneSociale}
                  </option>
                ))}
              </Selezione>
            </FiltroBarra>
            <FiltroBarra etichetta={t('scadenziario.tipo')}>
              <Selezione
                className="md:w-56"
                value={tipo}
                onChange={(e) => {
                  setTipo(TIPI_SCADENZA_CONSULENTE.find((x) => x === e.target.value) ?? '');
                }}
              >
                <option value="">{t('scadenziario.tuttiTipi')}</option>
                {TIPI_SCADENZA_CONSULENTE.map((x) => (
                  <option key={x} value={x}>
                    {t(`scadenziario.tipi.${x}`)}
                  </option>
                ))}
              </Selezione>
            </FiltroBarra>
          </>
        }
        filtriAttivi={(tenantId ? 1 : 0) + (tipo ? 1 : 0) + (periodo === '90' ? 0 : 1)}
        onTogliFiltri={() => {
          setTenantId('');
          setTipo('');
          setPeriodo('90');
        }}
      />
      {scadenze.error ? <AvvisoErrore errore={scadenze.error} /> : null}
      {scadenze.isPending ? <AttesaElenco /> : null}
      {scadenze.data && voci.length === 0 ? (
        <ElencoVuoto titolo={t('scadenziario.nessuna')} testo={t('scadenziario.cambiaFiltri')} />
      ) : null}
      {voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('scadenziario.elenco')}
          voci={voci}
          chiave={(v) => `${v.tenantId}:${v.tipo}:${v.id}`}
          divisore={(v, prima) =>
            !prima || meseDi(prima.scadenza) !== meseDi(v.scadenza) ? (
              <span className="font-semibold text-neutro-700 first-letter:uppercase">
                {mese(v.scadenza)}
              </span>
            ) : null
          }
          colonne={[
            {
              id: 'voce',
              titolo: t('scadenziario.colonne.voce'),
              cella: (v) => (
                <button
                  type="button"
                  className={classeApriInTabella}
                  onClick={() => {
                    apri(v);
                  }}
                >
                  {v.nome}
                </button>
              ),
            },
            {
              id: 'azienda',
              titolo: t('scadenziario.colonne.azienda'),
              className: 'w-64',
              cella: (v) => v.ragioneSociale,
            },
            {
              id: 'tipo',
              titolo: t('scadenziario.colonne.tipo'),
              className: 'w-48',
              cella: (v) => t(`scadenziario.tipi.${v.tipo}`),
            },
            {
              id: 'scadenza',
              titolo: t('scadenziario.colonne.scadenza'),
              className: 'w-56',
              cella: stato,
            },
          ]}
          riga={(v) => (
            <ContenutoRiga
              nome={v.nome}
              stato={stato(v)}
              dati={[t(`scadenziario.tipi.${v.tipo}`), v.ragioneSociale]}
            />
          )}
          apri={(v, proprieta) => (
            <button
              type="button"
              aria-label={t('scadenziario.apri', { nome: v.nome, azienda: v.ragioneSociale })}
              onClick={() => {
                apri(v);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
        />
      ) : null}
      <p className="text-sm text-neutro-600">{t('scadenziario.nota')}</p>
    </>
  );
}
