import type { DettaglioEmergenza } from '@haccp/shared';
import {
  Badge,
  classi,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  variantiPulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Camera, Check, History, ListChecks, Printer, Route, TriangleAlert } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryEmergenza, useEmergenze } from '../../api/emergenze.js';
import { caricaFile } from '../../api/file.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteFile } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import {
  AttesaDettaglio,
  CollegamentoDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
  VuotoDettaglio,
} from '../../componenti/dettaglio/Dettaglio.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { stampaSoloContenuto } from '../lotti/comune-elenco.js';
import { quando } from './PaginaEmergenze.js';

const rotta = getRouteApi('/t/$tenantId/emergenze/$emergenzaId');

interface ProprietaEmergenza {
  e: DettaglioEmergenza;
  tenantId: string;
  sedeId: string;
}

/** Stato, contatti e collegamenti: sul telefono sono la prima cosa della pagina. */
function RiepilogoEmergenza({
  e,
  tenantId,
  onChiudi,
}: {
  e: DettaglioEmergenza;
  tenantId: string;
  /** Solo a chi può chiudere un'emergenza ancora aperta. */
  onChiudi: (() => void) | undefined;
}) {
  const { t } = useTranslation('emergenze');
  return (
    <Riepilogo
      stato={
        e.chiusaIl ? (
          <Badge tono="neutro">{t('chiusa')}</Badge>
        ) : (
          <Badge tono="critico">{t('inCorso')}</Badge>
        )
      }
      azioni={
        <>
          <div className="flex flex-col border-t border-primario/10 pt-2 empty:hidden">
            {e.ncId && e.ncCodice ? (
              <CollegamentoDettaglio
                Icona={TriangleAlert}
                collegamento={
                  <Link to="/t/$tenantId/nc/$ncId" params={{ tenantId, ncId: e.ncId }} />
                }
              >
                {t('nc', { codice: e.ncCodice })}
              </CollegamentoDettaglio>
            ) : null}
            {e.ncId && e.chiusaIl ? (
              <p className="text-sm text-neutro-600 print:hidden">{t('ncAiuto')}</p>
            ) : null}
            {e.tracciabilita && !e.chiusaIl ? (
              <div className="print:hidden">
                <CollegamentoDettaglio
                  Icona={Route}
                  collegamento={
                    <Link to="/t/$tenantId/tracciabilita/clienti" params={{ tenantId }} />
                  }
                >
                  {t('tracciabilita')}
                </CollegamentoDettaglio>
              </div>
            ) : null}
          </div>
          {onChiudi ? (
            <Pulsante variante="secondario" className="w-full print:hidden" onClick={onChiudi}>
              {t('chiudi')}
            </Pulsante>
          ) : null}
        </>
      }
    >
      {e.contatti ? (
        <Dato etichetta={t('contatti')} largo>
          <span className="whitespace-pre-line">{e.contatti}</span>
        </Dato>
      ) : null}
      <Dato etichetta={t('dati.motivo')} largo>
        {e.motivo}
      </Dato>
      <Dato etichetta={t('dati.attivataDa')}>{e.attivataDa}</Dato>
      <Dato etichetta={t('dati.attivataIl')}>{quando(e.attivataIl)}</Dato>
      {e.chiusaIl ? (
        <>
          {e.chiusaDa ? <Dato etichetta={t('dati.chiusaDa')}>{e.chiusaDa}</Dato> : null}
          <Dato etichetta={t('dati.chiusaIl')}>{quando(e.chiusaIl)}</Dato>
          {e.esito ? (
            <Dato etichetta={t('esito')} largo>
              {e.esito}
            </Dato>
          ) : null}
        </>
      ) : null}
    </Riepilogo>
  );
}

/** I passi scritti dall'azienda; «Fatto» sta sempre di fianco al passo, anche sul telefono. */
function Passi({ e, tenantId, sedeId, scrive }: ProprietaEmergenza & { scrive: boolean }) {
  const { t } = useTranslation('emergenze');
  const { evento } = useEmergenze(tenantId, sedeId);
  return (
    <SchedaElenco
      titolo={t('passi')}
      Icona={ListChecks}
      errore={evento.error}
      inAttesa={false}
      collegamento={
        e.passi.length > 0 ? (
          <span role="status" className="shrink-0 text-sm text-neutro-600 tabular-nums">
            {t('passiFatti', { fatti: e.passiFatti.length, totale: e.passi.length })}
          </span>
        ) : null
      }
    >
      {e.passi.length === 0 ? <VuotoDettaglio>{t('nessunPasso')}</VuotoDettaglio> : null}
      <ol className="flex flex-col divide-y divide-bordo">
        {e.passi.map((p, i) => {
          const fatto = e.passiFatti.includes(i);
          return (
            <li key={i} className="flex min-h-14 items-center gap-3 px-4 py-2">
              <span className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere]">
                <span
                  className={classi(
                    'font-medium',
                    fatto && 'font-normal text-neutro-600 line-through',
                  )}
                >
                  {i + 1}. {p.testo}
                </span>
                {p.responsabile ? (
                  <span className="text-sm text-neutro-600">
                    {t('responsabile', { nome: p.responsabile })}
                  </span>
                ) : null}
              </span>
              {fatto ? (
                <Badge tono="successo" icona={<Check className="size-3.5" />}>
                  {t('fatto')}
                </Badge>
              ) : scrive && !e.chiusaIl ? (
                <Pulsante
                  variante="secondario"
                  aria-label={t('segnaFatto', { passo: p.testo })}
                  disabled={evento.isPending}
                  // Alto 48 px anche da 768 px in su: in emergenza si tocca dal tablet di cucina.
                  className="shrink-0 md:h-12 md:px-4 print:hidden"
                  onClick={() => {
                    evento.mutate({ id: e.id, d: { tipo: 'passo', passo: i, testo: null } });
                  }}
                >
                  <Check aria-hidden="true" className="size-4" />
                  {t('fatto')}
                </Pulsante>
              ) : null}
            </li>
          );
        })}
      </ol>
    </SchedaElenco>
  );
}

/** Nota e foto, in testa alla cronologia: finiscono lì appena inviate. */
function NuovaNota({ e, tenantId, sedeId }: ProprietaEmergenza) {
  const { t } = useTranslation('emergenze');
  const { evento } = useEmergenze(tenantId, sedeId);
  const [nota, setNota] = useState('');
  const [caricando, setCaricando] = useState(false);
  const [erroreFoto, setErroreFoto] = useState<unknown>(null);
  function inviaNota(ev: FormEvent) {
    ev.preventDefault();
    if (!nota.trim()) return;
    evento.mutate(
      { id: e.id, d: { tipo: 'nota', testo: nota.trim() } },
      {
        onSuccess: () => {
          setNota('');
        },
      },
    );
  }
  async function foto(ev: ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    setCaricando(true);
    setErroreFoto(null);
    try {
      const f = await caricaFile(tenantId, file, { funzionalita: 'registri', sedeId });
      await evento.mutateAsync({ id: e.id, d: { tipo: 'foto', fileId: f.id, testo: null } });
    } catch (err) {
      setErroreFoto(err);
    } finally {
      setCaricando(false);
    }
  }
  return (
    <div className="flex flex-col gap-3 border-b border-bordo p-4 print:hidden">
      {evento.error ? <AvvisoErrore errore={evento.error} /> : null}
      {erroreFoto && erroreFoto !== evento.error ? <AvvisoErrore errore={erroreFoto} /> : null}
      <form noValidate onSubmit={inviaNota} className="flex flex-wrap items-end gap-2">
        <Campo
          className="min-w-0 flex-1 basis-64"
          etichetta={t('nota')}
          value={nota}
          maxLength={2000}
          onChange={(x) => {
            setNota(x.target.value);
          }}
        />
        <Pulsante type="submit" variante="secondario" disabled={evento.isPending || !nota.trim()}>
          {t('aggiungiNota')}
        </Pulsante>
        <label
          className={classi(
            variantiPulsante({ variante: 'secondario' }),
            'relative cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accento',
          )}
        >
          <Camera aria-hidden="true" className="size-4" />
          {caricando ? t('caricamentoFoto') : t('foto')}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={caricando}
            onChange={(x) => {
              void foto(x);
            }}
          />
        </label>
      </form>
    </div>
  );
}

function Cronologia({ e, tenantId, sedeId, scrive }: ProprietaEmergenza & { scrive: boolean }) {
  const { t } = useTranslation('emergenze');
  return (
    <SchedaElenco titolo={t('timeline')} Icona={History} inAttesa={false}>
      {scrive && !e.chiusaIl ? <NuovaNota e={e} tenantId={tenantId} sedeId={sedeId} /> : null}
      <ol className="flex flex-col gap-3 p-4" data-testid="timeline">
        {e.eventi.map((ev) => (
          <li
            key={ev.id}
            className="flex flex-col border-l-2 border-bordo pl-3 [overflow-wrap:anywhere]"
          >
            <span className="text-sm text-neutro-600 tabular-nums">
              {quando(ev.il)} · {ev.utente}
            </span>
            <span className="font-medium">
              {t(`eventi.${ev.tipo}`)}
              {ev.tipo === 'passo' && ev.passo !== null
                ? `: ${e.passi[ev.passo]?.testo ?? String(ev.passo + 1)}`
                : ''}
            </span>
            {ev.testo ? <span>{ev.testo}</span> : null}
            {ev.fileId ? (
              <ApriFile
                sorgente={sorgenteFile(tenantId, ev.fileId, t('eventi.foto'))}
                className="flex min-h-tocco items-center self-start font-medium text-accento underline md:min-h-controllo print:hidden"
              >
                {t('apriFoto')}
              </ApriFile>
            ) : null}
          </li>
        ))}
      </ol>
    </SchedaElenco>
  );
}

/** Chiusura nel pannello: serve l'esito. La firma resta sulla non conformità collegata. */
function Chiusura({
  e,
  tenantId,
  sedeId,
  onAnnulla,
  onChiusa,
}: ProprietaEmergenza & { onAnnulla: () => void; onChiusa: () => void }) {
  const { t } = useTranslation('emergenze');
  const { chiudi } = useEmergenze(tenantId, sedeId);
  const [esito, setEsito] = useState('');
  const [tentato, setTentato] = useState(false);
  return (
    <PannelloModulo
      titolo={t('chiudi')}
      descrizione={e.ncId ? t('ncAiuto') : undefined}
      onChiudi={onAnnulla}
      onInvia={() => {
        setTentato(true);
        if (esito.trim())
          chiudi.mutate({ id: e.id, d: { esito: esito.trim() } }, { onSuccess: onChiusa });
      }}
      azione={t('chiudi')}
      azioneInCorso={t('chiusuraInCorso')}
      inCorso={chiudi.isPending}
      avviso={chiudi.error ? <AvvisoErrore errore={chiudi.error} /> : null}
    >
      <Campo
        etichetta={t('esito')}
        value={esito}
        maxLength={2000}
        required
        errori={tentato && !esito.trim() ? [t('esitoObbligatorio')] : undefined}
        onChange={(x) => {
          setEsito(x.target.value);
        }}
      />
    </PannelloModulo>
  );
}

/**
 * F-209: un'emergenza con passi, contatti, NC, cronologia, foto, chiusura e stampa. F-270: due
 * colonne, con stato e contatti nel lato (in testa sul telefono) e i passi subito dopo. La stampa
 * è la pagina stessa, senza comandi.
 */
export function PaginaEmergenza() {
  const { t } = useTranslation('emergenze');
  const { tenantId, emergenzaId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const dettaglio = useQuery({
    ...queryEmergenza(tenantId, sede?.id ?? '', emergenzaId),
    enabled: Boolean(sede),
  });
  const [chiusura, setChiusura] = useState<'aperta' | 'fatta' | null>(null);
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.registri.livello ?? 'nessuno');
  const approva = permessi?.registri.approvazione ?? false;
  const e = dettaglio.data;
  return (
    <ContenitorePagina
      larghezza="piena"
      className="print:visible print:absolute print:inset-x-0 print:top-0"
    >
      <IntestazionePagina
        titolo={e?.nomeTipo ?? t('titolo')}
        sottotitolo={sede?.nome}
        indietro={
          <span className="print:hidden">
            <Indietro
              nome={t('torna')}
              collegamento={<Link to="/t/$tenantId/emergenze" params={{ tenantId }} />}
            />
          </span>
        }
        azioni={
          e ? (
            <AzioniPagina
              azioni={[
                {
                  id: 'stampa',
                  Icona: Printer,
                  etichetta: t('stampa'),
                  spiegazione: t('spiegazioneStampa'),
                  onScegli: stampaSoloContenuto,
                },
              ]}
            />
          ) : null
        }
      />
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {chiusura === 'fatta' ? (
        <div className="print:hidden">
          <AvvisoOk>{t('chiusaOk')}</AvvisoOk>
        </div>
      ) : null}
      {sede && dettaglio.isPending ? <AttesaDettaglio /> : null}
      {e && sede ? (
        <DueColonne
          stampaLato
          lato={
            <RiepilogoEmergenza
              e={e}
              tenantId={tenantId}
              onChiudi={
                approva && !e.chiusaIl
                  ? () => {
                      setChiusura('aperta');
                    }
                  : undefined
              }
            />
          }
        >
          <Passi e={e} tenantId={tenantId} sedeId={sede.id} scrive={scrive} />
          <Cronologia e={e} tenantId={tenantId} sedeId={sede.id} scrive={scrive} />
        </DueColonne>
      ) : null}
      {e && sede && chiusura === 'aperta' ? (
        <Chiusura
          e={e}
          tenantId={tenantId}
          sedeId={sede.id}
          onAnnulla={() => {
            setChiusura(null);
          }}
          onChiusa={() => {
            setChiusura('fatta');
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
