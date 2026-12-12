# F-302 — Calcolo nutrizionale delle ricette e arrotondamenti (ricerca del 2026-12-10, corsia B)

## Domanda

1. Come si calcola il valore energetico e su che base (per 100 g/ml, per porzione)?
2. Si possono calcolare i valori di un prodotto dai valori dei suoi ingredienti?
3. Con quali regole si arrotondano i valori da dichiarare?
4. Come si tiene conto della resa (calo di peso in cottura)?

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punti |
|---|---|---|---|---|
| 1 | Reg. (UE) n. 1169/2011, testo consolidato IT 01.01.2018 | https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:02011R1169-20180101 | 2026-12-10 | art. 31 par. 1, 3, 4; art. 32; art. 33; All. I punto 8 e 11; All. XIV; All. XV |
| 2 | Ministero della Salute, DGISAN Ufficio 4 — «Linee guida sulle tolleranze analitiche applicabili in fase di controllo ufficiale», Roma, 16 giugno 2016 (predisposte alla luce del documento di orientamento della Commissione europea sulle tolleranze dei valori nutrizionali dichiarati) — copia pubblicata dalla Regione Piemonte (Allegato 12-1, Settore A1409A) | https://www.regione.piemonte.it/web/media/817/download | 2026-12-10 | § 1.4 «Regole di arrotondamento», Tabella 1 |
| 3 | Commissione europea, «Guidance document for competent authorities for the control of compliance with EU legislation on Regulation (EU) No 1169/2011 … with regard to the setting of tolerances for nutrient values declared on a label» (dicembre 2012) | https://food.ec.europa.eu/system/files/2016-10/labelling_nutrition-vitamins_minerals-guidance_tolerances_1212_en.pdf | 2026-12-10 | **non letto**: il sito ha risposto 429 (accesso automatico rifiutato); si usa la fonte 2 che lo recepisce |

## Cosa dicono (citazioni brevi)

- Art. 31 par. 1 (fonte 1): «Il valore energetico è calcolato mediante i coefficienti di conversione
  elencati nell'allegato XIV».
- All. XIV (fonte 1): carboidrati (ad esclusione dei polioli) 17 kJ/g – 4 kcal/g; polioli
  10 kJ/g – 2,4 kcal/g; proteine 17 kJ/g – 4 kcal/g; grassi 37 kJ/g – 9 kcal/g; salatrim 25 – 6;
  alcol 29 – 7; acidi organici 13 – 3; fibre 8 kJ/g – 2 kcal/g; eritritolo 0 – 0.
- All. I punto 8 (fonte 1): «"carboidrato": qualsiasi carboidrato metabolizzato dall'uomo, compresi
  i polioli» ⇒ i carboidrati "esclusi i polioli" dell'All. XIV sono carboidrati − polioli.
- Art. 31 par. 4 lett. b) (fonte 1): i valori dichiarati possono essere stabiliti con il «calcolo
  effettuato a partire dai valori medi noti o effettivi relativi agli ingredienti utilizzati».
- Art. 31 par. 3 (fonte 1): i valori «si riferiscono all'alimento così com'è venduto» (o dopo la
  preparazione, se descritta).
- Art. 32 par. 2 (fonte 1): espressi «per 100 g o per 100 ml»; art. 33: anche per porzione, «a
  condizione che siano quantificate sull'etichetta la porzione o l'unità utilizzate».
- Fonte 2, § 1.4: «Le regole di arrotondamento sono utili sia per la dichiarazione dei nutrienti sia
  per la definizione dei valori di tolleranza»; esempio: «se il valore dichiarato è 12 g […] tale
  valore corrisponde […] ad una quantità compresa tra 11.5 g e 12.4 g» (arrotondamento al più
  vicino, metà verso l'alto).
- Fonte 2, Tabella 1 «Regole di arrotondamento applicabili alla dichiarazione dei nutrienti»:
  - **Energia**: «all'unità di kJ/kcal più vicina senza decimali».
  - **Grassi, carboidrati, zuccheri, proteine, fibre, polioli, amido**: ≥ 10 g per 100 g/ml «al
    grammo più vicino senza decimali»; < 10 g e > 0,5 g «al decigrammo più vicino (0.1 g)»; per
    quantità irrilevabili o ≤ 0,5 g «"0 g" o "<0.5 g" può essere dichiarato».
  - **Acidi grassi saturi, monoinsaturi, polinsaturi**: ≥ 10 g al grammo; < 10 g e > 0,1 g al
    decigrammo; ≤ 0,1 g «"0 g" o "< 0.1 g"».
  - **Sodio**: ≥ 1 g al decigrammo; < 1 g e > 0,005 g al centigrammo; ≤ 0,005 g «"0 g" o
    "< 0.005 g"».
  - **Sale**: ≥ 1 g al decigrammo; < 1 g e > 0,0125 g al centigrammo (0,01 g); ≤ 0,0125 g «"0 g" o
    "<0.01 g"».
  - Nota della tabella: «*Non applicabile alle sottocategorie» (accanto ai gruppi di nutrienti).
  - Vitamine e minerali: 3 o 2 cifre significative (non gestiti da F-302).
- Fonte 2, introduzione (riportata da sintesi secondarie): il documento non ha valore giuridico ma è
  il riferimento per i controlli ufficiali.

## Cosa NON fissano (resta configurabile)

- **Calo di peso in cottura**: nessuna fonte fissa la resa; è il dato `resa_percentuale` della
  ricetta (F-300), inserito dall'azienda. Il software assume che il calo sia acqua (i nutrienti
  restano, il peso diminuisce): è un'ipotesi di calcolo, dichiarata nell'interfaccia.
- **Densità e peso unitario** per convertire volumi e pezzi in grammi: dati della scheda della
  materia prima (F-301), senza valori di default.
- **Scelta tra "0 g" e "< 0,5 g"** (e analoghe): la fonte 2 ammette entrambe; il software propone
  la forma "< 0,5 g" e la scelta resta all'azienda in fase di etichetta (F-304).
- **Porzione**: definita dall'azienda (`peso_porzione_g` o `porzioni_per_ricetta`).

## Scelte per il software (valori di esempio, campi, testi)

- `packages/shared/src/dati-normativi/coefficienti-energia.ts`: coefficienti dell'All. XIV (dato di
  legge) usati per l'energia del prodotto (art. 31 par. 1), da carboidrati − polioli, polioli,
  proteine, grassi, fibre. Accanto si mostra la somma delle energie dichiarate degli ingredienti per
  confronto (avviso se differiscono di molto).
- `packages/shared/src/dati-normativi/arrotondamenti-nutrienti.ts`: la Tabella 1 della fonte 2 come
  dato, con il commento `// ESEMPIO – fonte: docs/ricerche/F-302-calcolo-nutrizionale.md` e lo
  stato **"da validare"** (linee guida di controllo, non norma). Arrotondamento al più vicino con
  la metà verso l'alto (esempio 11,5–12,4 della fonte 2).
- La nota «non applicabile alle sottocategorie» è ambigua: il software applica a ciascuna voce
  ("di cui" comprese) la regola del suo gruppo, come fanno le tabelle; da verificare.
- Calcolo con `decimal.js` (niente errori di virgola mobile), funzione pura in
  `packages/shared/src/nutrizione.ts`; i valori non arrotondati restano disponibili (l'arrotondamento
  si applica solo alla presentazione, come indica la fonte 2).
- Dati mancanti: se una materia prima non ha un nutriente, il totale di quel nutriente è segnato
  "incompleto" (è un valore minimo); se manca la conversione in grammi (pezzi senza peso, volumi
  senza densità) il calcolo per 100 g non si fa e la riga è segnalata.
- Testo fisso accanto ai valori: «Calcolo automatico dai dati degli ingredienti (Reg. UE 1169/2011,
  art. 31 par. 4 lett. b): da verificare prima di usarlo in etichetta».

## Limiti e punti da far verificare a un professionista prima della pubblicazione

- Il documento della Commissione (fonte 3) non è stato letto direttamente: confrontare la Tabella 1
  della fonte 2 con l'originale.
- Le linee guida del Ministero (fonte 2) sono del 2016: verificare se esiste una versione più
  recente sul sito del Ministero della Salute.
- Salatrim, alcol, acidi organici ed eritritolo non sono tra i campi delle materie prime (F-301):
  per prodotti che li contengono l'energia calcolata è sottostimata. Da aggiungere se servono.
- L'ipotesi "il calo di cottura è solo acqua" non vale per prodotti che perdono grasso (es. carni
  alla griglia): l'azienda deve valutarlo.
