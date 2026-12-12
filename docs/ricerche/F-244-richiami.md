# F-244 — Richiami, ritiri e simulazioni: avviso al consumatore e comunicazione all'autorità (ricerca del 2026-12-12, corsia A)

> **Stato: incompleta.** Dall'ambiente di lavoro di questa iterazione le fonti primarie non erano
> raggiungibili (EUR-Lex, salute.gov.it, siti regionali: errore DNS). Per questo F-244 **non**
> contiene modelli di avviso, termini o testi normativi: solo il registro, il blocco dei lotti e
> il cronometro della simulazione, che non dipendono da valori normativi. La ricerca va completata
> (con citazioni dai testi ufficiali) prima di aggiungere avviso al consumatore e promemoria verso
> l'autorità (sotto-attività proposta: F-249).

## Domanda
1. Che cosa chiede l'art. 19 del Reg. (CE) 178/2002 all'operatore del settore alimentare in caso
   di alimento non conforme ai requisiti di sicurezza (ritiro, richiamo, informazione al
   consumatore e all'autorità)?
2. Esiste in Italia un **modello** di avviso di richiamo per il consumatore, con quali campi, chi
   lo trasmette e dove si pubblica?
3. Ci sono **tempi** fissati (es. "immediatamente", ore) da riportare nel software?

## Fonti consultate (URL, data, articolo/punto)
Consultate il 2026-12-12 **solo come risultati di ricerca** (pagine non aperte: non sono citazioni
verificate).
- Reg. (CE) 178/2002, art. 19 — testo consolidato su EUR-Lex:
  <https://eur-lex.europa.eu/eli/reg/2002/178/oj> (non raggiungibile da qui).
- Ministero della Salute, «Avvisi e richiami di prodotti alimentari»:
  <https://www.salute.gov.it/new/it/avvisi/avvisi-e-richiami-di-prodotti-alimentari/> (non
  raggiungibile da qui).
- Intesa Stato-Regioni sulle «Linee guida per la gestione operativa del sistema di allerta per
  alimenti destinati al consumo umano»: risultano più versioni (accordo rep. 2395 del 2005, G.U. n.
  9 del 12/01/2006; intesa rep. atti 204/CSR del 13/11/2008; un'intesa più recente recepita dalla
  Regione Piemonte, DGR 8-223 del 26/02/2024:
  <https://www.regione.piemonte.it/governo/bollettino/abbonati/2024/09/attach/dgr_08223_1050_26022024.pdf>).
  Da verificare quale sia vigente e che cosa dice del modello di richiamo.
- Commissione europea, «Guidance on the implementation of Articles 11, 12, 14, 17, 18, 19 and 20
  of Regulation (EC) No 178/2002» (fonte secondaria ufficiale):
  <https://food.ec.europa.eu/system/files/2016-10/gfl_req_guidance_rev_8_en.pdf>.

## Cosa dicono (citazioni brevi)
Nessuna citazione verificata in questa iterazione. Dai riassunti dei risultati di ricerca (da
confermare sui testi): l'art. 19 obbliga l'operatore ad avviare il ritiro dell'alimento non più
sotto il suo controllo immediato e a informarne le autorità competenti; se il prodotto può essere
arrivato al consumatore, a informarlo del motivo del ritiro e, se necessario, a richiamarlo. In
Italia il modello di richiamo previsto dalle linee guida sull'allerta è compilato dall'operatore e
trasmesso alle autorità sanitarie, che lo pubblicano sul portale del Ministero.

## Cosa NON fissano (resta configurabile)
Da completare. In ogni caso nel software restano dell'azienda: responsabile del richiamo, elenco
dei contatti, tempi interni della simulazione (nessun tempo "obiettivo" precaricato).

## Scelte per il software (valori di esempio, campi, testi)
- F-244 (questa iterazione): registro con tipo **simulazione / ritiro / richiamo**, motivo, albero
  dei lotti e dei clienti salvato all'apertura, blocco automatico dei lotti coinvolti per ritiro e
  richiamo, cronometro della simulazione (tempo misurato, **nessun tempo obiettivo**), esito e
  report stampabile con firme. Nessun testo di avviso, nessun termine, nessuna dicitura di
  conformità.
- Dopo la ricerca (F-249): modello di avviso al consumatore con i campi del modello ufficiale
  vigente, promemoria della comunicazione all'autorità con i riferimenti trovati.

## Limiti e punti da far verificare a un professionista prima della pubblicazione
- Tutta la parte normativa (testo dell'art. 19, modello di richiamo vigente, canali di
  trasmissione, eventuali tempi regionali) va verificata sui testi ufficiali.
- La distinzione tra «ritiro» (dalla filiera) e «richiamo» (dal consumatore) usata nelle etichette
  dell'interfaccia è quella d'uso comune; va confermata con la fonte ufficiale.
