# F-321 — Matrice della contaminazione crociata (ricerca del 2026-12-11, corsia B)

## Domanda

1. Quali obblighi riguardano la contaminazione crociata (crudo → cotto, allergeni, utensili e
   contenitori) e quali misure prevede la norma?
2. Esistono frequenze, distanze o tempi di separazione fissati dalla legge?

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punto |
|---|-------|-----|------------|-------|
| 1 | Reg. (CE) n. 852/2004, testo consolidato IT 24.03.2021 (Ufficio delle pubblicazioni UE) | https://publications.europa.eu/resource/celex/02004R0852-20210324.ITA.xhtml | 2026-12-11 | All. II cap. II punto 1; cap. V punto 1 lett. a); cap. IX punti 3, 5 e 9 |
| 2 | Reg. (UE) 2021/382 (modifica degli allegati del Reg. 852/2004: allergeni, ridistribuzione, cultura della sicurezza) | https://publications.europa.eu/resource/celex/32021R0382.ITA.xhtml | 2026-12-11 | art. 1 punto 2 lett. c) (nuovo punto 9 del cap. IX) |
| 3 | Reg. (UE) n. 1169/2011, All. II (elenco dei 14 allergeni) | `docs/ricerche/F-301-allergeni-nutrienti.md`, `F-303-allergeni-matrice.md` | 2026-12-10 | All. II |
| 4 | Ricerca F-062 (analisi dei pericoli: categorie biologico/chimico/fisico/allergene) | `docs/05-schema-db.md` (`pericolo`) | 2026-12-11 | categorie del pericolo |

## Cosa dicono (citazioni brevi)

- Fonte 1, All. II cap. II punto 1: i locali devono essere progettati e disposti in modo da
  consentire una corretta prassi igienica «impedendo anche la contaminazione tra e durante le
  operazioni».
- Fonte 1, cap. V punto 1 lett. a): attrezzature e materiali a contatto con gli alimenti devono
  «essere efficacemente puliti e, se necessario, disinfettati. La pulitura e la disinfezione
  devono avere luogo con una frequenza sufficiente ad evitare ogni rischio di contaminazione».
- Fonte 1, cap. IX punto 3: in tutte le fasi «gli alimenti devono essere protetti da qualsiasi
  forma di contaminazione atta a renderli inadatti al consumo umano, nocivi per la salute».
- Fonte 1, cap. IX punto 5 (alimenti trasformati): locali «sufficientemente ampi per consentire il
  magazzinaggio separato delle materie prime e dei prodotti trasformati e di uno spazio
  refrigerato separato sufficiente».
- Fonte 2 (cap. IX punto 9): attrezzature, veicoli e contenitori usati per gli allergeni
  dell'All. II del Reg. 1169/2011 «non devono essere utilizzati» per alimenti che non li
  contengono «a meno che […] non siano stati puliti e controllati almeno per verificare l'assenza
  di eventuali residui visibili di tali sostanze o prodotti».

## Cosa NON fissano (resta configurabile)

- **Frequenze di pulizia**, distanze, tempi o sequenze di lavorazione: la norma chiede «frequenza
  sufficiente» e protezione da «qualsiasi forma di contaminazione», senza valori. Restano scelte
  dell'operatore (campo libero), nessun valore predefinito.
- **Quali coppie** sorgente → destinazione considerare: dipende dall'attività. Il software propone
  solo le tipologie citate dal backlog (crudo → cotto, allergene → altro, utensile → pronto) come
  categorie, non come elenco precaricato.
- **Responsabile**: persona o ruolo scelto dall'azienda.

## Scelte per il software (valori di esempio, campi, testi)

- Matrice **per sede** (dipende dalla disposizione dei locali, cap. II punto 1): righe con
  sorgente, destinazione, tipo (`crudo_cotto`, `allergene`, `utensile`, `altro`), allergeni
  coinvolti (codici dell'All. II, solo per il tipo allergene), categoria del pericolo come in F-062
  (`biologico`, `chimico`, `fisico`, `allergene`, `altro`), misure (separazione spaziale,
  separazione temporale, utensili dedicati, contenitori dedicati, pulizia, altro) con descrizione
  libera, responsabile, collegamento facoltativo a una voce del piano pulizie della sede (F-041).
- Per il tipo **allergene** con attrezzature o contenitori condivisi (nessuna misura «dedicati»)
  il software chiede la misura **pulizia** e lo ricorda con il testo del punto 9 (fonte 2): è
  l'unico controllo che deriva direttamente dalla norma. Nessuna dicitura di conformità.
- Righe disattivabili, mai cancellate; ogni modifica nell'audit log. PDF stampabile della
  matrice per il manuale e l'ispezione.

## Limiti e punti da far verificare a un professionista prima della pubblicazione

- Non sono state lette linee guida nazionali o regionali di settore (es. manuali di corretta
  prassi validati) per esempi di coppie tipiche: le righe le scrive l'azienda.
- Il collegamento ai prodotti di pulizia e ai dosaggi (F-225, corsia A) non è ancora possibile:
  per ora si collega la voce del piano pulizie (F-041).
- La matrice non sostituisce l'analisi dei pericoli del piano (F-062): la categoria serve a
  ritrovare il pericolo corrispondente.
