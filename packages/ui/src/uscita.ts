/** Durata della chiusura: più corta dell'apertura (240 ms), chi chiude ha già finito. */
const DURATA = 180;
const ACCELERA = 'cubic-bezier(0.4, 0, 1, 1)';

/** Mezzi per animare: mancano in jsdom, e chi chiede meno movimento non vuole l'uscita. */
const puoAnimare = (d: HTMLElement) =>
  typeof d.animate === 'function' &&
  typeof window.matchMedia === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * F-270: chiusura animata del pannello laterale e della finestra grande. Le pagine li smontano (X,
 * Esc, «Annulla» e dopo il salvataggio), e un elemento smontato sparisce di colpo. Qui l'elemento
 * che React ha appena tolto torna per un momento nella pagina, solo da vedere (inerte, nascosto ai
 * lettori di schermo e trasparente ai clic), esce da dove era entrato e si toglie. Focus e pagina
 * sono già liberi: nessuno aspetta l'animazione.
 *
 * Va chiamata nella pulizia dell'effetto, con l'elemento ancora al suo posto.
 */
export function animaUscita(d: HTMLDialogElement): void {
  if (!puoAnimare(d)) return;
  // Fuori dalla pagina lo scorrimento si azzera: si rimette com'era.
  const scorrimenti = [...d.querySelectorAll('*')]
    .filter((el) => el.scrollTop > 0)
    .map((el) => [el, el.scrollTop] as const);

  queueMicrotask(() => {
    // Ancora al suo posto: non è uno smontaggio (StrictMode prova gli effetti due volte).
    if (d.isConnected) return;
    const velo = document.createElement('div');
    velo.className = 'fixed inset-0 z-50 bg-velo print:hidden';
    for (const el of [d, ...d.querySelectorAll('[id]')]) el.removeAttribute('id');
    for (const el of [velo, d]) {
      el.inert = true;
      el.setAttribute('aria-hidden', 'true');
      el.style.pointerEvents = 'none';
    }
    d.style.animation = 'none';
    d.style.zIndex = '51';
    d.setAttribute('open', '');
    document.body.append(velo, d);
    for (const [el, alto] of scorrimenti) el.scrollTop = alto;

    const daDesktop = window.matchMedia('(min-width: 48rem)').matches;
    const tempi = { duration: DURATA, easing: ACCELERA, fill: 'forwards' } as const;
    velo.animate({ opacity: [1, 0] }, tempi);
    // Sul telefono tutto esce dal basso; su desktop il pannello da destra, la finestra sul posto.
    d.animate(
      !daDesktop
        ? { transform: ['none', 'translateY(100%)'] }
        : d.dataset['uscita'] === 'centro'
          ? { opacity: [1, 0], transform: ['none', 'translateY(8px)'] }
          : { transform: ['none', 'translateX(calc(100% + 0.75rem))'] },
      tempi,
    );
    // Un timer e non la fine dell'animazione: in una scheda nascosta quella può non arrivare.
    setTimeout(() => {
      velo.remove();
      d.remove();
    }, DURATA);
  });
}
