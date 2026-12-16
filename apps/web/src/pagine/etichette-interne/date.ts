/** Date e numeri delle etichette interne, nel formato stampato. */
export const giorno = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });
export const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });
/** `AAAA-MM-GG` → `GG/MM/AAAA` senza passare dal fuso del dispositivo. */
export const dataBreve = (d: string) => d.split('-').reverse().join('/');
/** Data e ora locali dei registri (`AAAA-MM-GGTHH:mm`) → `GG/MM/AAAA HH:mm`. */
export const dataOraLocale = (d: string) =>
  `${dataBreve(d.slice(0, 10))} ${d.slice(11, 16)}`.trim();
export const gradi = (n: number) => n.toLocaleString('it-IT');
