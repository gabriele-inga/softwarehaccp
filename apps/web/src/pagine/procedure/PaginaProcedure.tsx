/**
 * F-231: procedure operative dell'azienda e catalogo dei 26 modelli (§22 delle Linee guida),
 * strutturali e marcati "esempio". Filtro per tipologia di attività (etichette, non obblighi);
 * "Adotta" copia il modello in una procedura in bozza della sede scelta (o aziendale).
 */
import {
  TIPOLOGIE_ATTIVITA,
  modelliPerTipologia,
  type ModelloProcedura,
  type RiepilogoProcedura,
  type TipologiaAttivita,
} from '@haccp/shared';
import {
  Badge,
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProcedure, useProcedure } from '../../api/procedure.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { BadgeStatoProcedura, dataDi } from './comune.js';

const rotta = getRouteApi('/t/$tenantId/procedure');
/** Valore della selezione per la procedura aziendale. */
const AZIENDALE = 'aziendale';

function SceltaSede({
  tenantId,
  valore,
  onCambia,
}: {
  tenantId: string;
  valore: string;
  onCambia: (v: string) => void;
}) {
  const { t } = useTranslation('procedure');
  const { sedi } = useSedeCorrente(tenantId);
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {t('perSede')}
      </label>
      <Selezione
        id={id}
        value={valore}
        onChange={(e) => {
          onCambia(e.target.value);
        }}
      >
        {sedi.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nome}
          </option>
        ))}
        <option value={AZIENDALE}>{t('aziendale')}</option>
      </Selezione>
    </div>
  );
}

/** Modulo di adozione (o di procedura vuota se `modello` manca). */
function Adozione({
  tenantId,
  modello,
  onAnnulla,
}: {
  tenantId: string;
  modello: ModelloProcedura | null;
  onAnnulla?: () => void;
}) {
  const { t } = useTranslation('procedure');
  const { sede } = useSedeCorrente(tenantId);
  const op = useProcedure(tenantId);
  const navigate = useNavigate();
  const [sedeScelta, setSedeScelta] = useState(sede?.id ?? AZIENDALE);
  const [titolo, setTitolo] = useState('');
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!modello && titolo.trim() === '') return;
    op.adotta.mutate(
      {
        ...(modello ? { modelloCodice: modello.codice } : { titolo: titolo.trim() }),
        sedeId: sedeScelta === AZIENDALE ? null : sedeScelta,
      },
      {
        onSuccess: (p) => {
          void navigate({
            to: '/t/$tenantId/procedure/$proceduraId',
            params: { tenantId, proceduraId: p.id },
          });
        },
      },
    );
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-3 pt-2">
      {modello ? null : (
        <Campo
          etichetta={t('titoloNuova')}
          value={titolo}
          maxLength={200}
          required
          onChange={(e) => {
            setTitolo(e.target.value);
          }}
        />
      )}
      <SceltaSede tenantId={tenantId} valore={sedeScelta} onCambia={setSedeScelta} />
      {op.adotta.error ? <AvvisoErrore errore={op.adotta.error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Pulsante type="submit" disabled={op.adotta.isPending}>
          {modello ? t('adottaConferma') : t('crea')}
        </Pulsante>
        {onAnnulla ? (
          <Pulsante variante="secondario" onClick={onAnnulla}>
            {t('annulla')}
          </Pulsante>
        ) : null}
      </div>
    </form>
  );
}

function VoceCatalogo({
  tenantId,
  modello,
  adottate,
  puoScrivere,
}: {
  tenantId: string;
  modello: ModelloProcedura;
  adottate: number;
  puoScrivere: boolean;
}) {
  const { t } = useTranslation('procedure');
  const [apri, setApri] = useState(false);
  return (
    <li className="flex flex-col gap-2 border-b border-bordo p-4 last:border-b-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="font-medium">
            {modello.numero}. {modello.titolo}
          </h3>
          <p className="text-sm text-neutro-600">
            {[
              modello.tipologie.map((x) => t(`tipologie.${x}`)).join(', '),
              t('fonte', { paragrafi: `§22, ${modello.paragrafiWord.join(', ')}` }),
              adottate > 0 ? t('giaAdottata', { count: adottate }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tono="info">{t('esempio')}</Badge>
          {puoScrivere && !apri ? (
            <Pulsante
              variante="secondario"
              aria-label={t('adottaTitolo', { titolo: modello.titolo })}
              onClick={() => {
                setApri(true);
              }}
            >
              {t('adotta')}
            </Pulsante>
          ) : null}
        </div>
      </div>
      {apri ? (
        <Adozione
          tenantId={tenantId}
          modello={modello}
          onAnnulla={() => {
            setApri(false);
          }}
        />
      ) : null}
    </li>
  );
}

function RigaProcedura({
  tenantId,
  p,
  nomeSede,
}: {
  tenantId: string;
  p: RiepilogoProcedura;
  nomeSede: string;
}) {
  const { t } = useTranslation('procedure');
  return (
    <li>
      <Link
        to="/t/$tenantId/procedure/$proceduraId"
        params={{ tenantId, proceduraId: p.id }}
        className={classiRigaElenco}
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span className="font-medium">{p.titolo}</span>
          <span className="text-sm text-neutro-600">
            {[
              nomeSede,
              p.inVigore
                ? t('inVigore', { numero: p.inVigore.numero, data: dataDi(p.inVigore.approvataIl) })
                : t('nessunaVersione'),
            ].join(' · ')}
          </span>
          <span className="flex flex-wrap gap-2">
            {p.archiviata ? (
              <Badge tono="neutro">{t('archiviata')}</Badge>
            ) : (
              <BadgeStatoProcedura stato={p.stato} inVigore={p.inVigore !== null} />
            )}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
      </Link>
    </li>
  );
}

export function PaginaProcedure() {
  const { t } = useTranslation('procedure');
  const { tenantId } = rotta.useParams();
  const { sedi } = useSedeCorrente(tenantId);
  const [tipologia, setTipologia] = useState<TipologiaAttivita | ''>('');
  const [archiviate, setArchiviate] = useState(false);
  const idTipologia = useId();
  const idArchiviate = useId();
  const elenco = useQuery(
    queryProcedure(tenantId, { tipologia: tipologia || undefined, archiviate }),
  );
  // Conteggi delle adozioni su tutte le procedure (senza filtri).
  const tutte = useQuery(queryProcedure(tenantId, { archiviate: true }));
  const adozioni = new Map<string, number>();
  for (const p of tutte.data?.procedure ?? []) {
    if (p.modelloCodice) adozioni.set(p.modelloCodice, (adozioni.get(p.modelloCodice) ?? 0) + 1);
  }
  const puoScrivere = elenco.data?.puoScrivere ?? false;
  const modelli = modelliPerTipologia(tipologia || undefined);
  const nomeSede = (id: string | null) =>
    id === null ? t('aziendale') : (sedi.find((s) => s.id === id)?.nome ?? '');
  const [nuova, setNuova] = useState(false);
  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('sottotitolo')} />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor={idTipologia} className="font-medium md:text-sm">
            {t('filtroTipologia')}
          </label>
          <Selezione
            id={idTipologia}
            value={tipologia}
            onChange={(e) => {
              setTipologia(e.target.value as TipologiaAttivita | '');
            }}
          >
            <option value="">{t('tutteTipologie')}</option>
            {TIPOLOGIE_ATTIVITA.map((x) => (
              <option key={x} value={x}>
                {t(`tipologie.${x}`)}
              </option>
            ))}
          </Selezione>
        </div>
        <label
          htmlFor={idArchiviate}
          className="flex min-h-tocco items-center gap-3 md:min-h-controllo"
        >
          <input
            id={idArchiviate}
            type="checkbox"
            className="size-5"
            checked={archiviate}
            onChange={(e) => {
              setArchiviate(e.target.checked);
            }}
          />
          <span>{t('mostraArchiviate')}</span>
        </label>
      </div>
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      <section aria-labelledby="titolo-procedure-azienda" className="flex flex-col gap-3">
        <h2 id="titolo-procedure-azienda" className="text-titolo-sezione">
          {t('dellAzienda')}
        </h2>
        {elenco.isSuccess && elenco.data.procedure.length === 0 ? (
          <p className="text-neutro-600">{tipologia ? t('nessunaFiltro') : t('nessuna')}</p>
        ) : null}
        {elenco.data && elenco.data.procedure.length > 0 ? (
          <Scheda spaziatura="nessuno" className="overflow-hidden">
            <ElencoRighe>
              {elenco.data.procedure.map((p) => (
                <RigaProcedura key={p.id} tenantId={tenantId} p={p} nomeSede={nomeSede(p.sedeId)} />
              ))}
            </ElencoRighe>
          </Scheda>
        ) : null}
        {puoScrivere ? (
          nuova ? (
            <Scheda>
              <IntestazioneScheda titolo={t('nuovaVuota')} />
              <Adozione
                tenantId={tenantId}
                modello={null}
                onAnnulla={() => {
                  setNuova(false);
                }}
              />
            </Scheda>
          ) : (
            <Pulsante
              variante="secondario"
              className="self-start"
              onClick={() => {
                setNuova(true);
              }}
            >
              {t('nuovaVuota')}
            </Pulsante>
          )
        ) : null}
      </section>
      <section aria-labelledby="titolo-catalogo-procedure" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="titolo-catalogo-procedure" className="text-titolo-sezione">
            {t('catalogo')}
          </h2>
          <span className="text-sm text-neutro-600">
            {t('catalogoConteggio', { count: modelli.length })}
          </span>
        </div>
        <p className="text-sm text-neutro-600">{t('catalogoNota')}</p>
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ul aria-label={t('catalogo')}>
            {modelli.map((m) => (
              <VoceCatalogo
                key={m.codice}
                tenantId={tenantId}
                modello={m}
                adottate={adozioni.get(m.codice) ?? 0}
                puoScrivere={puoScrivere}
              />
            ))}
          </ul>
        </Scheda>
      </section>
    </ContenitorePagina>
  );
}
