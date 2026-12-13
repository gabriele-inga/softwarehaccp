/**
 * Conservazione dei dati (F-106) su PostgreSQL reale: nessun default, solo l'Amministratore,
 * audit log mai più corto delle altre categorie, report dei dati oltre il periodo senza
 * cancellare nulla, audit della modifica e isolamento tra aziende.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Voce {
  categoria: string;
  mesi: number | null;
  limite: string | null;
  oltre: number | null;
  piuVecchio: string | null;
}
interface Conservazione {
  voci: Voce[];
  calcolatoIl: string;
}
const voce = (c: Conservazione, categoria: string) => c.voci.find((v) => v.categoria === categoria);

describe('conservazione dei dati', () => {
  it('nessun default, solo l’Amministratore, report senza cancellare, audit', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const url = `${t}/conservazione`;

    // Nulla configurato: tutte le categorie illimitate, nessun conteggio.
    let res = await chiama('GET', url, amministratore);
    expect(res.statusCode).toBe(200);
    let c = res.json<Conservazione>();
    expect(c.voci.map((v) => v.categoria)).toEqual([
      'registrazioni',
      'non_conformita',
      'piano',
      'tracciabilita',
      'documenti',
      'formazione',
      'audit',
    ]);
    expect(c.voci.every((v) => v.mesi === null && v.limite === null && v.oltre === null)).toBe(
      true,
    );

    // Due DDT della sede: uno di tre anni fa e uno di oggi (tracciabilità).
    const vecchio = `${String(Number(c.calcolatoIl.slice(0, 4)) - 3)}${c.calcolatoIl.slice(4)}`;
    for (const data of [vecchio, c.calcolatoIl])
      await admin`insert into ddt (tenant_id, sede_id, numero, data, pagine, creato_da)
        values (${tenantId}, ${s1}, ${`DDT-${data}`}, ${data}, ${[randomUUID()]}, ${amministratore.id})`;

    // Durata della tracciabilità: 24 mesi ⇒ il DDT di tre anni fa è oltre il periodo.
    // ESEMPIO – fonte: docs/ricerche/F-106-conservazione-dati.md (valore di prova, non un obbligo).
    res = await chiama('PUT', url, amministratore, {
      regole: [{ categoria: 'tracciabilita', mesi: 24 }],
    });
    expect(res.statusCode).toBe(200);
    c = res.json<Conservazione>();
    expect(voce(c, 'tracciabilita')).toMatchObject({ mesi: 24, oltre: 1, piuVecchio: vecchio });
    expect(voce(c, 'registrazioni')).toMatchObject({ mesi: null, oltre: null });
    // Il report non cancella nulla.
    const [conta] = await admin<{ n: number }[]>`
      select count(*)::int as n from ddt where tenant_id = ${tenantId}`;
    expect(conta?.n).toBe(2);

    // L'audit log non può durare meno delle altre categorie (né se un'altra è illimitata).
    res = await chiama('PUT', url, amministratore, { regole: [{ categoria: 'audit', mesi: 12 }] });
    expect(res.statusCode).toBe(422);
    expect(codiceErrore(res)).toBe('CONSERVAZIONE_AUDIT_CORTA');
    const regole = ['registrazioni', 'non_conformita', 'piano', 'documenti', 'formazione'].map(
      (categoria) => ({ categoria, mesi: 24 }),
    );
    res = await chiama('PUT', url, amministratore, {
      regole: [...regole, { categoria: 'audit', mesi: 12 }],
    });
    expect(codiceErrore(res)).toBe('CONSERVAZIONE_AUDIT_CORTA');
    res = await chiama('PUT', url, amministratore, {
      regole: [...regole, { categoria: 'audit', mesi: 36 }],
    });
    expect(res.statusCode).toBe(200);
    expect(voce(res.json<Conservazione>(), 'audit')).toMatchObject({ mesi: 36, oltre: 0 });

    // Validazione: mesi fuori intervallo, categoria ripetuta o sconosciuta.
    for (const regole of [
      [{ categoria: 'registrazioni', mesi: 0 }],
      [{ categoria: 'registrazioni', mesi: 1201 }],
      [{ categoria: 'registrazioni', mesi: 1.5 }],
      [
        { categoria: 'piano', mesi: 12 },
        { categoria: 'piano', mesi: 24 },
      ],
      [{ categoria: 'altro', mesi: 12 }],
    ])
      expect((await chiama('PUT', url, amministratore, { regole })).statusCode).toBe(400);

    // Svuotare la durata la rende di nuovo illimitata (prima l'audit, poi la categoria).
    res = await chiama('PUT', url, amministratore, {
      regole: [
        { categoria: 'audit', mesi: null },
        { categoria: 'tracciabilita', mesi: null },
      ],
    });
    expect(res.statusCode).toBe(200);
    expect(voce(res.json<Conservazione>(), 'tracciabilita')).toMatchObject({
      mesi: null,
      oltre: null,
      piuVecchio: vecchio,
    });

    // Solo l'Amministratore: Consulente, Responsabile e Dipendente no (lettura compresa).
    for (const ruolo of ['consulente', 'responsabile_haccp', 'dipendente']) {
      const u = await membro(ruolo, '*');
      for (const [metodo, corpo] of [
        ['GET', undefined],
        ['PUT', { regole: [{ categoria: 'piano', mesi: 12 }] }],
      ] as const) {
        res = await chiama(metodo, url, u, corpo);
        expect(res.statusCode).toBe(403);
        expect(codiceErrore(res)).toBe('PERMESSO_NEGATO');
      }
    }

    // Audit: solo le categorie cambiate, prima → dopo; il PUT respinto non lascia traccia.
    const voci = await admin<{ azione: string; prima: unknown; dopo: unknown }[]>`
      select azione, prima, dopo from audit_log
      where tenant_id = ${tenantId} and entita_tipo = 'conservazione_dati'
      order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['modifica', 'modifica', 'modifica']);
    expect(voci[0]).toMatchObject({ prima: { tracciabilita: null }, dopo: { tracciabilita: 24 } });
    expect(voci[1]?.dopo).toMatchObject({ registrazioni: 24, audit: 36 });
    expect(voci[2]).toMatchObject({
      prima: { audit: 36, tracciabilita: 24 },
      dopo: { audit: null, tracciabilita: null },
    });
  });

  it('ogni azienda vede solo le proprie durate e i propri dati', async () => {
    const a = await azienda();
    const b = await azienda();
    await admin`insert into ddt (tenant_id, sede_id, numero, data, pagine, creato_da)
      values (${a.tenantId}, ${a.s1}, 'DDT-A', '2001-01-01', ${[randomUUID()]}, ${a.amministratore.id})`;
    expect(
      (
        await chiama('PUT', `${a.t}/conservazione`, a.amministratore, {
          regole: [{ categoria: 'tracciabilita', mesi: 12 }],
        })
      ).statusCode,
    ).toBe(200);
    const res = await chiama('GET', `${b.t}/conservazione`, b.amministratore);
    const c = res.json<Conservazione>();
    expect(voce(c, 'tracciabilita')).toMatchObject({ mesi: null, oltre: null, piuVecchio: null });
    // B non apre la pagina di A: per lui l'azienda non esiste.
    expect((await chiama('GET', `${a.t}/conservazione`, b.amministratore)).statusCode).toBe(404);
  });
});
