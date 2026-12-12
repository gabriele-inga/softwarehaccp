/** F-227 (corsia B): dati del PDF dell'organigramma, limitati alle sedi di chi l'ha chiesto. */
import { organigramma, type DatiOrganigramma, type Tx } from '@haccp/db';
import type { DatiOrganigrammaPdf } from '@haccp/pdf-templates';
import { dataLocale, schemaParametriOrganigramma, type Ruolo } from '@haccp/shared';

const RUOLI: Record<Ruolo, string> = {
  admin: 'Amministratore',
  responsabile_haccp: 'Responsabile HACCP',
  dipendente: 'Dipendente',
  consulente: 'Consulente',
  auditor: 'Auditor',
};

type Persona = DatiOrganigramma['senzaSede'][number]['addetti'][number];
const persona = (p: Persona) => ({
  nome: p.nome,
  mansione: p.mansione,
  ruolo: p.ruolo ? RUOLI[p.ruolo] : null,
});
const gruppi = (g: DatiOrganigramma['senzaSede']) =>
  g.map((x) => ({ mansione: x.mansione, addetti: x.addetti.map(persona) }));

export async function datiOrganigramma(
  tx: Tx,
  parametri: unknown,
  adesso: Date,
): Promise<DatiOrganigrammaPdf> {
  const p = schemaParametriOrganigramma.parse(parametri);
  const d = await organigramma(tx, { oggi: dataLocale(adesso), sedi: p.sedi ?? '*' });
  const responsabile = (r: DatiOrganigramma['responsabileAziendale']) =>
    r ? { ...persona(r), dal: r.dal } : null;
  return {
    data: d.data,
    responsabileAziendale: responsabile(d.responsabileAziendale),
    sedi: d.sedi.map((s) => ({
      nome: s.nome,
      responsabile: responsabile(s.responsabile),
      gruppi: gruppi(s.gruppi),
    })),
    senzaSede: gruppi(d.senzaSede),
  };
}
