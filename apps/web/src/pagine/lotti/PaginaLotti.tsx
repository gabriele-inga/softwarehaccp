import { dataLocale, lottoScaduto } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { CalendarX } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryLotti, querySchedaLotto, useLotti } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { FoglioEtichettaLotto, ModuloEtichettaLotto, type StampaLotto } from './EtichettaLotto.js';
import { ScorteMinime } from './ScorteMinime.js';

const rotta = getRouteApi('/t/$tenantId/lotti');
const data = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const giorno = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });

/** F-139: lotti ricevuti nella sede corrente, in giacenza finché non sono segnati esauriti. */
export function PaginaLotti() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const [tutti, setTutti] = useState(false);
  // F-242: un modulo di stampa aperto alla volta e un solo foglio da stampare.
  const [inStampa, setInStampa] = useState<string | null>(null);
  const [foglio, setFoglio] = useState<StampaLotto | null>(null);
  const sedeId = sede?.id ?? '';
  const lotti = useQuery({ ...queryLotti(tenantId, sedeId, !tutti), enabled: sede !== undefined });
  // Collaudo M-04: i lotti scaduti (giorno locale Europe/Rome, come la proposta FEFO) in fondo,
  // con l'etichetta di stato; l'ordine dell'api (materia, scadenza) resta per gli altri.
  const oggi = dataLocale(new Date());
  const elenco = (lotti.data?.lotti ?? [])
    .map((l) => ({ l, scaduto: lottoScaduto(l.scadenza, oggi) }))
    .sort((a, b) => Number(a.scaduto) - Number(b.scaduto));
  const op = useLotti(tenantId, sedeId);
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.registri.livello ?? 'nessuno',
  );
  const scriveMinimi = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.anagrafica.livello ?? 'nessuno',
  );
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('giacenza.titolo')} sottotitolo={sede?.nome} />
      {sede ? (
        <ScorteMinime tenantId={tenantId} sedeId={sede.id} scriveMinimi={scriveMinimi} />
      ) : null}
      <h2 className="text-titolo-sezione">{t('giacenza.lotti')}</h2>
      <p className="text-neutro-600">{t('giacenza.spiegazione')}</p>
      {elenco.some((x) => x.scaduto) ? (
        <p className="text-neutro-600">{t('giacenza.scadutiInFondo')}</p>
      ) : null}
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={tutti}
          onChange={(e) => {
            setTutti(e.target.checked);
          }}
        />
        <span>{t('giacenza.ancheEsauriti')}</span>
      </label>
      {lotti.error ? <AvvisoErrore errore={lotti.error} /> : null}
      {op.esaurito.error ? <AvvisoErrore errore={op.esaurito.error} /> : null}
      {lotti.data?.lotti.length === 0 ? (
        <p className="text-neutro-600">{t('giacenza.nessuno')}</p>
      ) : null}
      <ul className="flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda empty:hidden">
        {elenco.map(({ l, scaduto }) => (
          <li key={l.id} className="flex flex-col gap-1 px-4 py-3">
            <span className="font-medium">
              {t('voce', { materia: l.materia, codice: l.codice })}
              {l.codiceInterno ? ` · ${t('interno', { codice: l.codiceInterno })}` : null}
            </span>
            {scaduto ? (
              <Badge
                tono="critico"
                icona={<CalendarX className="size-3.5" />}
                className="self-start"
              >
                {t(l.tipoScadenza === 'tmc' ? 'giacenza.tmcSuperato' : 'giacenza.scaduto')}
              </Badge>
            ) : null}
            <span className="text-sm text-neutro-600">
              {[
                l.scadenza
                  ? t(l.tipoScadenza === 'tmc' ? 'giacenza.tmcIl' : 'giacenza.scade', {
                      data: data(l.scadenza),
                    })
                  : t('giacenza.senzaScadenza'),
                l.quantita !== null
                  ? `${String(l.quantita).replace('.', ',')} ${l.unita ?? ''}`.trim()
                  : null,
                l.fornitore,
                t('giacenza.ricevuto', { data: giorno(l.ricevutoIl) }),
                l.esaurito ? t('giacenza.esaurito') : null,
                l.bloccato ? t('giacenza.bloccato', { motivo: l.motivoBlocco ?? '—' }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <span className="flex flex-wrap gap-4">
              <Link
                to="/t/$tenantId/lotti/$sedeId/$lottoId"
                params={{ tenantId, sedeId: l.sedeId, lottoId: l.id }}
                className="flex min-h-tocco items-center font-medium text-accento underline"
                aria-label={t('scheda.apriDi', { codice: l.codice, materia: l.materia })}
              >
                {t('scheda.apri')}
              </Link>
              <Link
                to="/t/$tenantId/tracciabilita"
                params={{ tenantId }}
                search={{ lotto: l.id }}
                className="flex min-h-tocco items-center font-medium text-accento underline"
                aria-label={t('tracciabilita.apriDi', {
                  nome: t('voce', { materia: l.materia, codice: l.codice }),
                })}
              >
                {t('tracciabilita.apri')}
              </Link>
              <Link
                to="/t/$tenantId/tracciabilita/clienti"
                params={{ tenantId }}
                search={{ lotto: l.id }}
                className="flex min-h-tocco items-center font-medium text-accento underline"
                aria-label={t('tracciabilita.clientiDi', {
                  nome: t('voce', { materia: l.materia, codice: l.codice }),
                })}
              >
                {t('tracciabilita.clienti')}
              </Link>
              {scrive ? (
                <button
                  type="button"
                  className="min-h-tocco self-start font-medium text-accento underline"
                  aria-label={t(l.esaurito ? 'giacenza.rimettiDi' : 'giacenza.segnaEsauritoDi', {
                    codice: l.codice,
                    materia: l.materia,
                  })}
                  onClick={() => {
                    op.esaurito.mutate({ id: l.id, esaurito: !l.esaurito });
                  }}
                >
                  {l.esaurito ? t('giacenza.rimetti') : t('giacenza.segnaEsaurito')}
                </button>
              ) : null}
              {scrive && inStampa !== l.id ? (
                <button
                  type="button"
                  className="min-h-tocco self-start font-medium text-accento underline"
                  aria-label={t('etichetta.stampaDi', { codice: l.codice, materia: l.materia })}
                  onClick={() => {
                    setFoglio(null);
                    setInStampa(l.id);
                  }}
                >
                  {t('etichetta.stampa')}
                </button>
              ) : null}
            </span>
            {scrive && inStampa === l.id ? (
              <EtichettaDaElenco
                tenantId={tenantId}
                sedeId={l.sedeId}
                lottoId={l.id}
                onStampata={(x) => {
                  setInStampa(null);
                  setFoglio(x);
                }}
                onAnnulla={() => {
                  setInStampa(null);
                }}
              />
            ) : null}
          </li>
        ))}
      </ul>
      {foglio && foglio.e.scheda.sedeId === sedeId ? (
        <FoglioEtichettaLotto
          key={`${foglio.e.scheda.id}-${String(foglio.e.scheda.stampe)}`}
          tenantId={tenantId}
          {...foglio}
          puoStampare={scrive}
          onStampata={setFoglio}
        />
      ) : null}
    </ContenitorePagina>
  );
}

/** F-242: stampa dall'elenco; il QR e i dati dell'etichetta arrivano dalla scheda del lotto. */
function EtichettaDaElenco({
  tenantId,
  sedeId,
  lottoId,
  onStampata,
  onAnnulla,
}: {
  tenantId: string;
  sedeId: string;
  lottoId: string;
  onStampata: (x: StampaLotto) => void;
  onAnnulla: () => void;
}) {
  const scheda = useQuery(querySchedaLotto(tenantId, sedeId, lottoId));
  if (scheda.error) return <AvvisoErrore errore={scheda.error} />;
  if (!scheda.data) return null;
  return (
    <ModuloEtichettaLotto
      tenantId={tenantId}
      sedeId={sedeId}
      s={scheda.data}
      onStampata={onStampata}
      onAnnulla={onAnnulla}
    />
  );
}
