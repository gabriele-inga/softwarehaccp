/**
 * F-252: dati del sistema di autocontrollo per il pacchetto dell'ispezione (F-079). Contiene le
 * procedure in vigore (aziendali e della sede), gli strumenti di misura con le verifiche del
 * periodo, il piano di campionamento con gli esiti del periodo e i riesami firmati dei piani in
 * vigore. Allega anche i file dei certificati e dei referti. Tutto filtrato sulla sede (RLS e
 * filtri espliciti).
 */
import {
  collegamentiProcedura,
  elencoPiani,
  elencoProcedure,
  elencoStrumenti,
  elencoVociCampionamento,
  esitiAnalisiPeriodo,
  leggiFile,
  nomiUtenti,
  riesamiPiano,
  verificheStrumentiPeriodo,
  versioniInVigore,
  versioniPiano,
  type Tx,
} from '@haccp/db';
import type {
  DatiAnalisiIspezionePdf,
  DatiProceduraPdf,
  DatiRiesamiPdf,
  DatiStrumentiIspezionePdf,
} from '@haccp/pdf-templates';
import {
  dataLocale,
  risolviContenutoProcedura,
  schemaContenutoProceduraGrezzo,
  SEZIONI_PROCEDURA,
  TITOLI_SEZIONI_PROCEDURA,
} from '@haccp/shared';
import { fileAllegabile } from './file-allegabili.js';

/** File da mettere nello ZIP (letto dall'archivio dal chiamante). */
export interface AllegatoAutocontrollo {
  fileId: string;
  chiaveStorage: string;
  /** Cartella e prefisso del nome nello ZIP (il chiamante lo rende sicuro). */
  cartella: 'strumenti/rapporti' | 'analisi/referti';
  prefisso: string;
  nome: string;
}

export interface DatiAutocontrolloIspezione {
  procedure: DatiProceduraPdf[];
  strumenti: DatiStrumentiIspezionePdf;
  analisi: DatiAnalisiIspezionePdf;
  riesami: DatiRiesamiPdf;
  allegati: AllegatoAutocontrollo[];
}

/** Nomi dei file caricati (gli altri restano fuori, come nel resto del pacchetto). */
async function fileCaricati(tx: Tx, ids: readonly string[]) {
  const out: { id: string; nome: string; chiaveStorage: string }[] = [];
  for (const id of ids) {
    const f = await leggiFile(tx, id);
    if (fileAllegabile(f)) out.push({ id, nome: f.nomeOriginale, chiaveStorage: f.chiaveStorage });
  }
  return out;
}

export async function datiAutocontrolloIspezione(
  tx: Tx,
  o: { sedeId: string; dal: string; al: string },
): Promise<DatiAutocontrolloIspezione> {
  const allegati: AllegatoAutocontrollo[] = [];

  // Procedure in vigore: non archiviate, aziendali o della sede, con una versione approvata.
  const inVigore = await versioniInVigore(tx);
  const scelte = (await elencoProcedure(tx))
    .filter((p) => !p.archiviata && (p.sedeId === null || p.sedeId === o.sedeId))
    .flatMap((p) => {
      const v = inVigore.get(p.id);
      return v ? [{ p, v }] : [];
    });
  const nomi = await nomiUtenti(tx, [...new Set(scelte.map((x) => x.v.approvataDa))]);
  const procedure: DatiProceduraPdf[] = [];
  for (const { p, v } of scelte) {
    // Il contenuto salvato è grezzo (chiavi e id): si risolve come nell'api (issue #186). I
    // titoli delle sezioni del piano sono quelli dei piani in vigore della sede dell'ispezione.
    const grezzo = schemaContenutoProceduraGrezzo.parse(v.contenuto);
    const c = risolviContenutoProcedura(
      grezzo,
      p.sedeId,
      await collegamentiProcedura(tx, o.sedeId, grezzo),
    );
    procedure.push({
      titolo: c.titolo,
      aziendale: p.sedeId === null,
      versione: v.numero,
      approvataIl: dataLocale(v.approvataIl),
      approvataDa: nomi.get(v.approvataDa) ?? '',
      sezioni: SEZIONI_PROCEDURA.map((s) => ({
        titolo: TITOLI_SEZIONI_PROCEDURA[s],
        testo: c.sezioni[s],
      })),
      sezioniPiano: c.sezioniPiano.map((x) => x.titolo),
      modelliRegistro: c.modelliRegistro.map((x) => x.nome),
      // Solo i punti di controllo di questa sede (una procedura aziendale li elenca tutti).
      puntiControllo: c.puntiControllo.filter((x) => x.sedeId === o.sedeId).map((x) => x.nome),
    });
  }

  // Strumenti attivi e verifiche del periodo con i certificati.
  const verifiche: DatiStrumentiIspezionePdf['verifiche'] = [];
  for (const v of await verificheStrumentiPeriodo(tx, o)) {
    const file = await fileCaricati(tx, v.certificati);
    for (const f of file)
      allegati.push({
        fileId: f.id,
        chiaveStorage: f.chiaveStorage,
        cartella: 'strumenti/rapporti',
        prefisso: `${v.eseguitaIl}-${v.strumento}`,
        nome: f.nome,
      });
    verifiche.push({
      strumento: v.strumento,
      codice: v.codice,
      unitaMisura: v.unitaMisura,
      tipo: v.tipo,
      eseguitaIl: v.eseguitaIl,
      eseguitaDa: v.eseguitaDaTesto,
      valoreRiferimento: v.valoreRiferimento,
      valoreLetto: v.valoreLetto,
      tolleranza: v.tolleranza,
      esito: v.esito,
      note: v.note,
      certificati: file.map((f) => f.nome),
    });
  }
  const strumenti: DatiStrumentiIspezionePdf = {
    dal: o.dal,
    al: o.al,
    strumenti: (await elencoStrumenti(tx, { sedeId: o.sedeId, soloAttivi: true })).map((s) => ({
      nome: s.nome,
      tipo: s.tipo,
      codice: s.codice,
      attrezzatura: s.attrezzatura,
      ultimaVerificaIl: s.ultimaVerificaIl,
      ultimoEsito: s.ultimoEsito,
      prossimaVerificaIl: s.prossimaVerificaIl,
    })),
    verifiche,
  };

  // Piano di campionamento e esiti del periodo con i referti.
  const esiti: DatiAnalisiIspezionePdf['esiti'] = [];
  for (const e of await esitiAnalisiPeriodo(tx, o)) {
    const file = await fileCaricati(tx, e.referti);
    for (const f of file)
      allegati.push({
        fileId: f.id,
        chiaveStorage: f.chiaveStorage,
        cartella: 'analisi/referti',
        prefisso: `${e.campionatoIl}-${e.voce}`,
        nome: f.nome,
      });
    esiti.push({
      voce: e.voce,
      matrice: e.matrice,
      campionatoIl: e.campionatoIl,
      laboratorio: e.laboratorio,
      numeroReferto: e.numeroReferto,
      esito: e.esito,
      referti: file.map((f) => f.nome),
    });
  }
  const analisi: DatiAnalisiIspezionePdf = {
    dal: o.dal,
    al: o.al,
    voci: (await elencoVociCampionamento(tx, { sedeId: o.sedeId, soloAttive: true })).map((v) => ({
      nome: v.nome,
      matrice: v.matrice,
      oggetto: v.oggetto,
      pericolo: v.pericoloTesto,
      laboratorio: v.laboratorio,
      ultimoCampionamentoIl: v.ultimoCampionamentoIl,
      prossimoIl: v.prossimoIl,
    })),
    esiti,
  };

  // Riesami firmati dei piani in vigore (aziendali o della sede), come i piani del pacchetto.
  const piani: DatiRiesamiPdf['piani'] = [];
  for (const p of await elencoPiani(tx)) {
    if (p.sedeId !== null && p.sedeId !== o.sedeId) continue;
    if (!(await versioniPiano(tx, p.id)).some((v) => v.stato === 'approvata')) continue;
    piani.push({
      titolo: p.titolo,
      aziendale: p.sedeId === null,
      riesami: (await riesamiPiano(tx, p.id))
        .filter((r) => r.stato === 'firmato')
        .map((r) => ({
          eseguitoIl: r.eseguitoIl,
          esito: r.esito,
          eseguitoDa: r.eseguitoDaTesto,
          modifiche: r.modifiche,
          note: r.note,
          firmatoIl: r.firmatoIl ? dataLocale(r.firmatoIl) : null,
        })),
    });
  }

  return { procedure, strumenti, analisi, riesami: { piani }, allegati };
}
