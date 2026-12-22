import { formattaData, type Oggi } from '@haccp/shared';
import {
  Badge,
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
  RiquadroIcona,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight, QrCode, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { querySessione } from '../api/query.js';
import { queryPianoPulizie } from '../api/pulizie.js';
import { queryOggi } from '../api/registrazioni.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import { SoloSeConsentita } from '../componenti/SoloSeConsentita.js';
import { useDesktop } from '../componenti/useDesktop.js';
import { Benvenuto } from './cruscotto/Benvenuto.js';
import { SenzaControlli, senzaControlli } from './cruscotto/SenzaControlli.js';
import { dataEstesa } from './cruscotto/saluto.js';
// ── corsia B ──
import { GiacenzeDaControllare } from './giacenze/GiacenzeDaControllare.js';
// ── fine corsia B ──

const rottaOggi = getRouteApi('/t/$tenantId/oggi');

const ora = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

/** F-201: sezione come scheda con titolo, conteggio colorato e righe separate da divisori. */
function Sezione({
  titolo,
  quanti,
  tono,
  giro,
  children,
}: {
  titolo: string;
  quanti: number;
  tono: 'attenzione' | 'critico' | 'successo' | 'neutro';
  /** Nome con cui il giro guidato (F-277) trova la sezione. */
  giro?: string;
  children: ReactNode;
}) {
  return (
    <Scheda spaziatura="nessuno" className="gap-0 overflow-hidden" data-giro={giro}>
      <section aria-label={titolo}>
        <h2 className="flex items-center justify-between gap-2 border-b border-bordo px-4 py-3 text-titolo-sezione">
          {titolo}
          <Badge tono={quanti === 0 ? 'neutro' : tono}>{quanti}</Badge>
        </h2>
        <ElencoRighe>{children}</ElencoRighe>
      </section>
    </Scheda>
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
  const classe = classiRigaElenco;
  const contenuto = (
    <>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="truncate font-medium">{nome}</span>
        <span className="flex flex-wrap items-center gap-2 text-sm">{children}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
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
 * F-262: come pagina iniziale del Dipendente (`inizio`) apre con il saluto e le azioni rapide.
 * F-270: da 1024 px due colonne, a sinistra ciò che resta da fare e a destra il fatto e i controlli
 * a evento; sul telefono l'ordine non cambia.
 */
export function PaginaOggi({
  tenantId,
  sedeId,
  inizio = false,
}: {
  tenantId: string;
  sedeId: string;
  /** È la pagina iniziale dell'azienda (chi non ha il cruscotto): saluto e azioni rapide in testa. */
  inizio?: boolean;
}) {
  const { t } = useTranslation('oggi');
  const desktop = useDesktop();
  const sessione = useQuery(querySessione);
  const oggi = useQuery(queryOggi(tenantId, sedeId));
  const d: Oggi | undefined = oggi.data;
  // F-041: con almeno una voce del piano pulizie da fare ora, si possono segnare insieme.
  const piano = useQuery(queryPianoPulizie(tenantId, sedeId));
  const vociPiano = new Set(piano.data?.voci.map((v) => v.puntoId) ?? []);
  const pulizieOra = d?.daFare.filter((c) => c.inCorso && vociPiano.has(c.puntoId)).length ?? 0;
  const vuoto = senzaControlli(d);

  return (
    <ContenitorePagina larghezza="piena" className="gap-5">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          inizio
            ? dataEstesa(new Date())
            : t('saluto', {
                nome: sessione.data?.utente.nome ?? '',
                data: formattaData(new Date()),
              })
        }
        azioni={
          // Nella pagina iniziale su telefono «Scansiona QR» è il primo dei riquadri qui sotto.
          inizio && !desktop ? null : (
            <Pulsante asChild variante="secondario">
              <Link to="/t/$tenantId/scansiona" params={{ tenantId }}>
                <QrCode aria-hidden="true" className="size-5" />
                {t('scansiona')}
              </Link>
            </Pulsante>
          )
        }
      />
      {inizio ? (
        <Benvenuto
          tenantId={tenantId}
          inAttesa={oggi.isPending}
          numeri={{ daFare: d?.daFare.length, mancati: d?.mancati.length, senzaControlli: vuoto }}
          escluse={['controlli']}
        />
      ) : null}
      {oggi.error ? <AvvisoErrore errore={oggi.error} /> : null}
      {vuoto ? (
        <Scheda>
          <SenzaControlli tenantId={tenantId} sedeId={sedeId} />
        </Scheda>
      ) : null}
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          {/* ── corsia B ── F-146: alimenti etichettati scaduti o in scadenza. */}
          <GiacenzeDaControllare tenantId={tenantId} sedeId={sedeId} />
          {/* ── fine corsia B ── */}
          {pulizieOra > 0 ? (
            <Link
              to="/t/$tenantId/pulizie"
              params={{ tenantId }}
              className="flex min-h-tocco items-center justify-between gap-3 rounded-lg bg-superficie px-4 py-2 font-semibold shadow-scheda hover:bg-superficie-tenue"
            >
              <span className="flex min-w-0 items-center gap-3">
                <RiquadroIcona colore="acciaio" dimensione="piccolo">
                  <Sparkles />
                </RiquadroIcona>
                <span>{t('pulizieInsieme', { count: pulizieOra })}</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 text-accento" />
            </Link>
          ) : null}
          {d ? (
            <>
              <Sezione
                titolo={t('daFare')}
                quanti={d.daFare.length}
                tono="attenzione"
                giro="da-fare"
              >
                {d.daFare.length === 0 ? (
                  <li className="px-4 py-3 text-sm text-neutro-600">{t('nessunoDaFare')}</li>
                ) : null}
                {d.daFare.map((c) => (
                  <Riga key={c.controlloId} tenantId={tenantId} puntoId={c.puntoId} nome={c.nome}>
                    <IndicatoreStato stato="attenzione">
                      {c.inCorso ? t('oraDaFare') : t('piuTardi')}
                    </IndicatoreStato>
                    <span className="text-neutro-600">
                      {t('finestra', { inizio: ora(c.finestraInizio), fine: ora(c.finestraFine) })}
                    </span>
                  </Riga>
                ))}
              </Sezione>
              {d.mancati.length > 0 ? (
                <Sezione titolo={t('mancati')} quanti={d.mancati.length} tono="critico">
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
            </>
          ) : null}
        </div>
        {d ? (
          <div className="flex min-w-0 flex-col gap-5">
            <Sezione titolo={t('fatti')} quanti={d.fatti.length} tono="successo">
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
                  ) : f.esito === 'senza_limite' ? (
                    <IndicatoreStato stato="neutro">{t('senzaLimite')}</IndicatoreStato>
                  ) : (
                    <IndicatoreStato stato="ok">{t('nelLimiti')}</IndicatoreStato>
                  )}
                  <span className="text-neutro-600">
                    {t('eseguito', { ora: ora(f.eseguitaIl) })}
                  </span>
                  {f.tardiva ? <Badge tono="info">{t('tardivo')}</Badge> : null}
                </Riga>
              ))}
            </Sezione>
            {d.aEvento.length > 0 ? (
              <Sezione titolo={t('aEvento')} quanti={d.aEvento.length} tono="neutro">
                {d.aEvento.map((p) => (
                  <Riga key={p.puntoId} tenantId={tenantId} puntoId={p.puntoId} nome={p.nome}>
                    {p.locale ? <span className="text-neutro-600">{p.locale}</span> : null}
                  </Riga>
                ))}
              </Sezione>
            ) : null}
          </div>
        ) : null}
      </div>
    </ContenitorePagina>
  );
}

/** F-072: `/t/$tenantId/oggi`, i controlli di oggi della sede corrente. */
export function PaginaOggiSede() {
  const { tenantId } = rottaOggi.useParams();
  const { sede } = useSedeCorrente(tenantId);
  // F-403 (B-23): chi non può registrare (es. il consulente) legge perché, invece di un 403.
  return sede ? (
    <SoloSeConsentita tenantId={tenantId} pagina="/t/$tenantId/oggi">
      <PaginaOggi tenantId={tenantId} sedeId={sede.id} />
    </SoloSeConsentita>
  ) : null;
}
