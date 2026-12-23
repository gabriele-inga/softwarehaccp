/** Modelli HTML dei PDF esportati (F-076): vedi `documento.ts` e i modelli per tipo. */
export * from './documento.js';
export {
  pdfRegistri,
  type DatiRegistri,
  type EsecuzionePuliziaPdf,
  type VersioneRegistro,
} from './registri.js';
export {
  markdownHtml,
  pdfPiano,
  svgDiagrammaFasi,
  testoValutazione,
  type DiagrammaFasiPdf,
  type MatriceRischioPdf,
  type DatiPiano,
  type SnapshotPianoPdf,
  type StatoVersionePiano,
} from './piano.js';
export { pdfNc, type DatiNc, type NcPdf } from './nc.js';
export { pdfVerificaInterna, type DatiVerificaPdf, type VocePdfVerifica } from './verifiche.js';
export {
  pdfVerbaleVisita,
  type AzionePdf,
  type DatiVerbalePdf,
  type RilievoPdf,
} from './verbale.js';
export { pdfElencoDocumenti, type DatiElencoDocumenti } from './documenti.js';
export {
  pdfModulo,
  pdfRegistroVuoto,
  type CampoModuloPdf,
  type CampoRegistroPdf,
  type DatiModuloPdf,
  type DatiRegistroVuotoPdf,
} from './moduli.js';
export { pdfConfrontoSedi, type DatiConfrontoPdf, type ValoriReportPdf } from './report.js';
export {
  pdfManualeAutocontrollo,
  type CapitoloManualePdf,
  type DatiManualeAutocontrolloPdf,
  type DatiManualePdf,
} from './manuale-autocontrollo.js';
export {
  ETICHETTE_FLUSSO_PDF,
  htmlPlanimetrie,
  pdfPlanimetrie,
  svgPlanimetria,
  type PlanimetriaPdf,
  type TipoFlussoPdf,
} from './planimetrie.js';
export {
  pdfAllergeniMenu,
  pdfMatriceAllergeni,
  type DatiAllergeniMenuPdf,
  type DatiMatriceAllergeniPdf,
} from './allergeni.js';
export { pdfContaminazione, type DatiContaminazionePdf } from './contaminazione.js';
export { pdfOrganigramma, type DatiOrganigrammaPdf } from './organigramma.js';
export { pdfSchedeProdotto, type DatiSchedeProdottoPdf } from './scheda-prodotto.js';
export {
  FORMATI as FORMATI_ETICHETTA_PDF,
  pdfEtichetta,
  pdfFoglioEtichette,
  type FoglioEtichettePdf,
  type DatiEtichettaPdf,
  type FormatoEtichettaPdf,
} from './etichetta.js';
export {
  pdfAnalisiIspezione,
  pdfProcedura,
  pdfRiesami,
  pdfStrumentiIspezione,
  type DatiAnalisiIspezionePdf,
  type DatiProceduraPdf,
  type DatiRiesamiPdf,
  type DatiStrumentiIspezionePdf,
} from './autocontrollo-ispezione.js';
