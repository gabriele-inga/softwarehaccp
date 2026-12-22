import {
  CampoTesto,
  classi,
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  RiquadroIcona,
  Scheletro,
  type ColoreRiquadro,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useRouter } from '@tanstack/react-router';
import { ChevronRight, CircleHelp, HardDrive, Scale, type LucideIcon } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { schemaSpazioFile } from '@haccp/shared';
import { api } from '../api/client.js';
import { queryContesto } from '../api/query.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import { LinkFinestra } from '../componenti/FinestraProgramma.js';
import { corrispondePagina, SINONIMI_PAGINA } from '../componenti/ricerca-pagine.js';
import { RigheGiri } from '../giro/RigheGiri.js';
import { avviaGiro } from '../giro/stato.js';
import { gruppiVisibili, sezioniVisibili, type IdGruppo, type PaginaMenu } from '../menu.js';

const rotta = getRouteApi('/t/$tenantId/altro');

/** Le pagine del menu hanno solo `$tenantId` come parametro: al `Link` basta un percorso tipo. */
type PercorsoAzienda = '/t/$tenantId/altro';

/** Dimensione leggibile in italiano (KB, MB, GB). */
export function dimensione(byte: number): string {
  const unita = ['byte', 'KB', 'MB', 'GB'] as const;
  let v = byte;
  let i = 0;
  while (v >= 1024 && i < unita.length - 1) {
    v /= 1024;
    i++;
  }
  const testo = new Intl.NumberFormat('it-IT', { maximumFractionDigits: i === 0 ? 0 : 1 }).format(
    v,
  );
  return `${testo} ${unita[i] ?? 'GB'}`;
}

/**
 * Colore del riquadro di ogni argomento delle impostazioni: dice di che cosa si parla, non come
 * sta (linee guida §6).
 */
const COLORE_GRUPPO: Record<IdGruppo, ColoreRiquadro> = {
  azienda: 'acciaio',
  sedi: 'acciaio',
  persone: 'azzurro',
  registri: 'azzurro',
  fornitori: 'acciaio',
  nc: 'rosso',
  notifiche: 'ambra',
  documentiLotti: 'acciaio',
};

interface Riga {
  to: PaginaMenu['to'];
  nome: string;
  /** Icona della voce, nelle card che mescolano più voci (le sezioni del menu). */
  Icona?: LucideIcon;
  /** Pagina che su desktop è già una voce della barra laterale: lì non si ripete. */
  inBarraLaterale: boolean;
}

/** Card di un argomento: intestazione (con il riquadro dell'icona), poi le pagine come righe. */
function CardPagine({
  tenantId,
  titolo,
  descrizione,
  intestazione,
  righe,
  className,
}: {
  tenantId: string;
  titolo: string;
  descrizione?: string | undefined;
  /** Riquadro dell'icona dell'argomento (le card delle sezioni non lo hanno: l'icona è per riga). */
  intestazione?: ReactNode;
  righe: readonly Riga[];
  className?: string | undefined;
}) {
  const idTitolo = useId();
  return (
    <section
      aria-labelledby={idTitolo}
      className={classi(
        'flex min-w-0 flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda',
        className,
      )}
    >
      <header className="flex items-start gap-3 px-4 pt-4 pb-3">
        {intestazione}
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 id={idTitolo} className="text-titolo-scheda">
            {titolo}
          </h3>
          {descrizione ? <p className="text-sm text-neutro-600">{descrizione}</p> : null}
        </div>
      </header>
      <ElencoRighe className="border-t border-primario/10">
        {righe.map(({ to, nome, Icona, inBarraLaterale }) => (
          <li key={to} className={classi(inBarraLaterale && 'md:hidden')}>
            <Link
              to={to as PercorsoAzienda}
              params={{ tenantId }}
              className={classi(classiRigaElenco, 'md:min-h-11')}
            >
              <span className="flex min-w-0 items-center gap-3">
                {Icona ? (
                  <RiquadroIcona dimensione="piccolo">
                    <Icona />
                  </RiquadroIcona>
                ) : null}
                <span className="min-w-0 font-medium">{nome}</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
            </Link>
          </li>
        ))}
      </ElencoRighe>
    </section>
  );
}

/** Sagoma di una card mentre arriva il contesto dell'azienda (ruolo e permessi). */
function CardInAttesa() {
  return (
    <div className="flex flex-col gap-4 rounded-lg bg-superficie p-4 shadow-scheda">
      <div className="flex items-center gap-3">
        <Scheletro className="size-11 rounded-md" />
        <div className="flex flex-1 flex-col gap-2">
          <Scheletro className="h-4 w-2/5" />
          <Scheletro className="h-3 w-4/5" />
        </div>
      </div>
      <Scheletro className="h-4 w-3/5" />
      <Scheletro className="h-4 w-1/2" />
    </div>
  );
}

/**
 * «Menu» (F-261, prima «Altro»; a card da F-265): tutte le pagine dell'azienda consentite dal
 * ruolo. Prima le pagine nelle stesse sezioni della barra laterale (su telefono è il menu
 * completo, su desktop resta ciò che la barra non elenca), poi le impostazioni: una card per
 * argomento con le sue pagine. Le cose personali (profilo, uscita) sono nel menu del profilo.
 */
export function PaginaAltro() {
  const { t } = useTranslation(['altro', 'menu', 'legale', 'giro', 'ricerca']);
  const { tenantId } = rotta.useParams();
  const router = useRouter();
  const idCerca = useId();
  const idPagine = useId();
  const idImpostazioni = useId();
  const idSpazio = useId();
  const idLegali = useId();
  const idAiuto = useId();
  const [filtro, setFiltro] = useState('');
  const contesto = useQuery(queryContesto(tenantId));
  // F-132: spazio dei file dell'azienda rispetto al limite del piano.
  const spazio = useQuery({
    queryKey: ['t', tenantId, 'file', 'spazio'],
    queryFn: ({ signal }) =>
      api.get(`/t/${encodeURIComponent(tenantId)}/file/spazio`, schemaSpazioFile, signal),
  });

  const cercato = filtro.trim();
  // F-404 (collaudo B-10): anche le parole dei clienti della pagina («bolla» trova i DDT).
  const corrisponde = (nome: string, to?: string) => {
    if (cercato === '') return true;
    const chiave = to ? SINONIMI_PAGINA[to] : undefined;
    return corrispondePagina(nome, chiave ? t(`ricerca:sinonimi.${chiave}`) : '', cercato);
  };

  const sezioni = sezioniVisibili(contesto.data)
    .map(({ sezione, voci }) => ({
      id: sezione.id,
      titolo: t(`menu:sezioni.${sezione.id}`),
      righe: voci
        .flatMap(({ voce, pagine }) => {
          const nomeVoce = t(`menu:voci.${voce.id}`).toLocaleLowerCase('it');
          return pagine.map((pagina, i): Riga => {
            const nome = t(pagina.etichetta);
            return {
              to: pagina.to,
              nome,
              Icona: voce.Icona,
              // Solo la pagina che la voce apre, e solo se porta lo stesso nome: «Lotti in
              // giacenza» sotto «Ricevimento e lotti» resta visibile, altrimenti non si
              // saprebbe dove cercarla.
              inBarraLaterale: i === 0 && nomeVoce.includes(nome.toLocaleLowerCase('it')),
            };
          });
        })
        .filter((r) => corrisponde(r.nome, r.to)),
    }))
    .filter((s) => s.righe.length > 0);

  const gruppi = gruppiVisibili(contesto.data)
    .map(({ gruppo, pagine }) => {
      const titolo = t(`menu:gruppi.${gruppo.id}`);
      const righe = pagine.map((pagina): Riga => ({
        to: pagina.to,
        nome: t(pagina.etichetta),
        inBarraLaterale: false,
      }));
      return {
        id: gruppo.id,
        Icona: gruppo.Icona,
        titolo,
        descrizione: t(`menu:descrizioni.${gruppo.id}`),
        // Cercando il nome dell'argomento («persone») si vede tutta la sua card.
        righe: corrisponde(titolo) ? righe : righe.filter((r) => corrisponde(r.nome, r.to)),
      };
    })
    .filter((g) => g.righe.length > 0);

  const legali = (['termini', 'privacy'] as const).filter(
    (p) => corrisponde(t('menu:legaliTitolo')) || corrisponde(t(`legale:${p}`)),
  );

  const conAiuto = [t('menu:aiutoTitolo'), t('menu:profilo.guida'), t('giro:scegli')].some(
    (testo) => corrisponde(testo),
  );

  // Su desktop le sezioni fatte solo di voci della barra laterale non si ripetono.
  const soloBarraLaterale = sezioni.every((s) => s.righe.every((r) => r.inBarraLaterale));
  const usato = spazio.data ? dimensione(spazio.data.usatoByte) : '';
  const limiteByte = spazio.data?.limiteByte ?? null;
  const quota =
    spazio.data && limiteByte !== null && limiteByte > 0
      ? Math.min(100, Math.round((spazio.data.usatoByte / limiteByte) * 100))
      : null;

  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina titolo={t('altro:titolo')} sottotitolo={t('menu:sottotitolo')} />

      <div className="flex max-w-md flex-col gap-1">
        <label htmlFor={idCerca} className="text-sm font-medium">
          {t('menu:cerca')}
        </label>
        <CampoTesto
          id={idCerca}
          type="search"
          value={filtro}
          onChange={(e) => {
            setFiltro(e.currentTarget.value);
          }}
        />
      </div>

      {contesto.error ? <AvvisoErrore errore={contesto.error} /> : null}
      {contesto.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
          <span className="sr-only">{t('menu:caricamento')}</span>
          {[0, 1, 2].map((i) => (
            <CardInAttesa key={i} />
          ))}
        </div>
      ) : null}

      {contesto.data && sezioni.length === 0 && gruppi.length === 0 ? (
        <p className="text-neutro-600">{t('menu:nessunaPagina')}</p>
      ) : null}

      {sezioni.length > 0 ? (
        <section
          aria-labelledby={idPagine}
          className={classi('flex flex-col gap-3', soloBarraLaterale && 'md:hidden')}
        >
          <h2 id={idPagine} className="px-1 text-titolo-sezione">
            {t('menu:pagineTitolo')}
          </h2>
          <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sezioni.map((s) => (
              <CardPagine
                key={s.id}
                tenantId={tenantId}
                titolo={s.titolo}
                righe={s.righe}
                className={classi(s.righe.every((r) => r.inBarraLaterale) && 'md:hidden')}
              />
            ))}
          </div>
        </section>
      ) : null}

      {gruppi.length > 0 ? (
        <section aria-labelledby={idImpostazioni} className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5 px-1">
            <h2 id={idImpostazioni} className="text-titolo-sezione">
              {t('menu:impostazioni')}
            </h2>
            <p className="text-sm text-neutro-600">{t('menu:impostazioniTesto')}</p>
          </div>
          <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {gruppi.map((g) => (
              <CardPagine
                key={g.id}
                tenantId={tenantId}
                titolo={g.titolo}
                descrizione={g.descrizione}
                intestazione={
                  <RiquadroIcona colore={COLORE_GRUPPO[g.id]} dimensione="grande">
                    <g.Icona />
                  </RiquadroIcona>
                }
                righe={g.righe}
              />
            ))}
          </div>
        </section>
      ) : null}

      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {spazio.data ? (
          <section
            aria-labelledby={idSpazio}
            className="flex items-start gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
          >
            <RiquadroIcona colore="acciaio" dimensione="grande">
              <HardDrive />
            </RiquadroIcona>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <h2 id={idSpazio} className="sr-only">
                {t('menu:spazioTitolo')}
              </h2>
              <p className="text-sm font-medium text-neutro-900">
                {limiteByte === null
                  ? t('altro:spazioSenzaLimite', { usato })
                  : t('altro:spazio', { usato, limite: dimensione(limiteByte) })}
              </p>
              {quota !== null ? (
                <>
                  {/* Decorativa: la quota è scritta nella riga sotto (come le barre del cruscotto). */}
                  <span
                    aria-hidden="true"
                    className="block h-1.5 overflow-hidden rounded-full bg-primario/15"
                  >
                    <span
                      className="block h-full rounded-full bg-linear-to-r from-dato-alto to-dato-basso"
                      style={{ width: `${String(quota)}%` }}
                    />
                  </span>
                  <p className="text-sm text-neutro-600">
                    {quota === 0 && spazio.data.usatoByte > 0
                      ? t('menu:spazioQuotaMinima')
                      : t('menu:spazioQuota', { quota })}
                  </p>
                </>
              ) : null}
            </div>
          </section>
        ) : null}
        {conAiuto ? (
          <section
            aria-labelledby={idAiuto}
            className="flex min-w-0 flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda"
          >
            <header className="flex items-start gap-3 px-4 pt-4 pb-3">
              <RiquadroIcona dimensione="grande">
                <CircleHelp />
              </RiquadroIcona>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2 id={idAiuto} className="text-titolo-scheda">
                  {t('menu:aiutoTitolo')}
                </h2>
                <p className="text-sm text-neutro-600">{t('menu:aiutoTesto')}</p>
              </div>
            </header>
            <ElencoRighe className="border-t border-primario/10">
              <li>
                <LinkFinestra
                  finestra="guida"
                  className={classi(classiRigaElenco, 'font-medium md:min-h-11')}
                >
                  {t('menu:profilo.guida')}
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
                </LinkFinestra>
              </li>
              {/* F-277: i giri guidati, da rifare quando si vuole (anche per mostrare la demo). */}
              <RigheGiri
                tenantId={tenantId}
                onScegli={(giro) => {
                  avviaGiro(giro, router.state.location.href);
                }}
              />
            </ElencoRighe>
          </section>
        ) : null}
        {legali.length > 0 ? (
          // F-270: termini e privacy stanno solo qui, non più in fondo a ogni pagina.
          <section
            aria-labelledby={idLegali}
            className="flex min-w-0 flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda"
          >
            <header className="flex items-start gap-3 px-4 pt-4 pb-3">
              <RiquadroIcona colore="acciaio" dimensione="grande">
                <Scale />
              </RiquadroIcona>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2 id={idLegali} className="text-titolo-scheda">
                  {t('menu:legaliTitolo')}
                </h2>
                <p className="text-sm text-neutro-600">{t('menu:legaliTesto')}</p>
              </div>
            </header>
            <ElencoRighe className="border-t border-primario/10">
              {legali.map((finestra) => (
                <li key={finestra}>
                  <LinkFinestra
                    finestra={finestra}
                    className={classi(classiRigaElenco, 'font-medium md:min-h-11')}
                  >
                    {t(`legale:${finestra}`)}
                    <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
                  </LinkFinestra>
                </li>
              ))}
            </ElencoRighe>
          </section>
        ) : null}
      </div>
    </ContenitorePagina>
  );
}
