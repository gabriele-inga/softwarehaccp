/** Date e ore a schermo, sempre con l'ora di Roma come nelle email di avviso (§6.8). */
const FUSO = 'Europe/Rome';

const formatoOra = new Intl.DateTimeFormat('it-IT', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: FUSO,
});
const formatoDataOra = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: FUSO,
});

/** L'ora (HH:MM) tra `secondi` secondi: per «puoi riprovare alle…». Arrotonda al minuto dopo. */
export function oraTra(secondi: number, adesso = new Date()): string {
  const minuto = 60_000;
  const quando = Math.ceil((adesso.getTime() + secondi * 1000) / minuto) * minuto;
  return formatoOra.format(new Date(quando));
}

/** L'ora (HH:MM) di un istante ISO. */
export function ora(iso: string): string {
  return formatoOra.format(new Date(iso));
}

/** Data e ora (GG/MM/AAAA, HH:MM) di un istante ISO. */
export function dataOra(iso: string): string {
  return formatoDataOra.format(new Date(iso));
}
