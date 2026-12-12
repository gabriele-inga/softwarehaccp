import { formattaData, type Oggi } from '@haccp/shared';
import { IndicatoreStato } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight, QrCode } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { querySessione } from '../api/query.js';
import { queryPianoPulizie } from '../api/pulizie.js';
import { queryOggi } from '../api/registrazioni.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
// ── corsia B ──
import { GiacenzeDaControllare } from './giacenze/PaginaGiacenze.js';
// ── fine corsia B ──

const rottaOggi = getRouteApi('/t/$tenantId/oggi');

const ora = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

function Sezione({
  titolo,
  quanti,
  children,
}: {
  titolo: string;
  quanti: number;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2" aria-label={titolo}>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-neutro-700">
        {titolo} ({quanti})
      </h2>
      <ul className="flex flex-col gap-2">{children}</ul>
    </section>
  );
}

function Riga({
  tenantId,
  puntoId,
  registrazioneId,
  nome,
  finestra,
  children,
}: {
  tenantId: string;
  puntoId: string;
  /** F-169: controllo mancato, la compilazione è un inserimento tardivo nella sua finestra. */
  finestra?: { inizio: string; fine: string };
  /** Riga di un controllo fatto: porta al dettaglio della registrazione (F-049). */
  registrazioneId?: string;
  nome: string;
  children: ReactNode;
}) {
  const { t } = useTranslation('oggi');
  const classe =
    'flex min-h-tocco items-center justify-between gap-3 rounded-lg bg-white px-4 py-2 hover:bg-neutro-100';
  const contenuto = (
    <>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="truncate font-medium">{nome}</span>
        <span className="flex flex-wrap items-center gap-2 text-sm">{children}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
    </>
  );
  return (
    <li>
      {registrazioneId ? (
        <Link
          to="/t/$tenantId/registri/$registrazioneId"
          params={{ tenantId, registrazioneId }}
          aria-label={t('vedi', { nome })}
          className={classe}
        >
          {contenuto}
        </Link>
      ) : (
        <Link
          to="/t/$tenantId/compila/$puntoId"
          params={{ tenantId, puntoId }}
          search={finestra ?? {}}
          aria-label={finestra ? t('registraMancato', { nome }) : t('registra', { nome })}
          className={classe}
        >
          {contenuto}
        </Link>
      )}
    </li>
  );
}

/**
 * F-032: controlli di oggi della sede corrente (docs/07 W-01): da fare (giallo), mancati anche di
 * ieri (rosso, inserimento tardivo), fatti (verde o rosso se fuori limite), controlli a evento.
 * Si aggiorna dopo ogni registrazione e ogni minuto.
 */
export function PaginaOggi({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('oggi');
  const sessione = useQuery(querySessione);
  const oggi = useQuery(queryOggi(tenantId, sedeId));
  const d: Oggi | undefined = oggi.data;
  // F-041: con almeno una voce del piano pulizie da fare ora, si possono segnare insieme.
  const piano = useQuery(queryPianoPulizie(tenantId, sedeId));
  const vociPiano = new Set(piano.data?.voci.map((v) => v.puntoId) ?? []);
  const pulizieOra = d?.daFare.filter((c) => c.inCorso && vociPiano.has(c.puntoId)).length ?? 0;
  const vuoto = d && d.daFare.length + d.mancati.length + d.fatti.length + d.aEvento.length === 0;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <header className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">{t('titolo')}</h1>
          <Link
            to="/t/$tenantId/scansiona"
            params={{ tenantId }}
            className="flex min-h-tocco items-center gap-2 rounded-lg border border-neutro-300 bg-white px-3 font-medium"
          >
            <QrCode aria-hidden="true" className="size-5" />
            {t('scansiona')}
          </Link>
        </div>
        <p className="text-neutro-700">
          {t('saluto', { nome: sessione.data?.utente.nome ?? '', data: formattaData(new Date()) })}
        </p>
      </header>
      {oggi.error ? <AvvisoErrore errore={oggi.error} /> : null}
      {vuoto ? <p>{t('nessunaConfigurazione')}</p> : null}
      {/* ── corsia B ── F-146: alimenti etichettati scaduti o in scadenza. */}
      <GiacenzeDaControllare tenantId={tenantId} sedeId={sedeId} />
      {/* ── fine corsia B ── */}
      {pulizieOra > 0 ? (
        <Link
          to="/t/$tenantId/pulizie"
          params={{ tenantId }}
          className="flex min-h-tocco items-center justify-between gap-3 rounded-lg border-2 border-primario bg-white px-4 font-semibold"
        >
          <span>{t('pulizieInsieme', { count: pulizieOra })}</span>
          <ChevronRight aria-hidden="true" className="size-5" />
        </Link>
      ) : null}
      {d ? (
        <>
          <Sezione titolo={t('daFare')} quanti={d.daFare.length}>
            {d.daFare.length === 0 ? (
              <li className="text-neutro-700">{t('nessunoDaFare')}</li>
            ) : null}
            {d.daFare.map((c) => (
              <Riga key={c.controlloId} tenantId={tenantId} puntoId={c.puntoId} nome={c.nome}>
                <IndicatoreStato stato="attenzione">
                  {c.inCorso ? t('oraDaFare') : t('piuTardi')}
                </IndicatoreStato>
                <span>
                  {t('finestra', { inizio: ora(c.finestraInizio), fine: ora(c.finestraFine) })}
                </span>
              </Riga>
            ))}
          </Sezione>
          {d.mancati.length > 0 ? (
            <Sezione titolo={t('mancati')} quanti={d.mancati.length}>
              {d.mancati.map((c) => (
                <Riga
                  key={c.controlloId}
                  tenantId={tenantId}
                  puntoId={c.puntoId}
                  nome={c.nome}
                  finestra={{ inizio: c.finestraInizio, fine: c.finestraFine }}
                >
                  <IndicatoreStato stato="critico">
                    {t('mancatoIl', {
                      quando: `${formattaData(new Date(c.finestraInizio))} ${ora(c.finestraInizio)}`,
                    })}
                  </IndicatoreStato>
                </Riga>
              ))}
            </Sezione>
          ) : null}
          <Sezione titolo={t('fatti')} quanti={d.fatti.length}>
            {d.fatti.map((f) => (
              <Riga
                key={f.registrazioneId}
                tenantId={tenantId}
                puntoId={f.puntoId}
                registrazioneId={f.registrazioneId}
                nome={f.nome}
              >
                {f.esito === 'non_conforme' ? (
                  <IndicatoreStato stato="critico">{t('fuoriLimite')}</IndicatoreStato>
                ) : (
                  <IndicatoreStato stato="ok">{t('nelLimiti')}</IndicatoreStato>
                )}
                <span>{t('eseguito', { ora: ora(f.eseguitaIl) })}</span>
                {f.tardiva ? <span className="text-neutro-700">· {t('tardivo')}</span> : null}
              </Riga>
            ))}
          </Sezione>
          {d.aEvento.length > 0 ? (
            <Sezione titolo={t('aEvento')} quanti={d.aEvento.length}>
              {d.aEvento.map((p) => (
                <Riga key={p.puntoId} tenantId={tenantId} puntoId={p.puntoId} nome={p.nome}>
                  {p.locale ? <span className="text-neutro-700">{p.locale}</span> : null}
                </Riga>
              ))}
            </Sezione>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/** F-072: `/t/$tenantId/oggi`, i controlli di oggi della sede corrente. */
export function PaginaOggiSede() {
  const { tenantId } = rottaOggi.useParams();
  const { sede } = useSedeCorrente(tenantId);
  return sede ? <PaginaOggi tenantId={tenantId} sedeId={sede.id} /> : null;
}
