# F-144 — Etichette di produzione e di abbattimento (ricerca del 2026-12-11, corsia B)

## Domanda

Riprende Q-026.

1. Quali dati deve riportare l'etichetta di produzione o di abbattimento di una preparazione?
2. Ci sono tempi e temperature fissati per legge per l'abbattimento (raffreddamento rapido) e per
   la bonifica dei prodotti della pesca dai parassiti?
3. Che documentazione serve per la bonifica?

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punto |
|---|-------|-----|------------|-------|
| 1 | Reg. (CE) n. 853/2004, testo consolidato IT al 28.10.2021 | https://publications.europa.eu/resource/celex/02004R0853-20211028.ITA.xhtml | 2026-12-11 | All. III, sez. VIII, cap. III, parte D «Requisiti relativi ai parassiti», punti 1–4 |
| 2 | Reg. (CE) n. 852/2004, testo consolidato IT al 24.03.2021 | https://publications.europa.eu/resource/celex/02004R0852-20210324.ITA.xhtml | 2026-12-11 | All. II, cap. IX, punti 5 e 6 |
| 3 | Reg. (CE) n. 178/2002, art. 18 (rintracciabilità), testo consolidato IT | https://publications.europa.eu/resource/celex/02002R0178-20240701.ITA.xhtml | 2026-12-11 | art. 18 |
| 4 | Ricerca F-103 (contenuti dell'etichetta interna, manuale IZS Venezie 2018) | `docs/ricerche/F-103-etichette-interne.md` | 2026-12-11 | — |

## Cosa dicono (citazioni brevi)

- Fonte 1, parte D, punto 1: i prodotti della pesca derivati da pesci pinnati o da molluschi
  cefalopodi da consumare crudi o praticamente crudi, oppure marinati o salati quando il
  trattamento non uccide il parassita, vanno sottoposti a «un trattamento di congelamento che
  uccide i parassiti vivi».
- Fonte 1, punto 2: per i parassiti diversi dai trematodi il congelamento consiste in un
  abbassamento della temperatura «in ogni parte della massa del prodotto fino ad almeno: a) –20
  °C, per almeno 24 ore; oppure b) –35 °C, per almeno 15 ore».
- Fonte 1, punto 3, lettera a): non serve il congelamento se il prodotto viene riscaldato prima
  del consumo «ad una temperatura al centro del prodotto superiore o uguale a 60 °C per almeno un
  minuto». Le lettere b)–d) prevedono altre esenzioni.
- Fonte 1, punto 4, lettera a): salvo che i prodotti siano forniti al consumatore finale,
  all'immissione sul mercato vanno accompagnati da un'attestazione dell'operatore che ha fatto il
  congelamento, «indicante il tipo di congelamento al quale sono stati sottoposti».
- Fonte 2, cap. IX, punto 6: gli alimenti da conservare o servire a bassa temperatura vanno
  raffreddati «il più rapidamente possibile» dopo il trattamento termico (o dopo l'ultima fase di
  preparazione) «ad una temperatura che non provochi rischi per la salute». **Nessun tempo né
  temperatura numerici.**
- Fonte 2, cap. IX, punto 5: la catena del freddo non deve essere interrotta.
- Fonte 3: rintracciabilità. I lotti di origine della preparazione (F-142) collegano l'etichetta
  ai fornitori.

## Cosa NON fissano (resta configurabile)

- **Abbattimento** (tempo per scendere a una temperatura al cuore): nessun valore nella normativa
  UE consultata. I tempi comunemente citati nei manuali sono buona prassi, non obbligo: restano
  limiti del punto di controllo F-147, da impostare a cura dell'azienda.
- **Durata dopo l'abbattimento e conservazione**: le stabilisce l'operatore, come in F-103.
- **Contenuto dell'etichetta interna** oltre ai dati della fonte 4: a scelta dell'azienda.

## Scelte per il software

- L'etichetta interna (F-103) diventa anche etichetta di produzione e di abbattimento:
  - si collega, facoltativamente, a una registrazione «Abbattimento e bonifica» (F-147) della
    stessa sede, anche corretta (vale l'ultima versione);
  - riporta fine del trattamento, temperatura al cuore finale ed esito presi dalla registrazione,
    senza ricopiarli a mano;
  - riporta anche l'operatore che ha fatto la preparazione e i lotti di origine (fonte 3).
- Campi facoltativi configurabili per azienda (`config_registri`): conservazione, allergeni,
  operatore, lotti di origine, abbattimento. Nome, lotto, data di preparazione e scadenza ci sono
  sempre; la scadenza non è mai inventata: senza durata resta lo spazio da compilare a mano
  (F-103).
- I due trattamenti della fonte 1, punto 2 (–20 °C per 24 h e –35 °C per 15 h), e il riscaldamento
  a 60 °C per 1 minuto (punto 3a) stanno nel file di dati
  `packages/shared/src/dati-normativi/bonifica-parassiti.ts` con la fonte. La pagina li mostra
  come riferimento accanto alla scelta della registrazione: **non** diventano limiti precaricati
  del template F-147, che restano dell'azienda (Q-026).
- Nessun testo dice che il prodotto è «bonificato a norma» o «conforme».

## Limiti e punti da far verificare a un professionista prima della pubblicazione

- Le esenzioni del punto 3, lettere b)–d), e l'attestazione del punto 4 riguardano chi immette
  sul mercato. Il professionista verifichi come si applicano all'attività dell'azienda: la
  somministrazione al consumatore finale non richiede l'attestazione.
- Le norme nazionali e regionali sull'abbattimento nella ristorazione (per esempio le linee guida
  regionali) non sono state lette: se fissano tempi o temperature, vanno impostati come limiti del
  punto F-147.
