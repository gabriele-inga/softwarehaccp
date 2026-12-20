/** Alla fine elenca ciò che è da completare, senza farlo contare come errore. */
import type { Reporter, TestCase } from '@playwright/test/reporter';

export default class Riepilogo implements Reporter {
  private voci = new Map<string, Set<string>>();

  onTestEnd(prova: TestCase) {
    for (const r of prova.results) {
      for (const a of r.annotations) {
        if (!a.description || (a.type !== 'da completare' && a.type !== 'da guardare')) continue;
        if (!this.voci.has(a.type)) this.voci.set(a.type, new Set());
        this.voci.get(a.type)!.add(a.description);
      }
    }
  }

  onEnd() {
    for (const [tipo, voci] of this.voci) {
      console.log(`\n${tipo === 'da completare' ? 'DA COMPLETARE prima di pubblicare' : 'DA GUARDARE a mano'} (non sono errori):`);
      for (const v of [...voci].sort()) console.log(`  - ${v}`);
    }
  }
}
