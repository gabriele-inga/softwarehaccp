import { classi, Pulsante, useFinestraModale } from '@haccp/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useRouterState } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client.js';
import { queryContesto, querySessione } from '../api/query.js';
import { TestoConNomi } from '../componenti/TestoConNomi.js';
import { useDesktop } from '../componenti/useDesktop.js';
import type { ContestoMenu } from '../menu.js';
import { schermataAvvioAperta } from '../schermata-avvio.js';
import { giriPerArea, passiDi, type Bersaglio, type PassoGiro } from './giri.js';
import { daEvidenziare, postoScheda, type Riquadro } from './posto.js';
import { avviaGiro, chiudiGiro, useStatoGiro, vaiAlPasso, type StatoGiro } from './stato.js';

/** Ogni quanto si rimisura l'elemento: la pagina si carica, scorre, cambia larghezza. */
const MISURA_MS = 120;
/** Per quanto tempo, da inizio passo, si riporta in vista un elemento che la pagina sposta. */
const RICERCA_MS = 2500;

/** Gli elementi a schermo con quel nome (uno solo per nome: il primo che si vede davvero). */
function trova(bersagli: readonly Bersaglio[]): HTMLElement[] {
  return bersagli.flatMap((nome) => {
    const candidati = [...document.querySelectorAll<HTMLElement>(`[data-giro="${nome}"]`)];
    // Poche pagine hanno un titolo fatto a mano, senza `IntestazionePagina`.
    if (nome === 'intestazione') {
      candidati.push(...document.querySelectorAll<HTMLElement>('main h1'));
    }
    const visto = candidati.find((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !e.closest('dialog');
    });
    return visto ? [visto] : [];
  });
}

const vista = () => ({
  larghezza: document.documentElement.clientWidth,
  altezza: window.innerHeight,
});

/** Le barre fisse coprono la pagina: il suo contenuto si vede solo tra quella in alto e quella in basso. */
function spazioPagina(): { alto: number; basso: number } {
  const sopra = document.querySelector('header.sticky')?.getBoundingClientRect();
  const sotto = document.querySelector('[data-testid="barra-inferiore"]')?.getBoundingClientRect();
  return {
    alto: sopra?.bottom ?? 0,
    basso: sotto && sotto.height > 0 ? sotto.top : window.innerHeight,
  };
}

/** Riporta in vista un elemento della pagina; quelli fissi (menu, barre) ci sono già. */
function mostra(elemento: HTMLElement): void {
  if (!elemento.closest('main')) return;
  const r = elemento.getBoundingClientRect();
  const { alto, basso } = spazioPagina();
  if (r.top >= alto && r.bottom <= basso) return;
  // Un elemento alto parte dal suo inizio, uno basso sta in mezzo.
  const salto =
    r.height > (basso - alto) / 2 ? r.top - alto - 12 : (r.top + r.bottom - alto - basso) / 2;
  window.scrollBy({ top: salto });
}

/** La parte di un elemento che si vede davvero, tolta quella sotto le barre fisse. */
function inVista(elemento: HTMLElement): Riquadro {
  const r = elemento.getBoundingClientRect();
  if (!elemento.closest('main')) {
    return { x: r.left, y: r.top, larghezza: r.width, altezza: r.height };
  }
  const { alto, basso } = spazioPagina();
  const y = Math.max(r.top, alto + 6);
  return { x: r.left, y, larghezza: r.width, altezza: Math.min(r.bottom, basso - 6) - y };
}

/** Segue gli elementi del passo: il loro riquadro sullo schermo, o `null` finché non ci sono. */
function useEvidenza(passo: PassoGiro, arrivati: boolean): Riquadro | null {
  const [misurato, setMisurato] = useState<{ id: string; riquadro: Riquadro | null }>();
  const { id, bersagli } = passo;
  useLayoutEffect(() => {
    if (!arrivati || bersagli.length === 0) return;
    const inizio = performance.now();
    const misura = () => {
      const elementi = trova(bersagli);
      if (elementi[0] && performance.now() - inizio < RICERCA_MS) mostra(elementi[0]);
      const riquadro = daEvidenziare(elementi.map(inVista), vista());
      const nuovo = { id, riquadro };
      setMisurato((v) => (JSON.stringify(v) === JSON.stringify(nuovo) ? v : nuovo));
    };
    misura();
    const ogni = setInterval(misura, MISURA_MS);
    window.addEventListener('resize', misura);
    window.addEventListener('scroll', misura, { passive: true, capture: true });
    return () => {
      clearInterval(ogni);
      window.removeEventListener('resize', misura);
      window.removeEventListener('scroll', misura, { capture: true });
    };
  }, [id, bersagli, arrivati]);
  return arrivati && misurato?.id === id ? misurato.riquadro : null;
}

/**
 * Un giro aperto. È un `<dialog>` modale trasparente: la pagina vera resta in vista sotto, ma
 * inerte, così tastiera e lettori di schermo restano sulla spiegazione. Il buio è l'ombra del
 * riquadro che sta intorno all'elemento; se l'elemento non c'è, la scheda sta al centro e il giro
 * va avanti lo stesso.
 */
function GiroAperto({
  tenantId,
  stato,
  contesto,
  passi,
  passo,
}: {
  tenantId: string;
  stato: StatoGiro;
  contesto: ContestoMenu;
  passi: readonly PassoGiro[];
  passo: PassoGiro;
}) {
  const { t } = useTranslation('giro');
  const router = useRouter();
  const queryClient = useQueryClient();
  const percorso = useRouterState({ select: (s) => senzaBarraFinale(s.location.pathname) });
  const daFare = useQuery(querySessione).data?.giroDaFare === true;
  const ref = useFinestraModale(true);
  const scheda = useRef<HTMLDivElement>(null);
  const id = useId();

  const indice = passi.indexOf(passo);
  const ultimo = indice === passi.length - 1;
  const primo = indice === 0;
  const destinazione = passo.pagina?.replace('$tenantId', tenantId);

  // Apre la pagina del passo. Nella cronologia resta una voce sola, non una per passo.
  const spostato = useRef(false);
  useEffect(() => {
    if (!destinazione || senzaBarraFinale(router.state.location.pathname) === destinazione) return;
    router.history[spostato.current ? 'replace' : 'push'](destinazione);
    spostato.current = true;
  }, [destinazione, router]);

  const riquadro = useEvidenza(passo, !destinazione || percorso === destinazione);

  // La scheda si sposta dopo aver misurato quanto è alta con il suo testo.
  useLayoutEffect(() => {
    const s = scheda.current;
    if (!s) return;
    const sistema = () => {
      const misura = { larghezza: s.offsetWidth, altezza: s.offsetHeight };
      const { x, y } = postoScheda(riquadro, misura, vista());
      s.style.setProperty('--giro-x', `${String(Math.round(x))}px`);
      s.style.setProperty('--giro-y', `${String(Math.round(y))}px`);
    };
    sistema();
    window.addEventListener('resize', sistema);
    return () => {
      window.removeEventListener('resize', sistema);
    };
  }, [riquadro, passo.id]);

  // A ogni passo il focus va alla scheda: il lettore di schermo ne legge titolo e testo.
  useEffect(() => {
    scheda.current?.focus({ preventScroll: true });
  }, [passo.id]);

  /** Finito o saltato: non riparte più da solo. Se la rete manca ci si riprova al prossimo accesso. */
  const segna = () => {
    if (stato.giro !== 'iniziale' || !daFare) return;
    queryClient.setQueryData(querySessione.queryKey, (s) => (s ? { ...s, giroDaFare: false } : s));
    api.post('/me/giro-iniziale').catch(() => undefined);
  };
  const esci = () => {
    segna();
    chiudiGiro();
    if (router.state.location.href !== stato.partenza) {
      router.history[spostato.current ? 'replace' : 'push'](stato.partenza);
    }
  };
  const avanti = () => {
    if (ultimo) esci();
    else vaiAlPasso(indice + 1);
  };
  const indietro = () => {
    if (!primo) vaiAlPasso(indice - 1);
  };
  const altri = ultimo ? giriPerArea(contesto).filter((g) => g !== stato.giro) : [];

  return (
    <dialog
      ref={ref}
      aria-label={t(`giri.${stato.giro}`)}
      aria-modal="true"
      data-testid="giro-guidato"
      onCancel={(e) => {
        e.preventDefault();
        esci();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          esci();
        } else if (e.key === 'ArrowRight' || (e.key === 'Enter' && e.target === scheda.current)) {
          // L'ultimo passo si chiude solo con «Fine».
          e.preventDefault();
          if (!ultimo) avanti();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          indietro();
        }
      }}
      className={classi(
        'fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden p-0 text-neutro-900 backdrop:bg-transparent print:hidden',
        riquadro ? 'bg-transparent' : 'bg-velo-giro',
      )}
    >
      {riquadro ? (
        <span
          aria-hidden="true"
          data-testid="giro-evidenza"
          className="pointer-events-none absolute rounded-lg shadow-[0_0_0_3px_var(--color-dato-alto),0_0_0_200vmax_var(--color-velo-giro)] transition-[left,top,width,height] duration-200 ease-uscita motion-reduce:transition-none forced-colors:border-4"
          style={{
            left: riquadro.x,
            top: riquadro.y,
            width: riquadro.larghezza,
            height: riquadro.altezza,
          }}
        />
      ) : null}
      <div
        ref={scheda}
        role="group"
        tabIndex={-1}
        aria-labelledby={`${id}-titolo`}
        aria-describedby={`${id}-testo`}
        className="absolute top-[var(--giro-y,1rem)] left-[var(--giro-x,1rem)] flex max-h-[calc(100dvh-1.5rem)] w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-3 overflow-y-auto rounded-xl bg-superficie p-4 shadow-pannello outline-none"
      >
        <div className="flex items-start gap-2">
          <h2 id={`${id}-titolo`} className="min-w-0 flex-1 pt-1 text-titolo-sezione">
            <TestoConNomi>{t(`passi.${passo.id}.titolo`)}</TestoConNomi>
          </h2>
          <button
            type="button"
            aria-label={t('interrompi')}
            onClick={esci}
            className="-mt-2 -mr-2 flex size-tocco shrink-0 items-center justify-center rounded-md text-neutro-600 hover:bg-primario-tenue hover:text-neutro-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento md:size-10"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <p id={`${id}-testo`} className="text-neutro-700">
          <TestoConNomi>{t(`passi.${passo.id}.testo`)}</TestoConNomi>
        </p>
        {altri.length > 0 ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold">{t('altriGiri')}</p>
            <ul className="flex flex-wrap gap-2">
              {altri.map((g) => (
                <li key={g}>
                  <Pulsante
                    variante="secondario"
                    onClick={() => {
                      segna();
                      avviaGiro(g, stato.partenza);
                    }}
                  >
                    {t(`aree.${g}`)}
                  </Pulsante>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto text-sm text-neutro-600 tabular-nums">
            {t('passo', { n: indice + 1, totale: passi.length })}
          </p>
          {primo ? (
            <Pulsante variante="fantasma" onClick={esci}>
              {t('salta')}
            </Pulsante>
          ) : (
            <Pulsante variante="fantasma" onClick={indietro}>
              {t('indietro')}
            </Pulsante>
          )}
          <Pulsante onClick={avanti}>
            {ultimo ? t('fine') : primo ? t('inizia') : t('avanti')}
          </Pulsante>
        </div>
      </div>
    </dialog>
  );
}

/** F-404 (collaudo B-28): «/t/ID/» e «/t/ID» sono la stessa pagina. */
function senzaBarraFinale(percorso: string): string {
  return percorso.length > 1 ? percorso.replace(/\/+$/, '') : percorso;
}

/**
 * Fa partire il giro iniziale la prima volta che l'utente arriva sulla pagina iniziale di
 * un'azienda pronta: finito il caricamento, senza finestre aperte. Un'azienda appena creata passa
 * prima dall'avvio guidato (F-025), che ha un altro indirizzo.
 */
function usePartenzaDaSola(tenantId: string, pronta: boolean) {
  const router = useRouter();
  const percorso = useRouterState({ select: (s) => senzaBarraFinale(s.location.pathname) });
  const daFare = useQuery(querySessione).data?.giroDaFare === true;
  const parte = pronta && daFare && percorso === `/t/${tenantId}`;
  useEffect(() => {
    if (!parte) return;
    const attesa = setInterval(() => {
      if (
        router.state.status !== 'idle' ||
        router.state.location.search.finestra !== undefined ||
        schermataAvvioAperta() ||
        document.querySelector('[data-testid="inizio-in-caricamento"], dialog[open]') ||
        !document.querySelector('main h1')
      ) {
        return;
      }
      clearInterval(attesa);
      avviaGiro('iniziale', router.state.location.href);
    }, 300);
    return () => {
      clearInterval(attesa);
    };
  }, [parte, router]);
}

/** F-277: il percorso guidato, montato una volta sola dalla shell dell'azienda. */
export function GiroGuidato({ tenantId }: { tenantId: string }) {
  const stato = useStatoGiro();
  const computer = useDesktop();
  const contesto = useQuery(queryContesto(tenantId)).data;
  usePartenzaDaSola(tenantId, contesto !== undefined && stato === null);
  // Uscendo dall'azienda (Esci, sessione scaduta) il giro non resta aperto per chi entra dopo.
  useEffect(() => chiudiGiro, []);
  if (!stato || !contesto) return null;
  const passi = passiDi(stato.giro, contesto, computer);
  const passo = passi[Math.min(stato.indice, passi.length - 1)];
  if (!passo) return null;
  return (
    <GiroAperto
      key={stato.giro}
      tenantId={tenantId}
      stato={stato}
      contesto={contesto}
      passi={passi}
      passo={passo}
    />
  );
}
