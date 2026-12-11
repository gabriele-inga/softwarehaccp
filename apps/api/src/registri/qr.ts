/**
 * QR dei punti di controllo (F-036): etichette A4 in PDF con il nome del punto e un QR che porta
 * a `/qr/<token>` nell'app (F-170: apribile anche dalla fotocamera del telefono); il token è opaco
 * (generato dal DB) e si risolve solo nel tenant e nelle sedi di chi scansiona, con il permesso di
 * compilare (altrimenti 404).
 */
import {
  attrezzaturaDaQr,
  elencoLocali,
  elencoPunti,
  leggiAttrezzatura,
  leggiSede,
  puntoDaQr,
  withTenant,
  type Db,
} from '@haccp/db';
import { can, schemaErrore, schemaParametriAttrezzatura, schemaParametriSede } from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import QRCode from 'qrcode';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { puoLeggereAttrezzature } from '../attrezzature/rotte.js';
import { contesto, contestoDb, richiedi } from '../tenant/ambito.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };

/** Impaginazione (tecnica): A4 in punti tipografici, 2 colonne × 5 righe di etichette. */
const A4 = { larghezza: 595.28, altezza: 841.89 };
const MARGINE = 28;
const COLONNE = 2;
const RIGHE = 5;
const LATO_QR = 110;

/**
 * F-170: indirizzo `URL_PUBBLICO/qr/<token>` (AUTH_BASE_URL), apribile anche dalla fotocamera del
 * telefono. Le etichette già stampate con `/q/<token>` restano valide (redirect nell'app).
 */
export const urlQr = (urlApp: string, token: string) =>
  `${urlApp.replace(/\/$/, '')}/qr/${encodeURIComponent(token)}`;

/** Testo stampabile con il font standard (i caratteri non codificabili diventano "?"). */
function testoSicuro(font: PDFFont, testo: string): string {
  return [...testo]
    .map((c) => {
      try {
        font.encodeText(c);
        return c;
      } catch {
        return '?';
      }
    })
    .join('');
}

/** Tronca il testo alla larghezza indicata, con i puntini. */
function taglia(font: PDFFont, testo: string, dimensione: number, larghezza: number): string {
  let t = testoSicuro(font, testo);
  if (font.widthOfTextAtSize(t, dimensione) <= larghezza) return t;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, dimensione) > larghezza)
    t = t.slice(0, -1);
  return `${t}...`;
}

export interface Etichetta {
  nome: string;
  locale: string | null;
  url: string;
  /** Due righe sotto il nome (predefinite: per registrare dal punto di controllo). */
  istruzione?: readonly [string, string];
}

/** PDF A4 con più etichette per foglio: QR, nome del punto, locale e istruzione. */
export async function pdfEtichette(etichette: readonly Etichetta[], sede: string) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Etichette QR - ${sede}`);
  pdf.setCreator('Registri HACCP');
  const grassetto = await pdf.embedFont(StandardFonts.HelveticaBold);
  const normale = await pdf.embedFont(StandardFonts.Helvetica);
  const larghezzaCella = (A4.larghezza - 2 * MARGINE) / COLONNE;
  const altezzaCella = (A4.altezza - 2 * MARGINE) / RIGHE;
  const perPagina = COLONNE * RIGHE;
  for (let i = 0; i < etichette.length; i++) {
    const e = etichette[i];
    if (!e) continue;
    const pagina =
      i % perPagina === 0
        ? pdf.addPage([A4.larghezza, A4.altezza])
        : pdf.getPage(pdf.getPageCount() - 1);
    const n = i % perPagina;
    const x = MARGINE + (n % COLONNE) * larghezzaCella;
    const yAlto = A4.altezza - MARGINE - Math.floor(n / COLONNE) * altezzaCella;
    // Bordo tratteggiato per ritagliare.
    pagina.drawRectangle({
      x: x + 4,
      y: yAlto - altezzaCella + 4,
      width: larghezzaCella - 8,
      height: altezzaCella - 8,
      borderColor: rgb(0.7, 0.7, 0.7),
      borderWidth: 0.5,
      borderDashArray: [4, 3],
    });
    const png = await pdf.embedPng(
      await QRCode.toBuffer(e.url, {
        type: 'png',
        margin: 1,
        width: 330,
        errorCorrectionLevel: 'M',
      }),
    );
    const yQr = yAlto - (altezzaCella + LATO_QR) / 2;
    pagina.drawImage(png, { x: x + 16, y: yQr, width: LATO_QR, height: LATO_QR });
    const xTesto = x + 16 + LATO_QR + 12;
    const spazio = larghezzaCella - (xTesto - x) - 14;
    let y = yQr + LATO_QR - 16;
    pagina.drawText(taglia(grassetto, e.nome, 13, spazio), {
      x: xTesto,
      y,
      size: 13,
      font: grassetto,
    });
    if (e.locale) {
      y -= 18;
      pagina.drawText(taglia(normale, e.locale, 10, spazio), {
        x: xTesto,
        y,
        size: 10,
        font: normale,
      });
    }
    y -= 24;
    for (const riga of e.istruzione ?? ['Inquadra il codice con la', 'fotocamera per registrare']) {
      pagina.drawText(taglia(normale, riga, 9, spazio), {
        x: xTesto,
        y,
        size: 9,
        font: normale,
        color: rgb(0.3, 0.3, 0.3),
      });
      y -= 12;
    }
  }
  if (etichette.length === 0) pdf.addPage([A4.larghezza, A4.altezza]);
  return Buffer.from(await pdf.save());
}

export function rotteQr(
  istanza: FastifyInstance,
  { db, urlApp }: { db: Db; urlApp: string },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/qr/:token',
    {
      schema: {
        tags: ['registri'],
        summary:
          'Risolve il QR di un punto (chi può compilarlo) o di un’attrezzatura (F-047, chi può vederla)',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), token: z.string().min(1).max(100) }),
        response: {
          200: z.object({
            sedeId: z.uuid(),
            puntoId: z.uuid().nullable(),
            attrezzaturaId: z.uuid().nullable(),
            nome: z.string(),
          }),
          ...errori,
        },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { punto: p, attrezzatura: a } = await withTenant(db, contestoDb(ctx), async (tx) => ({
        punto: await puntoDaQr(tx, req.params.token),
        attrezzatura: await attrezzaturaDaQr(tx, req.params.token),
      }));
      if (p?.attivo && can(ctx, 'registri', 'scrittura', p.sedeId))
        return { sedeId: p.sedeId, puntoId: p.id, attrezzaturaId: null, nome: p.nome };
      if (a && puoLeggereAttrezzature(ctx, a.sedeId))
        return { sedeId: a.sedeId, puntoId: null, attrezzaturaId: a.id, nome: a.nome };
      throw nonTrovato();
    },
  );

  app.get(
    '/sedi/:sedeId/punti-controllo/etichette.pdf',
    {
      schema: {
        tags: ['registri'],
        summary: 'Etichette QR stampabili (A4) dei punti attivi della sede, o di quelli indicati',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: z.object({ punti: z.string().max(4000).optional() }),
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'config_registri', 'lettura', sedeId);
      const scelti = req.query.punti?.split(',').filter(Boolean);
      const { sede, punti, locali } = await withTenant(db, contestoDb(ctx), async (tx) => ({
        sede: await leggiSede(tx, sedeId),
        punti: await elencoPunti(tx, sedeId),
        locali: await elencoLocali(tx, sedeId),
      }));
      if (!sede) throw nonTrovato();
      const etichette = punti
        .filter((p) => p.attivo && (!scelti || scelti.includes(p.id)))
        .map((p) => ({
          nome: p.nome,
          locale: locali.find((l) => l.id === p.localeId)?.nome ?? null,
          url: urlQr(urlApp, p.qrToken),
        }));
      const pdf = await pdfEtichette(etichette, sede.nome);
      return reply
        .header('content-type', 'application/pdf')
        .header('content-disposition', 'attachment; filename="etichette-qr.pdf"')
        .header('cache-control', 'no-store')
        .send(pdf);
    },
  );

  app.get(
    '/sedi/:sedeId/attrezzature/:attrezzaturaId/etichetta.pdf',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Etichetta QR stampabile della scheda dell’attrezzatura (F-047)',
        security: [{ sessione: [] }],
        params: schemaParametriAttrezzatura,
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, attrezzaturaId } = req.params;
      if (!puoLeggereAttrezzature(ctx, sedeId)) richiedi(ctx, 'manutenzioni', 'lettura', sedeId);
      const { sede, a, locali } = await withTenant(db, contestoDb(ctx), async (tx) => ({
        sede: await leggiSede(tx, sedeId),
        a: await leggiAttrezzatura(tx, attrezzaturaId, sedeId),
        locali: await elencoLocali(tx, sedeId),
      }));
      if (!sede || !a) throw nonTrovato();
      const pdf = await pdfEtichette(
        [
          {
            nome: a.nome,
            locale: locali.find((l) => l.id === a.localeId)?.nome ?? null,
            url: urlQr(urlApp, a.qrToken),
            istruzione: ['Inquadra il codice per', 'aprire la scheda'],
          },
        ],
        sede.nome,
      );
      return reply
        .header('content-type', 'application/pdf')
        .header('content-disposition', 'attachment; filename="etichetta-attrezzatura.pdf"')
        .header('cache-control', 'no-store')
        .send(pdf);
    },
  );
}
