import type { DettaglioEmergenza } from '@haccp/shared';
import { Badge, classi, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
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
import { AvvisoOk } from '../accesso/comune.js';
import { quando } from './PaginaEmergenze.js';

const rotta = getRouteApi('/t/$tenantId/emergenze/$emergenzaId');
const classeLink = 'flex min-h-tocco items-center self-start font-medium text-accento underline';
const classeScheda = 'flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda';
/** Classe aggiunta al body durante la stampa: resta visibile solo il report. */
const CLASSE_BODY_STAMPA = 'print:invisible';

function Passi({
  e,
  scrive,
  segna,
  inCorso,
}: {
  e: DettaglioEmergenza;
  scrive: boolean;
  segna: (passo: number) => void;
  inCorso: boolean;
}) {
  const { t } = useTranslation('emergenze');
  return (
    <section aria-labelledby="passi-emergenza" className={classeScheda}>
      <h2 id="passi-emergenza" className="text-titolo-sezione">
        {t('passi')}
      </h2>
      {e.passi.length === 0 ? <p>{t('nessunPasso')}</p> : null}
      <ol className="flex flex-col gap-3">
        {e.passi.map((p, i) => {
          const fatto = e.passiFatti.includes(i);
          return (
            <li key={i} className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex flex-col">
                <span className={classi(fatto && 'text-neutro-600 line-through')}>
                  {i + 1}. {p.testo}
                </span>
                {p.responsabile ? (
                  <span className="text-sm text-neutro-600">
                    {t('responsabile', { nome: p.responsabile })}
                  </span>
                ) : null}
              </span>
              {fatto ? (
                <Badge tono="successo">{t('fatto')}</Badge>
              ) : scrive && !e.chiusaIl ? (
                <Pulsante
                  variante="secondario"
                  aria-label={t('segnaFatto', { passo: p.testo })}
                  disabled={inCorso}
                  className="print:hidden"
                  onClick={() => {
                    segna(i);
                  }}
                >
                  {t('fatto')}
                </Pulsante>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Timeline({ e, tenantId }: { e: DettaglioEmergenza; tenantId: string }) {
  const { t } = useTranslation('emergenze');
  return (
    <section aria-labelledby="timeline-emergenza" className={classeScheda}>
      <h2 id="timeline-emergenza" className="text-titolo-sezione">
        {t('timeline')}
      </h2>
      <ol className="flex flex-col gap-2" data-testid="timeline">
        {e.eventi.map((ev) => (
          <li key={ev.id} className="flex flex-col border-l-2 border-bordo pl-3">
            <span className="text-sm text-neutro-600">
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
                className={classi(classeLink, 'print:hidden')}
              >
                {t('apriFoto')}
              </ApriFile>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Azioni({
  e,
  tenantId,
  sedeId,
}: {
  e: DettaglioEmergenza;
  tenantId: string;
  sedeId: string;
}) {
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
    <section className={classi(classeScheda, 'print:hidden')} aria-label={t('nota')}>
      {evento.error ? <AvvisoErrore errore={evento.error} /> : null}
      {erroreFoto ? <AvvisoErrore errore={erroreFoto} /> : null}
      <form noValidate onSubmit={inviaNota} className="flex flex-col gap-3">
        <Campo
          etichetta={t('nota')}
          value={nota}
          maxLength={2000}
          onChange={(x) => {
            setNota(x.target.value);
          }}
        />
        <Pulsante
          type="submit"
          variante="secondario"
          className="self-start"
          disabled={evento.isPending || !nota.trim()}
        >
          {t('aggiungiNota')}
        </Pulsante>
      </form>
      <label className={classi(classeLink, 'cursor-pointer')}>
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
    </section>
  );
}

function Chiusura({
  e,
  tenantId,
  sedeId,
}: {
  e: DettaglioEmergenza;
  tenantId: string;
  sedeId: string;
}) {
  const { t } = useTranslation('emergenze');
  const { chiudi } = useEmergenze(tenantId, sedeId);
  const [esito, setEsito] = useState('');
  function invia(ev: FormEvent) {
    ev.preventDefault();
    if (esito.trim()) chiudi.mutate({ id: e.id, d: { esito: esito.trim() } });
  }
  return (
    <section aria-labelledby="chiusura-emergenza" className={classi(classeScheda, 'print:hidden')}>
      <h2 id="chiusura-emergenza" className="text-titolo-sezione">
        {t('chiudi')}
      </h2>
      {chiudi.error ? <AvvisoErrore errore={chiudi.error} /> : null}
      <form noValidate onSubmit={invia} className="flex flex-col gap-3">
        <Campo
          etichetta={t('esito')}
          value={esito}
          maxLength={2000}
          required
          onChange={(x) => {
            setEsito(x.target.value);
          }}
        />
        <Pulsante type="submit" className="self-start" disabled={chiudi.isPending || !esito.trim()}>
          {t('chiudi')}
        </Pulsante>
      </form>
    </section>
  );
}

/** F-209: un'emergenza con passi, contatti, NC, cronologia, foto, chiusura e stampa. */
export function PaginaEmergenza() {
  const { t } = useTranslation('emergenze');
  const { tenantId, emergenzaId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const dettaglio = useQuery({
    ...queryEmergenza(tenantId, sede?.id ?? '', emergenzaId),
    enabled: Boolean(sede),
  });
  const { evento, chiudi } = useEmergenze(tenantId, sede?.id ?? '');
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.registri.livello ?? 'nessuno');
  const approva = permessi?.registri.approvazione ?? false;
  const e = dettaglio.data;
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
      <Link
        to="/t/$tenantId/emergenze"
        params={{ tenantId }}
        className={classi(classeLink, 'print:hidden')}
      >
        {t('indietro')}
      </Link>
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {chiudi.isSuccess ? <AvvisoOk>{t('chiusaOk')}</AvvisoOk> : null}
      {e && sede ? (
        <div className="flex flex-col gap-4 print:visible print:absolute print:inset-x-0 print:top-0">
          <section aria-label={t('report')} className={classeScheda}>
            <h2 className="flex flex-wrap items-center gap-2 text-titolo-sezione">
              {e.nomeTipo}
              {e.chiusaIl ? (
                <Badge tono="neutro">{t('chiusa')}</Badge>
              ) : (
                <Badge tono="critico">{t('inCorso')}</Badge>
              )}
            </h2>
            <p>{e.motivo}</p>
            <p className="text-sm text-neutro-600">
              {t('attivataDa', { nome: e.attivataDa, quando: quando(e.attivataIl) })}
            </p>
            {e.chiusaIl && e.chiusaDa ? (
              <p className="text-sm text-neutro-600">
                {t('chiusaDa', { nome: e.chiusaDa, quando: quando(e.chiusaIl) })}
                {e.esito ? ` · ${e.esito}` : ''}
              </p>
            ) : null}
            {e.ncId && e.ncCodice ? (
              <>
                <Link
                  to="/t/$tenantId/nc/$ncId"
                  params={{ tenantId, ncId: e.ncId }}
                  className={classeLink}
                >
                  {t('nc', { codice: e.ncCodice })}
                </Link>
                <p className="text-sm text-neutro-600 print:hidden">{t('ncAiuto')}</p>
              </>
            ) : null}
            {e.tracciabilita && !e.chiusaIl ? (
              <Link
                to="/t/$tenantId/tracciabilita/clienti"
                params={{ tenantId }}
                className={classi(classeLink, 'print:hidden')}
              >
                {t('tracciabilita')}
              </Link>
            ) : null}
          </section>
          {e.contatti ? (
            <section aria-labelledby="contatti-emergenza" className={classeScheda}>
              <h2 id="contatti-emergenza" className="text-titolo-sezione">
                {t('contatti')}
              </h2>
              <p className="whitespace-pre-line">{e.contatti}</p>
            </section>
          ) : null}
          <Passi
            e={e}
            scrive={scrive}
            inCorso={evento.isPending}
            segna={(passo) => {
              evento.mutate({ id: e.id, d: { tipo: 'passo', passo, testo: null } });
            }}
          />
          {scrive && !e.chiusaIl ? <Azioni e={e} tenantId={tenantId} sedeId={sede.id} /> : null}
          <Timeline e={e} tenantId={tenantId} />
          {approva && !e.chiusaIl ? <Chiusura e={e} tenantId={tenantId} sedeId={sede.id} /> : null}
          <Pulsante
            variante="secondario"
            className="self-start print:hidden"
            onClick={() => {
              document.body.classList.add(CLASSE_BODY_STAMPA);
              try {
                window.print();
              } finally {
                document.body.classList.remove(CLASSE_BODY_STAMPA);
              }
            }}
          >
            {t('stampa')}
          </Pulsante>
        </div>
      ) : null}
    </ContenitorePagina>
  );
}
