# F-311 — Etichette multilingua (ricerca del 2026-12-11, corsia B)

## Domanda

Come produrre l'etichetta UE di prodotto (F-304) in inglese, tedesco, francese e spagnolo senza
inventare diciture di legge? Quali testi traduce l'operatore e quali vengono dal regolamento?
Che cosa vale per la vendita in Italia?

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punto |
|---|-------|-----|------------|-------|
| 1 | Reg. (UE) n. 1169/2011, testo consolidato 01.01.2018, versioni IT, EN, DE, FR, ES (Ufficio delle pubblicazioni, XHTML ufficiale) | http://publications.europa.eu/resource/celex/02011R1169-20180101.ITA.xhtml (e `.ENG`, `.DEU`, `.FRA`, `.SPA`); file: `http://publications.europa.eu/resource/cellar/608bc3f4-1b51-4942-a1e7-059fb88efd76.0006.02/DOC_3` (IT), `.0020.02` (EN), `.0012.02` (DE), `.0019.02` (FR), `.0022.02` (ES) | 2026-12-11 | art. 15, 18 par. 1, 30–33, All. II, X, XV |
| 2 | D.Lgs. 6 settembre 2005, n. 206 (Codice del consumo) | https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2005-09-06;206~art9 | 2026-12-11 | art. 9 |
| 3 | D.Lgs. 15 dicembre 2017, n. 231 | https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2017-12-15;231 | 2026-12-11 | art. 12 c. 2, 18 c. 2, 19 c. 10 |

## Cosa dicono (citazioni brevi)

- **Art. 15 par. 1–3 (fonte 1)**: le informazioni obbligatorie appaiono «in una lingua facilmente
  comprensibile da parte dei consumatori degli Stati membri nei quali l’alimento è
  commercializzato»; lo Stato membro può imporre una o più lingue ufficiali; più lingue sono
  ammesse.
- **Codice del consumo art. 9 (fonte 2)**: «Tutte le informazioni destinate ai consumatori e agli
  utenti devono essere rese almeno in lingua italiana»; se sono in più lingue, anche in italiano
  «con caratteri di visibilità e leggibilità non inferiori a quelli usati per le altre lingue».
- **D.Lgs. 231/2017 (fonte 3)**: l'italiano è richiesto in modo esplicito per i distributori
  automatici (art. 18 c. 2) e per gli alimenti non preimballati (art. 19 c. 10). Non risulta una
  norma generale sulla lingua per i preimballati: vale il Codice del consumo.
- **Diciture ufficiali (fonte 1)** — copiate senza tradurle in
  `packages/shared/src/dati-normativi/diciture-etichetta.ts`:

| Voce | IT | EN | DE | FR | ES |
|---|---|---|---|---|---|
| Art. 18 par. 1 | ingredienti | ingredients | Zutaten | ingrédients | ingredientes |
| All. X 1 a) | da consumarsi preferibilmente entro il … | Best before … | mindestens haltbar bis … | à consommer de préférence avant le … | consumir preferentemente antes del … |
| All. X 1 a), altri casi | … entro fine … | Best before end … | … bis Ende … | … avant fin … | … antes del fin de … |
| All. X 2 a) | da consumare entro … | use by … | zu verbrauchen bis | à consommer jusqu’au … | fecha de caducidad |
| Capo IV sez. 3 | Dichiarazione nutrizionale | Nutrition declaration | Nährwertdeklaration | Déclaration nutritionnelle | Información nutricional |
| Art. 32 | per 100 g | per 100 g | je 100 g | pour 100 g | por 100 g |
| «di cui» (All. XV) | di cui | of which | davon | dont | de las cuales / de los cuales |

- **Nutrienti dell'All. XV** (EN): energy, fat, saturates, mono-unsaturates, polyunsaturates,
  carbohydrate, sugars, polyols, starch, fibre, protein, salt. Le altre lingue sono nel file dati.
  - FR «matières grasses», ES «saturadas» ecc. sono nel testo rettificato (rettifica C1).
- **Allegato II.**
  - Nomi brevi dei 14 punti in ogni lingua.
  - Testo del punto 1, cereali: EN «wheat (such as spelt and khorasan wheat), rye, barley, oats»,
    DE «Weizen (wie Dinkel und Khorasan-Weizen), Roggen, Gerste, Hafer»…
  - Testo del punto 8, specie di frutta a guscio: EN «almonds, hazelnuts, walnuts, cashews, pecan
    nuts, Brazil nuts, pistachio nuts, macadamia or Queensland nuts»…
  - Da questi testi vengono le parole che riconoscono l'allergene nei nomi tradotti.
- **Date di congelamento (All. X p. 3)**: le diciture esistono, ma il software non stampa la data
  di congelamento (fuori ambito).

## Cosa NON fissano (resta all'operatore o da verificare)

- La traduzione dei testi propri dell'azienda: denominazione, conservazione, istruzioni, nomi
  degli ingredienti, origine.
- Le formule «Contiene» e «Può contenere» non sono fissate dal regolamento.
  - Il software usa formule d'uso comune (EN «Contains / May contain», DE «Enthält / Kann
    enthalten», FR «Contient / Peut contenir», ES «Contiene / Puede contener»), dichiarate come
    tali nel file dati e da verificare.
- La lingua richiesta da ciascuno Stato membro di destinazione (art. 15 par. 2): da verificare
  per il paese di vendita.
- Testo non verificato: art. 2 del D.Lgs. 231/2017 (non scaricato) e un'eventuale deroga del
  Codice del consumo per gli alimenti.

## Scelte per il software

- **Lingue**: italiano (base) più inglese, tedesco, francese e spagnolo. La lingua si sceglie
  alla stampa (anteprima e PDF), con lo stesso formato e la stessa impaginazione.
- **Diciture di legge come dati con fonte.**
  - Le diciture vengono dal file dati con le citazioni sopra.
  - Le righe della tabella nutrizionale comprendono già «di cui», per gestire le concordanze
    spagnole.
  - Separatore decimale: punto in inglese, virgola nelle altre lingue.
  - QUID oltre il 100 %: «g / 100 g» nelle lingue diverse dall'italiano (l'All. VIII p. 4 non è
    stato letto in altre lingue: forma simbolica).
- **Traduzioni dell'operatore (tabella `traduzione_etichetta`).**
  - Una riga per lingua e per ricetta (denominazione, conservazione, istruzioni) o materia prima
    (nome).
  - I semilavorati sono ricette, quindi si traducono con il loro nome.
  - Modifica con il permesso di configurazione e audit log; lettura come le ricette.
- **Mancanze.**
  - Una traduzione mancante lascia il testo italiano e aggiunge la mancanza «traduzione».
  - L'origine non ha una traduzione salvata: se compilata, si segnala da tradurre.
- **Allergeni nei nomi tradotti.**
  - Sono evidenziati con le parole dell'All. II della lingua.
  - Se il nome tradotto non le contiene, si aggiunge il nome ufficiale breve dell'allergene tra
    parentesi, in grassetto. È la stessa regola dell'italiano: in caso di dubbio si aggiunge
    invece di omettere.
- **Vendita in Italia.** La pagina ricorda che per la vendita in Italia le informazioni vanno
  date almeno in italiano (Codice del consumo art. 9). Un'etichetta solo in un'altra lingua serve
  per la vendita fuori dall'Italia.
- **Fuori ambito.**
  - La pagina pubblica (e-label F-309) resta in italiano.
  - Gli scenari extra UE sono la bozza di F-310.
