/** Pacchetto ispezione e PDF delle NC (F-079) su PostgreSQL reale; Chromium vero se presente. */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright-core';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema, type ContestoJob } from './coda.js';
import { datiAutocontrolloIspezione } from './export-autocontrollo-ispezione.js';
import { datiNc } from './export-nc.js';
import { nomeSicuro } from './export-pacchetto.js';
import { jobExport } from './export.js';
import { stampanteChromium } from './pdf.js';
import { archivioWorker } from './storage.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;
const cartella = mkdtempSync(join(tmpdir(), 'pacchetto-'));
const stampante = stampanteChromium(process.env['CHROMIUM_PATH']);
const chromiumPresente = existsSync(process.env['CHROMIUM_PATH'] ?? chromium.executablePath());

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});
afterAll(async () => {
  await stampante.chiudi();
  await conn.chiudi();
  await admin.end({ timeout: 5 });
  rmSync(cartella, { recursive: true, force: true });
});

async function azienda() {
  const tenantId = randomUUID();
  const sede = randomUUID();
  const utente = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
  await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenantId}, 'Via Roma 1')`;
  await admin`insert into utente (id, email, nome) values (${utente}, ${`${utente}@esempio.test`}, 'Giulia')`;
  // NC del periodo con un allegato e una fuori periodo.
  const nc = randomUUID();
  await admin`insert into non_conformita (id, tenant_id, sede_id, codice, origine, titolo, rilevata_il, rilevata_da, stato)
    values (${nc}, ${tenantId}, ${sede}, 'NC-2026-001', 'manuale', 'Guarnizione rotta', '2026-10-01T08:00:00Z', ${utente}, 'aperta'),
           (${randomUUID()}, ${tenantId}, ${sede}, 'NC-2026-000', 'manuale', 'Vecchia', '2026-08-01T08:00:00Z', ${utente}, 'chiusa')`;
  await admin`insert into nc_evento (tenant_id, sede_id, nc_id, tipo, dati, utente_id, il) values
    (${tenantId}, ${sede}, ${nc}, 'creata', '{}', ${utente}, '2026-10-01T08:00:00Z'),
    (${tenantId}, ${sede}, ${nc}, 'allegato', ${admin.json({ fileId: randomUUID(), nome: 'foto-guarnizione.jpg', mime: 'image/jpeg' })}, ${utente}, '2026-10-01T09:00:00Z'),
    (${tenantId}, ${sede}, ${nc}, 'stato', ${admin.json({ da: 'aperta', a: 'in_trattamento' })}, ${utente}, '2026-10-01T10:00:00Z')`;
  // Documento valido con file e documento scaduto.
  const categoria = randomUUID();
  await admin`insert into categoria_documento (id, tenant_id, nome) values (${categoria}, ${tenantId}, 'Contratti')`;
  const documento = async (
    titolo: string,
    scadenza: string | null,
    nomeFile: string,
    sedeId: string | null = null,
  ) => {
    const id = randomUUID();
    const fileId = randomUUID();
    const versione = randomUUID();
    const chiave = `t/${tenantId}/${fileId}`;
    mkdirSync(dirname(join(cartella, chiave)), { recursive: true });
    writeFileSync(join(cartella, chiave), `%PDF-1.7 ${titolo}`);
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage, nome_originale, mime, dimensione, sha256, stato, caricato_da)
      values (${fileId}, ${tenantId}, ${sedeId}, 'documenti', ${chiave}, ${nomeFile}, 'application/pdf', 10, ${'a'.repeat(64)}, 'caricato', ${utente})`;
    await admin`insert into documento (id, tenant_id, sede_id, categoria_id, titolo, scadenza, creato_da)
      values (${id}, ${tenantId}, ${sedeId}, ${categoria}, ${titolo}, ${scadenza}, ${utente})`;
    await admin`insert into documento_versione (id, tenant_id, sede_id, documento_id, numero, file_id, caricata_da, stato)
      values (${versione}, ${tenantId}, ${sedeId}, ${id}, 1, ${fileId}, ${utente}, 'approvata')`;
    await admin`update documento set versione_corrente_id = ${versione} where id = ${id}`;
    return id;
  };
  await documento('Contratto disinfestazione', '2999-01-01', 'Contratto Disinfestazione è.pdf');
  await documento('Autorizzazione scaduta', '2020-01-01', 'vecchia.pdf');
  // F-174: manuale HACCP della sede.
  const manuale = await documento('Manuale HACCP', null, 'Manuale HACCP.pdf', sede);
  await admin`insert into manuale_haccp (tenant_id, sede_id, documento_id, creato_da)
    values (${tenantId}, ${sede}, ${manuale}, ${utente})`;
  // F-140: DDT del periodo con una pagina.
  const pagina = randomUUID();
  const chiavePagina = `t/${tenantId}/${pagina}`;
  mkdirSync(dirname(join(cartella, chiavePagina)), { recursive: true });
  writeFileSync(join(cartella, chiavePagina), 'jpeg-finto');
  await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage, nome_originale, mime, dimensione, sha256, stato, caricato_da)
    values (${pagina}, ${tenantId}, ${sede}, 'registri', ${chiavePagina}, 'ddt.jpg', 'image/jpeg', 10, ${'b'.repeat(64)}, 'caricato', ${utente})`;
  await admin`insert into ddt (tenant_id, sede_id, numero, data, pagine, creato_da)
    values (${tenantId}, ${sede}, 'DDT 145/2026', '2026-10-02', ${[pagina]}, ${utente})`;
  // Piano approvato.
  const piano = randomUUID();
  await admin`insert into piano (id, tenant_id, titolo) values (${piano}, ${tenantId}, 'Piano HACCP')`;
  await admin`insert into piano_versione (tenant_id, piano_id, numero, stato, snapshot, hash_snapshot, approvata_il, approvata_da)
    values (${tenantId}, ${piano}, 1, 'approvata', ${admin.json({
      pianoId: piano,
      titolo: 'Piano HACCP',
      sedeId: null,
      numero: 1,
      sezioni: [],
      fasi: [],
      pericoli: [],
      puntiCritici: [],
      diagrammaFileId: null,
    })}, ${'d'.repeat(64)}, '2026-09-01T08:00:00Z', ${utente})`;

  // F-252: sistema di autocontrollo. File caricato (certificato o referto) nella sede.
  const fileSede = async (nome: string) => {
    const id = randomUUID();
    const chiave = `t/${tenantId}/${id}`;
    mkdirSync(dirname(join(cartella, chiave)), { recursive: true });
    writeFileSync(join(cartella, chiave), `%PDF-1.7 ${nome}`);
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage, nome_originale, mime, dimensione, sha256, stato, caricato_da)
      values (${id}, ${tenantId}, ${sede}, 'registri', ${chiave}, ${nome}, 'application/pdf', 10, ${'c'.repeat(64)}, 'caricato', ${utente})`;
    return id;
  };
  // Procedure: aziendale in vigore, della sede solo in bozza, di un'altra sede, archiviata.
  const altraSede = randomUUID();
  await admin`insert into sede (id, tenant_id, nome) values (${altraSede}, ${tenantId}, 'Altra sede')`;
  const sezioni = {
    scopo: 'Tenere **pulita** la cucina',
    campo_applicazione: '',
    responsabilita: '- Responsabile HACCP',
    modalita_operative: '',
    monitoraggio: '',
    azioni_correttive: '',
    verifica: '',
    documenti_collegati: '',
  };
  // Collegamenti veri della procedura: un modello di registro e un punto di controllo per sede.
  const modelloReg = randomUUID();
  await admin`insert into modello_registro (id, tenant_id, tipo, nome) values (${modelloReg}, ${tenantId}, 'temperatura', 'Temperature')`;
  const punto = async (sedeId: string, nome: string) => {
    const locale = randomUUID();
    const id = randomUUID();
    await admin`insert into locale (id, tenant_id, sede_id, nome) values (${locale}, ${tenantId}, ${sedeId}, ${`Cucina ${nome}`})`;
    await admin`insert into punto_controllo (id, tenant_id, sede_id, modello_id, locale_id, nome)
      values (${id}, ${tenantId}, ${sedeId}, ${modelloReg}, ${locale}, ${nome})`;
    return id;
  };
  const cella = await punto(sede, 'Cella 1');
  const cellaAltrove = await punto(altraSede, 'Cella altrove');
  const procedura = async (
    titolo: string,
    sedeId: string | null,
    approvata: boolean,
    archiviata = false,
  ) => {
    const id = randomUUID();
    await admin`insert into procedura (id, tenant_id, sede_id, titolo, sezioni, stato, archiviata, creata_da)
      values (${id}, ${tenantId}, ${sedeId}, ${titolo}, ${admin.json(sezioni)}, ${approvata ? 'approvata' : 'bozza'}, ${archiviata}, ${utente})`;
    if (!approvata) return;
    const firma = randomUUID();
    await admin`insert into firma (id, tenant_id, utente_id, entita_tipo, entita_id, azione, hash_contenuto, metodo)
      values (${firma}, ${tenantId}, ${utente}, 'procedura', ${id}, 'approva', ${'e'.repeat(64)}, 'conferma_autenticata')`;
    await admin`insert into procedura_versione (tenant_id, procedura_id, sede_id, numero, contenuto, firma_id, approvata_da, approvata_il)
      values (${tenantId}, ${id}, ${sedeId}, 2, ${admin.json({
        titolo,
        tipologie: [],
        sezioni,
        // Contenuto come lo salva l'api (grezzo: chiavi e id, issue #186).
        sezioniPiano: ['prerequisiti'],
        modelliRegistro: [modelloReg],
        puntiControllo: [cella, cellaAltrove],
      })}, ${firma}, ${utente}, '2026-09-10T08:00:00Z')`;
  };
  await procedura('Pulizia e sanificazione', null, true);
  await procedura('Allergeni', sede, false);
  await procedura('Procedura di un altro locale', altraSede, true);
  await procedura('Vecchia procedura', null, true, true);
  // Strumento con una verifica nel periodo (con certificato) e una fuori periodo.
  const strumento = randomUUID();
  await admin`insert into strumento_misura (id, tenant_id, sede_id, nome, tipo, codice, unita_misura, prossima_verifica_il)
    values (${strumento}, ${tenantId}, ${sede}, 'Termometro sonda', 'sonda', 'T-01', '°C', '2027-04-01')`;
  const certificato = await fileSede('Rapporto taratura.pdf');
  await admin`insert into verifica_strumento (tenant_id, sede_id, strumento_id, tipo, eseguita_il, eseguita_da_testo, valore_riferimento, valore_letto, tolleranza, esito, certificati, registrato_da)
    values (${tenantId}, ${sede}, ${strumento}, 'taratura', '2026-10-05', 'Laboratorio Metro', 0, 0.3, 0.5, 'entro_tolleranza', ${[certificato]}, ${utente}),
           (${tenantId}, ${sede}, ${strumento}, 'verifica', '2026-08-05', 'Giulia', null, null, null, 'entro_tolleranza', '{}', ${utente})`;
  // Voce di campionamento con un esito nel periodo (con referto).
  const voce = randomUUID();
  await admin`insert into voce_campionamento (id, tenant_id, sede_id, nome, matrice, oggetto, pericolo_testo, laboratorio)
    values (${voce}, ${tenantId}, ${sede}, 'Tampone piano lavoro', 'superficie', 'Piano di lavoro', 'Listeria', 'Lab Alfa')`;
  const referto = await fileSede('Referto 77.pdf');
  await admin`insert into esito_analisi (tenant_id, sede_id, voce_id, campionato_il, laboratorio, numero_referto, risultati, esito, referti, registrato_da)
    values (${tenantId}, ${sede}, ${voce}, '2026-10-12', 'Lab Alfa', 'R-77', '[]', 'soddisfacente', ${[referto]}, ${utente})`;
  // Riesame firmato e uno in bozza del piano in vigore.
  const firmaRiesame = randomUUID();
  await admin`insert into firma (id, tenant_id, utente_id, entita_tipo, entita_id, azione, hash_contenuto, metodo)
    values (${firmaRiesame}, ${tenantId}, ${utente}, 'riesame_piano', ${piano}, 'approva', ${'f'.repeat(64)}, 'conferma_autenticata')`;
  await admin`insert into riesame_piano (tenant_id, piano_id, stato, eseguito_il, esito, eseguito_da_testo, modifiche, firma_id, firmato_il, firmato_da, registrato_da)
    values (${tenantId}, ${piano}, 'firmato', '2026-09-20', 'modifiche_necessarie', 'Marco Bianchi', 'Nuovo CCP', ${firmaRiesame}, '2026-09-20T10:00:00Z', ${utente}, ${utente}),
           (${tenantId}, ${piano}, 'bozza', '2026-10-20', 'nessuna_modifica', 'Marco Bianchi', null, null, null, null, ${utente})`;
  return { tenantId, sede, utente };
}

const ctx = (): ContestoJob => ({
  id: randomUUID(),
  ripetizione: 0,
  db: conn.db,
  log: () => undefined,
  accoda: () => Promise.resolve(null),
});

describe('pacchetto ispezione e NC', () => {
  it('NC del periodo con storico e allegati elencati', async () => {
    const { tenantId, sede } = await azienda();
    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiNc(tx, sede, '2026-10-01', '2026-10-31'),
    );
    expect(d.nc.map((n) => n.codice)).toEqual(['NC-2026-001']);
    expect(d.nc[0]?.allegati).toEqual(['foto-guarnizione.jpg']);
    expect(d.nc[0]?.eventi.map((e) => e.testo)).toEqual([
      'Aperta',
      'Allegato: foto-guarnizione.jpg',
      'Stato: Aperta → In trattamento',
    ]);
    expect(d.nc[0]?.rilevataDa).toBe('Giulia');
  });

  it('F-252: procedure in vigore, strumenti, analisi e riesami della sede', async () => {
    const { tenantId, sede } = await azienda();
    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiAutocontrolloIspezione(tx, { sedeId: sede, dal: '2026-10-01', al: '2026-10-31' }),
    );
    expect(d.procedure.map((p) => p.titolo)).toEqual(['Pulizia e sanificazione']);
    expect(d.procedure[0]).toMatchObject({
      aziendale: true,
      versione: 2,
      approvataIl: '2026-09-10',
      approvataDa: 'Giulia',
      sezioniPiano: ['Programmi di prerequisiti'],
      modelliRegistro: ['Temperature'],
      puntiControllo: ['Cella 1'],
    });
    expect(d.procedure[0]?.sezioni[0]).toEqual({
      titolo: 'Scopo',
      testo: 'Tenere **pulita** la cucina',
    });
    expect(d.strumenti.strumenti).toMatchObject([{ nome: 'Termometro sonda', codice: 'T-01' }]);
    expect(d.strumenti.verifiche).toHaveLength(1);
    expect(d.strumenti.verifiche[0]).toMatchObject({
      tipo: 'taratura',
      valoreLetto: 0.3,
      certificati: ['Rapporto taratura.pdf'],
    });
    expect(d.analisi.esiti).toMatchObject([
      { voce: 'Tampone piano lavoro', numeroReferto: 'R-77', referti: ['Referto 77.pdf'] },
    ]);
    expect(d.riesami.piani).toHaveLength(1);
    expect(d.riesami.piani[0]?.riesami).toMatchObject([
      { esito: 'modifiche_necessarie', modifiche: 'Nuovo CCP', firmatoIl: '2026-09-20' },
    ]);
    expect(d.allegati.map((a) => [a.cartella, a.nome])).toEqual([
      ['strumenti/rapporti', 'Rapporto taratura.pdf'],
      ['analisi/referti', 'Referto 77.pdf'],
    ]);
  });

  it('nomi di file sicuri nello ZIP', () => {
    expect(nomeSicuro('../../Contratto è.pdf')).toBe('Contratto-e.pdf');
    expect(nomeSicuro('')).toBe('file');
  });

  it.skipIf(!chromiumPresente)(
    'ZIP con piano in vigore, registri, NC, documenti validi, manuale HACCP e manifest con gli hash',
    async () => {
      const { tenantId, sede, utente } = await azienda();
      // F-211: un file segnalato dall'antivirus non entra nello ZIP.
      await admin`update file set stato_scansione = 'infetto'
        where tenant_id = ${tenantId} and nome_originale = 'Rapporto taratura.pdf'`;
      const exportId = randomUUID();
      await admin`insert into export_job (id, tenant_id, sede_id, richiesto_da, tipo, parametri)
        values (${exportId}, ${tenantId}, ${sede}, ${utente}, 'pacchetto_ispezione', ${admin.json({ dal: '2026-10-01', al: '2026-10-31' })})`;
      const archivio = archivioWorker({ tipo: 'locale', cartella });
      await jobExport({ stampa: stampante.stampa, archivio }).esegui({ tenantId, exportId }, ctx());
      const [e] = await admin<{ stato: string; file_id: string; impronta: string }[]>`
        select stato, file_id, impronta from export_job where id = ${exportId}`;
      expect(e?.stato).toBe('completato');
      const [f] = await admin<{ chiave_storage: string; mime: string; nome_originale: string }[]>`
        select chiave_storage, mime, nome_originale from file where id = ${e?.file_id ?? ''}`;
      expect(f?.mime).toBe('application/zip');
      expect(f?.nome_originale).toBe('pacchetto-ispezione-2026-10-01-2026-10-31.zip');
      const zip = unzipSync(readFileSync(join(cartella, f?.chiave_storage ?? '')));
      expect(Object.keys(zip).sort()).toEqual([
        'analisi/campionamento-ed-esiti.pdf',
        'analisi/referti/001-2026-10-12-Tampone-piano-lavoro-Referto-77.pdf',
        'ddt/2026-10-02-DDT-145-2026-pagina-1.jpg',
        'documenti/001-Contratto-Disinfestazione-e.pdf',
        'documenti/elenco-documenti.pdf',
        'manifest.json',
        'manuale-haccp/versione-1-Manuale-HACCP.pdf',
        'non-conformita.pdf',
        'piano/Piano-HACCP-versione-1.pdf',
        'piano/riesami.pdf',
        'procedure/01-Pulizia-e-sanificazione-versione-2.pdf',
        'registri.pdf',
        'strumenti/strumenti-e-verifiche.pdf',
      ]);
      const manifestBytes = zip['manifest.json'] ?? new Uint8Array();
      expect(createHash('sha256').update(manifestBytes).digest('hex')).toBe(e?.impronta);
      const manifest = JSON.parse(Buffer.from(manifestBytes).toString('utf8')) as {
        file: { percorso: string; sha256: string; byte: number }[];
        manualeHaccp: string | null;
      };
      expect(manifest.file).toHaveLength(12);
      expect(manifest.manualeHaccp).toBe('manuale-haccp/versione-1-Manuale-HACCP.pdf');
      for (const voce of manifest.file) {
        const b = zip[voce.percorso] ?? new Uint8Array();
        expect(createHash('sha256').update(b).digest('hex')).toBe(voce.sha256);
        expect(b.length).toBe(voce.byte);
      }
      expect(
        Buffer.from(zip['registri.pdf'] ?? [])
          .subarray(0, 5)
          .toString(),
      ).toBe('%PDF-');
    },
    120_000,
  );
});
