/**
 * Dati demo locali (F-136): "Trattoria da Esempio" (docs/03) con sede, locali e utenti di prova.
 * Passa dall'api reale (registrazione, creazione azienda, 2FA, sedi e locali: tutto nell'audit);
 * nel DB solo ciò che non ha ancora una rotta (email confermate, membership degli invitati:
 * F-020). Idempotente: se i dati ci sono già restituisce le credenziali salvate.
 * Mai in produzione.
 */
import { createHash, randomUUID } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import postgres from 'postgres';
import { codiceTotp } from './totp.js';

/** Password di tutti gli utenti demo (solo in locale). */
export const PASSWORD_DEMO = 'demo-haccp-2026';

export interface UtenteDemo {
  nome: string;
  cognome: string;
  email: string;
  ruolo: 'admin' | 'responsabile_haccp' | 'consulente' | 'dipendente';
  /** Per chi ha la 2FA (Amministratore e Consulente): chiave per l'app e codici di backup. */
  dueFattori?: { segreto: string; codiciBackup: string[] };
}

export interface DatiDemo {
  tenantId: string;
  sedeId: string;
  password: string;
  utenti: UtenteDemo[];
}

const UTENTI: Omit<UtenteDemo, 'dueFattori'>[] = [
  { nome: 'Marco', cognome: 'Bianchi', email: 'marco@esempio.it', ruolo: 'admin' },
  { nome: 'Giulia', cognome: 'Verdi', email: 'giulia@esempio.it', ruolo: 'responsabile_haccp' },
  { nome: 'Anna', cognome: 'Rossi', email: 'rossi@esempio.it', ruolo: 'consulente' },
  { nome: 'Ahmed', cognome: 'Karim', email: 'ahmed@esempio.it', ruolo: 'dipendente' },
];

export interface OpzioniDatiDemo {
  /** Api in ascolto (es. `http://127.0.0.1:3000`). */
  urlApi: string;
  /** Origine pubblica (AUTH_BASE_URL), inviata come `Origin`. */
  urlWeb: string;
  /** URL superutente del database. */
  urlAdminDb: string;
  /** File dove salvare le credenziali (in `.demo/`, ignorato da git). */
  file: string;
}

class Api {
  constructor(private readonly o: OpzioniDatiDemo) {}

  async chiama<T>(metodo: string, percorso: string, corpo?: unknown, cookie?: string) {
    const res = await fetch(`${this.o.urlApi}/api/v1${percorso}`, {
      method: metodo,
      headers: {
        'x-requested-with': 'haccp',
        origin: this.o.urlWeb,
        ...(corpo === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}),
      },
      ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
    });
    if (!res.ok) {
      throw new Error(`${metodo} ${percorso}: ${String(res.status)} ${await res.text()}`);
    }
    const cookieRisposta = res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0] ?? '')
      .filter((c) => !c.endsWith('='))
      .join('; ');
    const testo = await res.text();
    return { corpo: (testo ? JSON.parse(testo) : undefined) as T, cookie: cookieRisposta };
  }

  /** F-055: caricamento di un file in due fasi (URL firmato, PUT, conferma). */
  async carica(
    t: string,
    cookie: string,
    f: {
      nome: string;
      mime: string;
      contenuto: Buffer;
      funzionalita: string;
      sedeId: string | null;
    },
  ): Promise<string> {
    const avvio = await this.chiama<{
      fileId: string;
      url: string;
      headers: Record<string, string>;
    }>(
      'POST',
      `${t}/file/upload-url`,
      {
        nome: f.nome,
        mime: f.mime,
        dimensione: f.contenuto.length,
        sha256: createHash('sha256').update(f.contenuto).digest('hex'),
        funzionalita: f.funzionalita,
        sedeId: f.sedeId,
      },
      cookie,
    );
    // L'URL punta all'origine pubblica: si passa direttamente all'api.
    const url = new URL(avvio.corpo.url);
    const put = await fetch(`${this.o.urlApi}${url.pathname}${url.search}`, {
      method: 'PUT',
      headers: avvio.corpo.headers,
      body: new Uint8Array(f.contenuto),
    });
    if (!put.ok) throw new Error(`PUT file: ${String(put.status)}`);
    await this.chiama('POST', `${t}/file/${avvio.corpo.fileId}/conferma`, undefined, cookie);
    return avvio.corpo.fileId;
  }
}

/** Un PDF minimo con una riga di testo (solo per la demo). */
function pdfDemo(testo: string): Buffer {
  const flusso = `BT /F1 14 Tf 60 780 Td (${testo.replace(/[()\\]/g, '')}) Tj ET`;
  const oggetti = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${String(flusso.length)} >>\nstream\n${flusso}\nendstream`,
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

/**
 * Una planimetria schematica PNG (solo per la demo): pianta grigia con quattro locali e le
 * tre postazioni in rosso. Disegnata pixel per pixel, senza dipendenze.
 */
function planimetriaDemo(): Buffer {
  const larghezza = 320;
  const altezza = 200;
  const pixel = (x: number, y: number): [number, number, number] => {
    const bordo = x < 4 || y < 4 || x >= larghezza - 4 || y >= altezza - 4;
    const muro = (x >= 158 && x < 162) || (y >= 98 && y < 102 && x < 250);
    if (bordo || muro) return [60, 60, 60];
    for (const [px, py] of [
      [30, 30],
      [30, 170],
      [280, 170],
    ] as const) {
      if ((x - px) ** 2 + (y - py) ** 2 < 64) return [200, 30, 30];
    }
    return [235, 235, 230];
  };
  const righe = Buffer.alloc((larghezza * 3 + 1) * altezza);
  for (let y = 0; y < altezza; y++) {
    const inizio = y * (larghezza * 3 + 1);
    righe[inizio] = 0;
    for (let x = 0; x < larghezza; x++) {
      const [r, g, b] = pixel(x, y);
      righe.set([r, g, b], inizio + 1 + x * 3);
    }
  }
  const crc = (dati: Buffer) => {
    let c = ~0;
    for (const byte of dati) {
      c ^= byte;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const blocco = (tipo: string, dati: Buffer) => {
    const lunghezza = Buffer.alloc(4);
    lunghezza.writeUInt32BE(dati.length);
    const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dati]);
    const controllo = Buffer.alloc(4);
    controllo.writeUInt32BE(crc(corpo));
    return Buffer.concat([lunghezza, corpo, controllo]);
  };
  const intestazione = Buffer.alloc(13);
  intestazione.writeUInt32BE(larghezza, 0);
  intestazione.writeUInt32BE(altezza, 4);
  intestazione.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    blocco('IHDR', intestazione),
    blocco('IDAT', deflateSync(righe)),
    blocco('IEND', Buffer.alloc(0)),
  ]);
}

async function attivaDueFattori(api: Api, cookie: string) {
  const avvio = await api.chiama<{ segreto: string }>(
    'POST',
    '/auth/2fa/attiva',
    undefined,
    cookie,
  );
  const segreto = avvio.corpo.segreto;
  const conferma = await api.chiama<{ codiciBackup: string[] }>(
    'POST',
    '/auth/2fa/conferma',
    { codice: codiceTotp(segreto) },
    cookie,
  );
  return { segreto, codiciBackup: conferma.corpo.codiciBackup };
}

export async function caricaDatiDemo(o: OpzioniDatiDemo): Promise<DatiDemo> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('I dati demo non si caricano con NODE_ENV=production');
  }
  const sql = postgres(o.urlAdminDb, { max: 1, onnotice: () => undefined });
  try {
    const [esistente] = await sql`select 1 from utente where email = ${UTENTI[0]?.email ?? ''}`;
    if (esistente) {
      if (!existsSync(o.file)) {
        throw new Error(
          `Dati demo presenti ma credenziali mancanti (${o.file}): esegui pnpm demo:reset`,
        );
      }
      return JSON.parse(readFileSync(o.file, 'utf8')) as DatiDemo;
    }

    const api = new Api(o);
    const cookie = new Map<string, string>();
    const id = new Map<string, string>();
    for (const u of UTENTI) {
      const r = await api.chiama<{ utente: { id: string } }>('POST', '/auth/registrazione', {
        email: u.email,
        password: PASSWORD_DEMO,
        nome: u.nome,
        cognome: u.cognome,
      });
      cookie.set(u.email, r.cookie);
      id.set(u.email, r.corpo.utente.id);
    }
    // Email di prova: già confermate (nessuna email da aprire per provare la demo).
    await sql`update utente set email_verificata = true where email in ${sql(UTENTI.map((u) => u.email))}`;

    const marco = cookie.get('marco@esempio.it') ?? '';
    const azienda = await api.chiama<{ id: string }>(
      'POST',
      '/tenant',
      {
        ragioneSociale: 'Trattoria da Esempio S.r.l.',
        piva: '01234567897',
        tipologiaAttivita: 'Ristorazione',
      },
      marco,
    );
    const tenantId = azienda.corpo.id;
    // F-097: la demo mostra anche le funzioni Pro (calendario attività…).
    await sql`update tenant set piano = 'pro' where id = ${tenantId}`;
    const dueFattoriMarco = await attivaDueFattori(api, marco);

    const t = `/t/${tenantId}`;
    const sede = await api.chiama<{ id: string }>(
      'POST',
      `${t}/sedi`,
      {
        nome: 'Via Roma 1',
        indirizzo: 'Via Roma 1',
        // ESEMPIO – da definire dal consulente HACCP: finestra per le correzioni (F-031).
        finestraCorrezioneMinuti: 60,
        // F-148: la modalità ispezione propone gli ultimi 14 giorni di registri.
        giorniIspezione: 14,
      },
      marco,
    );
    const sedeId = sede.corpo.id;
    const locali = new Map<string, string>();
    for (const nome of ['Cucina', 'Magazzino', 'Sala', 'Bar']) {
      const l = await api.chiama<{ id: string }>(
        'POST',
        `${t}/sedi/${sedeId}/locali`,
        { nome },
        marco,
      );
      locali.set(nome, l.corpo.id);
    }
    // F-026: modelli di registro copiati dai template di sistema (solo struttura, nessun limite).
    const modelli = new Map<string, string>();
    for (const codice of ['temperatura', 'ricevimento', 'pulizia']) {
      const m = await api.chiama<{ id: string }>(
        'POST',
        `${t}/modelli-registro/da-template`,
        { codice },
        marco,
      );
      modelli.set(codice, m.corpo.id);
    }
    const fornitori = new Map<string, string>();
    // F-038: fornitori di fantasia (P.IVA di prova con la sola cifra di controllo corretta).
    for (const f of [
      {
        ragioneSociale: 'Latteria Val di Sole (demo)',
        partitaIva: '12345678903',
        categorie: ['Latticini'],
        contatti: { referente: 'Paolo', telefono: '0461 000000' },
      },
      { ragioneSociale: 'Ortofrutta Bianchi (demo)', categorie: ['Frutta', 'Verdura'] },
      { ragioneSociale: 'Carni Rossi (demo)', categorie: ['Carni'] },
    ]) {
      const r = await api.chiama<{ id: string }>('POST', `${t}/fornitori`, f, marco);
      fornitori.set(f.ragioneSociale, r.corpo.id);
    }

    // Membership degli altri utenti: nel DB finché non ci sono gli inviti (F-020).
    for (const u of UTENTI.filter((x) => x.ruolo !== 'admin')) {
      const utenteId = id.get(u.email) ?? '';
      const tutte = u.ruolo !== 'dipendente';
      const [m] = await sql<{ id: string }[]>`
        insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, invitato_da)
        values (${utenteId}, ${tenantId}, ${u.ruolo}, 'attivo', ${tutte}, ${id.get('marco@esempio.it') ?? null})
        returning id`;
      if (!tutte && m) {
        await sql`insert into membership_sede (tenant_id, membership_id, sede_id)
          values (${tenantId}, ${m.id}, ${sedeId})`;
      }
    }
    const rossi = cookie.get('rossi@esempio.it') ?? '';
    const dueFattoriRossi = await attivaDueFattori(api, rossi);

    // F-039: la consulente crea i punti temperatura (docs/03), uno per apparecchio, e li
    // configura. ESEMPIO – da definire dal consulente HACCP: limiti e frequenze qui sotto
    // servono solo alla demo e restano segnalati come "valori di esempio" nell'interfaccia.
    const guidata = await api.chiama<{ punti: { id: string; nome: string }[] }>(
      'POST',
      `${t}/sedi/${sedeId}/punti-controllo/guidata`,
      {
        template: 'temperatura',
        apparecchi: [
          { nome: 'Frigo carni', localeId: locali.get('Cucina') },
          { nome: 'Frigo latticini', localeId: locali.get('Cucina') },
          { nome: 'Congelatore 1', localeId: locali.get('Magazzino') },
          { nome: 'Cella verdure', localeId: locali.get('Magazzino') },
        ],
      },
      rossi,
    );
    // F-038/F-040: ricevimento merci a evento.
    const puntoRicevimento = await api.chiama<{ id: string }>(
      'POST',
      `${t}/sedi/${sedeId}/punti-controllo`,
      {
        nome: 'Ricevimento merci',
        modelloId: modelli.get('ricevimento'),
        localeId: locali.get('Magazzino'),
        // ESEMPIO – da definire dal consulente HACCP: checklist attesa e azioni al ricevimento.
        limiti: {
          imballo_integro: { atteso: true },
          etichetta_presente: { atteso: true },
          ddt_presente: { atteso: true },
        },
        frequenza: { tipo: 'a_evento' },
        azioniCorrettive: ['Merce respinta', 'Accettata con riserva'],
        valoriEsempio: true,
      },
      rossi,
    );
    // F-041: piano pulizie. ESEMPIO – da definire dal consulente HACCP: voci, prodotti e
    // frequenze servono solo alla demo (segnalati come valori di esempio). F-168: le
    // sanificazioni sono voci a parte, con il loro registro.
    for (const v of [
      { superficie: 'Piani di lavoro', locale: 'Cucina', prodotto: 'Sgrassatore (demo)' },
      { superficie: 'Affettatrice', locale: 'Cucina', prodotto: 'Detergente (demo)' },
      { superficie: 'Pavimento cucina', locale: 'Cucina', prodotto: null },
      { superficie: 'Tavoli sala', locale: 'Sala', prodotto: null },
      {
        superficie: 'Taglieri',
        locale: 'Cucina',
        prodotto: 'Sanificante (demo)',
        attivita: 'sanificazione',
      },
      {
        superficie: 'Affettatrice (sanificazione)',
        locale: 'Cucina',
        prodotto: 'Sanificante (demo)',
        attivita: 'sanificazione',
      },
    ]) {
      await api.chiama(
        'POST',
        `${t}/sedi/${sedeId}/piano-pulizie`,
        {
          attivita: v.attivita ?? 'pulizia',
          superficie: v.superficie,
          localeId: locali.get(v.locale),
          prodotto: v.prodotto,
          metodo:
            v.attivita === 'sanificazione'
              ? 'Applicare il sanificante come da scheda del produttore (esempio)'
              : 'Detergere e risciacquare (esempio)',
          frequenza: {
            tipo: 'ricorrente',
            periodo: 'giornaliera',
            orari: ['15:00', '23:00'],
            finestraMinuti: 120,
          },
          valoriEsempio: true,
        },
        rossi,
      );
    }
    // F-042: controllo infestanti, postazioni dal template e planimetria della sede.
    // ESEMPIO – da definire dal consulente HACCP: postazioni e frequenza (a ogni visita della
    // ditta) servono solo alla demo.
    const postazioni = await api.chiama<{ punti: { id: string; nome: string }[] }>(
      'POST',
      `${t}/sedi/${sedeId}/punti-controllo/guidata`,
      {
        template: 'infestanti',
        apparecchi: [
          { nome: 'Postazione 1 – ingresso merci', localeId: locali.get('Magazzino') },
          { nome: 'Postazione 2 – dispensa', localeId: locali.get('Magazzino') },
          { nome: 'Postazione 3 – cucina', localeId: locali.get('Cucina') },
        ],
      },
      rossi,
    );
    for (const p of postazioni.corpo.punti) {
      await api.chiama(
        'PATCH',
        `${t}/sedi/${sedeId}/punti-controllo/${p.id}`,
        {
          frequenza: { tipo: 'a_evento' },
          azioniCorrettive: ['Chiamata la ditta incaricata', 'Pulizia straordinaria della zona'],
          valoriEsempio: true,
        },
        rossi,
      );
    }
    const planimetria = await api.carica(t, rossi, {
      nome: 'planimetria-postazioni.png',
      mime: 'image/png',
      contenuto: planimetriaDemo(),
      funzionalita: 'config_registri',
      sedeId,
    });
    await api.chiama(
      'PUT',
      `${t}/sedi/${sedeId}/infestanti/planimetria`,
      { fileId: planimetria },
      rossi,
    );

    // F-043: controllo scadenze per area. ESEMPIO – da definire dal consulente HACCP: esito
    // ammesso, NC e frequenza servono solo alla demo (segnalati come valori di esempio).
    const aree = await api.chiama<{ punti: { id: string }[] }>(
      'POST',
      `${t}/sedi/${sedeId}/punti-controllo/guidata`,
      {
        template: 'scadenze',
        apparecchi: [
          { nome: 'Scadenze – frigoriferi', localeId: locali.get('Cucina') },
          { nome: 'Scadenze – dispensa', localeId: locali.get('Magazzino') },
        ],
      },
      rossi,
    );
    for (const p of aree.corpo.punti) {
      await api.chiama(
        'PATCH',
        `${t}/sedi/${sedeId}/punti-controllo/${p.id}`,
        {
          limiti: { esito: { ammessi: ['Nessun prodotto scaduto'] } },
          apreNcAuto: true,
          frequenza: {
            tipo: 'ricorrente',
            periodo: 'settimanale',
            giorniSettimana: [1, 4],
            orari: ['10:00'],
            finestraMinuti: 240,
          },
          azioniCorrettive: ['Prodotti eliminati', 'Rivista la rotazione delle scorte'],
          valoriEsempio: true,
        },
        rossi,
      );
    }

    // F-044: oli di frittura senza soglia (nessuna valutazione automatica finché il consulente
    // non la imposta). ESEMPIO – da definire dal consulente HACCP: frequenza della demo.
    const friggitrici = await api.chiama<{ punti: { id: string }[] }>(
      'POST',
      `${t}/sedi/${sedeId}/punti-controllo/guidata`,
      { template: 'olio', apparecchi: [{ nome: 'Friggitrice', localeId: locali.get('Cucina') }] },
      rossi,
    );
    for (const p of friggitrici.corpo.punti) {
      await api.chiama(
        'PATCH',
        `${t}/sedi/${sedeId}/punti-controllo/${p.id}`,
        {
          frequenza: {
            tipo: 'ricorrente',
            periodo: 'giornaliera',
            orari: ['11:00'],
            finestraMinuti: 120,
          },
          azioniCorrettive: ['Olio sostituito'],
          valoriEsempio: true,
        },
        rossi,
      );
    }

    // F-045: cottura e raffreddamento a evento, senza limiti (durata calcolata dagli orari).
    // ESEMPIO – da definire dal consulente HACCP: frequenza della demo.
    const abbattitore = await api.chiama<{ punti: { id: string }[] }>(
      'POST',
      `${t}/sedi/${sedeId}/punti-controllo/guidata`,
      {
        template: 'cottura_raffreddamento',
        apparecchi: [{ nome: 'Abbattitore', localeId: locali.get('Cucina') }],
      },
      rossi,
    );
    // F-147: abbattimento e bonifica del pesce, a evento, senza limiti (Q-011, Q-026).
    const bonifica = await api.chiama<{ punti: { id: string }[] }>(
      'POST',
      `${t}/sedi/${sedeId}/punti-controllo/guidata`,
      {
        template: 'abbattimento',
        apparecchi: [{ nome: 'Bonifica prodotti ittici', localeId: locali.get('Cucina') }],
      },
      rossi,
    );
    for (const p of [...abbattitore.corpo.punti, ...bonifica.corpo.punti]) {
      await api.chiama(
        'PATCH',
        `${t}/sedi/${sedeId}/punti-controllo/${p.id}`,
        { frequenza: { tipo: 'a_evento' }, valoriEsempio: true },
        rossi,
      );
    }

    // F-046: controlli acqua a evento con il referto in PDF (registrato da Marco). Nessun
    // parametro precaricato; ESEMPIO – da definire dal consulente HACCP: frequenza della demo.
    const acqua = await api.chiama<{ punti: { id: string }[] }>(
      'POST',
      `${t}/sedi/${sedeId}/punti-controllo/guidata`,
      { template: 'acqua', apparecchi: [{ nome: 'Acqua – rete idrica' }] },
      rossi,
    );
    for (const p of acqua.corpo.punti) {
      await api.chiama(
        'PATCH',
        `${t}/sedi/${sedeId}/punti-controllo/${p.id}`,
        { frequenza: { tipo: 'a_evento' }, valoriEsempio: true },
        rossi,
      );
      const referto = await api.carica(t, marco, {
        nome: 'referto-acqua.pdf',
        mime: 'application/pdf',
        contenuto: pdfDemo('Referto di esempio - controllo acqua'),
        funzionalita: 'registri',
        sedeId,
      });
      await api.chiama(
        'POST',
        `${t}/sedi/${sedeId}/registrazioni`,
        {
          id: randomUUID(),
          puntoId: p.id,
          eseguitaIl: new Date(Date.now() - 48 * 3_600_000).toISOString(),
          valori: {
            data_prelievo: new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10),
            laboratorio: 'Laboratorio di esempio',
            esito: 'Conforme',
            referto: [referto],
          },
        },
        marco,
      );
    }

    // F-047: attrezzature con QR proprio, collegate ai punti temperatura e all'olio.
    for (const a of [
      { nome: 'Frigo carni', tipo: 'Frigorifero', locale: 'Cucina', punto: 'Frigo carni' },
      { nome: 'Frigo latticini', tipo: 'Frigorifero', locale: 'Cucina', punto: 'Frigo latticini' },
      { nome: 'Congelatore 1', tipo: 'Congelatore', locale: 'Magazzino', punto: 'Congelatore 1' },
      { nome: 'Friggitrice', tipo: 'Friggitrice', locale: 'Cucina', punto: null },
    ]) {
      const nuova = await api.chiama<{ id: string }>(
        'POST',
        `${t}/sedi/${sedeId}/attrezzature`,
        {
          nome: a.nome,
          tipo: a.tipo,
          localeId: locali.get(a.locale),
          marcaModello: 'Modello di esempio',
        },
        rossi,
      );
      const collegati = a.punto
        ? guidata.corpo.punti.filter((p) => p.nome === a.punto)
        : friggitrici.corpo.punti;
      // F-048: piano di manutenzione con un intervento già registrato (sposta la scadenza).
      // ESEMPIO – da definire con il manutentore: descrizione e frequenza servono alla demo.
      if (a.nome === 'Frigo carni') {
        const piano = await api.chiama<{ id: string }>(
          'POST',
          `${t}/sedi/${sedeId}/attrezzature/${nuova.corpo.id}/piani`,
          {
            descrizione: 'Pulizia del condensatore (esempio)',
            frequenza: { ogni: 3, unita: 'mesi' },
            prossimaIl: new Date().toISOString().slice(0, 10),
            preavvisoGiorni: 15,
          },
          rossi,
        );
        await api.chiama(
          'POST',
          `${t}/sedi/${sedeId}/attrezzature/${nuova.corpo.id}/interventi`,
          {
            tipo: 'programmata',
            pianoId: piano.corpo.id,
            eseguitoIl: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10),
            eseguitoDaTesto: 'Ditta di esempio',
            esito: 'positivo',
          },
          marco,
        );
        // F-157: un secondo piano già scaduto, per vedere la scadenza e la notifica.
        await api.chiama(
          'POST',
          `${t}/sedi/${sedeId}/attrezzature/${nuova.corpo.id}/piani`,
          {
            descrizione: 'Controllo guarnizioni (esempio)',
            frequenza: { ogni: 6, unita: 'mesi' },
            prossimaIl: new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10),
          },
          rossi,
        );
      }
      for (const p of collegati) {
        await api.chiama(
          'PATCH',
          `${t}/sedi/${sedeId}/punti-controllo/${p.id}`,
          { attrezzaturaId: nuova.corpo.id },
          rossi,
        );
      }
    }

    // F-050: gravità delle NC. ESEMPIO – da definire dal consulente HACCP (Q-019).
    const gravita = await api.chiama<{ gravita: { id: string; nome: string }[] }>(
      'PUT',
      `${t}/gravita-nc`,
      {
        gravita: [
          { nome: 'Minore', colore: 'giallo' },
          { nome: 'Maggiore', colore: 'rosso' },
        ],
      },
      marco,
    );
    const gravitaMaggiore = gravita.corpo.gravita.find((g) => g.nome === 'Maggiore')?.id ?? null;

    // F-055: categorie e documenti di esempio. ESEMPIO – preavvisi da definire con il consulente.
    const categoria = async (corpo: object) =>
      (await api.chiama<{ id: string }>('POST', `${t}/categorie-documento`, corpo, marco)).corpo.id;
    const contratti = await categoria({ nome: 'Contratti e servizi', preavvisoScadenzaGiorni: 30 });
    const procedure = await categoria({ nome: 'Procedure', visibileDipendenti: true });
    await categoria({ nome: 'Schede tecniche', visibileDipendenti: true });
    // F-164: la consulente usa come base due modelli di esempio (finiscono nelle categorie con lo
    // stesso nome) e personalizza la scheda tecnica.
    for (const codice of ['scheda-tecnica-prodotto', 'procedura-operativa']) {
      const copia = await api.chiama<{ id: string; sezioni: unknown[] }>(
        'POST',
        `${t}/modelli-documento/${codice}/copia`,
        undefined,
        rossi,
      );
      if (codice === 'scheda-tecnica-prodotto') {
        await api.chiama(
          'PATCH',
          `${t}/modelli-documento/${copia.corpo.id}`,
          { titolo: 'Scheda tecnica dei prodotti della casa (demo)' },
          rossi,
        );
        // F-166: compilata una volta (il worker della demo genera il PDF). Dati di fantasia.
        await api.chiama(
          'POST',
          `${t}/compilazioni`,
          {
            modelloId: copia.corpo.id,
            sedeId,
            titolo: 'Scheda tecnica — Ragù della casa (demo)',
            // F-167: il PDF finisce nell'archivio, nella categoria del modello.
            archivio: {},
            valori: {
              denominazione: 'Ragù della casa (demo)',
              ingredienti: 'Ingredienti di esempio da completare',
              redatta_da: 'Anna Rossi',
              data: new Date().toISOString().slice(0, 10),
            },
          },
          rossi,
        );
      }
    }
    const dataTra = (giorni: number) =>
      new Date(Date.now() + giorni * 86_400_000).toISOString().slice(0, 10);
    for (const d of [
      {
        titolo: 'Contratto di disinfestazione',
        categoriaId: contratti,
        sedeId: null,
        scadenza: dataTra(20),
      },
      {
        titolo: 'Contratto manutenzione frigoriferi',
        categoriaId: contratti,
        sedeId: null,
        scadenza: dataTra(200),
      },
      {
        titolo: 'Procedura di pulizia della cucina',
        categoriaId: procedure,
        sedeId,
        scadenza: null,
      },
    ]) {
      const fileId = await api.carica(t, marco, {
        nome: `${d.titolo}.pdf`,
        mime: 'application/pdf',
        contenuto: pdfDemo(`${d.titolo} - documento di esempio`),
        funzionalita: 'documenti',
        sedeId: d.sedeId,
      });
      const doc = await api.chiama<{ id: string }>(
        'POST',
        `${t}/documenti`,
        { ...d, fileId },
        marco,
      );
      // F-056: la procedura ha una seconda versione (la prima resta consultabile).
      if (d.categoriaId === procedure) {
        const nuovoFile = await api.carica(t, marco, {
          nome: `${d.titolo} (rev. 2).pdf`,
          mime: 'application/pdf',
          contenuto: pdfDemo(`${d.titolo} - revisione 2 di esempio`),
          funzionalita: 'documenti',
          sedeId: d.sedeId,
        });
        await api.chiama(
          'POST',
          `${t}/documenti/${doc.corpo.id}/versioni`,
          { fileId: nuovoFile, note: 'Aggiunta la sanificazione delle cappe' },
          marco,
        );
      }
    }

    // F-058: due bozze da approvare (una per progetto E2E; in demo le approva Giulia).
    const manuali = await categoria({
      nome: 'Manuale e piani di autocontrollo',
      richiedeApprovazione: true,
      visibileDipendenti: true,
    });
    for (const titolo of ['Manuale di autocontrollo', 'Piano di formazione del personale']) {
      const fileId = await api.carica(t, marco, {
        nome: `${titolo}.pdf`,
        mime: 'application/pdf',
        contenuto: pdfDemo(`${titolo} - bozza di esempio`),
        funzionalita: 'documenti',
        sedeId: null,
      });
      await api.chiama(
        'POST',
        `${t}/documenti`,
        { titolo, categoriaId: manuali, sedeId: null, scadenza: null, fileId },
        marco,
      );
    }

    // F-019: addetti (anche senza account) e Responsabile HACCP aziendale.
    const addetti = new Map<string, string>();
    for (const a of [
      { nome: 'Marco', cognome: 'Bianchi', mansione: 'Titolare', email: 'marco@esempio.it' },
      {
        nome: 'Giulia',
        cognome: 'Verdi',
        mansione: 'Responsabile di cucina',
        email: 'giulia@esempio.it',
      },
      { nome: 'Ahmed', cognome: 'Karim', mansione: 'Cuoco', email: 'ahmed@esempio.it' },
      { nome: 'Sara', cognome: 'Neri', mansione: 'Cameriera', email: null },
      // F-086: quinto addetto di docs/03 (nome di fantasia, senza account).
      { nome: 'Luca', cognome: 'Gallo', mansione: 'Aiuto cuoco', email: null },
    ]) {
      const r = await api.chiama<{ id: string }>(
        'POST',
        `${t}/addetti`,
        {
          nome: a.nome,
          cognome: a.cognome,
          mansione: a.mansione,
          sedi: [sedeId],
          utenteId: a.email ? (id.get(a.email) ?? null) : null,
        },
        marco,
      );
      addetti.set(a.nome, r.corpo.id);
    }
    await api.chiama(
      'POST',
      `${t}/responsabili-haccp`,
      { addettoId: addetti.get('Giulia'), sedeId: null, dal: '2026-01-01' },
      marco,
    );

    // F-059: attestati di formazione con scadenza inserita a mano (date di esempio): uno in
    // scadenza, uno scaduto, uno senza scadenza; quello di Ahmed con il PDF dell'attestato.
    const giorni = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const attestatoAhmed = await api.carica(t, marco, {
      nome: 'attestato-ahmed.pdf',
      mime: 'application/pdf',
      contenuto: pdfDemo('Attestato di esempio - corso alimentaristi'),
      funzionalita: 'formazione',
      sedeId: null,
    });
    for (const a of [
      {
        nome: 'Ahmed',
        tipo: 'Corso alimentaristi (esempio)',
        scade: giorni(20),
        file: attestatoAhmed,
      },
      { nome: 'Sara', tipo: 'Corso alimentaristi (esempio)', scade: giorni(-5), file: null },
      { nome: 'Giulia', tipo: 'Corso responsabile HACCP (esempio)', scade: null, file: null },
    ]) {
      await api.chiama(
        'POST',
        `${t}/formazione/attestati`,
        {
          addettoId: addetti.get(a.nome),
          tipo: a.tipo,
          ente: 'Ente di formazione di esempio',
          rilasciatoIl: giorni(-700),
          scadeIl: a.scade,
          preavvisoGiorni: a.scade ? 30 : null,
          fileId: a.file,
        },
        marco,
      );
    }

    // F-060: piano HACCP aziendale in bozza; una sola sezione descrittiva compilata (testo di
    // esempio, nessun contenuto normativo), le altre da completare con il consulente.
    const pianoDemo = await api.chiama<{ id: string; versione: { id: string } }>(
      'POST',
      `${t}/piani`,
      { titolo: 'Piano HACCP – Trattoria da Esempio' },
      rossi,
    );
    const dettaglioPiano = await api.chiama<{ sezioni: { id: string; chiave: string }[] }>(
      'GET',
      `${t}/piani/${pianoDemo.corpo.id}`,
      undefined,
      rossi,
    );
    const attivita = dettaglioPiano.corpo.sezioni.find((x) => x.chiave === 'attivita');
    if (attivita) {
      await api.chiama(
        'PATCH',
        `${t}/versioni/${pianoDemo.corpo.versione.id}/sezioni/${attivita.id}`,
        {
          contenuto:
            '## Trattoria da Esempio\nRistorante con cucina tradizionale (testo di esempio).\n\n- Pranzo e cena\n- Cucina, sala, magazzino',
        },
        rossi,
      );
    }

    // F-061: fasi di processo di esempio (struttura del flusso, nessun contenuto normativo).
    let precedente: string | null = null;
    for (const nome of ['Ricevimento merci', 'Stoccaggio', 'Preparazione', 'Cottura', 'Servizio']) {
      const fase: { corpo: { id: string } } = await api.chiama<{ id: string }>(
        'POST',
        `${t}/versioni/${pianoDemo.corpo.versione.id}/fasi`,
        { nome, precedenti: precedente ? [precedente] : [] },
        rossi,
      );
      precedente = fase.corpo.id;
    }

    // F-062: matrice del rischio e un pericolo. ESEMPIO – da definire dal consulente HACCP:
    // assi, livelli e soglie servono solo a mostrare il calcolo (nessuna classificazione CCP).
    await api.chiama(
      'PUT',
      `${t}/matrice-rischio`,
      {
        nome: 'Matrice di esempio (da definire con il consulente)',
        assi: [
          {
            chiave: 'probabilita',
            etichetta: 'Probabilità',
            livelli: [
              { valore: 1, etichetta: 'Bassa' },
              { valore: 2, etichetta: 'Media' },
              { valore: 3, etichetta: 'Alta' },
            ],
          },
          {
            chiave: 'gravita',
            etichetta: 'Gravità',
            livelli: [
              { valore: 1, etichetta: 'Lieve' },
              { valore: 2, etichetta: 'Media' },
              { valore: 3, etichetta: 'Grave' },
            ],
          },
        ],
        operazione: 'prodotto',
        soglie: [
          { da: 1, etichetta: 'Basso (esempio)', colore: 'verde' },
          { da: 3, etichetta: 'Medio (esempio)', colore: 'giallo' },
          { da: 6, etichetta: 'Alto (esempio)', colore: 'rosso' },
        ],
      },
      rossi,
    );
    if (precedente) {
      // F-063: un punto critico di esempio (tipo e testi da definire con il consulente),
      // collegato per codice al punto di controllo "Abbattitore".
      await api.chiama(
        'POST',
        `${t}/versioni/${pianoDemo.corpo.versione.id}/punti-critici`,
        {
          faseId: precedente,
          tipo: 'CP',
          codice: 'ESEMPIO-1',
          limitiCritici: 'Da definire con il consulente HACCP (esempio)',
          responsabile: 'Giulia Verdi',
        },
        rossi,
      );
      for (const p of abbattitore.corpo.punti) {
        await api.chiama(
          'PATCH',
          `${t}/sedi/${sedeId}/punti-controllo/${p.id}`,
          { puntoCriticoCodice: 'ESEMPIO-1' },
          rossi,
        );
      }
      await api.chiama(
        'POST',
        `${t}/versioni/${pianoDemo.corpo.versione.id}/pericoli`,
        {
          faseId: precedente,
          categoria: 'biologico',
          descrizione: 'Pericolo di esempio da descrivere con il consulente',
          valutazione: { probabilita: 2, gravita: 2 },
        },
        rossi,
      );
    }

    // F-152: un fornitore aggiunto dopo il piano genera una proposta di aggiornamento.
    await api.chiama(
      'POST',
      `${t}/fornitori`,
      { ragioneSociale: 'Pescheria del Porto (demo)', categorie: ['Pesce'] },
      marco,
    );

    // F-023: un secondo cliente della consulente Anna Rossi, ancora da configurare, per
    // mostrare "I miei clienti" (nome dopo "Trattoria": l'ingresso resta sulla Trattoria).
    const cliente2 = await api.chiama<{ id: string }>(
      'POST',
      '/tenant',
      { ragioneSociale: 'Zafferano Bistrot (demo)', tipologiaAttivita: 'Ristorazione' },
      marco,
    );
    const t2 = `/t/${cliente2.corpo.id}`;
    const sede2 = await api.chiama<{ id: string }>(
      'POST',
      `${t2}/sedi`,
      { nome: 'Piazza Duomo 3' },
      marco,
    );
    await api.chiama(
      'POST',
      `${t2}/sedi/${sede2.corpo.id}/punti-controllo/guidata`,
      { template: 'temperatura', apparecchi: [{ nome: 'Frigo bar' }, { nome: 'Cella' }] },
      marco,
    );
    await sql`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, invitato_da)
      values (${id.get('rossi@esempio.it') ?? null}, ${cliente2.corpo.id}, 'consulente', 'attivo', true,
        ${id.get('marco@esempio.it') ?? null})`;

    // F-022: PIN per il tablet condiviso (ESEMPIO di prova, solo per la demo).
    for (const email of ['ahmed@esempio.it', 'giulia@esempio.it']) {
      const [m] = await sql<{ id: string }[]>`
        select id from membership where tenant_id = ${tenantId} and utente_id = ${id.get(email) ?? null}`;
      if (m) await api.chiama('PUT', `${t}/membri/${m.id}/pin`, { pin: '1234' }, marco);
    }

    // F-020: un invito in attesa (il link compare nel terminale di `pnpm demo`).
    await api.chiama(
      'POST',
      `${t}/inviti`,
      { email: 'luca@esempio.it', ruolo: 'dipendente', tutteLeSedi: true, sedi: [] },
      marco,
    );
    // F-024: un Auditor (es. un ente esterno) con accesso a scadenza, in sola lettura.
    await api.chiama(
      'POST',
      `${t}/inviti`,
      {
        email: 'ispettore@esempio.it',
        ruolo: 'auditor',
        tutteLeSedi: true,
        sedi: [],
        validoAl: new Date(Date.now() + 60 * 86_400_000).toISOString(),
      },
      marco,
    );

    // ESEMPIO – da definire dal consulente HACCP
    const limitiEsempio: Record<string, { min?: number; max?: number }> = {
      'Frigo carni': { max: 4 },
      'Frigo latticini': { max: 4 },
      'Congelatore 1': { max: -18 },
      'Cella verdure': { max: 8 },
    };
    for (const p of guidata.corpo.punti) {
      await api.chiama(
        'PATCH',
        `${t}/sedi/${sedeId}/punti-controllo/${p.id}`,
        {
          limiti: { temperatura: limitiEsempio[p.nome] },
          // ESEMPIO – da definire dal consulente HACCP
          frequenza: {
            tipo: 'ricorrente',
            periodo: 'giornaliera',
            orari: ['08:00', '16:00'],
            finestraMinuti: 120,
          },
          apreNcAuto: true,
          gravitaNcId: gravitaMaggiore,
          azioniCorrettive: ['Prodotto spostato in altro frigorifero', 'Chiamato il tecnico'],
          valoriEsempio: true,
        },
        rossi,
      );
    }

    // F-049: storico di esempio, controlli degli ultimi tre giorni registrati da Ahmed (uno
    // fuori limite, con l'azione correttiva). Valori inventati per la demo, non indicazioni.
    const ahmed = cookie.get('ahmed@esempio.it') ?? '';
    const valoriStorico: Record<string, number[]> = {
      'Frigo carni': [3.1, 2.8, 3.4, 6.5, 2.9, 3.0],
      'Frigo latticini': [2.5, 3.0, 2.7, 3.2, 2.9, 2.6],
      'Congelatore 1': [-19.5, -20.1, -19.8, -20.4, -19.9, -20.2],
      'Cella verdure': [5.5, 6.1, 5.8, 6.4, 5.9, 6.0],
    };
    const oreFa = [72, 64, 48, 40, 24, 16];
    for (const [i, ore] of oreFa.entries()) {
      for (const p of guidata.corpo.punti) {
        const temperatura = valoriStorico[p.nome]?.[i] ?? 0;
        const massimo = limitiEsempio[p.nome]?.max ?? Infinity;
        await api.chiama(
          'POST',
          `${t}/sedi/${sedeId}/registrazioni`,
          {
            id: randomUUID(),
            puntoId: p.id,
            eseguitaIl: new Date(Date.now() - ore * 3_600_000).toISOString(),
            valori: { temperatura },
            ...(temperatura > massimo
              ? { azioneCorrettiva: 'Prodotto spostato in altro frigorifero' }
              : {}),
          },
          ahmed,
        );
      }
    }

    // F-086: un mese di storico (dal 4° al 30° giorno fa, un controllo al giorno per punto, alle
    // 8 circa) con due fuori limite sul frigo carni che aprono la NC in automatico. Valori di
    // fantasia nei limiti di esempio, non indicazioni.
    const ncStorico: string[] = [];
    for (let giorno = 30; giorno >= 4; giorno--) {
      for (const [k, p] of guidata.corpo.punti.entries()) {
        const limiti = limitiEsempio[p.nome] ?? {};
        const serie = (valoriStorico[p.nome] ?? [0]).filter(
          (v) => v <= (limiti.max ?? Infinity) && v >= (limiti.min ?? -Infinity),
        );
        const fuori = p.nome === 'Frigo carni' && (giorno === 23 || giorno === 12);
        const temperatura = fuori
          ? (limiti.max ?? 0) + 2.5
          : (serie[(giorno + k) % serie.length] ?? 0);
        const esito = await api.chiama<{ ncId: string | null }>(
          'POST',
          `${t}/sedi/${sedeId}/registrazioni`,
          {
            id: randomUUID(),
            puntoId: p.id,
            eseguitaIl: new Date(Date.now() - (giorno * 24 + 2) * 3_600_000).toISOString(),
            valori: { temperatura },
            ...(fuori ? { azioneCorrettiva: 'Prodotto spostato in altro frigorifero' } : {}),
          },
          ahmed,
        );
        if (esito.corpo.ncId) ncStorico.push(esito.corpo.ncId);
      }
    }

    // F-139: materie prime di fantasia e un ricevimento di Ahmed con i lotti della consegna.
    const materie = new Map<string, string>();
    for (const m of [
      {
        nome: 'Mozzarella (demo)',
        categoria: 'Latticini',
        unita: 'kg',
        fornitore: 'Latteria Val di Sole (demo)',
      },
      {
        nome: 'Ricotta (demo)',
        categoria: 'Latticini',
        unita: 'kg',
        fornitore: 'Latteria Val di Sole (demo)',
      },
      {
        nome: 'Pomodori (demo)',
        categoria: 'Verdura',
        unita: 'kg',
        fornitore: 'Ortofrutta Bianchi (demo)',
      },
    ]) {
      const r = await api.chiama<{ id: string }>(
        'POST',
        `${t}/materie-prime`,
        {
          nome: m.nome,
          categoria: m.categoria,
          unita: m.unita,
          fornitori: [fornitori.get(m.fornitore)],
        },
        marco,
      );
      materie.set(m.nome, r.corpo.id);
    }
    {
      const ricevimentoId = randomUUID();
      await api.chiama(
        'POST',
        `${t}/sedi/${sedeId}/registrazioni`,
        {
          id: ricevimentoId,
          puntoId: puntoRicevimento.corpo.id,
          eseguitaIl: new Date(Date.now() - 26 * 3_600_000).toISOString(),
          valori: {
            fornitore: { id: fornitori.get('Latteria Val di Sole (demo)'), nome: '' },
            prodotto: 'Latticini',
            lotto: 'LV-2026-10',
            imballo_integro: true,
            etichetta_presente: true,
            ddt_presente: true,
          },
        },
        ahmed,
      );
      const tra = (giorni: number) =>
        new Date(Date.now() + giorni * 86_400_000).toISOString().slice(0, 10);
      const lottiRicevuti = await api.chiama<{ lotti: { id: string; codice: string }[] }>(
        'POST',
        `${t}/sedi/${sedeId}/registrazioni/${ricevimentoId}/lotti`,
        {
          righe: [
            {
              materiaPrimaId: materie.get('Mozzarella (demo)'),
              codice: 'MZ-0915',
              scadenza: tra(6),
              quantita: 5,
            },
            {
              materiaPrimaId: materie.get('Ricotta (demo)'),
              codice: 'RC-0912',
              scadenza: tra(3),
              quantita: 2,
            },
          ],
        },
        ahmed,
      );
      // F-142: una ricetta di fantasia e la preparazione di Ahmed con i lotti appena ricevuti.
      const ricetta = await api.chiama<{ id: string }>(
        'POST',
        `${t}/ricette`,
        {
          nome: 'Ravioli ricotta e mozzarella (demo)',
          ingredienti: [materie.get('Ricotta (demo)'), materie.get('Mozzarella (demo)')],
        },
        marco,
      );
      const lottoDi = (codice: string) =>
        lottiRicevuti.corpo.lotti.find((l) => l.codice === codice)?.id;
      const ravioli = await api.chiama<{ id: string }>(
        'POST',
        `${t}/sedi/${sedeId}/preparazioni`,
        {
          ricettaId: ricetta.corpo.id,
          nome: 'Ravioli ricotta e mozzarella (demo)',
          preparataIl: new Date(Date.now() - 2 * 3_600_000).toISOString(),
          ingredienti: [{ lottoId: lottoDi('RC-0912') }, { lottoId: lottoDi('MZ-0915') }],
          quantita: 3,
          unita: 'kg',
        },
        ahmed,
      );
      // F-143: secondo livello della catena, visibile in "Tracciabilità e richiamo".
      await api.chiama(
        'POST',
        `${t}/sedi/${sedeId}/preparazioni`,
        {
          nome: 'Teglia di ravioli gratinati (demo)',
          preparataIl: new Date(Date.now() - 3_600_000).toISOString(),
          ingredienti: [{ preparazioneId: ravioli.corpo.id }, { lottoId: lottoDi('MZ-0915') }],
        },
        ahmed,
      );
      // F-140: il DDT della consegna (immagine di prova al posto della foto).
      const paginaDdt = await api.carica(t, ahmed, {
        nome: 'ddt-demo.png',
        mime: 'image/png',
        contenuto: planimetriaDemo(),
        funzionalita: 'registri',
        sedeId,
      });
      await api.chiama(
        'POST',
        `${t}/sedi/${sedeId}/ddt`,
        {
          numero: 'DDT 145/2026 (demo)',
          data: new Date(Date.now() - 26 * 3_600_000).toISOString().slice(0, 10),
          registrazioneId: ricevimentoId,
          pagine: [paginaDdt],
        },
        ahmed,
      );
    }

    // F-098: checklist di prova della consulente, un audit interno completato (una voce non
    // conforme apre la NC) e uno pianificato. ESEMPIO – voci da definire dal consulente HACCP.
    {
      const checklist = await api.chiama<{ id: string }>(
        'POST',
        `${t}/checklist-verifica`,
        {
          nome: 'Igiene dei locali (demo)',
          voci: [
            { testo: 'Pavimenti e pareti puliti (esempio)', sezione: 'Locali' },
            { testo: 'Zanzariere integre (esempio)', sezione: 'Locali' },
            { testo: 'Registri dei controlli compilati (esempio)', sezione: 'Documenti' },
          ],
        },
        rossi,
      );
      const tra = (giorni: number) =>
        new Date(Date.now() + giorni * 86_400_000).toISOString().slice(0, 10);
      const audit = await api.chiama<{ id: string; voci: { id: string }[] }>(
        'POST',
        `${t}/sedi/${sedeId}/verifiche`,
        { checklistId: checklist.corpo.id, pianificataIl: tra(-3), auditore: 'Anna Rossi' },
        rossi,
      );
      const [v1, v2, v3] = audit.corpo.voci.map((v) => v.id);
      await api.chiama(
        'PUT',
        `${t}/sedi/${sedeId}/verifiche/${audit.corpo.id}`,
        {
          esiti: {
            [v1 ?? '']: { esito: 'conforme' },
            [v2 ?? '']: {
              esito: 'non_conforme',
              note: 'Rete della finestra del magazzino strappata',
            },
            [v3 ?? '']: { esito: 'conforme' },
          },
          completa: true,
        },
        rossi,
      );
      await api.chiama(
        'POST',
        `${t}/sedi/${sedeId}/verifiche`,
        { checklistId: checklist.corpo.id, pianificataIl: tra(25), auditore: 'Anna Rossi' },
        rossi,
      );
    }

    // F-051: una NC aperta a mano da Ahmed, presa in carico da Giulia.
    const giulia = cookie.get('giulia@esempio.it') ?? '';
    // F-071: regola d'esempio con l'email immediata per le NC aperte (nella demo le email si
    // stampano nel terminale); il digest giornaliero parte all'ora predefinita d'esempio.
    await api.chiama(
      'PUT',
      `${t}/regole-notifica`,
      {
        sedeId: null,
        evento: 'nc.aperta',
        ruoli: ['responsabile_haccp', 'admin'],
        utenti: [],
        canali: ['in_app', 'email'],
        anticipoMinuti: null,
        attiva: true,
      },
      marco,
    );
    const nc = await api.chiama<{ id: string }>(
      'POST',
      `${t}/sedi/${sedeId}/nc`,
      {
        titolo: 'Guarnizione del frigo latticini danneggiata',
        descrizione: 'Lo sportello non chiude bene.',
        azioneImmediata: 'Prodotti spostati nel frigo carni',
        rilevataIl: new Date(Date.now() - 30 * 3_600_000).toISOString(),
      },
      ahmed,
    );
    await api.chiama(
      'PATCH',
      `${t}/nc/${nc.corpo.id}`,
      { responsabileId: id.get('giulia@esempio.it'), gravitaId: gravitaMaggiore },
      giulia,
    );
    await api.chiama('POST', `${t}/nc/${nc.corpo.id}/transizioni`, { a: 'in_trattamento' }, giulia);
    await api.chiama(
      'POST',
      `${t}/nc/${nc.corpo.id}/commenti`,
      { testo: 'Chiesto l’intervento del tecnico del frigorifero.' },
      giulia,
    );

    // F-086: la NC più vecchia dello storico chiusa da Giulia (causa, azione, verifica efficace e
    // firma); l'altra resta aperta. Testi di esempio.
    const [ncDaChiudere] = ncStorico;
    if (ncDaChiudere) {
      const percorsoNc = `${t}/nc/${ncDaChiudere}`;
      await api.chiama(
        'PATCH',
        percorsoNc,
        {
          responsabileId: id.get('giulia@esempio.it'),
          causa: 'Porta del frigo lasciata socchiusa durante il servizio (esempio).',
          azioneCorrettiva: 'Richiamo al personale e controllo della chiusura a fine turno.',
        },
        giulia,
      );
      for (const a of ['in_trattamento', 'in_verifica'])
        await api.chiama('POST', `${percorsoNc}/transizioni`, { a }, giulia);
      await api.chiama('POST', `${percorsoNc}/verifica`, { esito: 'efficace' }, giulia);
      const firma = await api.chiama<{ id: string }>(
        'POST',
        `${t}/firme`,
        {
          entitaTipo: 'non_conformita',
          entitaId: ncDaChiudere,
          azione: 'chiude',
          password: PASSWORD_DEMO,
        },
        giulia,
      );
      await api.chiama(
        'POST',
        `${percorsoNc}/transizioni`,
        { a: 'chiusa', firmaId: firma.corpo.id },
        giulia,
      );
    }

    // F-086: la prima versione del piano HACCP approvata da Giulia con la firma, e una nuova
    // revisione in bozza su cui continuare a lavorare con il consulente.
    await api.chiama('POST', `${t}/versioni/${pianoDemo.corpo.versione.id}/invia`, {}, rossi);
    const firmaPiano = await api.chiama<{ id: string }>(
      'POST',
      `${t}/firme`,
      {
        entitaTipo: 'piano_versione',
        entitaId: pianoDemo.corpo.versione.id,
        azione: 'approva',
        password: PASSWORD_DEMO,
      },
      giulia,
    );
    await api.chiama(
      'POST',
      `${t}/versioni/${pianoDemo.corpo.versione.id}/esito`,
      { esito: 'approvata', firmaId: firmaPiano.corpo.id },
      giulia,
    );
    await api.chiama(
      'POST',
      `${t}/piani/${pianoDemo.corpo.id}/versioni`,
      { note: 'Revisione annuale (esempio)' },
      rossi,
    );

    // F-169 (Q-007): soglia di inserimento tardivo della sede, impostata alla fine perché lo
    // storico di esempio qui sopra è caricato "a posteriori".
    // ESEMPIO – da definire dal consulente HACCP
    await api.chiama('PATCH', `${t}/sedi/${sedeId}`, { sogliaTardivaMinuti: 120 }, marco);

    const dati: DatiDemo = {
      tenantId,
      sedeId,
      password: PASSWORD_DEMO,
      utenti: UTENTI.map((u) => ({
        ...u,
        ...(u.ruolo === 'admin' ? { dueFattori: dueFattoriMarco } : {}),
        ...(u.ruolo === 'consulente' ? { dueFattori: dueFattoriRossi } : {}),
      })),
    };
    mkdirSync(dirname(o.file), { recursive: true });
    writeFileSync(o.file, JSON.stringify(dati, null, 2));
    return dati;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

const RUOLI: Record<UtenteDemo['ruolo'], string> = {
  admin: 'Amministratore',
  responsabile_haccp: 'Responsabile HACCP',
  consulente: 'Consulente',
  dipendente: 'Dipendente',
};

/** Riepilogo per il terminale. */
export function descriviDatiDemo(d: DatiDemo): string {
  const righe = [`  Utenti demo (password per tutti: ${d.password})`];
  for (const u of d.utenti) {
    righe.push(`   • ${RUOLI[u.ruolo].padEnd(19)} ${u.email}`);
    if (u.dueFattori) {
      righe.push(
        `       2FA: aggiungi nell'app di autenticazione la chiave ${u.dueFattori.segreto}`,
        `       oppure usa un codice di backup (uno per accesso): ${u.dueFattori.codiciBackup.slice(0, 3).join(', ')}…`,
      );
    }
  }
  return righe.join('\n');
}
