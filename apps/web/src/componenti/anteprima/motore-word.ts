/**
 * F-237: documenti Word (.docx) convertiti in HTML nel browser con mammoth (solo struttura:
 * titoli, paragrafi, elenchi, tabelle, grassetto/corsivo, immagini come `data:`). Caricato solo
 * all'apertura di un .docx. Il risultato passa SEMPRE da `sanificaHtml` prima di entrare nella
 * pagina. I vecchi .doc non sono convertibili: il visualizzatore propone di scaricarli.
 */
import mammoth from 'mammoth';

export async function wordInHtml(dati: ArrayBuffer): Promise<string> {
  const esito = await mammoth.convertToHtml({ arrayBuffer: dati });
  return esito.value;
}
