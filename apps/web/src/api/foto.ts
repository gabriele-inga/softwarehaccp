/** Parametro tecnico (non HACCP): lato massimo delle foto dopo la compressione, in pixel. */
export const LATO_MAX_FOTO = 1600;

/** Dimensioni ridotte per stare entro `lato` mantenendo le proporzioni (mai ingrandite). */
export function dimensioniRidotte(larghezza: number, altezza: number, lato = LATO_MAX_FOTO) {
  const fattore = Math.min(1, lato / Math.max(larghezza, altezza));
  return { larghezza: Math.round(larghezza * fattore), altezza: Math.round(altezza * fattore) };
}

/**
 * Riduzione delle foto prima del caricamento (F-034, estesa da F-278): JPEG entro `LATO_MAX_FOTO`.
 * Resta l'originale se il file non è un'immagine (es. un PDF), se il browser non sa decodificarla
 * o se la versione ridotta non pesa meno.
 */
export async function riduciFoto(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const { larghezza, altezza } = dimensioniRidotte(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = larghezza;
    canvas.height = altezza;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, larghezza, altezza);
    bitmap.close();
    const blob = await new Promise<Blob | null>((ok) => {
      canvas.toBlob(ok, 'image/jpeg', 0.85);
    });
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}
