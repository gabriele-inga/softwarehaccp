/**
 * Ricarica l'app: riparte dalla versione più recente, all'indirizzo in cui ci si trova. La coda
 * delle registrazioni da inviare resta sul dispositivo (F-037). In un file a parte perché i test
 * possano sostituirla.
 */
export function ricaricaApp(): void {
  window.location.reload();
}
