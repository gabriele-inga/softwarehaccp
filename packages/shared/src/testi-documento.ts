/**
 * F-238 (corsia A): documenti scritti nel software. Il contenuto è un elenco di blocchi
 * (titoli, paragrafi con **grassetto**, elenchi, tabelle, immagini) salvato come JSON validato:
 * mai HTML, quindi niente script per costruzione. Da qui si genera il file Word (.docx) della
 * versione, senza dipendenze: XML WordprocessingML in uno ZIP non compresso.
 */
import { z } from 'zod';
import type { SezioneDocumento } from './modelli-documento.js';

export const MASSIMO_BLOCCHI_TESTO = 500;
const testo = (max: number) => z.string().max(max);

export const schemaBloccoTesto = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('titolo'),
    livello: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    testo: testo(300),
  }),
  z.object({ tipo: z.literal('paragrafo'), testo: testo(5000) }),
  z.object({
    tipo: z.literal('elenco'),
    numerato: z.boolean(),
    voci: z.array(testo(1000)).min(1).max(200),
  }),
  z.object({
    tipo: z.literal('tabella'),
    /** La prima riga è l'intestazione. Righe tutte della stessa lunghezza. */
    righe: z
      .array(z.array(testo(1000)).min(1).max(20))
      .min(1)
      .max(200)
      .refine((r) => r.every((x) => x.length === r[0]?.length), {
        error: 'Le righe della tabella devono avere lo stesso numero di colonne',
      }),
  }),
  z.object({ tipo: z.literal('immagine'), fileId: z.uuid(), didascalia: testo(300) }),
]);
export type BloccoTesto = z.infer<typeof schemaBloccoTesto>;
export type TipoBloccoTesto = BloccoTesto['tipo'];
export const TIPI_BLOCCO_TESTO = ['titolo', 'paragrafo', 'elenco', 'tabella', 'immagine'] as const;

export const schemaContenutoTesto = z.object({
  blocchi: z.array(schemaBloccoTesto).max(MASSIMO_BLOCCHI_TESTO),
});
export type ContenutoTesto = z.infer<typeof schemaContenutoTesto>;

/** Blocco vuoto di un tipo (per l'editor). */
export function bloccoVuoto(tipo: Exclude<TipoBloccoTesto, 'immagine'>): BloccoTesto {
  switch (tipo) {
    case 'titolo':
      return { tipo, livello: 2, testo: '' };
    case 'paragrafo':
      return { tipo, testo: '' };
    case 'elenco':
      return { tipo, numerato: false, voci: [''] };
    case 'tabella':
      return {
        tipo,
        righe: [
          ['', ''],
          ['', ''],
        ],
      };
  }
}

/** File delle immagini usate dal contenuto (da verificare lato server). */
export const fileDelContenuto = (c: ContenutoTesto) => [
  ...new Set(c.blocchi.flatMap((b) => (b.tipo === 'immagine' ? [b.fileId] : []))),
];

/** Paragrafi di un testo (separati da righe vuote), spezzati entro la lunghezza di un blocco. */
function paragrafiDi(testo: string | null | undefined): string[] {
  return (testo ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .flatMap((p) => {
      const parti: string[] = [];
      for (let i = 0; i < p.length; i += 5000) parti.push(p.slice(i, i + 5000));
      return parti;
    });
}

/**
 * F-251: contenuto iniziale dell'editor da un modello di documento (F-164): ogni sezione diventa
 * un titolo con il suo testo; i campi diventano righe «**Etichetta:**» da completare e le
 * tabelle una tabella con le intestazioni e una riga vuota. Nessun valore è precompilato: i
 * modelli della piattaforma sono solo strutturali (Q-115). Oltre il massimo dei blocchi si tronca.
 */
export function contenutoDaModello(sezioni: readonly SezioneDocumento[]): ContenutoTesto {
  const blocchi: BloccoTesto[] = [];
  for (const s of sezioni) {
    blocchi.push({ tipo: 'titolo', livello: 2, testo: s.titolo.slice(0, 300) });
    for (const p of paragrafiDi(s.testo)) blocchi.push({ tipo: 'paragrafo', testo: p });
    for (const c of s.campi) {
      const etichetta = c.etichetta.replaceAll('*', '');
      if (c.tipo === 'tabella' && c.colonne?.length) {
        blocchi.push({ tipo: 'titolo', livello: 3, testo: etichetta });
        blocchi.push({
          tipo: 'tabella',
          righe: [c.colonne.slice(0, 20), c.colonne.slice(0, 20).map(() => '')],
        });
      } else {
        blocchi.push({ tipo: 'paragrafo', testo: `**${etichetta}:** ` });
      }
    }
  }
  return { blocchi: blocchi.slice(0, MASSIMO_BLOCCHI_TESTO) };
}

// ── API ──

export const schemaTestoDocumento = z
  .object({
    documentoId: z.uuid(),
    contenuto: schemaContenutoTesto,
    /** Bozza salvata in automatico e non ancora diventata versione. */
    bozza: schemaContenutoTesto.nullable(),
    bozzaIl: z.iso.datetime({ offset: true }).nullable(),
    versioneId: z.uuid().nullable(),
    aggiornatoIl: z.iso.datetime({ offset: true }),
  })
  .meta({ id: 'TestoDocumento' });
export type TestoDocumento = z.infer<typeof schemaTestoDocumento>;

export const schemaBozzaTesto = z.object({ contenuto: schemaContenutoTesto });
export const schemaSalvaTesto = z.object({
  contenuto: schemaContenutoTesto,
  /** Versione appena creata con il file Word generato da questo contenuto. */
  versioneId: z.uuid(),
});

// ── Testo in linea ──

export interface SegmentoInLinea {
  testo: string;
  grassetto: boolean;
}

/** `**grassetto**` → segmenti; gli asterischi spaiati restano come testo. */
export function segmentiInLinea(t: string): SegmentoInLinea[] {
  const segmenti: SegmentoInLinea[] = [];
  const re = /\*\*(.+?)\*\*/gs;
  let ultimo = 0;
  for (const m of t.matchAll(re)) {
    if (m.index > ultimo) segmenti.push({ testo: t.slice(ultimo, m.index), grassetto: false });
    segmenti.push({ testo: m[1] ?? '', grassetto: true });
    ultimo = m.index + m[0].length;
  }
  if (ultimo < t.length) segmenti.push({ testo: t.slice(ultimo), grassetto: false });
  return segmenti;
}

// ── ZIP non compresso ──

const TABELLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(dati: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of dati) c = (TABELLA_CRC[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Archivio ZIP con i file memorizzati senza compressione (nomi UTF-8). */
export function zipNonCompresso(file: readonly { nome: string; dati: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder();
  const locali: Uint8Array[] = [];
  const centrali: Uint8Array[] = [];
  let posizione = 0;
  // Data fissa (1/1/2026): il contenuto non dipende dall'orologio.
  const ora = 0;
  const data = ((2026 - 1980) << 9) | (1 << 5) | 1;
  for (const f of file) {
    const nome = enc.encode(f.nome);
    const crc = crc32(f.dati);
    const locale = new Uint8Array(30 + nome.length);
    const v = new DataView(locale.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 0x0800, true);
    v.setUint16(8, 0, true);
    v.setUint16(10, ora, true);
    v.setUint16(12, data, true);
    v.setUint32(14, crc, true);
    v.setUint32(18, f.dati.length, true);
    v.setUint32(22, f.dati.length, true);
    v.setUint16(26, nome.length, true);
    v.setUint16(28, 0, true);
    locale.set(nome, 30);
    const centrale = new Uint8Array(46 + nome.length);
    const w = new DataView(centrale.buffer);
    w.setUint32(0, 0x02014b50, true);
    w.setUint16(4, 20, true);
    w.setUint16(6, 20, true);
    w.setUint16(8, 0x0800, true);
    w.setUint16(10, 0, true);
    w.setUint16(12, ora, true);
    w.setUint16(14, data, true);
    w.setUint32(16, crc, true);
    w.setUint32(20, f.dati.length, true);
    w.setUint32(24, f.dati.length, true);
    w.setUint16(28, nome.length, true);
    w.setUint32(42, posizione, true);
    centrale.set(nome, 46);
    locali.push(locale, f.dati);
    centrali.push(centrale);
    posizione += locale.length + f.dati.length;
  }
  const dimCentrale = centrali.reduce((s, c) => s + c.length, 0);
  const fine = new Uint8Array(22);
  const e = new DataView(fine.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, file.length, true);
  e.setUint16(10, file.length, true);
  e.setUint32(12, dimCentrale, true);
  e.setUint32(16, posizione, true);
  const parti = [...locali, ...centrali, fine];
  const out = new Uint8Array(parti.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parti) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ── Word (.docx) ──

/** Immagine pronta per il file Word (PNG o JPEG, dimensioni in pixel). */
export interface ImmagineDocx {
  dati: Uint8Array;
  tipo: 'png' | 'jpeg';
  larghezza: number;
  altezza: number;
}

/** Testo sicuro per XML 1.0 (niente caratteri di controllo). */
const xml = (s: string) =>
  s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const run = (s: SegmentoInLinea) =>
  `<w:r>${s.grassetto ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${xml(s.testo)}</w:t></w:r>`;
const paragrafo = (t: string, stile?: string, rientro = false) =>
  `<w:p>${stile || rientro ? `<w:pPr>${stile ? `<w:pStyle w:val="${stile}"/>` : ''}${rientro ? '<w:ind w:left="360" w:hanging="360"/>' : ''}</w:pPr>` : ''}${segmentiInLinea(t).map(run).join('')}</w:p>`;

/** 9525 EMU per pixel a 96 dpi; larghezza utile massima 16 cm. */
const EMU_PIXEL = 9525;
const EMU_MASSIMI = 5_760_000;

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

const STILI = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="it-IT"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normale"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Titolo"><w:name w:val="Title"/><w:basedOn w:val="Normale"/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>${[
  1, 2, 3,
]
  .map(
    (l) =>
      `<w:style w:type="paragraph" w:styleId="Titolo${String(l)}"><w:name w:val="heading ${String(l)}"/><w:basedOn w:val="Normale"/><w:pPr><w:keepNext/><w:spacing w:before="240"/><w:outlineLvl w:val="${String(l - 1)}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${String(32 - l * 4)}"/></w:rPr></w:style>`,
  )
  .join(
    '',
  )}<w:style w:type="paragraph" w:styleId="Didascalia"><w:name w:val="caption"/><w:basedOn w:val="Normale"/><w:rPr><w:i/><w:sz w:val="18"/></w:rPr></w:style></w:styles>`;

/** File Word del documento: titolo, poi i blocchi. Le immagini senza dati restano fuori. */
export function documentoDocx(
  titolo: string,
  contenuto: ContenutoTesto,
  immagini: ReadonlyMap<string, ImmagineDocx>,
): Uint8Array {
  const enc = new TextEncoder();
  const media: { nome: string; dati: Uint8Array; rid: string }[] = [];
  const corpo: string[] = [paragrafo(titolo, 'Titolo')];
  for (const b of contenuto.blocchi) {
    switch (b.tipo) {
      case 'titolo':
        corpo.push(paragrafo(b.testo, `Titolo${String(b.livello)}`));
        break;
      case 'paragrafo':
        for (const riga of b.testo.split('\n')) corpo.push(paragrafo(riga));
        break;
      case 'elenco':
        b.voci.forEach((v, i) => {
          corpo.push(paragrafo(`${b.numerato ? `${String(i + 1)}.` : '•'}\t${v}`, undefined, true));
        });
        break;
      case 'tabella':
        corpo.push(
          `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${[
            'top',
            'left',
            'bottom',
            'right',
            'insideH',
            'insideV',
          ]
            .map((l) => `<w:${l} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`)
            .join('')}</w:tblBorders></w:tblPr>${b.righe
            .map(
              (r, i) =>
                `<w:tr>${r
                  .map(
                    (c) =>
                      `<w:tc><w:p>${segmentiInLinea(c)
                        .map((s) => run(i === 0 ? { ...s, grassetto: true } : s))
                        .join('')}</w:p></w:tc>`,
                  )
                  .join('')}</w:tr>`,
            )
            .join('')}</w:tbl>`,
          '<w:p/>',
        );
        break;
      case 'immagine': {
        const img = immagini.get(b.fileId);
        if (!img || img.larghezza <= 0 || img.altezza <= 0) break;
        const n = media.length + 1;
        const rid = `rIdImg${String(n)}`;
        media.push({
          nome: `immagine${String(n)}.${img.tipo === 'png' ? 'png' : 'jpeg'}`,
          dati: img.dati,
          rid,
        });
        const scala = Math.min(1, EMU_MASSIMI / (img.larghezza * EMU_PIXEL));
        const cx = Math.round(img.larghezza * EMU_PIXEL * scala);
        const cy = Math.round(img.altezza * EMU_PIXEL * scala);
        corpo.push(
          `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${String(cx)}" cy="${String(cy)}"/><wp:docPr id="${String(n)}" name="Immagine ${String(n)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${String(n)}" name="Immagine ${String(n)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${String(cx)}" cy="${String(cy)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`,
        );
        if (b.didascalia) corpo.push(paragrafo(b.didascalia, 'Didascalia'));
        break;
      }
    }
  }
  const documento = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${NS}><w:body>${corpo.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const tipi = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
  const relazioni = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const relazioniDoc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStili" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${media
    .map(
      (m) =>
        `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.nome}"/>`,
    )
    .join('')}</Relationships>`;
  return zipNonCompresso([
    { nome: '[Content_Types].xml', dati: enc.encode(tipi) },
    { nome: '_rels/.rels', dati: enc.encode(relazioni) },
    { nome: 'word/document.xml', dati: enc.encode(documento) },
    { nome: 'word/styles.xml', dati: enc.encode(STILI) },
    { nome: 'word/_rels/document.xml.rels', dati: enc.encode(relazioniDoc) },
    ...media.map((m) => ({ nome: `word/media/${m.nome}`, dati: m.dati })),
  ]);
}

export const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
