# F-224 — Gestione dei rifiuti: contenitori e svuotamenti (ricerca del 2026-12-11, corsia B)

## Domanda
Che cosa chiede la normativa sull'igiene per i rifiuti di un'attività alimentare? In particolare:
- se fissa una frequenza di svuotamento;
- che caratteristiche devono avere i contenitori e il deposito.

Le risposte servono a decidere campi e valori del piano e del registro.

## Fonti consultate (URL, data, articolo/punto)
- **Reg. (CE) n. 852/2004** sull'igiene dei prodotti alimentari, **Allegato II, Capitolo VI «Rifiuti alimentari»**, punti 1–4.
  - Fonte primaria: EUR-Lex, CELEX 32004R0852, https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:32004R0852. Consultata il 2026-12-11, ma la pagina non ha restituito contenuto allo strumento automatico.
  - Testo italiano letto su una copia didattica dell'Università di Napoli Federico II: https://www.docenti.unina.it/webdocenti-be/allegati/materiale-didattico/305912 (consultata il 2026-12-11).
  - Prima della pubblicazione va confrontato con il testo consolidato su EUR-Lex.

## Cosa dicono (citazioni brevi)
1. Punto 1: rifiuti alimentari, sottoprodotti non commestibili e altri scarti «devono essere rimossi al più presto, per evitare che si accumulino» dai locali in cui si trovano gli alimenti.
2. Punto 2: vanno «depositati in contenitori chiudibili», salvo che l'operatore dimostri che altri contenitori o sistemi di evacuazione sono adeguati. I contenitori devono essere costruiti in modo adeguato, mantenuti in buone condizioni igieniche, facili da pulire e, se necessario, da disinfettare.
3. Punto 3: servono disposizioni adeguate per il deposito e l'eliminazione dei rifiuti. I locali di deposito devono poter essere mantenuti puliti e, se necessario, al riparo da animali e infestanti.
4. Punto 4: tutti i rifiuti vanno eliminati in modo igienico e rispettoso dell'ambiente, secondo la normativa UE applicabile, e non devono costituire una fonte, diretta o indiretta, di contaminazione.

## Cosa NON fissano (resta configurabile)
- **Nessuna frequenza di svuotamento.** Il testo dice solo «al più presto»: non ci sono parole come «giornaliera» né intervalli. Nel software la frequenza resta **vuota** sul punto di controllo di ogni contenitore e la imposta l'azienda; un contenitore senza frequenza risulta «da configurare».
- **Nessuna classificazione dei rifiuti** da usare nel registro: il tipo di rifiuto è un testo libero.
- **Raccolta differenziata, oli esausti e sottoprodotti di origine animale** dipendono da altre norme (ambientali e Reg. (CE) 1069/2009) e dai regolamenti comunali. Non sono in questa ricerca e il software non ne deriva obblighi.

## Scelte per il software (valori di esempio, campi, testi)
- **Contenitore** (`contenitore_rifiuti`): nome, locale, tipo di rifiuto (testo), deposito o punto di raccolta (testo), «chiudibile» (sì/no/non indicato, dal punto 2), note.
- Ogni contenitore crea il **suo punto di controllo** dal template di sistema `rifiuti`. Frequenza, attivazione e NC si gestiscono come per gli altri punti.
- **Template `rifiuti`**, solo struttura e nessuna soglia:
  - «Contenitore svuotato» (sì/no, obbligatorio, dal punto 1);
  - «Contenitore pulito» (sì/no, dal punto 2);
  - «Deposito dei rifiuti pulito e protetto da animali e infestanti» (sì/no, dal punto 3);
  - note.
- **Testo della pagina:** riassume i punti 1–3 e dice esplicitamente che la frequenza non è fissata dalla norma.
- **Demo:** frequenza una volta al giorno a fine servizio, marcata `ESEMPIO – valore dimostrativo` e come valore di esempio sul punto.

## Limiti e punti da far verificare a un professionista prima della pubblicazione
- Confrontare le citazioni con il testo consolidato EUR-Lex. La lettura è stata fatta su una copia didattica, perché EUR-Lex non ha risposto allo strumento automatico.
- Gestione degli oli esausti e dei sottoprodotti di origine animale: eventuali registri specifici, come i formulari di ritiro, vanno valutati a parte e non sono coperti qui.
