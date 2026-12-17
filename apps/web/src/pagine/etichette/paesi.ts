const nomi = new Intl.DisplayNames('it', { type: 'region' });

/** Nome italiano di un paese dal suo codice ISO (o «EU»). */
export const nomePaese = (codice: string) => nomi.of(codice) ?? codice;
