/**
 * F-270: schermata di caricamento. Si vede aprendo il software (la decide
 * `public/avvio-iniziale.js`, prima che arrivi il codice) e dopo l'accesso. Il disegno sta in
 * `index.html` e `public/avvio.css`; qui ci sono i testi, le spunte e la chiusura.
 *
 * Le tre righe si spuntano quando arrivano davvero sessione, azienda e contenuto della pagina, e
 * al massimo una ogni `PASSO_MS`, così si fa in tempo a leggerle. Alla fine la schermata si
 * richiude nel banner di benvenuto, se c'è. Non trattiene nessuno: un tocco la chiude, e dopo
 * `ATTESA_MASSIMA_MS` lascia il posto alla pagina anche se non ha finito di caricare.
 */
import { schemaContesto, schemaRispostaMe } from '@haccp/shared';
import type { QueryClient } from '@tanstack/react-query';
import { PERCORSI_ACCESSO } from './accesso.js';
import { chiaviQuery } from './api/query.js';
import { i18next } from './i18n/index.js';
import { fasciaOraria } from './pagine/cruscotto/saluto.js';
import type { creaRouter } from './router.js';

/** Banner di benvenuto: dove la schermata si richiude. */
export const ATTRIBUTO_ARRIVO = 'data-arrivo-avvio';
export const PASSO_MS = 320;
export const ATTESA_MASSIMA_MS = 6000;

const ATTRIBUTO = 'data-avvio';
const CONTROLLO_MS = 60;
/** Controlli di fila senza richieste in corso: tra una pagina e la successiva c'è un attimo vuoto. */
const CONTROLLI_QUIETI = 3;
const PASSI = ['accesso', 'azienda', 'controlli'] as const;
const IN_USCITA = 'cubic-bezier(0.16, 1, 0.3, 1)';
const IN_MEZZO = 'cubic-bezier(0.65, 0, 0.2, 1)';

interface Ambiente {
  router: ReturnType<typeof creaRouter>;
  queryClient: QueryClient;
  schermata: HTMLElement;
}
let ambiente: Ambiente | null = null;

const menoMovimento = () =>
  typeof window.matchMedia !== 'function' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Anima, dove il browser sa farlo, e aspetta la fine (anche in una scheda nascosta). */
async function anima(
  el: Element | null,
  passaggi: PropertyIndexedKeyframes,
  duration: number,
  easing: string,
): Promise<void> {
  if (!el || typeof el.animate !== 'function') return;
  el.animate(passaggi, { duration, easing, fill: 'forwards' });
  await new Promise((finito) => setTimeout(finito, duration));
}

/** Da chiamare una volta, all'avvio dell'app: guida la schermata già in vista o la mette via. */
export function preparaSchermataAvvio(router: Ambiente['router'], queryClient: QueryClient): void {
  const schermata = document.getElementById('avvio');
  if (!schermata) return;
  ambiente = { router, queryClient, schermata };
  if (document.documentElement.hasAttribute(ATTRIBUTO)) segui(ambiente, 'apertura');
  else schermata.remove();
}

/** Vero finché la schermata di caricamento copre la pagina (il giro guidato F-277 aspetta). */
export function schermataAvvioAperta(): boolean {
  return document.documentElement.hasAttribute(ATTRIBUTO);
}

/**
 * Dopo un accesso riuscito: la schermata si apre dal pulsante premuto e resta finché la pagina
 * che arriva non ha i suoi dati. La promessa si risolve quando ha coperto tutto: solo allora si
 * cambia pagina, altrimenti la si vedrebbe arrivare sotto il cerchio.
 */
export async function mostraSchermataAvvio(da?: Element | null): Promise<void> {
  if (!ambiente || menoMovimento() || ambiente.schermata.isConnected) return;
  const { schermata } = ambiente;
  document.body.append(schermata);
  document.documentElement.setAttribute(ATTRIBUTO, '');
  const r = da?.getBoundingClientRect();
  const [x, y] = r
    ? [r.left + r.width / 2, r.top + r.height / 2]
    : [window.innerWidth / 2, window.innerHeight / 2];
  const raggio = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  const cerchio = (px: number) =>
    `circle(${String(Math.ceil(px))}px at ${String(x)}px ${String(y)}px)`;
  segui(ambiente, 'accesso');
  await anima(schermata, { clipPath: [cerchio(0), cerchio(raggio)] }, 460, IN_MEZZO);
}

/** Segna le righe man mano che i dati arrivano, poi chiude. */
function segui({ router, queryClient, schermata }: Ambiente, motivo: 'apertura' | 'accesso') {
  const righe = [...schermata.querySelectorAll<HTMLElement>('.avvio-registro li')];
  const nome = schermata.querySelector<HTMLElement>('.avvio-nome');
  const frase = schermata.querySelector<HTMLElement>('.avvio-frase');
  // F-287: il nome del prodotto è il logo in cima (index.html); qui arriva il saluto.
  if (nome) nome.textContent = '';
  if (frase) frase.textContent = i18next.t('schermataAvvio:frase');
  righe.forEach((riga, i) => {
    const voce = riga.querySelector('.avvio-voce');
    const passo = PASSI[i];
    if (voce && passo) voce.textContent = i18next.t(`schermataAvvio:passi.${passo}`);
    riga.dataset['stato'] = i === 0 ? 'in-corso' : '';
  });

  const inizio = performance.now();
  // Dopo l'accesso si aspetta che la schermata si sia aperta.
  let prossimo = inizio + (motivo === 'accesso' ? 420 : 200);
  let fatti = 0;
  let quieti = 0;

  const dentro = () => !PERCORSI_ACCESSO.includes(router.state.location.pathname);
  const salutato = () => {
    const sessione = schemaRispostaMe.safeParse(queryClient.getQueryData(chiaviQuery.sessione));
    const persona = sessione.success ? sessione.data.utente.nome : '';
    if (!nome || !persona || nome.dataset['nome'] === persona) return;
    nome.dataset['nome'] = persona;
    nome.textContent = i18next.t('dashboard:salutoConNome', {
      saluto: i18next.t(`dashboard:saluti.${fasciaOraria(new Date())}`),
      nome: persona,
    });
    void anima(nome, { opacity: [0, 1], transform: ['translateY(8px)', 'none'] }, 320, IN_USCITA);
  };
  const azienda = () =>
    queryClient
      .getQueriesData({ predicate: ({ queryKey: k }) => k[0] === 't' && k[2] === 'contesto' })
      .some(([, dati]) => schemaContesto.safeParse(dati).success);

  const termina = () => {
    clearInterval(controllo);
    schermata.removeEventListener('pointerdown', termina);
    void chiudi(schermata);
  };
  const controllo = setInterval(() => {
    const ora = performance.now();
    const ferma =
      router.state.status === 'idle' &&
      queryClient.isFetching({ predicate: (q) => q.state.data === undefined }) === 0;
    quieti = ferma ? quieti + 1 : 0;
    const pronta = quieti >= CONTROLLI_QUIETI && (motivo === 'apertura' || dentro());

    // Aperto senza sessione: subito alla pagina di accesso, senza spuntare niente. Con una finestra
    // nell'indirizzo (il profilo da un'email) ci si toglie: la finestra sta comunque sopra.
    const conFinestra = router.state.location.search.finestra !== undefined;
    if ((pronta && !dentro()) || conFinestra || ora - inizio > ATTESA_MASSIMA_MS) {
      termina();
      return;
    }
    salutato();
    if (ora < prossimo) return;
    if (fatti === righe.length) {
      termina();
      return;
    }
    const arrivato = [
      motivo === 'accesso' || Boolean(queryClient.getQueryData(chiaviQuery.sessione)),
      azienda(),
      false,
    ][fatti];
    if (!arrivato && !pronta) return;
    const riga = righe[fatti];
    if (riga) riga.dataset['stato'] = 'fatto';
    fatti += 1;
    const seguente = righe[fatti];
    if (seguente) seguente.dataset['stato'] = 'in-corso';
    prossimo = ora + PASSO_MS;
  }, CONTROLLO_MS);
  schermata.addEventListener('pointerdown', termina);
}

/** Si richiude nel banner di benvenuto, se è in vista; altrove si dissolve sulla pagina. */
async function chiudi(schermata: HTMLElement): Promise<void> {
  const arrivo = document.querySelector(`[${ATTRIBUTO_ARRIVO}]`)?.getBoundingClientRect();
  schermata.style.pointerEvents = 'none';
  const centro = schermata.querySelector('.avvio-centro');
  if (arrivo && arrivo.width > 0 && arrivo.top >= 0 && arrivo.bottom <= window.innerHeight) {
    const bordi = [
      arrivo.top,
      window.innerWidth - arrivo.right,
      window.innerHeight - arrivo.bottom,
      arrivo.left,
    ].map((px) => `${String(Math.round(px))}px`);
    void anima(centro, { opacity: [1, 0], transform: ['none', 'scale(0.96)'] }, 200, 'ease-out');
    await anima(
      schermata,
      { clipPath: ['inset(0px round 0px)', `inset(${bordi.join(' ')} round 18px)`] },
      560,
      IN_MEZZO,
    );
    await anima(schermata, { opacity: [1, 0] }, 180, 'ease-out');
  } else {
    await anima(schermata, { opacity: [1, 0] }, 260, 'ease-out');
  }
  document.documentElement.removeAttribute(ATTRIBUTO);
  schermata.remove();
  // Pronta per il prossimo accesso.
  for (const a of schermata.getAnimations?.({ subtree: true }) ?? []) a.cancel();
  schermata.style.pointerEvents = '';
  const nome = schermata.querySelector<HTMLElement>('.avvio-nome');
  if (nome) delete nome.dataset['nome'];
}
