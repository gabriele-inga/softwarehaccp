/**
 * F-270: lo stato visibile dei campi di un modulo, nell'ordine in cui compaiono. Serve a capire
 * se un pulsante («Sposta su», «Togli», «Aggiungi riga») ha cambiato i dati: spostare o togliere
 * una riga non fa scattare nessun `change`, ma cambia questa impronta. Dei pulsanti conta solo
 * quanti sono, così vale anche per gli allegati tolti; i pannellini di aiuto non contano.
 */
export function improntaModulo(modulo: HTMLFormElement): string {
  return JSON.stringify(
    [...modulo.elements]
      .filter((el) => !el.closest('[popover]'))
      .map((el) => {
        if (el instanceof HTMLInputElement) {
          return el.type === 'checkbox' || el.type === 'radio'
            ? [el.type, el.value, el.checked]
            : [el.type, el.value];
        }
        if (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
          return [el.type, el.value];
        }
        return el.tagName;
      }),
  );
}
