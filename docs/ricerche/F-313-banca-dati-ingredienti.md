# F-313 — Banca dati ingredienti importabile (ricerca del 2026-12-11, corsia B)

## Domanda

Da quale banca dati pubblica di composizione degli alimenti il software può riprendere i valori
nutrizionali delle materie prime (F-301) **con una licenza verificata** che ne permetta l'uso in un
servizio commerciale, a quali condizioni (attribuzione, integrità dei dati) e come trattare valori
non noti, «tracce» e «inferiore a»?

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punto |
|---|-------|-----|------------|-------|
| 1 | ANSES, *Table de composition nutritionnelle des aliments Ciqual 2025* — scheda del dataset (Recherche Data Gouv, DOI 10.57745/RDMHWY), metadati `license: etalab 2.0` | https://entrepot.recherche.data.gouv.fr/dataset.xhtml?persistentId=doi:10.57745/RDMHWY | 2026-12-11 | versione 2025-11-03, pubblicata 2025-11-19 |
| 2 | ANSES, documentazione Ciqual 2025 (PDF del dataset, file 666748) | https://doi.org/10.57745/RDMHWY | 2026-12-11 | §1 (p. 4), §3.2.2–3.2.4, §3.3.3, §3.3.6 |
| 3 | data.gouv.fr, dataset Ciqual 2020 (rimanda alla nuova piattaforma) | https://www.data.gouv.fr/datasets/table-de-composition-nutritionnelle-des-aliments-ciqual-2020/informations | 2026-12-11 | avviso di trasferimento |
| 4 | Licence Ouverte / Open Licence 2.0 (Etalab), testo SPDX | https://spdx.org/licenses/etalab-2.0.html | 2026-12-11 | «Réutilisation», «Mention de la paternité» |
| 5 | USDA, FoodData Central — home («Licensing») e pagina download | https://fdc.nal.usda.gov/ · https://fdc.nal.usda.gov/download-datasets/ | 2026-12-11 | CC0 1.0; Foundation Foods 2026-10-29 |
| 6 | CREA, note legali del sito istituzionale | https://www.crea.gov.it/note-legali | 2026-12-11 | CC-BY 3.0 «salvo ove diversamente indicato» |
| 7 | CREA, *Tabelle di composizione degli alimenti* (agg. 2019) | https://www.alimentinutrizione.it/tabelle-di-composizione-degli-alimenti | 2026-12-11 | avviso sui diritti |
| 8 | Open Food Facts, condizioni d'uso; Open Database License 1.0 | https://world.openfoodfacts.org/terms-of-use · https://opendatacommons.org/licenses/odbl/1-0/ | 2026-12-11 | ODbL §4.3, §4.4, §4.6 |
| 9 | Reg. (UE) 1169/2011, art. 31 par. 4 | https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:02011R1169-20180101 | 2026-12-10 | art. 31(4)(c) |

Le pagine di ciqual.anses.fr e anses.fr non erano raggiungibili da questo ambiente (verifica
anti-robot): licenza e condizioni sono prese dai metadati ufficiali del dataset e dalla
documentazione PDF che lo accompagna.

## Cosa dicono (citazioni brevi)

- **Licenza Ciqual (fonte 2, §1 p. 4)**: «La réutilisation de ces données est possible dans les
  libertés et conditions prévues par la Licence Ouverte.» Metadati del dataset (fonte 1):
  licenza «etalab 2.0».
- **Uso commerciale (fonte 4)**: la Licence Ouverte permette di «l'exploiter à titre commercial» a
  condizione di «mentionner la paternité de l'« Information » : sa source (au moins le nom du
  « Concédant ») et la date de dernière mise à jour».
- **Citazione richiesta (fonte 2, p. 4)**: «Elles peuvent être reproduites, obligatoirement avec la
  référence explicite à la source : "Anses. 2025. Table de composition nutritionnelle des aliments
  Ciqual"», con il collegamento al DOI https://doi.org/10.57745/RDMHWY.
- **Integrità (fonte 2, p. 4)**: i dati devono essere ripresi a condizione «qu'elles ne soient pas
  altérées, que leur sens ne soit pas dénaturé et que la source ainsi que la version soient
  mentionnées», senza «induire en erreur des tiers quant au contenu […] leur source et leur date
  de mise à jour».
- **Valori non noti (fonte 2, §3.2.2)**: «Lorsqu'une teneur n'est pas connue, un tiret figure à la
  place de la valeur […] ne pas les assimiler à des zéros.»
- **Tracce (fonte 2, §3.2.3–3.2.4)**: «Les valeurs inférieures à 0,00001 sont remplacées par
  « traces ».» Nel file compaiono anche valori «< x» (20 075 celle), il cui significato non è
  spiegato nelle pagine lette della documentazione (presumibilmente limite di rilevazione o
  quantificazione: **non verificato**).
- **Proteine ed energia (fonte 2, §3.3.3)**: per l'etichettatura UE si usano le proteine «N x 6,25»
  e le colonne di energia «Règlement UE N° 1169/2011» (kJ e kcal).
- **USDA FoodData Central (fonte 5)**: «USDA FoodData Central data are in the public domain […]
  published under CC0 1.0 Universal». Nel file Foundation Foods del 2026-10-29 il sale (1149) non
  ha valori, il sodio sì; l'energia è calcolata con i fattori di Atwater, non con quelli
  dell'All. XIV del Reg. 1169/2011.
- **CREA (fonti 6–7)**: il sito istituzionale è CC-BY 3.0 «salvo ove diversamente indicato»; le
  tabelle stanno su un altro dominio con un avviso proprio: «Dati e testi di
  www.alimentinutrizione.it non possono essere copiati o in altro modo riprodotti […] senza una
  chiara indicazione della fonte originale» e «si chiede di rispettare i diritti di proprietà
  intellettuale». Nessun download completo.
- **Open Food Facts (fonte 8)**: ODbL §4.4, «Any Derivative Database that You Publicly Use must be
  only under the terms of this License»; §4.6 obbligo di offrire la banca dati derivata.
- **Reg. 1169/2011 art. 31 par. 4 (fonte 9)**: i valori dichiarati sono medi, basati su analisi del
  fabbricante, sul calcolo da valori medi noti degli ingredienti o sul «calcolo effettuato a partire
  da dati generalmente stabiliti e accettati» (lett. c).

## Valori/scelte adottati nel software

| Scelta | Dove | Motivo |
|--------|------|--------|
| Banca dati Ciqual 2025 (3484 alimenti), file TSV ricavato senza modificare i valori | `apps/api/src/banca-dati/ciqual-2025.tsv`, generato da `apps/api/scripts/genera-ciqual.py` | licenza aperta con uso commerciale (fonti 2, 4); integrità (fonte 2) |
| Citazione, versione, DOI e licenza mostrati sotto la ricerca e scritti nella «fonte dei valori» della scheda con il codice dell'alimento | `FONTE_CIQUAL`, `fonteNutrientiCiqual` in `packages/shared/src/banca-dati.ts` | attribuzione obbligatoria (fonte 2, p. 4) |
| Colonne: energia «Règlement UE 1169/2011», proteine N × 6,25, sale direttamente | script di generazione | fonte 2, §3.3.3 |
| «-» = non noto: il campo resta vuoto (mai zero) e la scheda continua a segnalare il dato mancante | `valoreCiqual`, `nutrientiDaBancaDati` | fonte 2, §3.2.2 |
| «traces» → 0 e «< x» → x (limite superiore, scelta prudente), **sempre dichiarati** all'utente nel messaggio dopo la scelta | `nutrientiDaBancaDati` (elenco `convertiti`) | i campi della scheda sono numerici; la conversione è del software, il file resta inalterato e l'utente lo sa (fonte 2, p. 4) |
| I valori riempiono il modulo, **non** sono salvati: l'operatore li controlla e salva; base del calcolo «dati generalmente stabiliti e accettati», riferiti a 100 g | `PaginaSchedeMaterie.tsx`, `CercaBancaDati.tsx` | art. 31(4)(c) (fonte 9); valori medi dell'alimento generico, non del prodotto del fornitore |
| Esclusi CREA e Open Food Facts; USDA non importato ora | — | CREA: nessuna licenza aperta esplicita per le tabelle (fonte 7); OFF: ODbL con obbligo di condivisione (fonte 8); USDA: CC0 ma senza sale né energia UE (fonte 5) |
| Ricerca per nome francese o inglese (Ciqual non ha nomi italiani) | `cercaCiqual` | fonte 1 (`alim_nom_fr`, `alim_nom_eng`) |

Nessun allergene e nessun costo vengono proposti: la banca dati non li contiene e restano
all'operatore (F-301).

## Cosa resta configurabile

Ogni valore proposto è modificabile nella scheda prima e dopo il salvataggio; l'operatore può
ignorare la banca dati e usare la scheda tecnica del fornitore o un'analisi. Aggiornare Ciqual a una
nuova versione significa rigenerare il TSV con lo script e aggiornare `FONTE_CIQUAL`.

## Dubbi aperti

- Significato ufficiale dei valori «< x» (documentazione non letta oltre p. 12): trattati come
  limite superiore, scelta dichiarata.
- Se l'operatore modifica un valore ripreso da Ciqual, la «fonte dei valori» resta quella inserita
  automaticamente finché non la cambia lui: il messaggio invita a controllare, ma il software non
  marca i singoli valori modificati.
- USDA FoodData Central (CC0) potrebbe aggiungersi in futuro ricalcolando sale (sodio × 2,5, All. I
  p. 11) ed energia con i fattori UE: non fatto ora.
