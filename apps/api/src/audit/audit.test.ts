/** Consultazione dell'audit log (F-081): filtri, ambito, permessi, CSV, verifica. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';
import { csvAudit } from './rotte.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

interface Elenco {
  voci: {
    progressivo: number;
    azione: string;
    entitaTipo: string;
    sedeId: string | null;
    utente: { nome: string } | null;
    dopo: unknown;
  }[];
  cursore: number | null;
}

describe('audit log', () => {
  it('voci con filtri, solo nell’ambito, CSV registrato, verifica della catena', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    await chiama('PATCH', `${t}/sedi/${s1}`, amministratore, { telefono: '0123 456789' });
    await chiama('PATCH', `${t}/sedi/${s2}`, amministratore, { telefono: '0987 654321' });
    const elenco = async (u: typeof amministratore, q = '') =>
      (await chiama('GET', `${t}/audit${q}`, u)).json<Elenco>();
    const tutte = await elenco(amministratore);
    expect(tutte.voci.length).toBeGreaterThan(2);
    expect(tutte.voci.map((v) => v.progressivo)).toEqual(
      [...tutte.voci.map((v) => v.progressivo)].sort((a, b) => b - a),
    );
    const modifiche = await elenco(amministratore, '?azione=modifica&entitaTipo=sede');
    expect(modifiche.voci).toHaveLength(2);
    expect(modifiche.voci[0]?.utente?.nome).toBe('Admin');
    expect(modifiche.voci[0]?.dopo).toEqual({ telefono: '0987 654321' });
    // Cursore: la pagina successiva parte dopo l'ultima voce vista.
    const dopo = await elenco(
      amministratore,
      `?cursore=${String(tutte.voci[0]?.progressivo ?? 0)}`,
    );
    expect(dopo.voci[0]?.progressivo).toBe(tutte.voci[1]?.progressivo);

    // Responsabile della sede 1: solo le voci della sua sede (non quelle aziendali né della 2).
    const responsabile = await membro('responsabile_haccp', [s1]);
    const sue = await elenco(responsabile);
    expect(sue.voci.length).toBeGreaterThan(0);
    expect(sue.voci.every((v) => v.sedeId === s1)).toBe(true);
    // Senza permesso.
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('GET', `${t}/audit`, dipendente)).statusCode).toBe(403);
    expect((await chiama('GET', `${t}/audit/verifica`, dipendente)).statusCode).toBe(403);
    const auditor = await membro('auditor', '*');
    expect((await chiama('GET', `${t}/audit`, auditor)).statusCode).toBe(403);

    // CSV con le voci filtrate; l'export stesso finisce nell'audit.
    const csv = await chiama('GET', `${t}/audit.csv?azione=modifica`, amministratore);
    expect(csv.statusCode).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body.split('\r\n')[0]).toBe(
      '﻿progressivo;il;attore;utente;azione;entita_tipo;entita_id;sede_id;prima;dopo;motivo',
    );
    expect((await elenco(amministratore, '?azione=export&entitaTipo=audit_log')).voci).toHaveLength(
      1,
    );

    expect((await chiama('GET', `${t}/audit/verifica`, amministratore)).json()).toMatchObject({
      valida: true,
      primoAnelloRotto: null,
    });
    // Un'altra azienda non vede nulla di questa.
    const altra = await azienda();
    const sueAltra = (await chiama('GET', `${altra.t}/audit`, altra.amministratore)).json<Elenco>();
    expect(sueAltra.voci.some((v) => v.sedeId === s1 || v.sedeId === s2)).toBe(false);
  });

  it('CSV: punto e virgola, virgolette e JSON nelle celle', () => {
    const csv = csvAudit([
      {
        progressivo: 1,
        il: '2026-10-02T08:00:00.000Z',
        attore: 'utente',
        utente: { id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f', nome: 'Giulia; R.' },
        azione: 'modifica',
        entitaTipo: 'sede',
        entitaId: null,
        sedeId: null,
        prima: { nome: 'A "vecchio"' },
        dopo: null,
        motivo: null,
      },
    ]);
    expect(csv.split('\r\n')[1]).toBe(
      '1;2026-10-02T08:00:00.000Z;utente;"Giulia; R.";modifica;sede;;;"{""nome"":""A \\""vecchio\\""""}";;',
    );
  });

  it('F-352: i nostri cambi sono «piattaforma», in elenco e nel CSV, senza utente', async () => {
    const { t, amministratore, tenantId } = await azienda();
    // Come il CRM interno: la sua connessione, un operatore e una sessione aperta.
    await appTest.admin.begin(async (tx) => {
      const operatore = randomUUID();
      const sessione = randomUUID();
      const impronta = () => randomUUID().replaceAll('-', '').repeat(2);
      await tx`insert into crm.operatore (id, email, nome, password_hash, totp_segreto, totp_attivato_il)
        values (${operatore}, ${`${operatore}@esempio.test`}, 'Operatore',
          '$argon2id$v=19$m=65536,t=3,p=1$c2FsZQ$aGFzaA',
          ${'v1.AAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBA.CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC'}, now())`;
      await tx`insert into crm.sessione (id, token_hash, operatore_id, scade_il, user_agent_hash)
        values (${sessione}, ${impronta()}, ${operatore}, now() + interval '1 hour', ${impronta()})`;
      await tx.unsafe('set local session authorization crm_app');
      await tx`select crm_azioni.cambia_piano(${tenantId}, 'pro', 'enterprise', 'cambio_piano',
        'Motivo riservato', ${operatore}, ${sessione}, null, null, null)`;
    });
    const voci = (
      await chiama('GET', `${t}/audit?azione=cambia_piano`, amministratore)
    ).json<Elenco>();
    expect(voci.voci).toMatchObject([
      {
        attore: 'piattaforma',
        utente: null,
        entitaTipo: 'azienda',
        prima: { piano: 'pro' },
        dopo: { piano: 'enterprise' },
        motivo: 'Cambio di piano',
      },
    ]);
    const csv = await chiama('GET', `${t}/audit.csv?azione=cambia_piano`, amministratore);
    expect(csv.body).toContain(';piattaforma;;cambia_piano;azienda;');
    expect(csv.body).not.toContain('riservato');
    expect((await chiama('GET', `${t}/audit/verifica`, amministratore)).json()).toMatchObject({
      valida: true,
    });
  });

  it('CSV: un motivo che inizia con = non diventa una formula', () => {
    const csv = csvAudit([
      {
        progressivo: 2,
        il: '2026-10-02T08:00:00.000Z',
        attore: 'utente',
        utente: { id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f', nome: '@Giulia' },
        azione: 'elimina',
        entitaTipo: 'sede',
        entitaId: null,
        sedeId: null,
        prima: null,
        dopo: null,
        motivo: '=HYPERLINK("http://esempio.invalid";"clic")',
      },
    ]);
    expect(csv.split('\r\n')[1]).toBe(
      `2;2026-10-02T08:00:00.000Z;utente;'@Giulia;elimina;sede;;;;;"'=HYPERLINK(""http://esempio.invalid"";""clic"")"`,
    );
  });
});
