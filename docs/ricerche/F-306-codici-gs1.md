# F-306 — Codici a barre EAN-13, GS1-128 e GS1 Digital Link sulle etichette (ricerca del 2026-12-10, corsia B)

## Domanda
Come comporre e validare, a partire dai dati dell'etichetta (F-304/F-305), i codici GS1 da stampare: EAN-13 con il GTIN, GS1-128 con GTIN, data, peso e lotto, e il QR del GS1 Digital Link? Quali dati deve fornire l'operatore?

## Fonti consultate (URL, data, articolo/punto)
1. **GS1 Application Identifiers**, ref.gs1.org (GS1 AISBL), consultati il 2026-12-10:
   - AI 01 GTIN — https://ref.gs1.org/ai/01
   - AI 10 lotto — https://ref.gs1.org/ai/10
   - AI 15 da consumarsi preferibilmente entro — https://ref.gs1.org/ai/15
   - AI 17 data di scadenza — https://ref.gs1.org/ai/17
   - AI 3103 peso netto in kg con tre decimali — https://ref.gs1.org/ai/3103
2. **GS1 Digital Link Standard: URI Syntax**, Release 1.7.0 (ratificato ad agosto 2026) — https://ref.gs1.org/standards/digital-link/uri-syntax/ — consultato il 2026-12-10.
3. **GS1 General Specifications**, sezione 7.2.7 (calcolo della cifra di controllo), citata dalla fonte 2. Il sito gs1.org ha rifiutato l'accesso automatico (403): l'algoritmo è verificato sull'esempio ufficiale della fonte 2 (GTIN 9520123456788) e sui controlli della libreria `bwip-js`.

## Cosa dicono (citazioni brevi)
- AI 01: «Format N2+N14», espressione regolare `(\d{14})`. Fonte 2: «GTIN-8, GTIN-12 and GTIN-13 SHALL be expressed as 14 digits, with leading zeroes serving as filler digits».
- AI 10: «Format N2+X..20», «FNC1 required? Yes», espressione regolare `([!%-?A-Z_a-z\x22]{1,20})`, associazione obbligatoria con AI 01 (o 02, 03, 8006, 8026).
- AI 17: «Expiration date (YYMMDD)», «Data title USE BY or EXPIRY», espressione regolare `(\d{2}(?:0\d|1[0-2])(?:[0-2]\d|3[01]))`.
- AI 15: «Best before date (YYMMDD)», «Data title BEST BEFORE or BEST BY».
- AI 3103: «Net weight, kilograms (variable measure trade item)», «Format N4+N6», «The fourth digit (3) of this AI indicates the number of decimal places […] N6 = nnn.nnn kilograms».
- Fonte 2, esempi: «https://id.gs1.org/01/09520123456788/10/ABC1/21/12345?17=180426 is the canonical GS1 Digital Link URI […] equivalent to the following GS1 element string: (01)09520123456788(17)180426(10)ABC1(21)12345»; «https://id.gs1.org/01/09520123456788?3103=000195 […] with a net weight of 0.195 kg».
- Fonte 2, URI canonico: «the scheme SHALL be HTTPS; the domain name SHALL be id.gs1.org; […] GTIN-8, GTIN-12 and GTIN-13 SHALL remain padded to 14 digits». L'ordine dei qualificatori nel percorso è fisso (`gtin-path = gtin-comp [cpv-comp] [lot-comp] [ser-comp]`); i caratteri speciali vanno codificati con il percento (es. `/` = `%2F`, `#` = `%23`, `%` = `%25`).
- Fonte 2: per la cifra di controllo rimanda alla sezione 7.2.7 delle General Specifications: modulo 10 con pesi 3 e 1 alternati a partire dalla cifra più a destra (esclusa la cifra di controllo). Verifica: 952012345678 → 8.

## Cosa NON fissano (resta configurabile)
- **Il GTIN**: lo assegna l'operatore con il prefisso aziendale ottenuto da GS1 (in Italia GS1 Italy). Il software non ne genera: il campo è vuoto finché l'operatore non lo inserisce, e si accetta solo con la cifra di controllo corretta.
- **Quale codice stampare**: lo sceglie l'operatore alla stampa (nessuno, EAN-13, GS1-128, QR del Digital Link).
- **Il dominio del Digital Link**: per ora l'URI canonico su id.gs1.org; un dominio proprio dell'azienda verrà con l'e-label (F-309).
- **Codici a circolazione ristretta per il peso variabile in negozio** (prefissi nazionali): regole nazionali GS1 non consultate qui, non gestiti.

## Scelte per il software (valori di esempio, campi, testi)
- GTIN accettati: 8, 12, 13 o 14 cifre con cifra di controllo valida; memorizzati come inseriti, portati a 14 cifre nei codici GS1.
- EAN-13: solo per i GTIN-13 (o GTIN-14 che inizia con 0).
- GS1-128: (01) GTIN-14, poi la data, (17) per la data di scadenza o (15) per il TMC. Per il TMC «entro fine mese» si usa l'ultimo giorno del mese. Poi (3103) il peso netto pesato (formato peso variabile) e per ultimo (10) il lotto, l'unico a lunghezza variabile, così non serve il separatore FNC1. Lotto ammesso solo con i caratteri dell'AI 10 (fino a 20), **escluse le parentesi**: scelta del software, perché nella scrittura leggibile «(AI)valore» le parentesi delimitano gli AI e il generatore (bwip-js) rifiuta un lotto che le contiene (verificato: errore «Unrecognised AI»). Un lotto fuori da questi caratteri resta stampato in chiaro ma escluso dal codice, con l'avviso in anteprima.
- Digital Link: `https://id.gs1.org/01/{GTIN-14}[/10/{lotto}]?17|15={AAMMGG}[&3103={peso}]` con il lotto codificato.
- Il peso nell'AI 3103 è in kg con tre decimali (grammi interi a sei cifre, fino a 999,999 kg).
- Grafica dei codici: libreria `bwip-js` (MIT), che rifiuta da sé le cifre di controllo errate.

## Limiti e punti da far verificare a un professionista prima della pubblicazione
- Dimensioni minime, zone di rispetto e qualità di stampa dei simboli (General Specifications, sezione 5) dipendono dalla stampante: la lettura va provata con uno scanner prima dell'uso.
- L'uso del GS1-128 e del QR sulle unità consumatore va concordato con i clienti (GDO) e con GS1 Italy.
- I GTIN per prodotti a peso variabile e le regole di riassegnazione dei GTIN non sono trattati.
