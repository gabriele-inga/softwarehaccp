/** Banca dati degli ingredienti (F-313, F-293): file Ciqual e USAV, ricerca, permessi. */
import { CODICI_NUTRIENTI } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';
import { cercaAlimenti, leggiTsvCiqual, valoreCiqual } from './ciqual.js';
import { cercaVoci, distanza, voce } from './ricerca.js';
import { leggiTsvUsav, leggiUsav } from './usav.js';

describe('file Ciqual 2025', () => {
  it('valori: vuoto non noto, tracce, minore di', () => {
    expect(valoreCiqual('')).toBeNull();
    expect(valoreCiqual('t')).toEqual({ valore: 0, nota: 'tracce' });
    expect(valoreCiqual('<0.13')).toEqual({ valore: 0.13, nota: 'minore' });
    expect(valoreCiqual('10.3')).toEqual({ valore: 10.3, nota: null });
    expect(() => valoreCiqual('abc')).toThrow();
  });

  it('intestazione inattesa: errore', () => {
    expect(() => leggiTsvCiqual('a\tb\tc\n')).toThrow();
    const una = leggiTsvCiqual(
      `codice\tnome_fr\tnome_en\t${CODICI_NUTRIENTI.join('\t')}\n1\tPain\tBread\t1000\n`,
    );
    expect(una[0]).toEqual({
      fonte: 'ciqual',
      codice: '1',
      nome: 'Pain',
      altroNome: 'Bread',
      categoria: null,
      riferimento: '100g',
      valori: { energia_kj: { valore: 1000, nota: null } },
    });
  });

  it('ricerca senza accenti in francese o inglese; valori come pubblicati', () => {
    const r = cercaAlimenti('farine ble T110');
    const farina = r.alimenti.find((a) => a.fonte === 'ciqual' && a.codice === '9410');
    expect(farina?.altroNome).toBe('Wheat flour, type 110');
    expect(farina?.valori.proteine).toEqual({ valore: 10.3, nota: null });
    expect(farina?.valori.sale).toEqual({ valore: 0.13, nota: 'minore' });
    expect(cercaAlimenti('wheat flour').alimenti.length).toBeGreaterThan(1);
    expect(cercaAlimenti('zzzzqqq').alimenti).toEqual([]);
    // Al più 30 risultati, con l'indicazione che ce ne sono altri.
    const molti = cercaAlimenti('fromage');
    expect(molti.alimenti).toHaveLength(30);
    expect(molti.altri).toBe(true);
  });
});

describe('file USAV V 7.1 (F-293)', () => {
  it('intestazione o riferimento inattesi: errore; riga letta com’è', () => {
    expect(() => leggiTsvUsav('a\tb\n', valoreCiqual)).toThrow();
    const intest = 'codice\tnome\tsinonimi\tcategoria\triferimento\tenergia_kj\tsale';
    expect(() => leggiTsvUsav(`${intest}\n1\tPane\t\t\t1kg\t10\t1\n`, valoreCiqual)).toThrow();
    expect(
      leggiTsvUsav(`${intest}\n1\tPane\tMichetta\tPane/Pane\t100g\t<10\t\n`, valoreCiqual),
    ).toEqual([
      {
        fonte: 'usav',
        codice: '1',
        nome: 'Pane',
        altroNome: 'Michetta',
        categoria: 'Pane/Pane',
        riferimento: '100g',
        valori: { energia_kj: { valore: 10, nota: 'minore' } },
      },
    ]);
  });

  it('il file pubblicato: alimenti generici con codici unici e valori come pubblicati', () => {
    const tutti = leggiUsav(valoreCiqual);
    expect(tutti.length).toBe(1216);
    expect(new Set(tutti.map((a) => a.codice)).size).toBe(tutti.length);
    const acciuga = tutti.find((a) => a.codice === '414');
    expect(acciuga).toMatchObject({
      nome: "Acciuga sott'olio, sgocciolata",
      categoria: 'Pesce/Pesci di mare',
      riferimento: '100g',
    });
    expect(acciuga?.valori.energia_kj).toEqual({ valore: 765, nota: null });
    expect(acciuga?.valori.sale).toEqual({ valore: 12, nota: null });
    // «tr.» resta una nota, mai uno zero silenzioso; i polioli non sono pubblicati.
    expect(acciuga?.valori.amido).toEqual({ valore: 0, nota: 'tracce' });
    expect(acciuga?.valori.polioli).toBeUndefined();
  });
});

describe('ricerca in italiano tollerante agli errori (F-293)', () => {
  const primo = (q: string) => cercaAlimenti(q).alimenti[0];

  it('distanza con soglia: scambi, lettere in più o in meno', () => {
    expect(distanza('mozarella', 'mozzarella', 2)).toBe(1);
    expect(distanza('proscuitto', 'prosciutto', 2)).toBe(1);
    expect(distanza('pane', 'cane', 1)).toBe(1);
    expect(distanza('pane', 'burro', 1)).toBe(2);
  });

  it('nome esatto, plurale, errori di battitura: prima l’alimento con il nome in italiano', () => {
    expect(primo('mozzarella')).toMatchObject({ fonte: 'usav', nome: 'Mozzarella' });
    expect(primo('mozarella')).toMatchObject({ fonte: 'usav', nome: 'Mozzarella' });
    expect(primo('parmiggiano')).toMatchObject({ fonte: 'usav', nome: 'Parmigiano' });
    expect(primo('pomodori')?.nome).toMatch(/^Pomodoro/);
    expect(primo('uova')?.nome).toMatch(/^Uovo/);
    expect(primo("olio d'oliva")).toMatchObject({ fonte: 'usav', nome: "Olio d'oliva" });
    expect(primo('prosciuto cotto')?.nome).toMatch(/^Prosciutto cotto/);
    expect(primo('burro')?.nome).toMatch(/^Burro/);
  });

  it('parole corte senza tolleranza; le due fonti insieme; parole vuote ignorate', () => {
    // «uva» non diventa «uovo», «riso» non diventa «viso».
    expect(cercaAlimenti('uva').alimenti.every((a) => !/^Uovo/.test(a.nome))).toBe(true);
    const basilico = cercaAlimenti('basilico').alimenti;
    expect(basilico[0]).toMatchObject({ fonte: 'usav', nome: 'Basilico, fresco' });
    expect(basilico.some((a) => a.fonte === 'ciqual')).toBe(true);
    expect(cercaAlimenti('di').alimenti.length).toBeGreaterThan(0);
    expect(primo('farina di segale')?.nome).toMatch(/^Farina di segale/);
  });

  it('ordine: parola intera, poi inizio, poi simile; sinonimi dopo il nome', () => {
    const v = [
      { nome: 'Torta al burro', altroNome: null },
      { nome: 'Burro', altroNome: null },
      { nome: 'Burrata', altroNome: null },
      { nome: 'Margarina', altroNome: 'Burro vegetale' },
    ].map((a, i) =>
      voce({
        ...a,
        fonte: 'usav',
        codice: String(i),
        categoria: null,
        riferimento: '100g',
        valori: {},
      }),
    );
    expect(cercaVoci('burro', v).map((a) => a.nome)).toEqual([
      'Burro',
      'Torta al burro',
      'Margarina',
      'Burrata',
    ]);
    expect(cercaVoci('  ', v)).toEqual([]);
  });
});

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

describe('rotta della banca dati (F-313)', () => {
  it('ricerca, testo troppo corto 400, altra azienda', async () => {
    const a = await azienda();
    const r = await chiama('GET', `${a.t}/banca-dati/alimenti?q=beurre`, a.amministratore);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json<{ alimenti: { nome: string }[] }>().alimenti[0]?.nome).toMatch(/Beurre/i);
    // F-293: in italiano, anche con un errore di battitura.
    const it = await chiama('GET', `${a.t}/banca-dati/alimenti?q=mozarella`, a.amministratore);
    expect(it.json<{ alimenti: { fonte: string; nome: string }[] }>().alimenti[0]).toMatchObject({
      fonte: 'usav',
      nome: 'Mozzarella',
    });
    expect(
      (await chiama('GET', `${a.t}/banca-dati/alimenti?q=b`, a.amministratore)).statusCode,
    ).toBe(400);
    // Chi non è dell'azienda non la vede (404); per gli altri vale il permesso delle schede.
    const b = await azienda();
    expect(
      (await chiama('GET', `${a.t}/banca-dati/alimenti?q=beurre`, b.amministratore)).statusCode,
    ).toBe(404);
    const dipendente = await a.membro('dipendente', [a.s1]);
    const d = await chiama('GET', `${a.t}/banca-dati/alimenti?q=beurre`, dipendente);
    const schede = await chiama('GET', `${a.t}/materie-prime/schede`, dipendente);
    expect(d.statusCode).toBe(schede.statusCode);
  });
});
