/**
 * F-077: dati del PDF dei registri di una sede in un periodo. Le versioni di ogni controllo
 * (originale e correzioni) restano insieme, nell'ordine.
 */
import { registrazioniPeriodo, storicoPulizie, type Tx } from '@haccp/db';
import type { DatiRegistri, EsecuzionePuliziaPdf, VersioneRegistro } from '@haccp/pdf-templates';
import { giornoLocale, schemaCampo, testoValoreLotto, type CampoModello } from '@haccp/shared';
import { z } from 'zod';

const numero = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
const data = (s: string) => s.split('-').reverse().join('/');

/** Valore leggibile di un campo (stesse regole dell'interfaccia); `null` se vuoto. */
export function testoValore(c: CampoModello, v: unknown): string | null {
  if (v === undefined || v === null || v === '') return null;
  if (c.tipo === 'numero' && typeof v === 'number')
    return numero.format(v) + (c.unita ? ` ${c.unita}` : '');
  if (c.tipo === 'durata' && typeof v === 'number')
    return `${String(Math.floor(v / 60))} h ${String(v % 60).padStart(2, '0')} min`;
  if (c.tipo === 'si_no' && typeof v === 'boolean') return v ? 'sì' : 'no';
  if (c.tipo === 'foto' && Array.isArray(v))
    return v.length > 0 ? `${String(v.length)} foto nell’app` : null;
  if (c.tipo === 'allegato' && Array.isArray(v))
    return v.length > 0
      ? `${String(v.length)} ${v.length === 1 ? 'allegato' : 'allegati'} nell’app`
      : null;
  if (c.tipo === 'fornitore' && typeof v === 'object' && 'nome' in v) return String(v.nome);
  if (c.tipo === 'lotto') return testoValoreLotto(v);
  if (c.tipo === 'firma') return 'firmato';
  if (Array.isArray(v)) return v.length > 0 ? v.map(String).join(', ') : null;
  if (c.tipo === 'data_ora' && typeof v === 'string') {
    const [d = '', ora = ''] = v.split('T');
    return `${data(d)} ${ora}`;
  }
  if (c.tipo === 'data' && typeof v === 'string') return data(v);
  return typeof v === 'string' ? v : JSON.stringify(v);
}

export async function datiRegistri(
  tx: Tx,
  sedeId: string,
  dal: string,
  al: string,
): Promise<DatiRegistri> {
  const righe = await registrazioniPeriodo(
    tx,
    sedeId,
    giornoLocale(dal).inizio,
    giornoLocale(al).fine,
  );
  const perId = new Map(righe.map((r) => [r.riga.id, r]));
  const radice = (id: string): string => {
    let r = perId.get(id);
    let visti = 0;
    while (r?.riga.sostituisceId && perId.has(r.riga.sostituisceId) && visti++ < 100)
      r = perId.get(r.riga.sostituisceId);
    return r?.riga.id ?? id;
  };
  const corrente = new Set(righe.map((r) => r.riga.id));
  for (const r of righe) if (r.riga.sostituisceId) corrente.delete(r.riga.sostituisceId);

  const registri = new Map<
    string,
    Map<string, { locale: string | null; catene: Map<string, VersioneRegistro[]> }>
  >();
  for (const r of righe) {
    const campi = z.array(schemaCampo).parse(r.campi);
    const valori = r.riga.valori as Record<string, unknown>;
    const fuori = new Set(r.riga.campiFuoriLimite);
    const v: VersioneRegistro = {
      versione: r.riga.versione,
      corrente: corrente.has(r.riga.id),
      eseguitaIl: r.riga.eseguitaIl.toISOString(),
      ricevutaIl: r.riga.ricevutaIl.toISOString(),
      autore: [r.autoreNome, r.autoreCognome].filter(Boolean).join(' ') || r.autoreEmail,
      esito: r.riga.esito as VersioneRegistro['esito'],
      valori: campi.flatMap((c) => {
        const t = testoValore(c, valori[c.chiave]);
        return t === null
          ? []
          : [{ etichetta: c.etichetta, valore: t, fuoriLimite: fuori.has(c.chiave) }];
      }),
      azioneCorrettiva: r.riga.azioneCorrettiva,
      note: r.riga.note,
      tardiva: r.riga.tardiva,
      motivoRitardo: r.riga.motivoRitardo,
      offline: r.riga.offline,
      motivoCorrezione: r.riga.motivoCorrezione,
    };
    const punti = registri.get(r.registro) ?? new Map();
    registri.set(r.registro, punti);
    const p = punti.get(r.puntoNome) ?? { locale: r.locale, catene: new Map() };
    punti.set(r.puntoNome, p);
    const k = radice(r.riga.id);
    p.catene.set(k, [...(p.catene.get(k) ?? []), v]);
  }
  // F-173: pulizie e sanificazioni del piano per addetto, in ordine di esecuzione.
  const perAddetto = new Map<string, { addetto: string; esecuzioni: EsecuzionePuliziaPdf[] }>();
  const pulizie = await storicoPulizie(tx, {
    sedeId,
    da: giornoLocale(dal).inizio,
    a: giornoLocale(al).fine,
  });
  for (const p of pulizie.reverse()) {
    const addetto = [p.addettoNome, p.addettoCognome].filter(Boolean).join(' ') || p.addettoEmail;
    const g = perAddetto.get(p.addettoId) ?? { addetto, esecuzioni: [] };
    perAddetto.set(p.addettoId, g);
    g.esecuzioni.push({
      eseguitaIl: p.eseguitaIl.toISOString(),
      attivita: p.attivita === 'sanificazione' ? 'sanificazione' : 'pulizia',
      superficie: p.superficie,
      locale: p.locale,
      tardiva: p.tardiva,
      motivoRitardo: p.motivoRitardo,
      corretta: p.versione > 1,
    });
  }
  return {
    dal,
    al,
    pulizie: [...perAddetto.values()].sort((x, y) => x.addetto.localeCompare(y.addetto, 'it')),
    registri: [...registri].map(([nome, punti]) => ({
      nome,
      punti: [...punti].map(([nomePunto, p]) => ({
        nome: nomePunto,
        locale: p.locale,
        controlli: [...p.catene.values()].map((c) => c.sort((a, b) => a.versione - b.versione)),
      })),
    })),
  };
}
