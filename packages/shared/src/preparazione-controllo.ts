/**
 * F-229: preparazione al controllo (autovalutazione). Le voci seguono la "Checklist pratica
 * prima di un controllo" (§26 delle Linee guida HACCP in Word, docs/PIANO-2-SETTIMANE.md §8 bis)
 * più tre voci aggiunte (§18/§24 controlli registrati, §21 A dati dell'impresa, riesame del
 * piano F-228). Ogni voce è calcolata dai dati dove possibile, altrimenti resta "da verificare a
 * mano". Gli stati sono **neutri**: dicono se nel software ci sono i dati e cosa guardare, mai
 * se l'azienda è "conforme" o "a norma" (stessa regola dell'indice di completamento, F-073).
 *
 * Soglie: nessun valore nuovo. "In scadenza" usa il preavviso già configurato su categorie di
 * documento, attestati e piani di manutenzione; il periodo è quello dell'ispezione della sede
 * (`giorniIspezione`, predefinito `GIORNI_ISPEZIONE_PREDEFINITI`), scelto dall'utente.
 */
import { z } from 'zod';

/**
 * Stati di una voce:
 * - `dati_presenti`: nel software ci sono i dati che la voce richiede;
 * - `da_guardare`: mancano dati o c'è qualcosa in sospeso (scaduto, aperto, mancato…);
 * - `a_mano`: il software non può calcolarla, va verificata dall'utente;
 * - `non_visibile`: i permessi di chi guarda non coprono l'area della voce.
 */
export const STATI_VOCE_AUTOVALUTAZIONE = [
  'dati_presenti',
  'da_guardare',
  'a_mano',
  'non_visibile',
] as const;
export type StatoVoceAutovalutazione = (typeof STATI_VOCE_AUTOVALUTAZIONE)[number];

/** Voci nell'ordine della checklist §26 (le due aggiunte sono segnate). */
export const VOCI_AUTOVALUTAZIONE = [
  'piano_aggiornato',
  'attivita_descritta',
  /** Aggiunta (§21 A): titolare, sede legale e SCIA della sede (F-171). */
  'dati_impresa',
  'planimetria',
  'diagrammi_flusso',
  'analisi_pericoli',
  'punti_critici',
  'limiti_monitoraggi',
  /** Aggiunta (§18, §24): controlli previsti registrati nel periodo. */
  'controlli_registrati',
  'registro_temperature',
  'piano_pulizia',
  'detergenti',
  'piano_infestanti',
  'manutenzioni',
  /** Dagli strumenti di misura della sede (F-221): "se previsti", senza strumenti è a mano. */
  'strumenti_misura',
  'fornitori',
  'rintracciabilita',
  'allergeni',
  'personale_formato',
  'procedure_conosciute',
  'nc_registrate',
  'azioni_correttive',
  /** Dal piano di campionamento e dagli esiti di laboratorio della sede (F-222). */
  'analisi_microbiologiche',
  'manuale_coerente',
  'verifica_periodica',
  /** Aggiunta (F-228): riesame periodico del piano HACCP (registro dei riesami firmati). */
  'riesame_piano',
  'documentazione_aggiornata',
] as const;
export type VoceAutovalutazioneId = (typeof VOCI_AUTOVALUTAZIONE)[number];

/** Codici del motivo di ogni stato: il testo sta nell'interfaccia (i18n). */
export const MOTIVI_AUTOVALUTAZIONE = [
  'non_visibile',
  'a_mano',
  // piano
  'piano_assente',
  'piano_proposte',
  'piano_revisione',
  'piano_approvato',
  'attivita_vuota',
  'attivita_compilata',
  'diagramma_assente',
  'diagramma_presente',
  'pericoli_assenti',
  'pericoli_presenti',
  'punti_critici_assenti',
  'punti_critici_presenti',
  'limiti_incompleti',
  'limiti_presenti',
  // anagrafica
  'scia_assente',
  'scia_presente',
  'fornitori_assenti',
  'fornitori_presenti',
  // registri
  'controlli_nessuno',
  'controlli_mancati',
  'controlli_eseguiti',
  'temperature_nessun_punto',
  'temperature_mancati',
  'temperature_eseguite',
  'pulizie_assenti',
  'pulizie_mancate',
  'pulizie_presenti',
  'detergenti_senza_voci',
  'detergenti_mancanti',
  'detergenti_presenti',
  'infestanti_assenti',
  'infestanti_presenti',
  'infestanti_senza_planimetria',
  'rintracciabilita_nessun_ddt',
  'rintracciabilita_presente',
  // manutenzioni
  'manutenzioni_assenti',
  'manutenzioni_scadute',
  'manutenzioni_in_scadenza',
  'manutenzioni_presenti',
  // strumenti di misura (F-221)
  'strumenti_assenti',
  'strumenti_da_guardare',
  'strumenti_in_scadenza',
  'strumenti_presenti',
  'strumenti_presenti_non_programmati',
  // formazione
  'addetti_assenti',
  'formazione_da_guardare',
  'formazione_presente',
  // nc
  'nc_aperte',
  'nc_nessuna_aperta',
  'azioni_mancanti',
  'azioni_presenti',
  // analisi di laboratorio (F-222)
  'analisi_assenti',
  'analisi_da_guardare',
  'analisi_in_scadenza',
  'analisi_senza_esiti',
  'analisi_presenti',
  // documenti
  'manuale_assente',
  'manuale_non_approvato',
  'manuale_presente',
  'verifiche_non_attive',
  'verifiche_assenti',
  'verifiche_presenti',
  // riesame del piano (F-228)
  'riesame_scaduto',
  'riesame_in_scadenza',
  'riesame_non_programmato',
  'riesame_assente',
  'riesame_presente',
  'documenti_da_guardare',
  'documenti_presenti',
] as const;
export type MotivoAutovalutazione = (typeof MOTIVI_AUTOVALUTAZIONE)[number];

export const schemaVoceAutovalutazione = z.object({
  id: z.enum(VOCI_AUTOVALUTAZIONE),
  stato: z.enum(STATI_VOCE_AUTOVALUTAZIONE),
  motivo: z.enum(MOTIVI_AUTOVALUTAZIONE),
  /** Valori del motivo (conteggi, date `YYYY-MM-DD`) da inserire nel testo. */
  valori: z.record(z.string(), z.union([z.number(), z.string()])),
});
export type VoceAutovalutazione = z.infer<typeof schemaVoceAutovalutazione>;

export const schemaPreparazioneControllo = z
  .object({
    sedeId: z.uuid(),
    dal: z.iso.date(),
    al: z.iso.date(),
    voci: z.array(schemaVoceAutovalutazione),
  })
  .meta({ id: 'PreparazioneControllo' });
export type PreparazioneControllo = z.infer<typeof schemaPreparazioneControllo>;

/**
 * Dati raccolti dall'api per la sede e il periodo. Ogni area è `null` quando chi guarda non ha il
 * permesso di lettura che la copre: le sue voci diventano `non_visibile`.
 */
export interface DatiAutovalutazione {
  /** Piani della sede e aziendali (`piano` in lettura). */
  piano: {
    /** Piani con una versione approvata. */
    approvati: number;
    /** Piani senza alcuna versione approvata. */
    senzaApprovazione: number;
    /** Proposte di aggiornamento aperte (F-152). */
    proposteAperte: number;
    /** Revisioni in bozza o in approvazione successive all'ultima approvata. */
    revisioniInCorso: number;
    /** Data (`YYYY-MM-DD`) dell'ultima approvazione, se c'è. */
    ultimaApprovazione: string | null;
    /** Sezione "Descrizione dell'attività" compilata nelle versioni approvate. */
    attivitaCompilata: boolean;
    /** Fasi del diagramma o diagramma caricato nelle versioni approvate. */
    diagramma: boolean;
    pericoli: number;
    puntiCritici: number;
    /** Punti critici senza limiti critici o senza monitoraggio. */
    puntiCriticiIncompleti: number;
  } | null;
  /** Punti di controllo della sede (`config_registri` in lettura). */
  configurazione: { puntiIncompleti: number; puntiValoriEsempio: number } | null;
  /** Dati legali e SCIA della sede (`anagrafica` in lettura). */
  anagrafica: { sciaCompilata: boolean; fornitoriAttivi: number } | null;
  /** Registri della sede nel periodo (`registri` in lettura). */
  registri: {
    attesi: number;
    mancati: number;
    eseguiti: number;
    /** Per tipo di modello (F-026): punti attivi, controlli mancati e registrazioni del periodo. */
    perTipo: Partial<Record<string, { punti: number; mancati: number; registrazioni: number }>>;
    vociPulizie: number;
    vociPulizieSenzaProdotto: number;
    planimetriaInfestanti: boolean;
    ddt: number;
    lottiInGiacenza: number;
  } | null;
  /** Piani di manutenzione delle attrezzature della sede. */
  manutenzioni: { piani: number; scaduti: number; inScadenza: number } | null;
  /**
   * Strumenti di misura attivi della sede (F-221; lettura come le attrezzature), per stato:
   * `fuoriTolleranza` (ultimo esito), `scaduti` e `inScadenza` (preavviso dello strumento),
   * `nonProgrammati` (nessuna prossima verifica).
   */
  strumenti: {
    attivi: number;
    fuoriTolleranza: number;
    scaduti: number;
    inScadenza: number;
    nonProgrammati: number;
  } | null;
  /** Addetti della sede e loro attestati (`formazione` e `anagrafica` in lettura). */
  formazione: {
    addetti: number;
    senzaAttestatoValido: number;
    scaduti: number;
    inScadenza: number;
  } | null;
  /** NC della sede (`nc` in lettura). */
  nc: { nelPeriodo: number; aperte: number; aperteSenzaAzione: number } | null;
  /**
   * Piano di campionamento della sede (F-222; `piano` o `registri` in lettura): voci attive per
   * stato (ultimo esito non soddisfacente o da valutare, campionamento scaduto o nel preavviso),
   * voci con almeno un esito e data dell'ultimo campionamento registrato.
   */
  analisi: {
    voci: number;
    nonSoddisfacenti: number;
    daValutare: number;
    scaduti: number;
    inScadenza: number;
    conEsito: number;
    ultimoIl: string | null;
  } | null;
  /** Manuale HACCP della sede (`documenti` in lettura). */
  manuale: { presente: boolean; approvato: boolean } | null;
  /** Audit interni (`piano` in lettura): `non_attive` se la funzione non è nel piano. */
  verifiche: 'non_attive' | { completate: number; ultima: string | null } | null;
  /**
   * Riesame periodico dei piani della sede e aziendali (F-228, `piano` in lettura). `pianoId` solo
   * se il piano è uno (per il collegamento alla sua pagina del riesame).
   */
  riesame: {
    piani: number;
    pianoId: string | null;
    scaduti: number;
    inScadenza: number;
    nonProgrammati: number;
    /** Piani con almeno un riesame firmato. */
    conRiesame: number;
    /** Data (`YYYY-MM-DD`) dell'ultimo riesame firmato, se c'è. */
    ultimoIl: string | null;
    /** Prima data (`YYYY-MM-DD`) del prossimo riesame programmato, se c'è. */
    prossimoIl: string | null;
  } | null;
  /** Documenti dell'archivio visibili (`documenti` in lettura). */
  documenti: { scaduti: number; inScadenza: number } | null;
}

type Esito = Omit<VoceAutovalutazione, 'id'>;
const voce = (
  stato: StatoVoceAutovalutazione,
  motivo: MotivoAutovalutazione,
  valori: Record<string, number | string> = {},
): Esito => ({ stato, motivo, valori });
const nonVisibile = voce('non_visibile', 'non_visibile');
const aMano = voce('a_mano', 'a_mano');

/** Aggiunge `pianoId` ai valori quando il piano è uno solo (collegamento alla pagina del riesame). */
const conPianoId = (
  r: NonNullable<DatiAutovalutazione['riesame']>,
  valori: Record<string, number | string>,
): Record<string, number | string> => (r.pianoId ? { ...valori, pianoId: r.pianoId } : valori);

/** Stato del tipo di registro: nessun punto ⇒ a mano, mancati ⇒ da guardare. */
function registroPerTipo(
  r: NonNullable<DatiAutovalutazione['registri']>,
  tipo: string,
  motivi: {
    nessuno: MotivoAutovalutazione;
    mancati: MotivoAutovalutazione;
    ok: MotivoAutovalutazione;
  },
): Esito {
  const t = r.perTipo[tipo];
  if (!t || t.punti === 0) return voce('a_mano', motivi.nessuno);
  if (t.mancati > 0) return voce('da_guardare', motivi.mancati, { count: t.mancati });
  return voce('dati_presenti', motivi.ok, { count: t.registrazioni });
}

/** Voci della checklist calcolate dai dati (funzione pura, testata in `preparazione-controllo.test.ts`). */
export function valutaAutovalutazione(d: DatiAutovalutazione): VoceAutovalutazione[] {
  const { piano: p, registri: r } = d;
  const senzaPiano = voce('da_guardare', 'piano_assente');
  const conPiano = (f: (x: NonNullable<DatiAutovalutazione['piano']>) => Esito): Esito =>
    !p ? nonVisibile : p.approvati === 0 ? senzaPiano : f(p);

  const esiti: Record<VoceAutovalutazioneId, Esito> = {
    piano_aggiornato: !p
      ? nonVisibile
      : p.approvati === 0
        ? senzaPiano
        : p.proposteAperte > 0
          ? voce('da_guardare', 'piano_proposte', { count: p.proposteAperte })
          : p.revisioniInCorso > 0 || p.senzaApprovazione > 0
            ? voce('da_guardare', 'piano_revisione', {
                count: p.revisioniInCorso + p.senzaApprovazione,
              })
            : voce('dati_presenti', 'piano_approvato', {
                count: p.approvati,
                data: p.ultimaApprovazione ?? '',
              }),
    attivita_descritta: conPiano((x) =>
      x.attivitaCompilata
        ? voce('dati_presenti', 'attivita_compilata')
        : voce('da_guardare', 'attivita_vuota'),
    ),
    dati_impresa: !d.anagrafica
      ? nonVisibile
      : d.anagrafica.sciaCompilata
        ? voce('dati_presenti', 'scia_presente')
        : voce('da_guardare', 'scia_assente'),
    // Planimetria con flussi e attrezzature: F-226 (oggi solo quella degli infestanti).
    planimetria: aMano,
    diagrammi_flusso: conPiano((x) =>
      x.diagramma
        ? voce('dati_presenti', 'diagramma_presente')
        : voce('da_guardare', 'diagramma_assente'),
    ),
    analisi_pericoli: conPiano((x) =>
      x.pericoli > 0
        ? voce('dati_presenti', 'pericoli_presenti', { count: x.pericoli })
        : voce('da_guardare', 'pericoli_assenti'),
    ),
    // "Quando presenti": zero punti critici può essere una scelta motivata, si verifica a mano.
    punti_critici: conPiano((x) =>
      x.puntiCritici > 0
        ? voce('dati_presenti', 'punti_critici_presenti', { count: x.puntiCritici })
        : voce('a_mano', 'punti_critici_assenti'),
    ),
    limiti_monitoraggi: (() => {
      const c = d.configurazione;
      if (!p && !c) return nonVisibile;
      if (p?.approvati === 0) return senzaPiano;
      const incompleti =
        (p?.puntiCriticiIncompleti ?? 0) + (c ? c.puntiIncompleti + c.puntiValoriEsempio : 0);
      if (incompleti > 0) return voce('da_guardare', 'limiti_incompleti', { count: incompleti });
      return voce('dati_presenti', 'limiti_presenti');
    })(),
    controlli_registrati: !r
      ? nonVisibile
      : r.attesi === 0
        ? voce('a_mano', 'controlli_nessuno')
        : r.mancati > 0
          ? voce('da_guardare', 'controlli_mancati', { count: r.mancati, attesi: r.attesi })
          : voce('dati_presenti', 'controlli_eseguiti', { count: r.eseguiti, attesi: r.attesi }),
    registro_temperature: !r
      ? nonVisibile
      : registroPerTipo(r, 'temperatura', {
          nessuno: 'temperature_nessun_punto',
          mancati: 'temperature_mancati',
          ok: 'temperature_eseguite',
        }),
    piano_pulizia: !r
      ? nonVisibile
      : r.vociPulizie === 0 && (r.perTipo['pulizia']?.punti ?? 0) === 0
        ? voce('da_guardare', 'pulizie_assenti')
        : (r.perTipo['pulizia']?.mancati ?? 0) > 0
          ? voce('da_guardare', 'pulizie_mancate', { count: r.perTipo['pulizia']?.mancati ?? 0 })
          : voce('dati_presenti', 'pulizie_presenti', {
              count: Math.max(r.vociPulizie, r.perTipo['pulizia']?.punti ?? 0),
            }),
    detergenti: !r
      ? nonVisibile
      : r.vociPulizie === 0
        ? voce('a_mano', 'detergenti_senza_voci')
        : r.vociPulizieSenzaProdotto > 0
          ? voce('da_guardare', 'detergenti_mancanti', { count: r.vociPulizieSenzaProdotto })
          : voce('dati_presenti', 'detergenti_presenti', { count: r.vociPulizie }),
    piano_infestanti: !r
      ? nonVisibile
      : (r.perTipo['infestanti']?.punti ?? 0) === 0
        ? voce('da_guardare', 'infestanti_assenti')
        : voce(
            'dati_presenti',
            r.planimetriaInfestanti ? 'infestanti_presenti' : 'infestanti_senza_planimetria',
            { count: r.perTipo['infestanti']?.punti ?? 0 },
          ),
    manutenzioni: !d.manutenzioni
      ? nonVisibile
      : d.manutenzioni.piani === 0
        ? voce('a_mano', 'manutenzioni_assenti')
        : d.manutenzioni.scaduti > 0
          ? voce('da_guardare', 'manutenzioni_scadute', { count: d.manutenzioni.scaduti })
          : d.manutenzioni.inScadenza > 0
            ? voce('da_guardare', 'manutenzioni_in_scadenza', { count: d.manutenzioni.inScadenza })
            : voce('dati_presenti', 'manutenzioni_presenti', { count: d.manutenzioni.piani }),
    strumenti_misura: !d.strumenti
      ? nonVisibile
      : d.strumenti.attivi === 0
        ? voce('a_mano', 'strumenti_assenti')
        : d.strumenti.fuoriTolleranza + d.strumenti.scaduti > 0
          ? voce('da_guardare', 'strumenti_da_guardare', {
              fuori: d.strumenti.fuoriTolleranza,
              scaduti: d.strumenti.scaduti,
              inScadenza: d.strumenti.inScadenza,
            })
          : d.strumenti.inScadenza > 0
            ? voce('da_guardare', 'strumenti_in_scadenza', { count: d.strumenti.inScadenza })
            : d.strumenti.nonProgrammati > 0
              ? voce('dati_presenti', 'strumenti_presenti_non_programmati', {
                  count: d.strumenti.attivi,
                  nonProgrammati: d.strumenti.nonProgrammati,
                })
              : voce('dati_presenti', 'strumenti_presenti', { count: d.strumenti.attivi }),
    fornitori: !d.anagrafica
      ? nonVisibile
      : d.anagrafica.fornitoriAttivi > 0
        ? voce('dati_presenti', 'fornitori_presenti', { count: d.anagrafica.fornitoriAttivi })
        : voce('da_guardare', 'fornitori_assenti'),
    rintracciabilita: !r
      ? nonVisibile
      : r.ddt > 0 || r.lottiInGiacenza > 0
        ? voce('dati_presenti', 'rintracciabilita_presente', {
            count: r.ddt,
            lotti: r.lottiInGiacenza,
          })
        : voce('a_mano', 'rintracciabilita_nessun_ddt'),
    // Allergeni nel quotidiano: F-320 (corsia B); oggi si verificano a mano.
    allergeni: aMano,
    personale_formato: !d.formazione
      ? nonVisibile
      : d.formazione.addetti === 0
        ? voce('da_guardare', 'addetti_assenti')
        : d.formazione.senzaAttestatoValido + d.formazione.scaduti + d.formazione.inScadenza > 0
          ? voce('da_guardare', 'formazione_da_guardare', {
              senza: d.formazione.senzaAttestatoValido,
              scaduti: d.formazione.scaduti,
              inScadenza: d.formazione.inScadenza,
            })
          : voce('dati_presenti', 'formazione_presente', { count: d.formazione.addetti }),
    procedure_conosciute: aMano,
    nc_registrate: !d.nc
      ? nonVisibile
      : d.nc.aperte > 0
        ? voce('da_guardare', 'nc_aperte', { count: d.nc.aperte, periodo: d.nc.nelPeriodo })
        : voce('dati_presenti', 'nc_nessuna_aperta', { count: d.nc.nelPeriodo }),
    azioni_correttive: !d.nc
      ? nonVisibile
      : d.nc.aperteSenzaAzione > 0
        ? voce('da_guardare', 'azioni_mancanti', { count: d.nc.aperteSenzaAzione })
        : voce('dati_presenti', 'azioni_presenti'),
    // "Eventuali": senza piano di campionamento la necessità si verifica a mano (analisi dei
    // pericoli); con il piano contano esiti da gestire e campionamenti scaduti.
    analisi_microbiologiche: !d.analisi
      ? nonVisibile
      : d.analisi.voci === 0
        ? voce('a_mano', 'analisi_assenti')
        : d.analisi.nonSoddisfacenti + d.analisi.daValutare + d.analisi.scaduti > 0
          ? voce('da_guardare', 'analisi_da_guardare', {
              nonSoddisfacenti: d.analisi.nonSoddisfacenti,
              daValutare: d.analisi.daValutare,
              scaduti: d.analisi.scaduti,
            })
          : d.analisi.inScadenza > 0
            ? voce('da_guardare', 'analisi_in_scadenza', { count: d.analisi.inScadenza })
            : d.analisi.conEsito === 0 || !d.analisi.ultimoIl
              ? voce('a_mano', 'analisi_senza_esiti', { count: d.analisi.voci })
              : voce('dati_presenti', 'analisi_presenti', {
                  count: d.analisi.voci,
                  data: d.analisi.ultimoIl,
                }),
    // La coerenza col reale non si calcola: si mostra solo se il manuale c'è ed è approvato.
    manuale_coerente: !d.manuale
      ? nonVisibile
      : !d.manuale.presente
        ? voce('da_guardare', 'manuale_assente')
        : !d.manuale.approvato
          ? voce('da_guardare', 'manuale_non_approvato')
          : voce('a_mano', 'manuale_presente'),
    verifica_periodica:
      d.verifiche === null
        ? nonVisibile
        : d.verifiche === 'non_attive'
          ? voce('a_mano', 'verifiche_non_attive')
          : d.verifiche.completate === 0
            ? voce('da_guardare', 'verifiche_assenti')
            : voce('dati_presenti', 'verifiche_presenti', {
                count: d.verifiche.completate,
                data: d.verifiche.ultima ?? '',
              }),
    // Nessun intervallo predefinito: senza data programmata il riesame resta da verificare a mano.
    riesame_piano: !d.riesame
      ? nonVisibile
      : d.riesame.piani === 0
        ? senzaPiano
        : d.riesame.scaduti > 0
          ? voce(
              'da_guardare',
              'riesame_scaduto',
              conPianoId(d.riesame, { count: d.riesame.scaduti }),
            )
          : d.riesame.inScadenza > 0
            ? voce(
                'da_guardare',
                'riesame_in_scadenza',
                conPianoId(d.riesame, {
                  count: d.riesame.inScadenza,
                  data: d.riesame.prossimoIl ?? '',
                }),
              )
            : d.riesame.nonProgrammati > 0
              ? voce(
                  'a_mano',
                  'riesame_non_programmato',
                  conPianoId(d.riesame, { count: d.riesame.nonProgrammati }),
                )
              : d.riesame.conRiesame < d.riesame.piani || !d.riesame.ultimoIl
                ? voce(
                    'a_mano',
                    'riesame_assente',
                    conPianoId(d.riesame, {
                      count: d.riesame.piani - d.riesame.conRiesame,
                      data: d.riesame.prossimoIl ?? '',
                    }),
                  )
                : voce(
                    'dati_presenti',
                    'riesame_presente',
                    conPianoId(d.riesame, {
                      data: d.riesame.ultimoIl,
                      prossimo: d.riesame.prossimoIl ?? '',
                    }),
                  ),
    documentazione_aggiornata: !d.documenti
      ? nonVisibile
      : d.documenti.scaduti + d.documenti.inScadenza > 0
        ? voce('da_guardare', 'documenti_da_guardare', {
            scaduti: d.documenti.scaduti,
            inScadenza: d.documenti.inScadenza,
          })
        : voce('dati_presenti', 'documenti_presenti'),
  };
  return VOCI_AUTOVALUTAZIONE.map((id) => ({ id, ...esiti[id] }));
}
