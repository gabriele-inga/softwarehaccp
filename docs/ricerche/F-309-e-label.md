# F-309 — e-label: pagina pubblica del prodotto via QR (ricerca del 2026-12-11, corsia B)

## Domanda
Una pagina web pubblica, aperta da un QR stampato in etichetta, con le informazioni del prodotto (ingredienti, allergeni, dichiarazione nutrizionale): che cosa può sostituire dell'etichetta fisica, che cosa deve contenere o evitare, e quali dati dei visitatori si possono raccogliere?

## Fonti consultate (URL, data, articolo/punto)
1. **Reg. (UE) n. 1169/2011**, testo consolidato IT al 01.01.2018 — https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:02011R1169-20180101 — consultato il 2026-12-11. Art. 9, art. 12 par. 2, art. 14, art. 36, art. 37 (già letti per F-301/F-304, docs/ricerche/F-304-etichetta-ue.md).
2. **Commissione europea, «Vendita a distanza»** (pagina della DG SANTE sull'art. 14) — https://food.ec.europa.eu/food-safety/labelling-and-nutrition/food-information-consumers-legislation/distance-selling_en — consultata il 2026-12-11.
3. **Comunicazione della Commissione C/2023/1190** (domande e risposte sulle nuove norme di etichettatura del vino, GU C del 24.11.2023) — https://eur-lex.europa.eu/eli/C/2023/1190/oj — consultata il 2026-12-11 (testo citato tramite fonti secondarie, vedi limiti).
4. Fonti secondarie a supporto: FIVS, «Good Practice Principles for e-labelling» (14.03.2025) — https://wineinstitute.org/wp-content/uploads/2025/05/FIVS-Good-Practice-Principles-for-elabelling-FINAL-2025-03-14.pdf; GS1 in Europe, «Alcoholic Beverages» — https://gs1.eu/activities/alcoholic-beverages/ — consultate il 2026-12-11.
5. **Garante privacy, Linee guida cookie e altri strumenti di tracciamento** (10 giugno 2021, doc. web 9677876) — https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/9677876 — consultata il 2026-12-11: i cookie tecnici non richiedono consenso; quelli di profilazione e gli analytics non anonimizzati sì.

## Cosa dicono (citazioni brevi)
- Reg. 1169/2011, art. 12 par. 2: per gli alimenti preimballati le informazioni obbligatorie «figurano direttamente sull'imballaggio o su un'etichetta ad esso apposta». Una pagina web **non sostituisce** l'etichetta di un preimballato venduto in negozio.
- Art. 14 (vendita a distanza): le informazioni obbligatorie, tranne la data, devono essere disponibili **prima della conclusione dell'acquisto** sul supporto della vendita o con «altro mezzo adeguato chiaramente individuato» dall'operatore (fonte 2: «all mandatory information must be available before the purchase is concluded», eccetto la data).
- Art. 36 par. 2 e art. 37: le informazioni fornite volontariamente non inducono in errore, non sono ambigue né confuse e non vanno a scapito dello spazio delle informazioni obbligatorie.
- Vino (fonte 3, solo per analogia): ingredienti e dichiarazione nutrizionale possono stare in un'etichetta elettronica a condizione che **non si raccolgano né si traccino i dati degli utenti** e che **non ci siano contenuti di vendita o di marketing**; il consenso al tracciamento non si può chiedere (fonti 3–4).

## Cosa NON fissano (resta configurabile)
- Per gli alimenti diversi dal vino nessuna norma UE prevede un'etichetta elettronica che sostituisca quella fisica: la pagina è un'**informazione aggiuntiva volontaria**.
- Non c'è un formato prescritto per la pagina, né un tempo di conservazione del link: lo decide l'operatore, che può disattivarlo.

## Scelte per il software (valori di esempio, campi, testi)
- La pagina pubblica riporta solo le informazioni che sono già in etichetta: denominazione, ingredienti con gli allergeni evidenziati, «Contiene» con l'elenco degli allergeni, tracce (se attivate), quantità netta, conservazione, istruzioni, operatore, origine, dichiarazione nutrizionale. **Mai** lotto, date, costi, fornitori, quantità della ricetta, identificativi interni o mancanze.
- Avviso fisso: le informazioni in etichetta sul prodotto prevalgono; la pagina non le sostituisce.
- Nessun cookie, nessuna statistica delle visite, nessun contenuto di vendita (scelta conservativa che segue per analogia la fonte 3 e la fonte 5). Le visite non vanno nell'audit; nell'audit vanno attivazione, rigenerazione e disattivazione del link.
- Link con token casuale opaco (64 caratteri esadecimali, come i QR dei punti), attivabile, rigenerabile e disattivabile dall'utente con `config_registri` in scrittura; disattivato o rigenerato, il vecchio link risponde «non disponibile».
- Limite di frequenza per indirizzo IP sulla rotta pubblica (parametro tecnico di sicurezza, non normativo).

## Limiti e punti da far verificare a un professionista prima della pubblicazione
- La comunicazione C/2023/1190 riguarda il vino: per gli altri alimenti le condizioni sul tracciamento sono applicate qui per prudenza, non perché imposte. Il testo esatto delle domande sulla e-label (citate come Q35 e Q38 da fonti secondarie) va riletto su EUR-Lex.
- Se l'operatore usa la pagina per la vendita a distanza (art. 14) deve verificare che contenga tutte le informazioni obbligatorie del suo prodotto.
- I log tecnici del server registrano l'URL richiesto (con il token) per la diagnostica: da valutare nella revisione di sicurezza (F-314).
