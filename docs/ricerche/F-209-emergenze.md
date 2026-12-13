# F-209 — Pulsante di emergenza: tipi di emergenza, procedure, chi avvisare (ricerca del 2026-12-12, corsia A)

> **Stato: parziale.** Come per F-244, dall'ambiente di lavoro le pagine delle fonti primarie non
> si aprono (errore DNS); le fonti sotto sono state viste **solo come risultati di ricerca**. Le
> conclusioni che servono al software però non dipendono da un valore preciso: nessuna fonte
> trovata fissa un elenco di "tipi di emergenza", una procedura standard o un ordine di avviso
> valido per tutte le imprese. Per questo F-209 non precarica procedure: tipi, passi, contatti e
> destinatari li scrive l'azienda (o il consulente).

## Domanda
1. Esiste un elenco normativo di **tipi di emergenza** che un'impresa alimentare deve gestire nel
   piano di autocontrollo (guasto del freddo, sospetta tossinfezione, allergene non dichiarato,
   richiamo…)?
2. Esistono **procedure** o **tempi** fissati per tipo (passi, chi avvisare e in che ordine)?
3. Che cosa deve poter configurare il cliente?

## Fonti consultate (URL, data, articolo/punto)
Consultate il 2026-12-12 come risultati di ricerca (non aperte).
- Reg. (CE) 178/2002, art. 19 (obblighi dell'operatore per gli alimenti): testo consolidato IT
  <http://data.europa.eu/eli/reg/2002/178/oj/ita>; copia EN su legislation.gov.uk
  <https://www.legislation.gov.uk/eur/2002/178/article/19>.
- Commissione europea, *Guidance on the implementation of Articles 11, 12, 14, 17, 18, 19 and 20 of
  Regulation (EC) No 178/2002*:
  <https://food.ec.europa.eu/system/files/2016-10/gfl_req_guidance_rev_8_en.pdf>.
- ISS – EpiCentro, *Linee guida per la corretta gestione delle malattie veicolate da alimenti*:
  <https://www.epicentro.iss.it/tossinfezioni/pdf/LINEE%20GUIDA%20PER%20LA%20CORRETTA%20GESTIONE%20DELLE%20MALATTIE%20VEICOLATE%20DA%20ALIMENTI.pdf>.
- Regione Piemonte, pagina «Intossicazioni e malattie di origine alimentare»:
  <https://www.regione.piemonte.it/web/temi/sanita/veterinaria-salute-alimentare/intossicazioni-malattie-origine-alimentare>.
- Regione Lazio, DD D0385 del 23/02/2009, allegato 1 (definizioni di ritiro e richiamo):
  <https://regione.lazio.it/sites/default/files/documentazione/VET_DD_D0385_23_02_2009_Allegato_1.pdf>.
- AUSL Bologna, scheda OSA 6.10 «Gestione temperature» (fonte di supporto):
  <https://ausl.bologna.it/seztemi/alimentazione/formazione-osa/schede-osa/scheda-6-10-gestione-temperature-qr.pdf>.

## Cosa dicono (in sintesi, da verificare sul testo)
- **Art. 19 Reg. 178/2002:** l'operatore che ritiene che un alimento non sia conforme ai requisiti
  di sicurezza e non sia più sotto il suo controllo diretto avvia **immediatamente** le procedure
  di ritiro e ne informa le autorità competenti; se il prodotto può essere arrivato al consumatore
  lo informa e, se necessario, richiama il prodotto; collabora con le autorità. (Il ritiro/richiamo
  è già in F-206/F-244; l'avviso al consumatore e il promemoria verso l'autorità in F-249.)
- **Sospetta tossinfezione:** dalle fonti ISS e regionali la segnalazione sanitaria la fa il
  medico al Dipartimento di Prevenzione dell'ASL, che poi indaga coinvolgendo l'operatore; le
  procedure operative sono **regionali e locali** (ogni ASL ne declina una propria).
- **Guasto del freddo:** le schede ASL raccomandano termometri e manutenzione e la valutazione
  dell'interruzione della catena del freddo, senza un protocollo unico; i limiti di temperatura
  restano quelli del piano dell'azienda (già configurabili nel software).

## Cosa NON fissano (resta configurabile)
- Un elenco chiuso di tipi di emergenza.
- I passi di una procedura per tipo, i tempi, i responsabili, l'ordine di avviso.
- I contatti (ASL, tecnico del freddo, consulente): dipendono dalla sede.

## Scelte per il software
- **Tipi di emergenza dell'azienda**, creati e modificati da chi configura i registri
  (`config_registri` in scrittura, es. consulente o amministratore). Per partire, una proposta
  **di esempio** da copiare e adattare, marcata `// ESEMPIO – valore dimostrativo`: guasto del
  freddo o blackout, sospetta contaminazione o intossicazione, allergene non dichiarato, richiamo
  di un prodotto, altro. Le proposte hanno **solo il nome** e il collegamento alla tracciabilità
  per richiamo e contaminazione: nessun passo precaricato.
- Per ogni tipo: passi (checklist scritta dall'azienda, con un responsabile facoltativo),
  contatti utili (testo libero), gravità della NC (dalla scala dell'azienda, F-219), ruoli da
  avvisare, collegamento alla tracciabilità (F-206).
- **Attivazione in due passaggi** con motivo; apre una NC, scrive l'audit, avvia la timeline;
  avvisi in-app ed email ai ruoli scelti.
- **Chiusura** con esito e firma (approvazione su `registri`), stampa del report.
- Nessun testo "a norma" o "conforme"; il software non stabilisce chi avvisare per legge.

## Limiti e punti da far verificare a un professionista prima della pubblicazione
- Rileggere l'art. 19 sul testo consolidato e la guida della Commissione quando le pagine sono
  raggiungibili.
- Le procedure locali di segnalazione (ASL competente) le deve inserire l'azienda nei contatti.
