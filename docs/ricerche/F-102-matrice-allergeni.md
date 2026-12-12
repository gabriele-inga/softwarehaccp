# F-102 — Matrice allergeni (ricerca del 2026-12-11, corsia B)

## Domanda

F-102 era bloccata da Q-014 («elenco allergeni e matrice secondo quanto definito dal
consulente»). Che cosa fissano le norme sull'elenco e sulla forma della matrice, e che cosa
resta da fare dopo F-303 e F-320?

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punto |
|---|-------|-----|------------|-------|
| 1 | Reg. (UE) n. 1169/2011, testo consolidato IT 01.01.2018 | https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:02011R1169-20180101 | 2026-12-10 | art. 9 par. 1 lett. c); art. 21; art. 44; All. II |
| 2 | D.Lgs. 15 dicembre 2017, n. 231, art. 19 | https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2017-12-15;231~art19 | 2026-12-10 | commi 3 e 8 |
| 3 | Ricerche già svolte: `F-301-allergeni-nutrienti.md` (elenco dell'All. II come dato), `F-303-allergeni-matrice.md` (matrice), `F-320-allergeni-comunicazione.md` (cartello e scheda) | `docs/ricerche/` | 2026-12-10/11 | — |

## Cosa dicono (citazioni brevi)

- Fonte 1, All. II: elenco chiuso dei 14 gruppi di sostanze o prodotti che provocano allergie o
  intolleranze (con le eccezioni indicate nell'allegato). È già nel software come file di dati con
  fonte (`packages/shared/src/dati-normativi/allergeni-ue.ts`, F-301).
- Fonte 1, art. 44 e fonte 2, art. 19 commi 3 e 8: per gli alimenti non preimballati le
  indicazioni sugli allergeni devono essere riconducibili a ciascun alimento, su cartello,
  registro, menù o sistema equivalente con documentazione scritta (citazioni in F-303 e F-320).

## Cosa NON fissano (resta configurabile)

- La **forma** della matrice: nessuna norma la impone (F-303). L'elenco dell'All. II non è
  configurabile: è un elenco legale.
- Se dichiarare le **tracce**: scelta dell'operatore (art. 36).

## Scelte per il software

Q-014 non serve più: i criteri di F-102 sono soddisfatti dalle funzioni già fatte.

| Criterio di F-102 | Dove è soddisfatto |
|---|---|
| Elenco allergeni | All. II come dato con fonte (F-301), usato in schede materie prime, ricette, etichette |
| Matrice prodotti/preparazioni | Matrice ricette × 14 allergeni, filtrabile per prodotti e semilavorati, con allergeni propagati dai semilavorati e dati incompleti segnalati (F-303); menu con cartello e scheda versionati (F-320) |
| Export PDF della matrice | Export `matrice_allergeni` (F-303), `allergeni_menu` (F-320) |

## Limiti e punti da far verificare a un professionista prima della pubblicazione

- Gli stessi di F-303 e F-320 (eccezioni dell'All. II valutate dall'operatore; nota ministeriale
  del 2015 non letta in originale).
