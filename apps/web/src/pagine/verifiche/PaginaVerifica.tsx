import { ESITI_VOCE_VERIFICA, type EsitoVoceVerifica, type VerificaInterna } from '@haccp/shared';
import {
  AreaTesto,
  Badge,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { FileText } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useRichiediExport } from '../../api/export.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { queryVerifica, useVerifiche } from '../../api/verifiche.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  AttesaDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
} from '../../componenti/dettaglio/Dettaglio.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { CellaVuota } from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { TONO_VERIFICA } from './comune.js';

const rotta = getRouteApi('/t/$tenantId/verifiche/$verificaId');
const data = (giorno: string) => giorno.split('-').reverse().join('/');
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

type Voce = VerificaInterna['voci'][number];
interface VoceBozza {
  esito: EsitoVoceVerifica | '';
  note: string;
}
type Bozza = Record<string, VoceBozza>;

/** Le voci raccolte per sezione, nell'ordine della checklist. */
function perSezione(voci: readonly Voce[]) {
  const sezioni: { titolo: string | null; voci: Voce[] }[] = [];
  for (const v of voci) {
    const ultima = sezioni.at(-1);
    const titolo = v.sezione ?? null;
    // Una voce senza sezione resta con quelle che la precedono, come nella checklist.
    if (ultima && (titolo === null || titolo === ultima.titolo)) ultima.voci.push(v);
    else sezioni.push({ titolo, voci: [v] });
  }
  return sezioni;
}

/** Una voce della checklist: il testo, l'esito di fianco su desktop e la nota sotto. */
function RigaVoce({
  tenantId,
  voce,
  bozza,
  salvato,
  modificabile,
  onCambia,
}: {
  tenantId: string;
  voce: Voce;
  bozza: VoceBozza;
  salvato: VerificaInterna['esiti'][string] | undefined;
  modificabile: boolean;
  onCambia: (b: VoceBozza) => void;
}) {
  const { t } = useTranslation('verifiche');
  return (
    <li>
      <fieldset className="flex flex-col gap-x-4 gap-y-1.5 px-4 py-3 xl:grid xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
        <legend className="sr-only">{t('esitoDi', { voce: voce.testo })}</legend>
        <span className="font-medium [overflow-wrap:anywhere]" aria-hidden="true">
          {voce.testo}
        </span>
        {modificabile ? (
          <>
            <div className="flex flex-wrap gap-x-4">
              {ESITI_VOCE_VERIFICA.map((es) => (
                <label
                  key={es}
                  className="flex min-h-tocco items-center gap-2 md:min-h-9 md:text-sm"
                >
                  <input
                    type="radio"
                    name={`esito-${voce.id}`}
                    className="size-5"
                    checked={bozza.esito === es}
                    onChange={() => {
                      onCambia({ ...bozza, esito: es });
                    }}
                  />
                  <span>{t(`esiti.${es}`)}</span>
                </label>
              ))}
            </div>
            <input
              aria-label={t('noteDi', { voce: voce.testo })}
              placeholder={t('note')}
              className={`${classiControllo()} xl:col-span-2`}
              value={bozza.note}
              maxLength={1000}
              onChange={(ev) => {
                onCambia({ ...bozza, note: ev.target.value });
              }}
            />
          </>
        ) : (
          <span className="text-sm [overflow-wrap:anywhere] text-neutro-600">
            {[salvato ? t(`esiti.${salvato.esito}`) : t('nonCompilata'), salvato?.note ?? null]
              .filter(Boolean)
              .join(' · ')}
          </span>
        )}
        {salvato?.ncId ? (
          <Link
            to="/t/$tenantId/nc/$ncId"
            params={{ tenantId, ncId: salvato.ncId }}
            className="flex min-h-tocco items-center self-start font-medium text-accento underline md:min-h-8 md:text-sm xl:col-span-2"
          >
            {t('apriNc')}
          </Link>
        ) : null}
      </fieldset>
    </li>
  );
}

/** Le voci di una sezione in una scheda sola; il titolo è quello scritto nella checklist. */
function Sezione({ titolo, children }: { titolo: string | null; children: ReactNode }) {
  const { t } = useTranslation('verifiche');
  const id = useId();
  return (
    <section
      {...(titolo ? { 'aria-labelledby': id } : { 'aria-label': t('voci') })}
      className="flex flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda"
    >
      {titolo ? (
        <h2 id={id} className="border-b border-primario/10 px-4 py-3 text-titolo-scheda">
          {titolo}
        </h2>
      ) : null}
      <ol className="flex flex-col divide-y divide-primario/10">{children}</ol>
    </section>
  );
}

/**
 * La checklist è la pagina: le voci a sinistra, a destra il riepilogo con quante ne mancano e le
 * azioni. Sul telefono le azioni stanno in fondo, dove si finisce di compilare.
 */
function Compilazione({
  tenantId,
  sedeId,
  v,
  scrive,
}: {
  tenantId: string;
  sedeId: string;
  v: VerificaInterna;
  scrive: boolean;
}) {
  const { t } = useTranslation('verifiche');
  const id = useId();
  const op = useVerifiche(tenantId, sedeId);
  const report = useRichiediExport(tenantId);
  const modificabile = scrive && v.stato === 'pianificata';
  const [bozza, setBozza] = useState<Bozza>(() =>
    Object.fromEntries(
      v.voci.map((x) => [
        x.id,
        { esito: v.esiti[x.id]?.esito ?? '', note: v.esiti[x.id]?.note ?? '' },
      ]),
    ),
  );
  const [note, setNote] = useState(v.note ?? '');
  const [annullando, setAnnullando] = useState(false);
  const mancanti = v.voci.filter((x) => !bozza[x.id]?.esito).length;
  const invia = (completa: boolean) => {
    const esiti = Object.fromEntries(
      Object.entries(bozza).flatMap(([idVoce, e]) =>
        e.esito ? [[idVoce, { esito: e.esito, note: e.note.trim() || null }]] : [],
      ),
    );
    op.compila.mutate({ id: v.id, esiti, note: note.trim() || null, completa });
  };
  return (
    <>
      <DueColonne
        latoInFondo
        lato={
          <Riepilogo
            stato={<Badge tono={TONO_VERIFICA[v.stato]}>{t(`stati.${v.stato}`)}</Badge>}
            azioni={
              modificabile ? (
                <>
                  {op.compila.isSuccess && op.compila.data.stato === 'pianificata' ? (
                    <AvvisoOk>{t('salvato')}</AvvisoOk>
                  ) : null}
                  {op.compila.error ? <AvvisoErrore errore={op.compila.error} /> : null}
                  <p className="text-sm text-neutro-600">{t('spiegazioneCompleta')}</p>
                  {mancanti > 0 ? (
                    <p className="text-sm text-neutro-600">
                      {t('daCompilare', { count: mancanti })}
                    </p>
                  ) : null}
                  <Pulsante
                    className="w-full"
                    disabled={op.compila.isPending || mancanti > 0}
                    onClick={() => {
                      invia(true);
                    }}
                  >
                    {t('completa')}
                  </Pulsante>
                  <Pulsante
                    variante="secondario"
                    className="w-full"
                    disabled={op.compila.isPending}
                    onClick={() => {
                      invia(false);
                    }}
                  >
                    {t('salvaBozza')}
                  </Pulsante>
                  <Pulsante
                    variante="fantasma"
                    className="w-full"
                    onClick={() => {
                      setAnnullando(true);
                    }}
                  >
                    {t('annulla')}
                  </Pulsante>
                </>
              ) : v.stato === 'completata' && scrive ? (
                <>
                  <Pulsante
                    variante="secondario"
                    className="w-full"
                    disabled={report.isPending}
                    onClick={() => {
                      report.mutate({ tipo: 'verifica_interna', sedeId, verificaId: v.id });
                    }}
                  >
                    <FileText aria-hidden="true" className="size-4" />
                    {t('report')}
                  </Pulsante>
                  {report.isSuccess ? (
                    <AvvisoOk>
                      {t('reportRichiesto')}{' '}
                      <Link
                        to="/t/$tenantId/esportazioni"
                        params={{ tenantId }}
                        className="font-semibold underline"
                      >
                        {t('vaiEsportazioni')}
                      </Link>
                    </AvvisoOk>
                  ) : null}
                  {report.error ? <AvvisoErrore errore={report.error} /> : null}
                </>
              ) : null
            }
          >
            <Dato etichetta={t('pianificataIl')}>{data(v.pianificataIl)}</Dato>
            <Dato etichetta={t('vociCompilate')}>
              {t('avanzamento', { fatte: v.voci.length - mancanti, totale: v.voci.length })}
            </Dato>
            <Dato etichetta={t('colonne.auditore')} largo>
              {v.auditore ?? <CellaVuota />}
            </Dato>
            {v.stato === 'completata'
              ? ESITI_VOCE_VERIFICA.map((es) => (
                  <Dato key={es} etichetta={t(`esiti.${es}`)}>
                    {Object.values(v.esiti).filter((e) => e.esito === es).length}
                  </Dato>
                ))
              : null}
          </Riepilogo>
        }
      >
        {perSezione(v.voci).map((s, i) => (
          <Sezione key={`${String(i)}-${s.titolo ?? ''}`} titolo={s.titolo}>
            {s.voci.map((x) => (
              <RigaVoce
                key={x.id}
                tenantId={tenantId}
                voce={x}
                bozza={bozza[x.id] ?? { esito: '', note: '' }}
                salvato={v.esiti[x.id]}
                modificabile={modificabile}
                onCambia={(b) => {
                  setBozza((tutte) => ({ ...tutte, [x.id]: b }));
                }}
              />
            ))}
          </Sezione>
        ))}
        {modificabile ? (
          <Scheda className="gap-1">
            <label htmlFor={`${id}-note`} className="font-medium md:text-sm">
              {t('noteFinali')}
            </label>
            <AreaTesto
              id={`${id}-note`}
              rows={3}
              value={note}
              maxLength={2000}
              onChange={(ev) => {
                setNote(ev.target.value);
              }}
            />
          </Scheda>
        ) : null}
      </DueColonne>
      {annullando ? (
        <PannelloConferma
          titolo={t('annullaConferma')}
          descrizione={v.titolo}
          azione={t('annulla')}
          inCorso={op.annulla.isPending}
          errore={op.annulla.error}
          onChiudi={() => {
            setAnnullando(false);
          }}
          onConferma={() => {
            op.annulla.mutate(v.id, {
              onSuccess: () => {
                setAnnullando(false);
              },
            });
          }}
        >
          <p>{t('annullaSpiegazione')}</p>
        </PannelloConferma>
      ) : null}
    </>
  );
}

/**
 * F-098: compilazione di un audit interno, esito per voce; da completato in sola lettura. F-270:
 * due colonne, con le voci raccolte per sezione e il riepilogo con le azioni a destra.
 */
export function PaginaVerifica() {
  const { t } = useTranslation('verifiche');
  const { tenantId, verificaId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const { sede } = useSedeCorrente(tenantId);
  const verifica = useQuery({
    ...queryVerifica(tenantId, sede?.id ?? '', verificaId),
    enabled: sede !== undefined,
  });
  const v = verifica.data;
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.piano.livello ?? 'nessuno',
  );
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={<Link to="/t/$tenantId/verifiche" params={{ tenantId }} />}
          />
        }
        titolo={v ? t('dettaglio', { titolo: v.titolo }) : t('titolo')}
        sottotitolo={
          v
            ? v.eseguitaIl
              ? t('eseguito', { data: dataOra(v.eseguitaIl), chi: v.completataDa ?? '' })
              : t('sottotitolo', { data: data(v.pianificataIl), stato: t(`stati.${v.stato}`) })
            : undefined
        }
      />
      {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
      {sede && verifica.isPending ? <AttesaDettaglio /> : null}
      {v && sede ? (
        <Compilazione
          key={`${v.id}-${v.stato}`}
          tenantId={tenantId}
          sedeId={sede.id}
          v={v}
          scrive={scrive}
        />
      ) : null}
    </ContenitorePagina>
  );
}
