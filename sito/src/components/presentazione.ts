/**
 * Motore della pagina Servizi. La posizione di scorrimento è l'unica verità: da lì si ricavano scena,
 * fotogramma e cursore, quindi scorrere a mano o all'indietro funziona senza casi a parte.
 *
 * Stati:
 *   attesa  in cima: il primo scroll verso il basso la fa partire
 *   corre   va avanti da sola; rotella, dito e tasti di scorrimento non hanno effetto
 *   salta   «Salta» o Esc: la scena resta com'è e scivola via mentre sale l'invito
 *   libera  finita, saltata o lasciata: si scorre a mano, e tornando in cima si torna in attesa
 */
type Stato = 'attesa' | 'corre' | 'salta' | 'libera';

interface Tempo {
  x: number;
  y: number;
  clic: boolean;
  durata: number;
}

interface Sequenza {
  fotogrammi: HTMLElement[];
  cornice: HTMLElement;
  cursore: HTMLElement;
  tempi: Tempo[];
  proporzione: number;
  totale: number;
}

interface Scena {
  blocco: HTMLElement;
  testi: HTMLElement;
  software: HTMLElement;
  computer?: Sequenza;
  telefono: Sequenza;
}

const DURATA_AVVIO = 120;
const DURATA_ARRIVO = 1600;
const DURATA_SALTO = 1350;
/** Parte di schermo da scorrere prima della prima scena: la stessa di --avvio nel CSS. */
const QUOTA_AVVIO = 0.05;
/** Barra di scorrimento trascinata: dopo questo silenzio si riparte da dove è stata lasciata. */
const QUIETE = 300;
/** Se il movimento si inceppa per questo tempo, lo scorrimento torna a chi guarda. */
const INCEPPATA = 1000;
const ATTESA_IMMAGINE = 4000;
/** Sotto questa altezza la schermata non si legge: meglio le scene una sotto l'altra. */
const ALTEZZA_MINIMA = 240;

const morbido = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
/** Scrive solo i valori cambiati: a ogni fotogramma quasi tutto resta com'era. */
const scrivi = (e: HTMLElement, nome: string, valore: string) => {
  if (e.style.getPropertyValue(nome) !== valore) e.style.setProperty(nome, valore);
};
const limita = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function avviaPresentazione(): void {
  const sezione = document.querySelector<HTMLElement>('.presentazione');
  const palco = sezione?.querySelector<HTMLElement>('.palco');
  const salta = sezione?.querySelector<HTMLAnchorElement>('.alla-demo');
  const inizio = sezione?.querySelector<HTMLElement>('.inizio');
  const invito = document.getElementById('titolo-invito')?.closest<HTMLElement>('section');
  if (!sezione || !palco || !salta || !inizio || !invito) return;

  const radice = document.documentElement;
  // Arrivato tardi, con chi guarda già tra le scene impilate: cambiare forma ora gli sposterebbe la pagina.
  if (radice.hasAttribute('data-scene-ferme') && scrollY > 0) return;
  const menoMovimento = matchMedia('(prefers-reduced-motion: reduce)');
  const largo = matchMedia('(width >= 64em)');

  const leggi = (blocco: HTMLElement, tipo: string): Sequenza | undefined => {
    const cornice = blocco.querySelector<HTMLElement>(`[data-tipo="${tipo}"]`);
    if (!cornice) return undefined;
    const { larghezza, altezza, tempi: testo } = cornice.dataset;
    const proporzione = Number(larghezza) / Number(altezza);
    cornice.style.setProperty('--proporzione', String(proporzione));
    const tempi = JSON.parse(testo!) as Tempo[];
    return {
      fotogrammi: [...cornice.querySelectorAll<HTMLElement>('.fotogramma')],
      cornice,
      cursore: cornice.querySelector<HTMLElement>('.cursore')!,
      tempi,
      proporzione,
      totale: tempi.reduce((somma, t) => somma + t.durata, 0),
    };
  };
  const scene: Scena[] = [...sezione.querySelectorAll<HTMLElement>('.scena')].map((blocco) => ({
    blocco,
    testi: blocco.querySelector<HTMLElement>('.testi')!,
    software: blocco.querySelector<HTMLElement>('.software')!,
    computer: leggi(blocco, 'computer'),
    telefono: leggi(blocco, 'telefono')!,
  }));
  sezione.style.setProperty('--scene', String(scene.length));
  const tuttiTesti = [inizio, ...scene.map((s) => s.testi)];
  const sequenza = (s: Scena) => (largo.matches && s.computer) || s.telefono;

  // ---- Misure: tratti di pagina e il tempo che ci vuole ad attraversarli ----
  let tappe: { px: number; ms: number }[] = [];
  let cima = 0;
  let attiva = false;

  const altezzaTesti = () => Math.max(...tuttiTesti.map((t) => t.offsetHeight));

  const misura = () => {
    radice.removeAttribute('data-scene-ferme');
    if (!menoMovimento.matches && getComputedStyle(palco).position === 'sticky') {
      // Su schermi larghi i testi stanno accanto alla schermata; su quelli stretti la spingono, e basta guardare lei.
      const spazio = scene[0]!.software.clientHeight;
      const troppoPiccolo = spazio < ALTEZZA_MINIMA || (largo.matches && altezzaTesti() > spazio + 12);
      radice.toggleAttribute('data-scene-ferme', troppoPiccolo);
    }
    attiva = getComputedStyle(palco).position === 'sticky';
    if (!attiva) return;
    const unita = palco.clientHeight;
    // I testi si muovono come una striscia: il passo è più lungo del più alto, così non si accavallano mai.
    const piuAlto = altezzaTesti();
    scrivi(sezione, '--salita', `${Math.round(largo.matches ? Math.max(piuAlto + 32, unita * 0.45) : piuAlto + 12)}px`);
    const riquadro = invito.getBoundingClientRect();
    cima = sezione.getBoundingClientRect().top + scrollY;
    const px = { avvio: unita * QUOTA_AVVIO, tratto: unita };
    const fineScene = cima + px.avvio + px.tratto * scene.length;
    // Il banner si ferma al centro dello schermo, o sotto la barra se è più alto.
    const sopra = Math.max(92, (innerHeight - riquadro.height) / 2);
    const arrivo = Math.min(riquadro.top + scrollY - sopra, radice.scrollHeight - innerHeight);
    tappe = [
      { px: px.avvio, ms: DURATA_AVVIO },
      ...scene.map((s) => ({ px: px.tratto, ms: sequenza(s).totale })),
      { px: Math.max(1, arrivo - fineScene), ms: DURATA_ARRIVO },
    ];
  };

  const durataTotale = () => tappe.reduce((s, t) => s + t.ms, 0);

  const posizione = (ms: number): number => {
    let y = cima;
    for (const [i, t] of tappe.entries()) {
      if (ms < t.ms) {
        const p = ms / t.ms;
        return y + t.px * (i === tappe.length - 1 ? morbido(p) : p);
      }
      ms -= t.ms;
      y += t.px;
    }
    return y;
  };

  /** Sul banner o più giù: la presentazione è finita. */
  const allaFine = () => scrollY >= posizione(durataTotale()) - 4;

  const tempoDi = (y: number): number => {
    let resto = y - cima;
    let ms = 0;
    for (const [i, t] of tappe.entries()) {
      if (resto < t.px) {
        const p = limita(resto / t.px, 0, 1);
        if (i < tappe.length - 1) return ms + p * t.ms;
        const inverso = p < 0.5 ? Math.cbrt(p / 4) : 1 - Math.cbrt(2 * (1 - p)) / 2;
        return ms + inverso * t.ms;
      }
      resto -= t.px;
      ms += t.ms;
    }
    return ms;
  };

  // ---- Che cosa si vede in una posizione ----
  let mostrata = -2;
  let formaPrima = 0;
  let partita = false;

  const avvicina = (i: number) => {
    const s = scene[i];
    if (!s || s.blocco.dataset.vicina === 'true') return;
    s.blocco.dataset.vicina = 'true';
  };

  const fotogrammaDi = (s: Sequenza, ms: number) => {
    let i = 0;
    while (i < s.tempi.length - 1 && ms >= s.tempi[i]!.durata) ms -= s.tempi[i++]!.durata;
    return { i, ms };
  };

  const partenza = (i: number): { x: number; y: number } => {
    // La mano continua da dove era rimasta, se la schermata ha la stessa forma.
    const qui = scene[i]!;
    const prima = scene[i - 1];
    if (prima && sequenza(prima).proporzione === sequenza(qui).proporzione) return sequenza(prima).tempi.at(-1)!;
    const t = sequenza(qui).tempi[0]!;
    return { x: limita(t.x + (t.x > 50 ? -22 : 22), 8, 92), y: limita(t.y + 26, 8, 88) };
  };

  const disegna = (indice: number, frazione: number) => {
    const s = scene[Math.max(0, indice)]!;
    const q = sequenza(s);
    const { i, ms } = fotogrammaDi(q, frazione * q.totale);
    q.fotogrammi.forEach((f, n) => f.toggleAttribute('data-visto', n <= i));

    const t = q.tempi[i]!;
    const da = i > 0 ? q.tempi[i - 1]! : partenza(Math.max(0, indice));
    const pausa = Math.min(350, t.durata * 0.2);
    const p = morbido(limita((ms - pausa) / Math.min(1000, t.durata * 0.5), 0, 1));
    // Sulla cornice, non sul cursore: la finestra lo segue quando la schermata è più alta di lei.
    scrivi(q.cornice, '--x', (da.x + (t.x - da.x) * p).toFixed(2));
    scrivi(q.cornice, '--y', (da.y + (t.y - da.y) * p).toFixed(2));
    q.cursore.toggleAttribute('data-premuto', t.clic && ms > t.durata - Math.min(260, t.durata * 0.2));
  };

  const applica = () => {
    if (!attiva) return;
    let resto = scrollY - cima - tappe[0]!.px;
    const tratto = tappe[1]!.px;
    const indice = resto < 0 ? -1 : Math.min(scene.length - 1, Math.floor(resto / tratto));
    const frazione = resto < 0 ? 0 : limita(resto / tratto - indice, 0, 1);

    if (indice !== mostrata) {
      const prima = mostrata;
      mostrata = indice;
      palco.dataset.verso = indice >= prima ? 'su' : 'giu';
      tuttiTesti.forEach((t, n) => {
        t.toggleAttribute('data-attiva', n - 1 === indice);
        t.toggleAttribute('data-uscita', n - 1 === prima && prima !== indice);
        t.dataset.dove = n - 1 < indice ? 'sopra' : 'sotto';
      });
      const davanti = scene[Math.max(0, indice)]!;
      palco.toggleAttribute('data-continua', sequenza(davanti).proporzione === formaPrima);
      formaPrima = sequenza(davanti).proporzione;
      scene.forEach((s, n) => {
        s.blocco.toggleAttribute('data-attiva', n === indice);
        s.software.toggleAttribute('data-attiva', n === Math.max(0, indice));
      });
    }
    if (partita || indice >= 0) [indice, indice + 1, indice - 1].forEach(avvicina);
    palco.toggleAttribute('data-finita', scrollY > cima + tappe[0]!.px + tratto * scene.length + 4);
    disegna(indice, frazione);
  };

  // ---- Movimento automatico ----
  let stato: Stato = 'attesa';
  let ms = 0;
  let ultimaY = 0;
  let ultimoIstante = 0;
  let ultimoSpostamento = 0;
  let spostata = false;
  let attesaImmagine = 0;
  let menuAperto = false;
  let ditaGiu = false;

  const libera = () => {
    stato = 'libera';
  };

  /** Lo scorrimento è bloccato solo mentre la pagina si muove davvero: se si inceppa, torna libero da solo. */
  const bloccata = () => (stato === 'corre' || stato === 'salta') && performance.now() - ultimoIstante < INCEPPATA;

  /** Falso se il prossimo fotogramma non è ancora arrivato: la scena aspetta invece di mostrare il vuoto. */
  const immaginePronta = (tempo: number): boolean => {
    let resto = tempo - tappe[0]!.ms;
    if (resto < 0) return true;
    for (const s of scene) {
      const q = sequenza(s);
      if (resto < q.totale) return q.fotogrammi[fotogrammaDi(q, resto).i]!.querySelector('img')!.complete;
      resto -= q.totale;
    }
    return true;
  };

  const fine = () => {
    libera();
    // «Salta» sta per sparire: chi ci era sopra con la tastiera passa all'invito.
    if (document.activeElement === salta) invito.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
  };

  const avanza = (ora: number) => {
    const trascorso = Math.min(250, Math.max(0, ora - ultimoIstante));
    ultimoIstante = ora;
    if (document.hidden || menuAperto) return;
    // La pagina non è dove l'abbiamo lasciata: qualcuno trascina la barra di scorrimento. Si aspetta che la lasci.
    if (Math.abs(scrollY - ultimaY) > 2) {
      spostata = true;
      ultimaY = scrollY;
      ultimoSpostamento = ora;
    }
    if (spostata) {
      if (ditaGiu || ora - ultimoSpostamento < QUIETE) return;
      spostata = false;
      if (allaFine()) return fine();
      ms = tempoDi(scrollY);
    }
    if (immaginePronta(ms + trascorso) || attesaImmagine > ATTESA_IMMAGINE) {
      ms += trascorso;
      attesaImmagine = 0;
    } else attesaImmagine += trascorso;
    scrollTo({ top: posizione(ms), behavior: 'instant' });
    ultimaY = scrollY;
    if (ms >= durataTotale()) fine();
  };

  const passo = (ora: number) => {
    if (stato !== 'corre') return;
    try {
      avanza(ora);
    } catch (errore) {
      libera();
      throw errore;
    }
    requestAnimationFrame(passo);
  };

  const parti = () => {
    partita = true;
    misura();
    if (!attiva) return libera();
    ms = tempoDi(scrollY);
    ultimoIstante = performance.now();
    ultimaY = scrollY;
    spostata = false;
    attesaImmagine = 0;
    stato = 'corre';
    applica();
    requestAnimationFrame(passo);
  };

  const vaiAllInvito = () => {
    misura();
    partita = true;
    stato = 'salta';
    const arrivo = posizione(durataTotale());
    // Le scene che mancano non si vedono passare: si va subito alla fine del palco, che resta fermo sulla scena
    // di adesso, e da lì si scorre piano l'ultimo pezzo.
    const da = Math.max(scrollY, Math.min(arrivo, cima + sezione.offsetHeight - palco.offsetHeight));
    scrollTo({ top: da, behavior: 'instant' });
    invito.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
    const inizioSalto = performance.now();
    ultimoIstante = inizioSalto;
    const scivola = (ora: number) => {
      if (stato !== 'salta') return;
      ultimoIstante = ora;
      const p = limita((ora - inizioSalto) / DURATA_SALTO, 0, 1);
      scrollTo({ top: da + (arrivo - da) * morbido(p), behavior: 'instant' });
      if (p < 1) return void requestAnimationFrame(scivola);
      libera();
      applica();
    };
    requestAnimationFrame(scivola);
  };

  // ---- Gesti: il primo verso il basso fa partire, poi non hanno effetto finché la pagina corre ----
  /** Il menu del telefono scorre per conto suo. */
  const nelMenu = (e: Event) => e.target instanceof Element && !!e.target.closest('[popover]');
  const gesto = (e: Event, giu: boolean) => {
    if (bloccata()) {
      if (e.cancelable) e.preventDefault();
    } else if (attiva && giu && stato === 'attesa') {
      if (e.cancelable) e.preventDefault();
      parti();
    }
  };

  addEventListener(
    'wheel',
    (e) => {
      // Ctrl + rotella ingrandisce; di lato si torna alla pagina prima.
      if (e.ctrlKey || nelMenu(e) || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      gesto(e, e.deltaY > 0);
    },
    { passive: false },
  );

  let dito = { x: 0, y: 0 };
  addEventListener(
    'touchstart',
    (e) => {
      ditaGiu = true;
      dito = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY };
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (e) => {
      // Con due dita si ingrandisce, e nella pagina ingrandita con uno ci si sposta.
      if (e.touches.length > 1 || (window.visualViewport?.scale ?? 1) > 1.01 || nelMenu(e)) return;
      const giu = dito.y - e.touches[0]!.clientY;
      gesto(e, giu > 0 && giu >= Math.abs(dito.x - e.touches[0]!.clientX));
    },
    { passive: false },
  );
  const ditoSu = (e: TouchEvent) => {
    ditaGiu = e.touches.length > 0;
  };
  addEventListener('touchend', ditoSu, { passive: true });
  addEventListener('touchcancel', ditoSu, { passive: true });

  const TASTI_GIU = ['ArrowDown', 'PageDown', ' '];
  const TASTI_SU = ['ArrowUp', 'PageUp', 'Home', 'End'];
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || menuAperto || nelMenu(e)) return;
    if (e.key === 'Escape' && stato === 'corre') return vaiAllInvito();
    // Su un pulsante lo spazio preme, non scorre.
    if (e.key === ' ' && e.target instanceof Element && e.target.closest('button, input, select, textarea')) return;
    const giu = TASTI_GIU.includes(e.key);
    if (giu || TASTI_SU.includes(e.key)) gesto(e, giu && !e.shiftKey);
  });

  // Con Tab si esce dalla presentazione: da lì in poi la pagina non si muove più da sola.
  addEventListener('focusin', (e) => {
    if (stato === 'corre' && e.target instanceof Element && !sezione.contains(e.target) && !e.target.closest('.testata, [popover]')) libera();
  });

  document.getElementById('menu-telefono')?.addEventListener('toggle', (e) => {
    menuAperto = (e as ToggleEvent).newState === 'open';
  });

  let inCoda = false;
  addEventListener(
    'scroll',
    () => {
      if (stato === 'salta') return;
      if (attiva && stato !== 'corre') {
        if (scrollY <= cima + 2) stato = 'attesa';
        else {
          partita = true;
          libera();
        }
      }
      if (inCoda) return;
      inCoda = true;
      requestAnimationFrame(() => {
        inCoda = false;
        applica();
      });
    },
    { passive: true },
  );

  salta.addEventListener('click', (e) => {
    if (!attiva) return;
    e.preventDefault();
    vaiAllInvito();
  });

  // Scheda nascosta: `avanza` si sospende, e al ritorno il tempo riparte da lì.
  document.addEventListener('visibilitychange', () => {
    if (stato === 'corre') ultimoIstante = performance.now();
  });

  // Finestra o carattere cambiati: si resta nello stesso punto della presentazione.
  let larghezza = innerWidth;
  let altezza = palco.clientHeight;
  const rimisura = () => {
    const eraAttiva = attiva;
    const dentro = attiva && scrollY > cima ? tempoDi(scrollY) : 0;
    const totale = attiva ? durataTotale() : 0;
    misura();
    if (attiva && eraAttiva && dentro > 0 && dentro < totale) {
      scrollTo({ top: posizione(stato === 'corre' ? ms : dentro), behavior: 'instant' });
      ultimaY = scrollY;
    }
    if (!attiva) libera();
    else if (stato !== 'corre' && stato !== 'salta') stato = scrollY <= cima + 2 ? 'attesa' : 'libera';
    mostrata = -2;
    applica();
  };
  new ResizeObserver(() => {
    if (innerWidth === larghezza && palco.clientHeight === altezza) return;
    larghezza = innerWidth;
    altezza = palco.clientHeight;
    requestAnimationFrame(rimisura);
  }).observe(palco);
  // Il testo ingrandito fa crescere la colonna dei testi, non il palco.
  let altoInizio = inizio.offsetHeight;
  new ResizeObserver(() => {
    if (!attiva || inizio.offsetHeight === altoInizio) return;
    altoInizio = inizio.offsetHeight;
    requestAnimationFrame(rimisura);
  }).observe(inizio);
  menoMovimento.addEventListener('change', rimisura);
  largo.addEventListener('change', rimisura);

  misura();
  if (!attiva || scrollY > cima + 2) {
    partita = true;
    libera();
  }
  applica();
  sezione.dataset.pronta = '';
}
