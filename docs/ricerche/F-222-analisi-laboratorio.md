# F-222 — Analisi microbiologiche e di laboratorio (ricerca del 2026-12-11, corsia A)

## Domanda
Che cosa fissano le norme su piano di campionamento, criteri microbiologici, frequenze e gestione
degli esiti insoddisfacenti, e quindi che cosa il software può proporre (solo come esempio con
fonte) e che cosa deve lasciare configurabile all'azienda e al consulente?

## Fonti consultate (URL, data, articolo/punto)
1. **Reg. (CE) n. 2073/2005** della Commissione, sui criteri microbiologici applicabili ai prodotti
   alimentari, testo originale in italiano (GU L 338 del 22.12.2005) —
   <https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:32005R2073>, testo letto dal
   servizio di pubblicazione (`http://publications.europa.eu/resource/celex/32005R2073`, formato
   XHTML) il 2026-12-11. Punti: art. 2 (definizioni), art. 4 (prove), art. 5 (campionamento),
   art. 7 (risultati insoddisfacenti), art. 9 (analisi delle tendenze), allegato I capitolo 1
   (criteri di sicurezza alimentare, righe 1.2 e 1.4), capitolo 2 (igiene del processo,
   riga 2.1.6), capitolo 3 (interpretazione dei risultati).
2. **Linee guida del progetto** `Linee_guida_complete_HACCP_in_Italia.docx` (fonte interna già
   usata da F-229): §16 "Analisi di laboratorio" e checklist del §26 ("Eventuali analisi
   microbiologiche disponibili"). Fonte secondaria.
3. **Reg. (CE) n. 178/2002**, art. 19 (ritiro e richiamo), solo come rinvio fatto dall'art. 7 del
   Reg. 2073/2005; non riletto per questa feature.

Non verificato: il **D.Lgs. 18/2023** (acque destinate al consumo umano). Il recupero del testo non
è riuscito in questa sessione; nessun parametro o valore per l'acqua entra negli esempi.

## Cosa dicono (citazioni brevi)
- Art. 4, par. 2 (2073/2005): gli operatori «stabiliscono la frequenza con la quale effettuare i
  campionamenti», salvo dove l'allegato I ne fissa una specifica; la frequenza si adatta alla
  natura e alle dimensioni dell'impresa.
- Art. 5: piani e metodi di campionamento dell'allegato I; per le superfici si usa la norma
  ISO 18593; chi produce alimenti pronti che possono presentare un rischio di Listeria la ricerca
  anche nelle aree e attrezzature di lavorazione, nel suo piano di campionamento.
- Art. 7: con risultati insoddisfacenti l'operatore adotta le misure correttive delle procedure
  HACCP e quelle necessarie a tutelare la salute; per i criteri di sicurezza alimentare ritiro o
  richiamo (art. 19 Reg. 178/2002); ricerca della causa. Per l'igiene del processo, le azioni
  dell'allegato I, capitolo 2.
- Art. 9: analisi delle tendenze dei risultati.
- Allegato I, capitolo 1, riga 1.2 (alimenti pronti che costituiscono terreno favorevole alla
  crescita di *L. monocytogenes*): 100 ufc/g durante il periodo di conservabilità (metodo
  EN/ISO 11290-2, n = 5, c = 0); assente in 25 g prima che l'alimento esca dal controllo del
  produttore (EN/ISO 11290-1).
- Riga 1.4 (carne macinata e preparazioni a base di carne destinate a essere consumate crude):
  *Salmonella* assente in 25 g (EN/ISO 6579, n = 5, c = 0).
- Capitolo 2, riga 2.1.6 (carne macinata): *E. coli* m = 50 ufc/g, M = 500 ufc/g (ISO 16649-1 o 2,
  n = 5, c = 2).
- Capitolo 3: lettura dei risultati in **soddisfacente** (≤ m), **accettabile** (tra m e M, con i
  limiti di c), **insoddisfacente** (> M o più di c unità tra m e M).
- Linee guida §16: le analisi non sono obbligatorie in automatico per ogni esercizio; necessità,
  matrici e frequenze vengono dall'analisi dei rischi; il piano di campionamento va motivato dal
  rischio.

## Cosa NON fissano (resta configurabile)
- **Frequenze** di campionamento per la ristorazione e il commercio al dettaglio: le decide
  l'operatore (art. 4.2). Nel software la frequenza e il preavviso sono vuoti: senza data nulla
  scade.
- **Quali** analisi fare (matrici, punti, parametri): vengono dall'analisi dei pericoli. Per
  questo ogni voce del piano va collegata a un pericolo del piano HACCP (F-062).
- **Criteri per i tamponi** di superficie e per l'ambiente: il regolamento indica il metodo
  (ISO 18593) ma non limiti numerici per la ristorazione; li fissa l'azienda con il laboratorio.
- **Laboratorio**: testo libero (l'accreditamento non viene verificato dal software).
- Piani a più unità (n, c): il software registra un valore per parametro e campionamento; n e c
  restano nella fonte del criterio, non sono calcolati.

## Scelte per il software (valori di esempio, campi, testi)
- Voce del piano: nome, matrice (alimento, superficie, acqua, ambiente), oggetto, **pericolo
  obbligatorio** (della versione in uso di un piano della sede o aziendale), motivazione,
  laboratorio, parametri con criterio facoltativo (`limite` con m e M facoltativo, oppure
  `assenza` con quantità), frequenza, prossimo campionamento, preavviso. Nessun valore proposto.
- Esiti: il server valuta ogni parametro sul criterio (≤ m soddisfacente; tra m e M accettabile;
  oltre non soddisfacente; "rilevato" ⇒ non soddisfacente; "< x" sopra m ⇒ da valutare). Senza
  criterio l'esito lo indica chi registra oppure resta **da valutare**. L'esito del campionamento
  è il peggiore dei parametri.
- Esito non soddisfacente: il software **propone** una non conformità (spunta già attiva) ma non
  la apre da solo; i testi richiamano le azioni correttive delle procedure HACCP, senza indicare
  ritiro o richiamo (decisione dell'operatore).
- Esempi (`packages/shared/src/analisi-esempi.ts`, commento
  `// ESEMPIO – fonte: docs/ricerche/F-222-analisi-laboratorio.md`): *L. monocytogenes* 100 ufc/g
  (1.2, conservabilità), *L. monocytogenes* assente in 25 g (1.2, produttore), *Salmonella* assente
  in 25 g (1.4), *E. coli* m 50 / M 500 ufc/g (2.1.6). Si aggiungono a una voce solo scegliendoli;
  la fonte resta nel parametro.
- Testi: mai "conforme", "a norma" o "certificato"; gli esiti usano le parole del capitolo 3.

## Limiti e punti da far verificare a un professionista prima della pubblicazione
- Testo letto è quello **originale** del 2005: le modifiche successive (consolidato) possono aver
  cambiato righe, metodi o note; prima della pubblicazione rileggere il consolidato vigente su
  EUR-Lex.
- Acqua potabile (D.Lgs. 18/2023) non verificata: nessun esempio, la voce "acqua" resta senza
  criteri proposti.
- Il calcolo per singolo valore non sostituisce la valutazione del piano a n unità del capitolo 3
  (con c > 0 un singolo valore tra m e M è "accettabile" solo nei limiti di c): da chiarire con il
  consulente come registrare i piani a più unità.
- L'analisi delle tendenze (art. 9) non è ancora implementata: il registro mostra gli esiti in
  ordine di data.
