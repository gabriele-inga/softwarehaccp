import { describe, expect, it } from 'vitest';
import { creaPassword, passwordAccettabile, Tetto } from './password.js';

const chi = { email: 'mario.rossi@example.test', nome: 'Mario Rossi' };

describe('password degli operatori (S-05, C-5)', () => {
  it('da 15 a 128 caratteri, frasi con spazi e accenti ammesse', () => {
    expect(passwordAccettabile('corta-di-uno!!', chi)).toBe(false); // 14
    expect(passwordAccettabile('perché la frase è lunga', chi)).toBe(true);
    expect(passwordAccettabile('x'.repeat(129), chi)).toBe(false);
  });

  it('rifiuta quelle comuni e quelle che contengono email o nome', () => {
    expect(passwordAccettabile('sicurezzaalimentare', chi)).toBe(false);
    expect(passwordAccettabile('la mia frase mario.rossi', chi)).toBe(false);
    expect(passwordAccettabile('frase lunga con ROSSI dentro', chi)).toBe(false);
  });

  it('argon2id con 64 MiB, 3 passaggi, 1 filo; l’hash finto non lancia', async () => {
    const p = creaPassword();
    const h = await p.hash('una frase lunga di prova');
    expect(h).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
    expect(await p.verifica(h, 'una frase lunga di prova')).toBe(true);
    expect(await p.verifica(h, 'un’altra frase lunga')).toBe(false);
    expect(await p.verifica('non-un-hash', 'x')).toBe(false);
    await expect(p.verificaFinta('qualunque')).resolves.toBeUndefined();
  });

  it('il tetto limita i lavori contemporanei e rifiuta oltre la coda', async () => {
    const t = new Tetto(2, 1);
    let inCorso = 0;
    let massimo = 0;
    const lavoro = () =>
      t.esegui(async () => {
        inCorso++;
        massimo = Math.max(massimo, inCorso);
        await new Promise((r) => setTimeout(r, 20));
        inCorso--;
      });
    const esiti = await Promise.allSettled([lavoro(), lavoro(), lavoro(), lavoro()]);
    expect(massimo).toBe(2);
    expect(esiti.filter((e) => e.status === 'rejected')).toHaveLength(1);
  });
});
