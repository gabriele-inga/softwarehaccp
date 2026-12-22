// F-267 — area «Produzione»: lotti e ricevimento, preparazioni, lotti di produzione, spedizioni,
// tracciabilità e richiami, food cost, statistiche e cruscotto di produzione (stesse cartelle e
// stessi dati dei lotti).
export { PaginaAvvisoRichiamo } from '../pagine/lotti/PaginaAvvisoRichiamo.js';
export { PaginaCruscottoProduzione } from '../pagine/lotti/PaginaCruscottoProduzione.js';
export { PaginaDdt } from '../pagine/lotti/PaginaDdt.js';
export { PaginaFoodCost } from '../pagine/lotti/PaginaFoodCost.js';
export { PaginaLotti } from '../pagine/lotti/PaginaLotti.js';
export { PaginaLottiProduzione } from '../pagine/lotti/PaginaLottiProduzione.js';
export { PaginaLotto } from '../pagine/lotti/PaginaLotto.js';
export { PaginaPreparazioni } from '../pagine/lotti/PaginaPreparazioni.js';
export {
  PaginaDettaglioRichiamo,
  PaginaRegistroRichiami,
} from '../pagine/lotti/PaginaRegistroRichiami.js';
export { PaginaRichiamo } from '../pagine/lotti/PaginaRichiamo.js';
export { PaginaStatistiche } from '../pagine/lotti/PaginaStatistiche.js';
export { PaginaTracciabilita } from '../pagine/lotti/PaginaTracciabilita.js';
export { PaginaClientiSpedizioni } from '../pagine/spedizioni/PaginaClientiSpedizioni.js';
export { PaginaSpedizioni } from '../pagine/spedizioni/PaginaSpedizioni.js';
// Pagine nuove: in fondo al blocco della propria corsia, come in `router.tsx`.
// ── corsia A ──
export { PaginaRiceviMerce } from '../pagine/lotti/PaginaRiceviMerce.js'; // F-404
// ── fine corsia A ──
// ── corsia B ──

// ── fine corsia B ──
