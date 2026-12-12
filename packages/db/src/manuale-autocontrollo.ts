/**
 * F-210: bozza del manuale di autocontrollo della sede e raccolta dei dati del sistema che il
 * manuale riporta. Tutto dentro `withTenant` (RLS tenant + sede): l'api legge con l'ambito di chi
 * chiede, il worker nel contesto di sistema; ogni lettura è comunque filtrata sulla sede.
 */
import { eq, sql } from 'drizzle-orm';
import { elencoAddetti, storicoResponsabili } from './addetti.js';
import { elencoAttrezzature } from './attrezzature.js';
import { leggiAzienda } from './azienda.js';
import type { Tx } from './client.js';
import { leggiDatiLegali, leggiSciaSede } from './dati-legali.js';
import { elencoAttestati } from './formazione.js';
import { elencoFornitori } from './fornitori.js';
import { elencoVociCampionamento } from './analisi.js';
import { elencoModelli } from './modelli.js';
import { elencoPiani, versioniPiano } from './piano-haccp.js';
import { vociPianoPulizie } from './piano-pulizie.js';
import { snapshotVersione } from './piano-snapshot.js';
import { elencoProcedure, versioniInVigore } from './procedure.js';
import { elencoPunti } from './punti.js';
import { datiGrafoRicette } from './ricette.js';
import { ultimoRiesameFirmato } from './riesame.js';
import { elencoSchedeProdotto } from './scheda-prodotto.js';
import { etichettaProdotto, manualeAutocontrollo } from './schema.js';
import { elencoLocali, leggiSede } from './sedi.js';
import { elencoStrumenti } from './strumenti.js';

export type RigaManualeAutocontrollo = typeof manualeAutocontrollo.$inferSelect;

export async function leggiManualeAutocontrollo(
  tx: Tx,
  sedeId: string,
): Promise<RigaManualeAutocontrollo | null> {
  const [r] = await tx
    .select()
    .from(manualeAutocontrollo)
    .where(eq(manualeAutocontrollo.sedeId, sedeId));
  return r ?? null;
}

export async function manualeAutocontrolloPerId(
  tx: Tx,
  id: string,
): Promise<RigaManualeAutocontrollo | null> {
  const [r] = await tx.select().from(manualeAutocontrollo).where(eq(manualeAutocontrollo.id, id));
  return r ?? null;
}

export async function creaManualeAutocontrollo(
  tx: Tx,
  riga: Pick<
    RigaManualeAutocontrollo,
    'tenantId' | 'sedeId' | 'tipologia' | 'capitoli' | 'modelloVersione' | 'creatoDa'
  >,
): Promise<RigaManualeAutocontrollo> {
  const [r] = await tx
    .insert(manualeAutocontrollo)
    .values({ ...riga, aggiornatoDa: riga.creatoDa })
    .returning();
  if (!r) throw new Error('manuale di autocontrollo non creato');
  return r;
}

export async function aggiornaManualeAutocontrollo(
  tx: Tx,
  id: string,
  d: Partial<
    Pick<
      RigaManualeAutocontrollo,
      'tipologia' | 'capitoli' | 'aggiornatoDa' | 'ultimoExportId' | 'generatoIl' | 'generatoDa'
    >
  >,
): Promise<RigaManualeAutocontrollo> {
  const [r] = await tx
    .update(manualeAutocontrollo)
    .set({ ...d, aggiornatoIl: sql`now()` })
    .where(eq(manualeAutocontrollo.id, id))
    .returning();
  if (!r) throw new Error('manuale di autocontrollo non trovato');
  return r;
}

/** Stessa forma di `DatiManuale` di `@haccp/shared` (che la valida nella risposta). */
export interface DatiManualeDb {
  impresa: {
    ragioneSociale: string;
    piva: string | null;
    codiceFiscale: string | null;
    sedeLegale: string | null;
    numeroRea: string | null;
    cameraCommercio: string | null;
    pec: string | null;
    titolare: string | null;
    sede: {
      nome: string;
      indirizzo: string | null;
      numeroRegistrazione: string | null;
      telefono: string | null;
    };
    scia: {
      numeroProtocollo: string | null;
      dataPresentazione: string | null;
      comuneSuap: string | null;
      attivitaDichiarate: string | null;
      riconoscimentoNumero: string | null;
    } | null;
  };
  locali: string[];
  attrezzature: { nome: string; tipo: string | null; locale: string | null }[];
  organigramma: {
    responsabili: { nome: string; aziendale: boolean; dal: string }[];
    addetti: { nome: string; mansione: string | null }[];
  };
  piano: {
    id: string;
    titolo: string;
    numero: number;
    approvataIl: string | null;
    aziendale: boolean;
    fasi: { codice: string | null; nome: string; descrizione: string | null }[];
    pericoli: {
      fase: string;
      categoria: string;
      descrizione: string;
      significativo: boolean;
      misureControllo: string | null;
    }[];
    puntiCritici: {
      codice: string;
      tipo: string;
      fase: string;
      pericolo: string | null;
      limitiCritici: string | null;
      monitoraggio: string | null;
      azioniCorrettive: string | null;
      verifiche: string | null;
      responsabile: string | null;
    }[];
  } | null;
  pulizie: {
    locale: string | null;
    superficie: string;
    attivita: string;
    prodotto: string | null;
    metodo: string | null;
  }[];
  strumenti: {
    nome: string;
    tipo: string;
    codice: string | null;
    prossimaVerificaIl: string | null;
  }[];
  fornitori: { ragioneSociale: string; categorie: string[] }[];
  analisi: {
    nome: string;
    matrice: string;
    oggetto: string;
    pericolo: string;
    laboratorio: string | null;
    prossimoIl: string | null;
  }[];
  formazione: {
    addetti: number;
    attestati: number;
    scaduti: number;
    addettiSenzaAttestato: number;
  };
  procedure: {
    id: string;
    titolo: string;
    modelloCodice: string | null;
    aziendale: boolean;
    versione: number | null;
    approvataIl: string | null;
  }[];
  registri: {
    modelli: { nome: string; tipo: string }[];
    punti: { nome: string; modello: string; locale: string | null }[];
  };
  riesame: { eseguitoIl: string; esito: string; eseguitoDa: string } | null;
}

const unisci = (...parti: (string | null | undefined)[]) =>
  parti.filter((p): p is string => !!p && p.trim() !== '').join(', ') || null;

const data = (d: Date | string | null | undefined): string | null =>
  d == null ? null : typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);

/** Piano approvato più recente: quello della sede, altrimenti quello aziendale. */
async function pianoInVigore(tx: Tx, sedeId: string) {
  const piani = (await elencoPiani(tx)).filter((p) => p.sedeId === sedeId || p.sedeId === null);
  piani.sort((a, b) => (a.sedeId === null ? 1 : 0) - (b.sedeId === null ? 1 : 0));
  for (const p of piani) {
    const v = (await versioniPiano(tx, p.id)).find((x) => x.stato === 'approvata');
    if (v) return { p, v };
  }
  return null;
}

/**
 * Dati del sistema per il manuale della sede. Niente valori inventati: ciò che manca resta vuoto
 * (la composizione lo segnala come "da completare").
 */
export async function datiManualeAutocontrollo(
  tx: Tx,
  tenantId: string,
  sedeId: string,
  oggi: string,
): Promise<DatiManualeDb> {
  const [azienda, legali, sede, scia] = [
    await leggiAzienda(tx, tenantId),
    await leggiDatiLegali(tx),
    await leggiSede(tx, sedeId),
    await leggiSciaSede(tx, sedeId),
  ];
  if (!sede) throw new Error('sede non trovata');

  const locali = await elencoLocali(tx, sedeId);
  const nomeLocale = (id: string | null) => locali.find((l) => l.id === id)?.nome ?? null;
  const attrezzature = (await elencoAttrezzature(tx, sedeId)).filter((a) => a.attiva);

  const addetti = (await elencoAddetti(tx, { soloAttivi: true })).filter((a) =>
    a.sedi.includes(sedeId),
  );
  const tuttiAddetti = new Map(
    (await elencoAddetti(tx, {})).map((a) => [a.id, `${a.nome} ${a.cognome}`]),
  );
  const responsabili = (await storicoResponsabili(tx))
    .filter((r) => (r.sedeId === sedeId || r.sedeId === null) && r.al === null)
    .map((r) => ({
      nome: tuttiAddetti.get(r.addettoId) ?? '',
      aziendale: r.sedeId === null,
      dal: data(r.dal) ?? '',
    }));

  const vigente = await pianoInVigore(tx, sedeId);
  const snap = vigente ? await snapshotVersione(tx, vigente.v.id) : null;
  const riesame = vigente ? await ultimoRiesameFirmato(tx, vigente.p.id) : null;

  const attestati = await elencoAttestati(tx, {
    addetti: addetti.map((a) => a.id),
    soloAttivi: true,
  });
  const validi = attestati.filter((a) => !a.scadeIl || a.scadeIl >= oggi);

  const inVigore = await versioniInVigore(tx);
  const procedure = (await elencoProcedure(tx))
    .filter((p) => !p.archiviata && (p.sedeId === sedeId || p.sedeId === null))
    .map((p) => {
      const v = inVigore.get(p.id);
      return {
        id: p.id,
        titolo: p.titolo,
        modelloCodice: p.modelloCodice,
        aziendale: p.sedeId === null,
        versione: v?.numero ?? null,
        approvataIl: data(v?.approvataIl),
      };
    })
    .sort((a, b) => a.titolo.localeCompare(b.titolo, 'it'));

  const modelli = (await elencoModelli(tx)).filter((m) => m.attivo);
  const nomeModello = new Map(modelli.map((m) => [m.id, m.nome]));
  const punti = (await elencoPunti(tx, sedeId)).filter((p) => p.attivo);

  return {
    impresa: {
      ragioneSociale: azienda?.ragioneSociale ?? '',
      piva: azienda?.piva ?? null,
      codiceFiscale: azienda?.codiceFiscale ?? null,
      sedeLegale: unisci(
        legali?.sedeLegaleIndirizzo,
        legali?.sedeLegaleCap,
        legali?.sedeLegaleComune,
        legali?.sedeLegaleProvincia,
      ),
      numeroRea: legali?.numeroRea ?? null,
      cameraCommercio: legali?.cameraCommercio ?? null,
      pec: legali?.pec ?? null,
      titolare:
        unisci(
          [legali?.titolareNome, legali?.titolareCognome].filter(Boolean).join(' '),
          legali?.titolareQualifica,
        ) ?? null,
      sede: {
        nome: sede.nome,
        indirizzo: unisci(sede.indirizzo, sede.cap, sede.comune, sede.provincia),
        numeroRegistrazione: sede.numeroRegistrazione,
        telefono: sede.telefono,
      },
      scia: scia
        ? {
            numeroProtocollo: scia.numeroProtocollo,
            dataPresentazione: data(scia.dataPresentazione),
            comuneSuap: scia.comuneSuap,
            attivitaDichiarate: scia.attivitaDichiarate,
            riconoscimentoNumero: scia.riconoscimentoNumero,
          }
        : null,
    },
    locali: locali.map((l) => l.nome),
    attrezzature: attrezzature.map((a) => ({
      nome: a.nome,
      tipo: a.tipo,
      locale: nomeLocale(a.localeId),
    })),
    organigramma: {
      responsabili,
      addetti: addetti.map((a) => ({ nome: `${a.nome} ${a.cognome}`, mansione: a.mansione })),
    },
    piano:
      vigente && snap
        ? {
            id: vigente.p.id,
            titolo: snap.titolo,
            numero: snap.numero,
            approvataIl: data(vigente.v.approvataIl),
            aziendale: vigente.p.sedeId === null,
            fasi: snap.fasi.map((f) => ({
              codice: f.codice,
              nome: f.nome,
              descrizione: f.descrizione,
            })),
            pericoli: snap.pericoli.map((x) => ({
              fase: x.fase,
              categoria: x.categoria,
              descrizione: x.descrizione,
              significativo: x.significativo,
              misureControllo: x.misureControllo,
            })),
            puntiCritici: snap.puntiCritici,
          }
        : null,
    pulizie: (await vociPianoPulizie(tx, sedeId))
      .filter((r) => r.punto.attivo)
      .map((r) => ({
        locale: r.locale,
        superficie: r.voce.superficie,
        attivita: r.voce.attivita,
        prodotto: r.voce.prodotto,
        metodo: r.voce.metodo,
      })),
    strumenti: (await elencoStrumenti(tx, { sedeId, soloAttivi: true })).map((s) => ({
      nome: s.nome,
      tipo: s.tipo,
      codice: s.codice,
      prossimaVerificaIl: s.prossimaVerificaIl,
    })),
    fornitori: (await elencoFornitori(tx, { soloAttivi: true })).map((f) => ({
      ragioneSociale: f.ragioneSociale,
      categorie: f.categorie,
    })),
    analisi: (await elencoVociCampionamento(tx, { sedeId, soloAttive: true })).map((v) => ({
      nome: v.nome,
      matrice: v.matrice,
      oggetto: v.oggetto,
      pericolo: v.pericoloTesto,
      laboratorio: v.laboratorio,
      prossimoIl: v.prossimoIl,
    })),
    formazione: {
      addetti: addetti.length,
      attestati: validi.length,
      scaduti: attestati.length - validi.length,
      addettiSenzaAttestato: addetti.filter((a) => !validi.some((x) => x.addettoId === a.id))
        .length,
    },
    procedure,
    registri: {
      modelli: modelli.map((m) => ({ nome: m.nome, tipo: m.tipo })),
      punti: punti.map((p) => ({
        nome: p.nome,
        modello: nomeModello.get(p.modelloId) ?? '',
        locale: nomeLocale(p.localeId),
      })),
    },
    riesame: riesame
      ? {
          eseguitoIl: riesame.eseguitoIl,
          esito: riesame.esito,
          eseguitoDa: riesame.eseguitoDaTesto,
        }
      : null,
  };
}

/**
 * Righe per le schede prodotto del capitolo «Descrizione dei prodotti» (F-322 → F-210): grafo
 * delle ricette, testi delle schede ed etichette. Dati aziendali (le ricette non hanno sede); la
 * composizione è `prodottiDelManuale` di `@haccp/shared`.
 */
export async function fontiProdottiManuale(tx: Tx) {
  const grafo = await datiGrafoRicette(tx);
  const schede = await elencoSchedeProdotto(tx);
  const etichette = new Map(
    (await tx.select().from(etichettaProdotto)).map((e) => [e.ricettaId, e]),
  );
  return { grafo, schede, etichette };
}
