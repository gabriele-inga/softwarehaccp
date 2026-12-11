# Modello delle minacce — moduli della corsia B (F-314, 2026-12-11)

Moduli coperti: ricette e composizione (F-300), schede delle materie prime (F-301), calcolo nutrizionale (F-302), allergeni e matrice (F-303), etichette e formati (F-304, F-305), codici GS1 (F-306), pagina pubblica e-label (F-309), import/export CSV (F-312). Livelli 1 (modello) e 3 (test avversariali automatici) del §12 bis del piano. Non sostituisce un penetration test professionale.

## Asset
- Ricette e quantità (know-how), costi d'acquisto delle materie prime, fornitori: dati riservati dell'azienda.
- Dati di etichetta (pubblici per natura una volta stampati) e token della pagina pubblica.
- Integrità dei PDF stampati (etichette, matrice allergeni): un'etichetta alterata è un rischio per i consumatori allergici.

## Attori
- Utente di un'altra azienda (tenant diverso), utente della stessa azienda con permessi ridotti (es. dipendente), visitatore anonimo della pagina pubblica, file CSV ostile (preparato da terzi e importato da un utente in buona fede).

## Entry point e controlli

| Entry point | Minacce (STRIDE) | Controlli | Test di regressione |
|---|---|---|---|
| Rotte `/t/:t/ricette…`, `/materie-prime…`, `/etichetta…` | Elevation, Information disclosure (IDOR tra aziende) | RLS + `withTenant`; permessi lato backend (`config_registri`, `anagrafica`, `export`) | `apps/api/src/tenant/isolamento.test.ts` (automatico su ogni rotta), test «permessi e isolamento» in `etichette.test.ts`, `ricette/csv.test.ts` |
| PUT etichetta, import CSV | Tampering (mass assignment) | Schemi zod con chiavi note (le altre scartate); token e tenant mai dal corpo | `etichette/sicurezza.test.ts` «mass assignment» |
| PDF (worker Chromium) | Tampering/XSS, SSRF, lettura di file locali | Ogni testo escapato (`escapa`); SVG dei codici generato da bwip-js su dati validati; Chromium con JavaScript spento e `offline: true` (`apps/worker/src/pdf.ts`) | `packages/pdf-templates/src/sicurezza-b.test.ts` (payload in ogni campo e formato, codici con caratteri speciali) |
| Export CSV | Formula injection nei fogli di calcolo | `cellaSicura`: apostrofo davanti alle celle che iniziano con `= + - @`, tabulazione, ritorno a capo | `csv-ricette.test.ts`, `ricette/csv.test.ts` (nome `=Burro`) |
| Import CSV | DoS (file enormi), dati storpiati, sovrascritture involontarie | Limite di caratteri e righe (`LIMITI_IMPORT_CSV`) con corpo della rotta dimensionato (errore 400 leggibile, non 413); codifica non UTF-8 rifiutata; anteprima obbligatoria, tutto o niente, esistenti solo con `sovrascrivi`; cicli e livelli controllati | `csv-ricette.test.ts`, `ricette/csv.test.ts`, `etichette/sicurezza.test.ts` |
| `GET /api/v1/e?t=` (pubblica) | Information disclosure, enumerazione, Repudiation, DoS | Token casuale di 256 bit (64 esadecimali), revocabile e rigenerabile; risposta con i soli campi dell'etichetta; 404 identico per token assente o spento; limite per IP; nessun cookie; `cache-control: no-store`; token **nella query** così il logger (che tiene solo il percorso) non lo scrive | `etichette.test.ts` (campi esposti, nessun id interno, rigenerazione), `etichette/sicurezza.test.ts` (log, intestazioni, 429) |
| `GET …/etichetta/qr.svg` | XSS via SVG | SVG generato da `qrcode` con URL fisso (`urlApp` + token esadecimale); CSP `default-src 'none'` sulle risposte dell'api | `etichette.test.ts` |
| Audit | Repudiation, fuga del token | Ogni modifica di ricette, schede ed etichette nell'audit; per la pagina pubblica solo lo stato, mai il token | `etichette.test.ts` («non contiene il token») |

## Finding corretti in F-314
1. **Token della e-label nei log** (`/api/v1/e/<token>` nel percorso registrato da pino): rotta spostata su `/api/v1/e?t=<token>`. Test: `etichette/sicurezza.test.ts`.
2. **Import CSV oltre 1 MiB rifiutato con 413 senza messaggio** (limite del corpo di Fastify più basso del limite di caratteri dichiarato): limite di caratteri a 1.000.000 e corpo della rotta dimensionato di conseguenza, errore `VALIDAZIONE`. Test: `etichette/sicurezza.test.ts`.
3. **CSV salvato in Windows-1252 importato con nomi storpiati**: rifiutato con un messaggio che spiega come salvarlo in UTF-8. Test: `csv-ricette.test.ts`.
4. **Cella che inizia con «'=» alterata al giro esporta/reimporta** (trovato dal test di proprietà con fast-check): l'apostrofo di difesa si aggiunge anche a questi testi e in lettura se ne toglie uno solo. Test: `csv-ricette.test.ts`.

## Rischi accettati o rinviati
- **Token della e-label senza scadenza**: il QR è stampato su confezioni con vita lunga; il controllo è la revoca/rigenerazione da parte dell'operatore. Da rivalutare se la pagina mostrerà dati variabili.
- **Limitatore in memoria** (come F-082): con più istanze dell'api o dietro un proxy senza `trustProxy` l'IP può non essere quello reale; da rivedere nel Percorso 5.
- **Livello 4 (scanner dinamico, OWASP ZAP)** e **livello 2 con agente dedicato** non eseguiti in questa sessione (nessun Docker/agente di revisione configurato qui): da fare prima della pubblicazione.
- Gli export CSV comuni (`apps/api/src/csv.ts`, audit e report, corsia A) non hanno la difesa dalle formule: segnalato, fuori dal perimetro dei moduli B.
