// F-267 — area «Operatività»: ciò che si consulta ogni giorno oltre ai controlli di oggi (che
// stanno nel blocco iniziale): storico dei registri, non conformità, emergenze, calendario,
// notifiche. Un solo blocco, scaricato alla prima apertura di una di queste pagine.
export { PaginaCalendario } from '../pagine/calendario/PaginaCalendario.js';
export { PaginaEmergenza } from '../pagine/emergenze/PaginaEmergenza.js';
export { PaginaEmergenze } from '../pagine/emergenze/PaginaEmergenze.js';
export { PaginaTipiEmergenza } from '../pagine/emergenze/PaginaTipiEmergenza.js';
export { PaginaDettaglioNc } from '../pagine/nc/PaginaDettaglioNc.js';
export { PaginaNc } from '../pagine/nc/PaginaNc.js';
export { PaginaNuovaNc } from '../pagine/nc/PaginaNuovaNc.js';
export { PaginaNotifiche } from '../pagine/notifiche/PaginaNotifiche.js';
export { PaginaStoricoPulizie } from '../pagine/pulizie/PaginaStoricoPulizie.js';
export { PaginaRegistrazione } from '../pagine/registri/PaginaRegistrazione.js';
export { PaginaRegistri } from '../pagine/registri/PaginaRegistri.js';
// Pagine nuove: in fondo al blocco della propria corsia, come in `router.tsx`.
// ── corsia A ──

// ── fine corsia A ──
// ── corsia B ──

// ── fine corsia B ──
