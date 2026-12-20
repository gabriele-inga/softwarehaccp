# F-293 — Banche dati nutrizionali con nomi in italiano (ricerca del 2026-12-20, corsia A)

## Domanda

La banca dati degli ingredienti di F-313 (Ciqual 2025) si cerca solo in francese o inglese. Quale
banca dati **ufficiale** di composizione degli alimenti, con i **nomi in italiano**, può essere
usata dentro un servizio commerciale e tenuta in un repository pubblico, a quali condizioni, e
copre i valori della dichiarazione nutrizionale del Reg. (UE) n. 1169/2011 (energia kJ/kcal, grassi,
acidi grassi saturi, carboidrati, zuccheri, proteine, sale)?

Questa ricerca **completa** `F-313-banca-dati-ingredienti.md` (Ciqual, USDA, CREA, Open Food Facts):
qui si aggiungono la banca dati svizzera, BDA-IEO, EFSA e una seconda lettura delle condizioni CREA.

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punto |
|---|-------|-----|------------|-------|
| 1 | USAV (Ufficio federale della sicurezza alimentare e di veterinaria), Banca dati svizzera dei valori nutritivi — pagina iniziale e «Downloads» | https://naehrwertdaten.ch/it/ · https://naehrwertdaten.ch/it/downloads/ | 2026-12-20 | condizioni di utilizzo, numero di alimenti, file Excel |
| 2 | USAV, «Versioni e aggiornamenti» | https://naehrwertdaten.ch/it/versioni-e-aggiornamenti/ | 2026-12-20 | V 7.1 – 01.07.2026; V 6.0 |
| 3 | USAV, «Sostanze nutritive» | https://naehrwertdaten.ch/it/sostanze_nutritive/ | 2026-12-20 | «Valore energetico», «Sale» |
| 4 | USAV, «Informazioni giuridiche» (testo generale dei siti federali, 27.02.2019) | https://naehrwertdaten.ch/it/informazioni-giuridici/ | 2026-12-20 | diritti d'autore |
| 5 | opendata.swiss, dataset «Composition of food» (metadati CKAN: `rights` = `terms_by`) | https://opendata.swiss/en/dataset/naehrwerte_lebensmittel | 2026-12-20 | condizioni d'uso delle due risorse (API, XLS) |
| 6 | opendata.swiss, «Terms of use» | https://opendata.swiss/en/terms-of-use | 2026-12-20 | «Open use. Must provide the source.»; «Licences versus terms of use» |
| 7 | Svizzera, Legge federale del 17 marzo 2023 concernente l'impiego di mezzi elettronici per l'adempimento dei compiti delle autorità (LMeCA), RS 172.019 | https://www.fedlex.admin.ch/eli/cc/2023/682/it#art_10 | 2026-12-20 | art. 10 cpv. 4 |
| 8 | File «Banca_dati_svizzera_dei_valori_nutritivi.xlsx» (V 7.1), scaricato dalla fonte 1 | https://naehrwertdaten.ch/wp-content/uploads/2026/07/Banca_dati_svizzera_dei_valori_nutritivi.xlsx | 2026-12-20 | fogli, colonne, valori |
| 9 | CREA, Tabelle di composizione degli alimenti (aggiornamento 2019), prefazione | https://www.alimentinutrizione.it/tabelle-di-composizione-degli-alimenti | 2026-12-20 | avviso sui diritti |
| 10 | BDA-IEO, Banca Dati di Composizione degli Alimenti per Studi Epidemiologici in Italia — pagina iniziale, «Copyright», «Terms and conditions», «About us» | https://bda.ieo.it/ · https://bda.ieo.it/?p=53 · https://bda.ieo.it/?p=51 · https://bda.ieo.it/?p=71 | 2026-12-20 | condizioni d'uso |
| 11 | BDA-IEO, «Contributi per l'utilizzo di BDA», versione 1-2022 (modulo di giugno 2026) | https://bda.ieo.it/wp-content/uploads/2026/06/Donazione_progetto_BDA_IT_giu26.pdf | 2026-12-20 | «Donazioni», modulo di richiesta |
| 12 | EFSA, «Food composition» e nota legale | https://www.efsa.europa.eu/en/data-report/food-composition · https://www.efsa.europa.eu/en/legalnotice | 2026-12-20 | EU FCDB; riuso |
| 13 | Reg. (UE) n. 1169/2011, art. 31 par. 4 e Allegato XIV | https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:02011R1169-20180101 | 2026-12-10 (F-302, F-313) | coefficienti di conversione; valori medi |

Le pagine di opendata.swiss non si leggono con uno strumento automatico (403): sono state lette da
un browser. Le pagine dei cruscotti EFSA (`/microstrategy/food-composition-data-…`) non mostrano
contenuto senza JavaScript: scarico e licenza del dataset EFSA **non sono stati verificati**.

## Cosa dicono (citazioni brevi)

- **Banca dati svizzera, condizioni (fonte 1)**: «Il download è gratuito e i dati possono essere
  utilizzati anche per scopi commerciali […] con l'indicazione della fonte». La pagina cita come
  uso previsto l'«integrazione in programmi di calcolo del valore nutritivo».
- **opendata.swiss (fonti 5–6)**: il dataset porta le condizioni «Open use. Must provide the
  source.»: «You may use this dataset for commercial purposes. You must provide the source
  (author, title and link to the dataset).» Il portale spiega che usa condizioni d'uso e non
  licenze perché «raw data or datasets […] are not generally protected by copyright».
- **Legge svizzera sui dati pubblici (fonte 7, art. 10 cpv. 4)**: i dati delle unità
  amministrative federali «Possono essere riutilizzati senza restrizioni; sono fatti salvi gli
  obblighi di indicare la fonte dei dati previsti da leggi speciali.»
- **Testo generale del sito (fonte 4)**: «Ogni riproduzione è subordinata all'autorizzazione
  previa scritta del detentore dei diritti». È il testo standard dei siti federali (2019), in
  tensione con le fonti 1, 5 e 7 che riguardano proprio questo dataset. **Interpretazione di chi
  scrive, non confermata dall'USAV**: per i dati valgono le condizioni specifiche del dataset
  (fonti 1 e 5) e la legge del 2023 (fonte 7), più recenti e più specifiche.
- **Versione e contenuto (fonti 1, 2, 8)**: «V 7.1 - 01.07.2026»; «contiene informazioni su 1246
  alimenti»; dati «in quattro lingue (tedesco, francese, italiano, inglese)». Il file italiano ha
  il foglio «Alimenti generici» (1216 righe di alimenti) e un secondo foglio di prodotti di marca
  (acque minerali e simili). Dalla V 6.0 la banca dati «contiene esclusivamente alimenti
  generici», con poche eccezioni.
- **Energia e sale (fonte 3)**: energia calcolata con i fattori «Carboidrati 4 kcal o 17 kJ per
  grammo, Proteine 4 kcal o 17 kJ, Grassi 9 kcal o 37 kJ, Alcol 7 kcal o 29 kJ, Fibre alimentari
  2 kcal o 8 kJ, Acidi organici 3 kcal o 13 kJ, Polialcoli 2.4 kcal o 10 kJ» (ordinanza svizzera
  OID, all. 12): sono gli stessi valori dell'Allegato XIV del Reg. 1169/2011 (fonte 13) per queste
  voci. «tenore di sale (g) = tenore di sodio (g) x 2,5».
- **Valori speciali nel file (fonte 8)**: «tr.» (tracce), «nd» (non disponibile), «< x». Il
  significato esatto di «< x» non è spiegato nelle pagine lette (**non verificato**).
- **CREA (fonte 9)**: «Dati e testi di www.alimentinutrizione.it non possono essere copiati o in
  altro modo riprodotti o trasmessi […] senza una chiara indicazione della fonte originale»; i dati
  «se utilizzati per diversi scopi (scientifici, educativi, commerciali…) si chiede di rispettare i
  diritti di proprietà intellettuale e riportare la fonte originale». Nessuna licenza nominata,
  nessun file scaricabile, numero di alimenti non dichiarato nella pagina.
- **BDA-IEO (fonti 10–11)**: 1109 alimenti, versione 1-2022. «Data can be employed for commercial
  use only upon written authorization by the BDA Group.» «L'accesso ai dati in formato elettronico
  (file Excel) avviene invece attraverso un'autorizzazione rilasciata dal gruppo BDA a seguito di
  una donazione differenziata a seconda dell'utente»; il modulo prevede la voce «Impresa Privata
  (per l'inserimento dei dati in software nutrizionali commerciali)»; l'importo per le imprese non
  è pubblicato («Per tutte le altre condizioni di utilizzo contattate il gruppo BDA»).
- **EFSA (fonte 12)**: annuncia una «new comprehensive Open Access European Food Composition
  database (EU FCDB)» con «approximately 28,000 food commodities»; nessun collegamento di scarico
  né licenza del dataset nelle pagine lette. Nota legale generale: «Re-use is authorised, provided
  that EFSA is acknowledged as the source of the material.»

## Confronto

| Fonte | Alimenti | Nomi in italiano | File scaricabile | Voci del Reg. 1169/2011 | Uso in un prodotto commerciale e copia nel repository |
|-------|----------|------------------|------------------|-------------------------|-------------------------------------------------------|
| Banca dati svizzera V 7.1 (USAV) | 1216 generici nel file | sì | sì (Excel) | tutte (sale da sodio × 2,5); polioli non pubblicati | sì, con fonte (autore, titolo, collegamento) |
| Ciqual 2025 (ANSES) — F-313 | 3484 | no (fr, en) | sì | tutte | sì, con citazione (già nel software) |
| CREA 2019 | non dichiarato | sì | no | — | non chiaro: serve un accordo scritto |
| BDA-IEO 1-2022 | 1109 | sì | solo su autorizzazione | — | solo con autorizzazione scritta; non ridistribuibile |
| USDA FoodData Central | migliaia | no | sì | senza sale, energia Atwater (F-313) | sì (CC0), non adottata |
| EFSA EU FCDB | ~28 000 annunciati | non dichiarato | non trovato | — | non verificabile oggi |

## Valori/scelte adottati nel software

| Scelta | Dove | Motivo |
|--------|------|--------|
| Banca dati svizzera V 7.1, foglio «Alimenti generici» (1216 alimenti), file TSV ricavato senza modificare i valori (solo eliminate le code binarie di Excel, es. 19.100000000000001 → 19.1) | `apps/api/src/banca-dati/usav-7.1.tsv`, generato da `apps/api/scripts/genera-usav.py` | uso commerciale e riuso ammessi con la fonte (fonti 1, 5, 7); nomi in italiano (fonte 8) |
| Prodotti di marca del secondo foglio esclusi | script di generazione | il catalogo serve alimenti generici; le marche restano all'operatore |
| Fonte mostrata sotto la ricerca e scritta nella «fonte dei valori» della scheda: autore, titolo, versione, ID dell'alimento, collegamento | `FONTE_USAV`, `fonteNutrientiUsav` in `packages/shared/src/banca-dati.ts` | «You must provide the source (author, title and link to the dataset)» (fonte 6) |
| Colonne riprese: energia kJ e kcal, lipidi, acidi grassi saturi/mono/polinsaturi, glucidi disponibili, zuccheri, amido, fibra, proteine, sale | script di generazione | voci dell'Allegato XV; energia con gli stessi fattori dell'Allegato XIV (fonti 3, 13) |
| «nd» = non noto: il campo resta vuoto (mai zero); «tr.» → 0 e «< x» → x, **sempre dichiarati** all'utente dopo la scelta | `valoreCiqual`, `nutrientiDaBancaDati` (già di F-313) | stessa regola prudente di F-313; il file resta com'è |
| Ciqual resta come seconda fonte; nei risultati, a parità di somiglianza, prima gli alimenti con il nome in italiano | `cercaAlimenti`, `FONTI_BANCA_DATI` | più alimenti (3484) per ciò che la banca dati svizzera non ha |
| Ricerca per nome tollerante: parola intera, singolare/plurale, inizio di parola, 1 errore da 4 lettere e 2 da 8 | `apps/api/src/banca-dati/ricerca.ts` | soglie tecniche, non normative |
| I valori riempiono il modulo e **restano modificabili**; non si salvano da soli; base «dati generalmente stabiliti e accettati» | `ModuloScheda.tsx`, `CercaBancaDati.tsx` | art. 31 par. 4 lett. c (fonte 13); valori medi dell'alimento generico, non del prodotto del fornitore |
| Nessuna tabella nel database | — | dati di riferimento uguali per tutte le aziende, letti da file dall'api (come F-313): niente RLS da definire e niente peso nel pacchetto del browser |
| CREA e BDA-IEO non usati | — | nessuna licenza che lo permetta chiaramente (fonti 9–11) |

Nessun allergene e nessun costo vengono proposti (come in F-313). Nell'interfaccia i valori sono
chiamati «valori medi di riferimento», mai «certificati» o «conformi».

## Cosa resta configurabile

Ogni valore proposto è modificabile nella scheda prima e dopo il salvataggio; l'operatore può
ignorare la ricerca e usare la scheda tecnica del fornitore o un'analisi. Aggiornare la banca dati
svizzera a una nuova versione significa scaricare il nuovo file, rigenerare il TSV con lo script e
aggiornare `FONTE_USAV` e il nome del file.

## Dubbi aperti

- La tensione tra il testo generale «Informazioni giuridiche» (fonte 4) e le condizioni del
  dataset (fonti 1, 5, 7) non è stata chiarita con l'USAV: se si vuole una conferma scritta,
  il contatto del dataset è il «Kompetenzzentrum Daten (DCC)» indicato su opendata.swiss.
- Significato ufficiale di «< x» nel file svizzero: trattato come limite superiore, dichiarato.
- Gli alimenti sono quelli disponibili in Svizzera: alcuni prodotti tipici italiani mancano
  (es. nessun risultato per «guanciale»; «pecorino» si trova solo in Ciqual).
- Per avere dati italiani servirebbe un'autorizzazione scritta del gruppo BDA
  (info.bancadati@gmail.com, modulo della fonte 11) o un accordo con il CREA (crea@crea.gov.it);
  in entrambi i casi i dati non potrebbero stare in un repository pubblico.
- EFSA EU FCDB: da rivalutare quando scarico e licenza saranno verificabili.
