# F-303 — Allergeni delle ricette, tracce e matrice per banco e ristorazione (ricerca del 2026-12-10, corsia B)

## Domanda

1. Come si comunicano gli allergeni dei prodotti venduti sfusi (banco) e dei piatti serviti
   dalla ristorazione (collettività)?
2. In che forma: elenco degli ingredienti con evidenza, "matrice", registro, cartello?
3. Come trattare gli allergeni dei semilavorati e le tracce?

(Elenco dei 14 allergeni, art. 9, 21, 36 e 44 del Reg. UE 1169/2011: vedi
`docs/ricerche/F-301-allergeni-nutrienti.md`.)

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punti |
|---|---|---|---|---|
| 1 | Reg. (UE) n. 1169/2011, testo consolidato IT 01.01.2018 | https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:02011R1169-20180101 | 2026-12-10 | art. 9 par. 1 lett. c); art. 21 par. 1; art. 36 par. 2–3; art. 44 |
| 2 | D.Lgs. 15 dicembre 2017, n. 231 (disciplina sanzionatoria e adeguamento al Reg. 1169/2011), **art. 19 «Vendita di prodotti non preimballati»**, testo vigente su Normattiva | https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2017-12-15;231~art19 | 2026-12-10 | commi 1, 2 lett. b), 3, 8 |

## Cosa dicono (citazioni brevi)

- Fonte 1, art. 9 par. 1 lett. c): obbligo di indicare gli ingredienti dell'All. II «ancora
  presente[i] nel prodotto finito, anche se in forma alterata» — quindi anche quelli che arrivano
  attraverso un semilavorato.
- Fonte 1, art. 21 par. 1 lett. b): l'allergene nell'elenco ingredienti «è evidenziato attraverso un
  tipo di carattere chiaramente distinto dagli altri ingredienti».
- Fonte 2, art. 19 comma 2 lett. b): sul cartello dei prodotti non preimballati «Nell'elenco
  ingredienti devono figurare le indicazioni delle sostanze o prodotti di cui all'Allegato II del
  regolamento, con le modalità e le esenzioni prescritte dall'articolo 21».
- Fonte 2, art. 19 comma 3 (banco: gelateria, pasticceria, panetteria, pasta fresca, gastronomia):
  l'elenco degli ingredienti «può essere riportato su un unico e apposito cartello tenuto ben in
  vista oppure, per singoli prodotti, su apposito registro o altro sistema equivalente, anche
  digitale […] purché le indicazioni relative alle sostanze o prodotti di cui all'Allegato II del
  regolamento siano riconducibili ai singoli alimenti posti in vendita».
- Fonte 2, art. 19 comma 8 (collettività, ristorazione): «è obbligatoria l'indicazione delle
  sostanze o prodotti di cui all'allegato II […] in modo che sia riconducibile a ciascun alimento,
  prima che lo stesso venga servito […] su menù o registro o apposito cartello o altro sistema
  equivalente, anche digitale, da tenere bene in vista. In caso di utilizzo di sistemi digitali, le
  informazioni fornite dovranno risultare anche da una documentazione scritta e facilmente
  reperibile sia per l'autorità competente sia per il consumatore finale». In alternativa: avviso
  che rimanda al personale, con informazioni che «devono risultare da una documentazione scritta».
- Fonte 1, art. 36 par. 3 lett. a): le informazioni sulla «presenza eventuale e non intenzionale»
  (tracce) sono informazioni volontarie, che non devono indurre in errore (art. 36 par. 2).

## Cosa NON fissano (resta configurabile)

- La **forma** della tabella (matrice prodotti × allergeni, cartello unico, registro per prodotto):
  la norma chiede che gli allergeni siano «riconducibili» a ciascun alimento; la matrice è una delle
  forme possibili, non un formato imposto.
- **Se dichiarare le tracce**: scelta dell'operatore (informazione volontaria).
- **Eccezioni dell'All. II** (es. olio di soia raffinato): valutazione dell'operatore, non
  automatizzata.

## Scelte per il software (valori di esempio, campi, testi)

- Propagazione: gli allergeni e le tracce di un prodotto sono l'unione di quelli delle materie
  prime di tutto l'albero dei semilavorati (art. 9 par. 1 lett. c: «ancora presente nel prodotto
  finito»). Una traccia già presente come allergene non si ripete tra le tracce.
- Se una materia prima dell'albero ha allergeni **non indicati**, il risultato è **incompleto** e
  lo si dice (mai "nessun allergene" senza dati).
- Elenco degli ingredienti con l'allergene **evidenziato in grassetto** (art. 21), per ricetta; l'ordine
  ponderale è di F-304.
- Matrice prodotti × 14 allergeni (contiene / può contenere tracce / incompleto), filtrabile tra
  prodotti e semilavorati, e il **PDF** della matrice come "documentazione scritta" stampabile
  (art. 19 comma 8), con data di generazione. Nessuna dicitura di conformità garantita: nota
  «dati dichiarati dall'azienda e dai fornitori, da verificare».

## Limiti e punti da far verificare a un professionista prima della pubblicazione

- Non sono state lette le eventuali circolari o note del Ministero della Salute sulla comunicazione
  degli allergeni nella ristorazione (es. la nota del 2015 citata da fonti secondarie): da verificare
  per F-320 (scheda e cartello allergeni).
- Le sanzioni (art. 23 e 27 del D.Lgs. 231/2017) non sono riportate: non servono al software.
- La matrice non sostituisce la valutazione delle contaminazioni crociate (F-321).
