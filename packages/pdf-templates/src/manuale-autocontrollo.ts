/**
 * PDF del manuale di autocontrollo della sede (F-210): capitoli nell'ordine del manuale con i
 * dati del sistema alla data di generazione, il testo dei capitoli, le procedure collegate con il
 * loro stato e le voci "Da completare" ben visibili (ciò che manca non si inventa). L'impronta
 * copre tutto il contenuto. Avvertenza nel piè di pagina come ogni PDF (`disclaimer.ts`).
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';
import { markdownHtml } from './piano.js';

type N = string | null;

/** Stessa forma di `DatiManuale` di `@haccp/shared`. */
export interface DatiManualePdf {
  impresa: {
    ragioneSociale: string;
    piva: N;
    codiceFiscale: N;
    sedeLegale: N;
    numeroRea: N;
    cameraCommercio: N;
    pec: N;
    titolare: N;
    sede: { nome: string; indirizzo: N; numeroRegistrazione: N; telefono: N };
    scia: {
      numeroProtocollo: N;
      dataPresentazione: N;
      comuneSuap: N;
      attivitaDichiarate: N;
      riconoscimentoNumero: N;
    } | null;
  };
  locali: string[];
  attrezzature: { nome: string; tipo: N; locale: N }[];
  organigramma: {
    responsabili: { nome: string; aziendale: boolean; dal: string }[];
    addetti: { nome: string; mansione: N }[];
  };
  piano: {
    titolo: string;
    numero: number;
    approvataIl: N;
    aziendale: boolean;
    fasi: { codice: N; nome: string; descrizione: N }[];
    pericoli: {
      fase: string;
      categoria: string;
      descrizione: string;
      significativo: boolean;
      misureControllo: N;
    }[];
    puntiCritici: {
      codice: string;
      tipo: string;
      fase: string;
      pericolo: N;
      limitiCritici: N;
      monitoraggio: N;
      azioniCorrettive: N;
      verifiche: N;
      responsabile: N;
    }[];
  } | null;
  pulizie: { locale: N; superficie: string; attivita: string; prodotto: N; metodo: N }[];
  strumenti: { nome: string; tipo: string; codice: N; prossimaVerificaIl: N }[];
  fornitori: { ragioneSociale: string; categorie: string[] }[];
  analisi: {
    nome: string;
    matrice: string;
    oggetto: string;
    pericolo: string;
    laboratorio: N;
    prossimoIl: N;
  }[];
  formazione: {
    addetti: number;
    attestati: number;
    scaduti: number;
    addettiSenzaAttestato: number;
  };
  procedure: {
    titolo: string;
    aziendale: boolean;
    versione: number | null;
    approvataIl: N;
  }[];
  registri: {
    modelli: { nome: string; tipo: string }[];
    punti: { nome: string; modello: string; locale: N }[];
  };
  riesame: { eseguitoIl: string; esito: string; eseguitoDa: string } | null;
  /** Schede dei prodotti finiti (stessa forma di `DatiSchedeProdottoPdf['prodotti']`). */
  prodotti: {
    nome: string;
    campi: Record<
      | 'origineMaterie'
      | 'caratteristiche'
      | 'trasformazione'
      | 'confezionamento'
      | 'distribuzione'
      | 'criteri'
      | 'usoPrevisto'
      | 'consumatori',
      N
    >;
    ingredienti: string[];
    contiene: string[];
    tracce: string[];
    completo: boolean;
    etichetta: {
      tipoData: 'scadenza' | 'tmc' | 'tmc_mese' | null;
      giorniDurata: number | null;
      conservazione: N;
      istruzioniUso: N;
    } | null;
    aggiornatoIl: N;
  }[];
}

export interface CapitoloManualePdf {
  chiave: string;
  parte: string;
  titolo: string;
  dati: string | null;
  testo: string;
  daCompletare: string[];
  procedure: { titolo: string; stato: 'in_vigore' | 'bozza' | 'da_adottare' }[];
}

export interface DatiManualeAutocontrolloPdf {
  titolo: string;
  /** Etichetta della tipologia di attività (indicazione di partenza). */
  tipologia: string;
  parti: readonly { chiave: string; titolo: string }[];
  capitoli: CapitoloManualePdf[];
  dati: DatiManualePdf;
  /** Fonte e versione dello scheletro dei capitoli. */
  fonte: string;
  versioneModello: string;
}

const DA_COMPLETARE = '<span class="mancante">da completare</span>';
const v = (t: N | undefined) => (t && t.trim() !== '' ? escapa(t) : DA_COMPLETARE);
const t = (x: N | undefined) => (x && x.trim() !== '' ? escapa(x) : '—');
const dataIt = (d: N) => (d ? escapa(d.slice(0, 10).split('-').reverse().join('/')) : '—');
const etichetta = (s: string) =>
  escapa((s.charAt(0).toUpperCase() + s.slice(1)).replaceAll('_', ' '));

function tabella(intestazioni: string[], righe: string[][]): string {
  if (righe.length === 0) return '';
  return `<table><thead><tr>${intestazioni.map((h) => `<th>${escapa(h)}</th>`).join('')}</tr></thead><tbody>${righe
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
}

const STATI_PROCEDURA: Record<CapitoloManualePdf['procedure'][number]['stato'], string> = {
  in_vigore: 'In vigore',
  bozza: 'In bozza, da approvare',
  da_adottare: 'Da adottare',
};

const ESITI_RIESAME: Record<string, string> = {
  nessuna_modifica: 'Nessuna modifica necessaria',
  modifiche_necessarie: 'Modifiche necessarie',
};

const TIPI_DATA: Record<string, string> = {
  scadenza: 'da consumarsi entro',
  tmc: 'da consumarsi preferibilmente entro',
  tmc_mese: 'da consumarsi preferibilmente entro la fine del mese',
};

/** Scheda di un prodotto finito nel capitolo «Descrizione dei prodotti» (F-322). */
function schedaProdotto(p: DatiManualePdf['prodotti'][number]): string {
  const e = p.etichetta;
  const giorni = e?.giorniDurata ?? null;
  const durata =
    giorni !== null
      ? `${String(giorni)} giorni${e?.tipoData ? ` (${TIPI_DATA[e.tipoData] ?? ''})` : ''}`
      : null;
  const allergeni = `${
    p.contiene.length > 0
      ? escapa(p.contiene.join(', '))
      : p.completo
        ? 'Nessuno dichiarato'
        : DA_COMPLETARE
  }${p.tracce.length > 0 ? ` · può contenere tracce di ${escapa(p.tracce.join(', '))}` : ''}`;
  const righe: [string, string][] = [
    ['Origine delle materie prime', v(p.campi.origineMaterie)],
    ['Composizione', p.ingredienti.length > 0 ? escapa(p.ingredienti.join(', ')) : DA_COMPLETARE],
    ['Allergeni (Reg. UE 1169/2011, All. II)', allergeni],
    ['Caratteristiche', v(p.campi.caratteristiche)],
    ['Trasformazione', v(p.campi.trasformazione)],
    ['Confezionamento', v(p.campi.confezionamento)],
    ['Conservazione e distribuzione', v(p.campi.distribuzione ?? e?.conservazione ?? null)],
    ['Durata (dall’etichetta)', v(durata)],
    ['Istruzioni per l’uso', t(e?.istruzioniUso)],
    ['Criteri microbiologici o chimici', v(p.campi.criteri)],
    ['Uso previsto', v(p.campi.usoPrevisto)],
    ['Consumatori destinatari', v(p.campi.consumatori)],
  ];
  return `<h4>${escapa(p.nome)}</h4><table class="chiavi"><tbody>${righe.map(([k, x]) => `<tr><th>${escapa(k)}</th><td>${x}</td></tr>`).join('')}</tbody></table>`;
}

function blocco(nome: string | null, d: DatiManualePdf): string {
  switch (nome) {
    case 'impresa': {
      const i = d.impresa;
      const rea = i.numeroRea
        ? `${escapa(i.numeroRea)}${i.cameraCommercio ? ` (${escapa(i.cameraCommercio)})` : ''}`
        : DA_COMPLETARE;
      const righe: [string, string][] = [
        ['Ragione sociale', v(i.ragioneSociale)],
        ['Partita IVA', v(i.piva)],
        ['Codice fiscale', t(i.codiceFiscale)],
        ['Sede legale', v(i.sedeLegale)],
        ['REA', rea],
        ['PEC', t(i.pec)],
        ['Titolare o legale rappresentante', v(i.titolare)],
        ['Sede', escapa(i.sede.nome)],
        ['Indirizzo della sede', v(i.sede.indirizzo)],
        ['Numero di registrazione', t(i.sede.numeroRegistrazione)],
        ['Telefono', t(i.sede.telefono)],
        [
          'SCIA',
          i.scia?.numeroProtocollo
            ? `Protocollo ${escapa(i.scia.numeroProtocollo)} del ${dataIt(i.scia.dataPresentazione)}${i.scia.comuneSuap ? ` · SUAP di ${escapa(i.scia.comuneSuap)}` : ''}`
            : DA_COMPLETARE,
        ],
        ['Attività dichiarate', t(i.scia?.attivitaDichiarate)],
        ['Riconoscimento', t(i.scia?.riconoscimentoNumero)],
      ];
      return `<table class="chiavi"><tbody>${righe.map(([k, x]) => `<tr><th>${escapa(k)}</th><td>${x}</td></tr>`).join('')}</tbody></table>`;
    }
    case 'locali':
      return (
        (d.locali.length > 0
          ? `<p><strong>Locali:</strong> ${d.locali.map(escapa).join(', ')}</p>`
          : '') +
        tabella(
          ['Attrezzatura', 'Tipo', 'Locale'],
          d.attrezzature.map((a) => [escapa(a.nome), t(a.tipo), t(a.locale)]),
        )
      );
    case 'organigramma':
      return (
        tabella(
          ['Responsabile HACCP', 'Ambito', 'Dal'],
          d.organigramma.responsabili.map((r) => [
            escapa(r.nome),
            r.aziendale ? 'Tutta l’azienda' : 'Sede',
            dataIt(r.dal),
          ]),
        ) +
        tabella(
          ['Addetto', 'Mansione'],
          d.organigramma.addetti.map((a) => [escapa(a.nome), t(a.mansione)]),
        )
      );
    case 'prodotti':
      return d.prodotti.map(schedaProdotto).join('');
    case 'diagramma':
      if (!d.piano) return '';
      return (
        `<p class="nota">Dal piano «${escapa(d.piano.titolo)}», versione ${String(d.piano.numero)}${d.piano.approvataIl ? ` approvata il ${dataIt(d.piano.approvataIl)}` : ''}${d.piano.aziendale ? ' (piano aziendale)' : ''}.</p>` +
        (d.piano.fasi.length > 0
          ? `<ol>${d.piano.fasi.map((f) => `<li>${f.codice ? `${escapa(f.codice)} · ` : ''}${escapa(f.nome)}${f.descrizione ? ` — ${escapa(f.descrizione)}` : ''}</li>`).join('')}</ol>`
          : '')
      );
    case 'pericoli':
      if (!d.piano) return '';
      return (
        tabella(
          ['Fase', 'Tipo', 'Pericolo', 'Significativo', 'Misure di controllo'],
          d.piano.pericoli.map((p) => [
            escapa(p.fase),
            etichetta(p.categoria),
            escapa(p.descrizione),
            p.significativo ? 'Sì' : 'No',
            t(p.misureControllo),
          ]),
        ) +
        tabella(
          [
            'Codice',
            'Tipo',
            'Fase',
            'Pericolo',
            'Limiti critici',
            'Monitoraggio',
            'Azioni correttive',
            'Verifiche',
            'Responsabile',
          ],
          d.piano.puntiCritici.map((c) => [
            escapa(c.codice),
            escapa(c.tipo),
            escapa(c.fase),
            t(c.pericolo),
            t(c.limitiCritici),
            t(c.monitoraggio),
            t(c.azioniCorrettive),
            t(c.verifiche),
            t(c.responsabile),
          ]),
        )
      );
    case 'pulizie':
      return tabella(
        ['Locale', 'Superficie', 'Attività', 'Prodotto', 'Metodo'],
        d.pulizie.map((p) => [
          t(p.locale),
          escapa(p.superficie),
          etichetta(p.attivita),
          t(p.prodotto),
          t(p.metodo),
        ]),
      );
    case 'strumenti':
      return tabella(
        ['Strumento', 'Tipo', 'Codice', 'Prossima verifica'],
        d.strumenti.map((s) => [
          escapa(s.nome),
          etichetta(s.tipo),
          t(s.codice),
          dataIt(s.prossimaVerificaIl),
        ]),
      );
    case 'fornitori':
      return tabella(
        ['Fornitore', 'Categorie'],
        d.fornitori.map((f) => [escapa(f.ragioneSociale), t(f.categorie.join(', '))]),
      );
    case 'analisi':
      return tabella(
        ['Voce', 'Matrice', 'Oggetto', 'Pericolo', 'Laboratorio', 'Prossimo campionamento'],
        d.analisi.map((a) => [
          escapa(a.nome),
          etichetta(a.matrice),
          escapa(a.oggetto),
          escapa(a.pericolo),
          t(a.laboratorio),
          dataIt(a.prossimoIl),
        ]),
      );
    case 'formazione': {
      const f = d.formazione;
      return `<p>Addetti della sede: ${String(f.addetti)} · attestati validi: ${String(f.attestati)} · attestati scaduti: ${String(f.scaduti)} · addetti senza un attestato valido: ${String(f.addettiSenzaAttestato)}.</p>`;
    }
    case 'procedure':
      return tabella(
        ['Procedura', 'Ambito', 'Versione in vigore', 'Approvata il'],
        d.procedure.map((p) => [
          escapa(p.titolo),
          p.aziendale ? 'Tutta l’azienda' : 'Sede',
          p.versione === null ? 'In bozza' : String(p.versione),
          dataIt(p.approvataIl),
        ]),
      );
    case 'registri':
      return (
        (d.registri.modelli.length > 0
          ? `<p><strong>Modelli di registro attivi:</strong> ${d.registri.modelli.map((m) => escapa(m.nome)).join(', ')}</p>`
          : '') +
        tabella(
          ['Punto di controllo', 'Registro', 'Locale'],
          d.registri.punti.map((p) => [escapa(p.nome), t(p.modello), t(p.locale)]),
        )
      );
    case 'riesame':
      return d.riesame
        ? `<p>Ultimo riesame firmato: ${dataIt(d.riesame.eseguitoIl)} · ${escapa(ESITI_RIESAME[d.riesame.esito] ?? d.riesame.esito)} · eseguito da ${escapa(d.riesame.eseguitoDa)}.</p>`
        : '';
    default:
      return '';
  }
}

export function pdfManualeAutocontrollo(
  intestazione: Omit<Intestazione, 'titolo'>,
  m: DatiManualeAutocontrolloPdf,
  generatoIl: Date,
) {
  const mancanti = m.capitoli.reduce((n, c) => n + c.daCompletare.length, 0);
  const indice = m.capitoli
    .map((c, i) => `<li>${String(i + 1)}. ${escapa(c.titolo)}</li>`)
    .join('');
  let parte = '';
  const capitoli = m.capitoli
    .map((c, i) => {
      const titoloParte =
        c.parte !== parte
          ? `<h2 class="parte">${escapa(m.parti.find((p) => p.chiave === c.parte)?.titolo ?? c.parte)}</h2>`
          : '';
      parte = c.parte;
      const procedure =
        c.procedure.length > 0
          ? `<p><strong>Procedure collegate:</strong></p><ul>${c.procedure.map((p) => `<li>${escapa(p.titolo)} — ${STATI_PROCEDURA[p.stato]}</li>`).join('')}</ul>`
          : '';
      const daCompletare =
        c.daCompletare.length > 0
          ? `<div class="completare"><strong>Da completare:</strong><ul>${c.daCompletare.map((x) => `<li>${escapa(x)}</li>`).join('')}</ul></div>`
          : '';
      return `${titoloParte}<section><h3>${String(i + 1)}. ${escapa(c.titolo)}</h3>${blocco(c.dati, m.dati)}${markdownHtml(c.testo)}${procedure}${daCompletare}</section>`;
    })
    .join('\n');
  const corpo = `<style>
  .parte { border-bottom: 0.4mm solid #1f1d1a; padding-bottom: 1mm; margin-top: 8mm; }
  h3 { font-size: 11pt; margin: 5mm 0 2mm; break-after: avoid; }
  h4 { font-size: 10pt; margin: 3mm 0 1mm; break-after: avoid; }
  .chiavi th { width: 38%; }
  .mancante { color: #991b1b; font-style: italic; }
  .completare { border: 0.4mm solid #991b1b; padding: 2mm 3mm; margin: 2mm 0 4mm; break-inside: avoid; }
  .completare ul { margin: 1mm 0 0; }
  ol.indice { list-style: none; padding: 0; columns: 2; }
</style>
<h1>${escapa(m.titolo)}</h1>
<p>${escapa(m.dati.impresa.ragioneSociale)} · ${escapa(m.dati.impresa.sede.nome)}</p>
<p>Tipologia di attività: ${escapa(m.tipologia)} (indicazione di partenza per la struttura, non un elenco di obblighi).</p>
<p class="nota">Struttura dei capitoli: ${escapa(m.fonte)}, versione ${escapa(m.versioneModello)}. I dati provengono dal software alla data di generazione; i testi di partenza sono esempi da adattare alla realtà dell’attività. Le voci «da completare» indicano informazioni non ancora presenti.</p>
${mancanti > 0 ? `<div class="completare">Voci da completare in questo manuale: ${String(mancanti)}.</div>` : ''}
<h2>Indice</h2>
<ol class="indice">${indice}</ol>
${capitoli}`;
  return documentoPdf({
    intestazione: { ...intestazione, titolo: m.titolo },
    corpo,
    dati: m,
    generatoIl,
  });
}
