/**
 * Il token di attivazione arriva nel frammento dell'indirizzo (`…/attiva#<token>`, §6.1): il
 * frammento non viaggia verso il servizio, non finisce nei log né nel `Referer`. La pagina lo
 * legge una volta e lo tiene solo in memoria finché serve.
 */
export function leggiTokenDallIndirizzo(): string {
  return window.location.hash.replace(/^#/, '').trim();
}

/**
 * Toglie il token dall'indirizzo appena letto, così non resta nella cronologia del browser né in
 * un indirizzo copiato. Si può chiamare più volte.
 */
export function togliTokenDallIndirizzo(): void {
  if (window.location.hash === '') return;
  window.history.replaceState(
    window.history.state,
    '',
    window.location.pathname + window.location.search,
  );
}
