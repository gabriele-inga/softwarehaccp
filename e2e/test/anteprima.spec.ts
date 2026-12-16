/**
 * E2E (F-237): visualizzatore dei file a schermo intero. Un PDF (due pagine), un'immagine, un
 * documento Word e un file non visualizzabile si aprono dentro il software; nessuno
 * scaricamento finché non si sceglie "Scarica", che scarica il file con il suo nome.
 */
import { crc32, deflateSync } from 'node:zlib';
import { datiDemo, expect, test } from './fixture.js';

/** PDF valido di due pagine con una riga di testo ciascuna. */
function pdfDuePagine(): Buffer {
  const flusso = (testo: string) => `BT /F1 24 Tf 60 760 Td (${testo}) Tj ET`;
  const pagina = (contenuto: number) =>
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${String(contenuto)} 0 R /Resources << /Font << /F1 7 0 R >> >> >>`;
  const oggetti = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    pagina(5),
    pagina(6),
    `<< /Length ${String(flusso('Pagina uno').length)} >>\nstream\n${flusso('Pagina uno')}\nendstream`,
    `<< /Length ${String(flusso('Pagina due').length)} >>\nstream\n${flusso('Pagina due')}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let corpo = '%PDF-1.4\n';
  const posizioni: number[] = [];
  oggetti.forEach((o, i) => {
    posizioni.push(corpo.length);
    corpo += `${String(i + 1)} 0 obj\n${o}\nendobj\n`;
  });
  const xref = corpo.length;
  corpo += `xref\n0 ${String(oggetti.length + 1)}\n0000000000 65535 f \n`;
  for (const p of posizioni) corpo += `${String(p).padStart(10, '0')} 00000 n \n`;
  corpo += `trailer\n<< /Size ${String(oggetti.length + 1)} /Root 1 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`;
  return Buffer.from(corpo, 'latin1');
}

const u16 = (v: number) => Buffer.from([v & 0xff, (v >> 8) & 0xff]);
const u32 = (v: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(v >>> 0);
  return b;
};

/** PNG RGB a tinta unita. */
function png(larghezza: number, altezza: number): Buffer {
  const riga = Buffer.concat([Buffer.from([0]), Buffer.alloc(larghezza * 3, 0x9c)]);
  const grezzo = Buffer.concat(Array.from({ length: altezza }, () => riga));
  const blocco = (tipo: string, dati: Buffer) => {
    const td = Buffer.concat([Buffer.from(tipo, 'latin1'), dati]);
    const lunghezza = Buffer.alloc(4);
    lunghezza.writeUInt32BE(dati.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([lunghezza, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(larghezza, 0);
  ihdr.writeUInt32BE(altezza, 4);
  ihdr[8] = 8; // bit per canale
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    blocco('IHDR', ihdr),
    blocco('IDAT', deflateSync(grezzo)),
    blocco('IEND', Buffer.alloc(0)),
  ]);
}

/** ZIP "stored" (senza compressione), sufficiente per un .docx minimo. */
function zip(voci: [string, string][]): Buffer {
  const locali: Buffer[] = [];
  const centrale: Buffer[] = [];
  let offset = 0;
  for (const [nome, testo] of voci) {
    const n = Buffer.from(nome, 'utf8');
    const dati = Buffer.from(testo, 'utf8');
    const crc = crc32(dati);
    const comune = [u16(20), u16(0x800), u16(0), u16(0), u16(0), u32(crc), u32(dati.length)];
    const locale = Buffer.concat([
      u32(0x04034b50),
      ...comune,
      u32(dati.length),
      u16(n.length),
      u16(0),
      n,
      dati,
    ]);
    centrale.push(
      Buffer.concat([
        u32(0x02014b50),
        u16(20),
        ...comune,
        u32(dati.length),
        u16(n.length),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(0),
        u32(offset),
        n,
      ]),
    );
    locali.push(locale);
    offset += locale.length;
  }
  const cd = Buffer.concat(centrale);
  const fine = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(voci.length),
    u16(voci.length),
    u32(cd.length),
    u32(offset),
    u16(0),
  ]);
  return Buffer.concat([...locali, cd, fine]);
}

function docx(): Buffer {
  return zip([
    [
      '[Content_Types].xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ],
    [
      '_rels/.rels',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ],
    [
      'word/document.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Procedura di pulizia del banco</w:t></w:r></w:p><w:p><w:r><w:t>Testo del documento Word di prova.</w:t></w:r></w:p></w:body></w:document>',
    ],
  ]);
}

/** Vecchio .doc (file composto OLE): non convertibile, solo da scaricare. */
const DOC = Buffer.concat([
  Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
  Buffer.alloc(504),
]);

test('Anteprima: PDF, immagine, Word e file non visualizzabile; si scarica solo su richiesta', async ({
  page,
}, info) => {
  const demo = datiDemo();
  const scaricati: string[] = [];
  page.on('download', (d) => scaricati.push(d.suggestedFilename()));
  const erroriCsp: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) erroriCsp.push(m.text());
  });

  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);

  const p = info.project.name;
  const nomePdf = `anteprima-${p}.pdf`;
  await page.goto(`/t/${demo.tenantId}/documenti/nuovo`);
  await page.getByLabel('Titolo').fill(`Anteprima dei file (${p})`);
  await page.getByLabel('Categoria').selectOption({ label: 'Procedure' });
  await page.getByLabel('File (PDF o immagine)').setInputFiles({
    name: nomePdf,
    mimeType: 'application/pdf',
    buffer: pdfDuePagine(),
  });
  await page.getByRole('button', { name: 'Salva il documento' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: `Anteprima dei file (${p})` }),
  ).toBeVisible();

  // PDF: due pagine disegnate da pdf.js, navigazione e zoom; nessun download.
  const apriPdf = page.getByRole('button', { name: `Apri ${nomePdf}` }).first();
  await apriPdf.click();
  const finestra = page.getByRole('dialog', { name: nomePdf });
  await expect(finestra).toBeVisible();
  await expect(finestra.getByText('Pagina 1 di 2')).toBeVisible();
  const pagina = finestra.getByRole('img', { name: `Pagina 1 di 2 di ${nomePdf}` });
  await expect
    .poll(() => pagina.evaluate((c) => (c as HTMLCanvasElement).width))
    .toBeGreaterThan(100);
  // A schermo intero anche da smartphone.
  const area = await finestra.boundingBox();
  const vista = page.viewportSize();
  expect(area?.width).toBe(vista?.width);
  expect(area?.height).toBe(vista?.height);
  await finestra.getByRole('button', { name: 'Pagina successiva' }).click();
  await expect(finestra.getByText('Pagina 2 di 2')).toBeVisible();
  // F-270: si apre con la pagina tutta in larghezza, mai più grande del vero; lo zoom va nei due versi.
  const zoom = finestra.getByRole('combobox', { name: 'Zoom' });
  const iniziale = Number(await zoom.inputValue());
  expect(iniziale).toBeLessThanOrEqual(200);
  const largo = await pagina.boundingBox();
  expect(largo?.width ?? 0).toBeLessThanOrEqual(vista?.width ?? 0);
  await finestra.getByRole('button', { name: 'Riduci' }).click();
  expect(Number(await zoom.inputValue())).toBeLessThan(iniziale);
  await zoom.selectOption('150');
  await expect(zoom).toHaveValue('150');
  await zoom.selectOption('pagina');
  await expect
    .poll(async () => (await pagina.boundingBox())?.height ?? 0)
    .toBeLessThan(vista?.height ?? 0);
  expect(scaricati).toEqual([]);

  // "Scarica" scarica il file con il suo nome; la finestra resta aperta.
  const download = page.waitForEvent('download');
  await finestra.getByRole('button', { name: 'Scarica' }).click();
  expect((await download).suggestedFilename()).toBe(nomePdf);
  await finestra.getByRole('button', { name: 'Chiudi' }).click();
  await expect(finestra).toHaveCount(0);
  await expect(apriPdf).toBeFocused();

  async function nuovaVersione(nome: string, mimeType: string, buffer: Buffer) {
    await page.getByRole('button', { name: 'Carica una nuova versione' }).click();
    await page.getByLabel('File (PDF o immagine)').setInputFiles({ name: nome, mimeType, buffer });
    await page.getByRole('button', { name: 'Salva la nuova versione' }).click();
    await expect(page.getByText('Nuova versione salvata.')).toBeVisible();
    await page
      .getByRole('button', { name: `Apri ${nome}` })
      .first()
      .click();
    const f = page.getByRole('dialog', { name: nome });
    await expect(f).toBeVisible();
    return f;
  }

  // Immagine: mostrata intera, con zoom; Esc chiude.
  const immagine = await nuovaVersione(`foto-${p}.png`, 'image/png', png(64, 48));
  const img = immagine.getByRole('img', { name: `Anteprima di foto-${p}.png` });
  await expect(img).toBeVisible();
  expect(await img.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(64);
  const zoomImmagine = immagine.getByRole('combobox', { name: 'Zoom' });
  await expect(zoomImmagine).toHaveValue('100');
  await immagine.getByRole('button', { name: 'Ingrandisci' }).click();
  await expect(zoomImmagine).toHaveValue('125');
  await page.keyboard.press('Escape');
  await expect(immagine).toHaveCount(0);

  // Word: convertito nel browser in un'anteprima semplificata.
  const word = await nuovaVersione(
    `procedura-${p}.docx`,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    docx(),
  );
  await expect(word.getByText('Procedura di pulizia del banco')).toBeVisible();
  await expect(word.getByText('Testo del documento Word di prova.')).toBeVisible();
  await expect(word.getByText(/Anteprima semplificata/)).toBeVisible();
  await word.getByRole('button', { name: 'Chiudi' }).click();

  // Non visualizzabile: messaggio e "Scarica", nessun download automatico.
  const doc = await nuovaVersione(`vecchio-${p}.doc`, 'application/msword', DOC);
  await expect(doc.getByText(/Anteprima non disponibile per questo tipo di file/)).toBeVisible();
  await expect(doc.getByRole('button', { name: 'Scarica' })).toBeEnabled();
  await doc.getByRole('button', { name: 'Chiudi' }).click();

  expect(scaricati).toEqual([nomePdf]);
  expect(erroriCsp).toEqual([]);
});
