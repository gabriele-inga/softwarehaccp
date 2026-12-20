import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// Nessun testo visibile scritto direttamente nei componenti del CRM: deve stare in `i18n/it.ts`
// (stessa prova di `apps/web/src/testi-hardcoded.test.ts`).
const RADICE = import.meta.dirname;
const ATTRIBUTI_TESTUALI = new Set(['aria-label', 'title', 'alt', 'placeholder', 'label']);

function fileComponenti(cartella: string): string[] {
  return readdirSync(cartella, { withFileTypes: true }).flatMap((voce) => {
    const percorso = join(cartella, voce.name);
    if (voce.isDirectory()) return voce.name === 'test' ? [] : fileComponenti(percorso);
    return voce.name.endsWith('.tsx') && !voce.name.endsWith('.test.tsx') ? [percorso] : [];
  });
}

function testiHardcoded(nomeFile: string, sorgente: string): string[] {
  const albero = ts.createSourceFile(
    nomeFile,
    sorgente,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const trovati: string[] = [];
  const visita = (nodo: ts.Node) => {
    if (ts.isJsxText(nodo) && /\p{L}/u.test(nodo.text)) trovati.push(nodo.text.trim());
    if (
      ts.isJsxAttribute(nodo) &&
      ATTRIBUTI_TESTUALI.has(nodo.name.getText(albero)) &&
      nodo.initializer &&
      (ts.isStringLiteral(nodo.initializer) ||
        (ts.isJsxExpression(nodo.initializer) &&
          nodo.initializer.expression &&
          ts.isStringLiteralLike(nodo.initializer.expression)))
    ) {
      trovati.push(nodo.getText(albero));
    }
    ts.forEachChild(nodo, visita);
  };
  visita(albero);
  return trovati;
}

describe('testi hardcoded', () => {
  it('il controllo riconosce testo JSX e attributi testuali letterali', () => {
    expect(
      testiHardcoded(
        'x.tsx',
        '<p aria-label="Chiudi" className="a">Ciao {t("x")} <b title={"Nota"}>ok</b> ✓</p>',
      ),
    ).toEqual(['aria-label="Chiudi"', 'Ciao', 'title={"Nota"}', 'ok']);
    expect(
      testiHardcoded('x.tsx', '<p aria-label={t("a")} className="p-4">{t("b")} ✓</p>'),
    ).toEqual([]);
  });

  it('nessun componente del CRM contiene testo visibile fuori da i18n/it.ts', () => {
    const file = fileComponenti(RADICE);
    expect(file.length).toBeGreaterThan(0);
    const violazioni = file.flatMap((f) =>
      testiHardcoded(f, readFileSync(f, 'utf8')).map((t) => `${relative(RADICE, f)}: ${t}`),
    );
    expect(violazioni).toEqual([]);
  });
});
