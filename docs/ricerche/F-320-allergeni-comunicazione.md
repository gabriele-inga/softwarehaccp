# F-320 — Comunicazione degli allergeni al consumatore: scheda e cartello (ricerca del 2026-12-11, corsia B)

## Domanda

1. In che forma l'operatore di ristorazione, banco o collettività deve rendere disponibili le
   informazioni sugli allergeni degli alimenti non preimballati (menu, cartello, registro, scheda)?
2. Servono data e versione sul documento? Che cosa succede quando una ricetta cambia?
3. Le sostituzioni (es. «pasta senza glutine su richiesta») e le tracce come vanno trattate?

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punto |
|---|-------|-----|------------|-------|
| 1 | Reg. (UE) n. 1169/2011, testo consolidato IT 01.01.2018 | https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:02011R1169-20180101 | 2026-12-11 | art. 8 par. 1 e 2; art. 9 par. 1 lett. c); art. 36 par. 2–3; art. 44 par. 1 lett. a) e par. 2 |
| 2 | D.Lgs. 15 dicembre 2017, n. 231, art. 19 (Normattiva) | https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2017-12-15;231~art19 | 2026-12-11 | commi 3 e 8 |
| 3 | Ricerca F-303 (matrice allergeni) | `docs/ricerche/F-303-allergeni-matrice.md` | 2026-12-10 | fonti 1–2 già citate lì |
| 4 | Ministero della Salute, nota DGISAN n. 3674 del 6/2/2015 (allergeni negli alimenti non preimballati) — **testo non reperito sul sito del Ministero; citata da fonti secondarie** | https://sanita.puglia.it/documents/20182/26606334/Allegato+B+_Presentazione+regionale+Allergici+o+Intolleranti/b8f83cd9-0218-4517-a91f-c6c9b09b183f ; https://ilfattoalimentare.it/allergeni-cartello-unico-bar-mense-ristoranti.html | 2026-12-11 | fonte secondaria, solo a supporto |

## Cosa dicono (citazioni brevi)

- Fonte 1, art. 44 par. 1 lett. a): per gli alimenti non preimballati «la fornitura delle
  indicazioni di cui all'articolo 9, paragrafo 1, lettera c), è obbligatoria»; par. 2: gli Stati
  membri possono adottare disposizioni sui mezzi con cui le indicazioni sono rese disponibili.
- Fonte 1, art. 8 par. 1–2: responsabile delle informazioni è l'operatore con il cui nome
  l'alimento è commercializzato, che ne assicura la presenza e l'esattezza.
- Fonte 2, art. 19 comma 8 (collettività): indicazione degli allergeni «in modo che sia
  riconducibile a ciascun alimento, prima che lo stesso venga servito», su «menù o registro o
  apposito cartello o altro sistema equivalente, anche digitale, da tenere bene in vista»; con i
  sistemi digitali le informazioni devono risultare «anche da una documentazione scritta e
  facilmente reperibile sia per l'autorità competente sia per il consumatore finale». In
  alternativa, un avviso che inviti a rivolgersi al personale, con informazioni che «devono
  risultare da una documentazione scritta».
- Fonte 2, art. 19 comma 3 (banco): cartello unico ben in vista oppure registro per singolo
  prodotto, con gli allergeni «riconducibili ai singoli alimenti posti in vendita».
- Fonte 1, art. 36 par. 2–3: le indicazioni sulla presenza eventuale e non intenzionale (tracce)
  sono volontarie e non devono indurre in errore.
- Fonte 4 (secondaria): la nota del 2015, anteriore al D.Lgs. 231/2017, indicava menu, lavagne,
  cartelli o informazione scritta resa disponibile dal personale. Le fonti secondarie la leggono in
  modo diverso sull'«informazione solo su richiesta»: il testo vigente da seguire è l'art. 19 del
  D.Lgs. 231/2017 (fonte 2), che chiede comunque una documentazione scritta.

## Cosa NON fissano (resta configurabile)

- **Data e versione** del documento: nessuna norma le impone. Sono una scelta del software per
  rendere riconducibile il documento stampato alla ricetta in vigore (art. 8: esattezza delle
  informazioni) e per accorgersi di quando ristampare.
- **Forma** (cartello per menu, scheda dettagliata per piatto): libera, purché gli allergeni siano
  riconducibili a ciascun alimento.
- **Sostituzioni** («senza glutine su richiesta»): nessuna regola specifica; sono testo libero
  dell'operatore, sotto la sua responsabilità (art. 8). Il software non ricalcola gli allergeni
  delle varianti.
- **Tracce**: dichiararle è scelta dell'operatore (art. 36).

## Scelte per il software (valori di esempio, campi, testi)

- **Menu** (o carta, banco, vetrina): elenco ordinato di ricette (piatti o preparazioni) con una
  nota di sostituzione per voce. Gli allergeni non si scrivono a mano: vengono dalle ricette (F-303).
- **Cartello allergeni** (PDF orizzontale): piatti del menu × 14 allergeni dell'All. II, contiene
  / tracce, sostituzioni, data e numero di versione, nota sull'art. 19 comma 8.
- **Scheda allergeni** (PDF verticale): per ogni piatto del menu gli ingredienti con l'allergene
  in grassetto (art. 21), le tracce, le sostituzioni; stessa data e versione.
- **Versione**: alla stampa si calcola un'impronta (SHA-256) del contenuto allergenico (piatti,
  allergeni, tracce, ingredienti, sostituzioni, completezza). Se differisce da quella dell'ultima
  stampa la versione sale di uno e si registra la data; altrimenti resta la stessa. Se una ricetta o
  una scheda materia prima cambia gli allergeni, il menu mostra **«da ristampare»**.
- Piatti con dati incompleti (ingrediente con allergeni non indicati) segnati con l'asterisco,
  come nella matrice: mai «nessun allergene» senza dati.
- Nessuna dicitura di conformità: «dati dichiarati dall'azienda e dai fornitori, da verificare».

## Limiti e punti da far verificare a un professionista prima della pubblicazione

- Testo ufficiale della nota DGISAN 3674/2015 non letto: verificare se contiene indicazioni ancora
  utili dopo il D.Lgs. 231/2017.
- Le eventuali indicazioni regionali (es. linee guida su allergeni nelle mense scolastiche e diete
  speciali) non sono trattate: le diete speciali individuali sono fuori dal perimetro di F-320.
- La contaminazione crociata in cucina è oggetto di F-321: il cartello riporta solo le tracce
  dichiarate nelle schede.
