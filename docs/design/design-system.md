# Design system (F-200, grafica F-260)

Regole complete di grafica e interazione, anche per la pagina di presentazione e i materiali fuori dall'app: [`linee-guida-grafiche.md`](linee-guida-grafiche.md).

Fonte dei token: `packages/ui/src/tema.css` (Tailwind v4, blocco `@theme`). Primitive: `packages/ui/src/` (export da `@haccp/ui`). Stili di base: `apps/web/src/stili.css`.

## Direzione visiva

F-260 (dicembre 2026, scelta di Gabriele): **palette blu e vetro satinato «leggero»**, nello stile dei sistemi Apple ma senza esagerare. Riferimenti di **direzione**, non di asset: nessun logo, icona, font o testo di terzi; icone lucide, font Inter con licenza OFL. Proposta completa e anteprima: `docs/design/proposta-ux-2026-12/`.

- **sfondo** a sfumatura chiarissima con luci morbide Frosted Blue e Sky Blue, in un livello fisso dietro il contenuto (classe `sfondo-pagina`);
- contenuti su **schede di vetro**: bianco al 72% con bordo luminoso e ombra morbida bluastra, raggio 16 px;
- **barra superiore** Dusk Blue (nome, azienda/sede, ricerca, emergenza, ispezione, notifiche);
- **sidebar** e **barra inferiore** in vetro bianco con sfocatura (classe `vetro`); voce attiva su bianco con l'icona nel colore d'accento; "Altro" in fondo;
- **pulsante primario** Dusk Blue, secondario bianco con bordo "in rilievo"; compatti su desktop (36 px), raggio 12 px;
- **badge colorati** saturi-tenui e **stati HACCP** pieni, mai trasparenti;
- su mobile: tutto ≥ 48 px (docs/07, F-088), barra inferiore con l'icona attiva in una pillola colorata.

**Guscio (F-261).** `apps/web/src/menu.ts` definisce sezioni, voci e pagine con le condizioni di visibilità; `componenti/Shell.tsx` ne ricava la barra laterale (desktop, vetro blu `vetro-menu`), le schede delle pagine della voce corrente e, con `pagine/PaginaAltro.tsx`, la pagina «Menu» del telefono. La barra in alto del desktop è di vetro chiaro: ridefinisce sul posto i token `barra-*`, così i pulsanti disegnati per la barra blu (ricerca, emergenza, ispezione, notifiche) non cambiano. L'utente e le cose personali sono in `componenti/MenuProfilo.tsx`. Una pagina nuova si aggiunge a una voce di `menu.ts` (nel blocco della propria corsia), non a Shell.

## Token

Palette di riferimento: Frosted Blue `#97DFF7` · Sky Blue `#84C7E4` · Sky Reflection `#72B0D1` · Steel Blue `#5F98BF` · Steel Blue 2 `#4C80AC` · Baltic Blue `#3A6999` · Dusk Blue `#275186`. Il testo bianco regge solo su Dusk Blue (8:1) e Baltic Blue (5,7:1).

| Gruppo | Token (`--color-*` salvo dove indicato) | Uso |
|---|---|---|
| Superfici | `sfondo` #dcedf8 (colore pieno di riserva) · `superficie` #fff · `superficie-tenue` #f1f7fb · `laterale` #e3eff8 · `bordo` #d3e1ed · `bordo-controllo` #6f87a6 | Pagina, schede, sidebar, divisori, bordi di input (≥ 3:1) |
| Barra | `barra` #275186 · `barra-tenue` #3a6999 · `barra-bordo` #8fb4d6 · `barra-testo` #fff · `barra-testo-tenue` #e3eef8 | Barra superiore e i suoi controlli |
| Neutri | `neutro-50…900`, virati al blu (`neutro-900` #10294a) | Testi (`neutro-900` principale, `neutro-600/700` secondario) |
| Primario | `primario` #275186 · `primario-scuro` #1f4372 · `primario-testo` · `primario-tenue` | Pulsante primario, selezioni |
| Accento | `accento` #275186 · `accento-scuro` · `accento-tenue` #cfeaf8 | Marchio, focus, voce attiva, link, selezione del testo |
| Toni badge | `tono-{successo,attenzione,critico,info,neutro}` + `-sfondo`; `tono-critico-forte` | `Badge`, pulsante `critico` |
| Stati HACCP | `stato-{ok,attenzione,critico}` + `-sfondo` | `IndicatoreStato` (= toni successo/attenzione/critico) |
| Raggi | `--radius-sm` 8 · `md` 12 · `lg` 16 · `xl` 22 px | Controlli e pulsanti `rounded-md`, schede `rounded-lg`, pannelli `rounded-xl` |
| Ombre | `--shadow-scheda` · `--shadow-pulsante` · `--shadow-pulsante-scuro` · `--shadow-voce-attiva` · `--shadow-pannello` (F-270) | Schede, pulsanti, voce di menu attiva, ciò che si apre sopra la pagina |
| Testo | `--text-titolo-pagina` 26/32, peso 750 · `--text-titolo-sezione` 17/24 semibold · F-262: `--text-titolo-banner` 25/30, `--text-indicatore` 31/34 (numeri, con `tabular-nums`), `--text-titolo-scheda` 15/22 | `text-titolo-pagina`, `text-titolo-sezione`, `text-titolo-banner`, `text-indicatore`, `text-titolo-scheda`. Mai insieme a un colore del testo dentro `classi()`: tailwind-merge li scambia per colori e ne toglie uno |
| Dati (F-262) | `dato-alto` #5f98bf · `dato-basso` #275186 (tema scuro #97dff7 · #5f98bf) | Barre dei grafici (`fill` a sfumatura dall'alto al basso), barre di avanzamento (`bg-linear-to-r from-dato-alto to-dato-basso`), bordo delle card al passaggio |
| Movimento (F-262) | `--ease-uscita` · `--animate-comparsa` (220 ms, 8 px) · `--animate-dissolvenza` | `ease-uscita` nelle transizioni; `animate-comparsa motion-reduce:animate-dissolvenza` per ciò che compare dopo una scelta (mai all'apertura della pagina). F-270: `--animate-pannello-destra` e `--animate-pannello-basso` (240 ms) per il pannello laterale |
| Altezze | `--spacing-tocco` 48 px · `--spacing-controllo` 36 px · `--spacing-barra` 56 px | `min-h-tocco` (mobile), `md:min-h-controllo`, barra |

Tutte le coppie testo/sfondo hanno contrasto AA ≥ 4,5:1 e i bordi/focus ≥ 3:1, in entrambi i temi: lo verifica `packages/ui/src/tema.test.ts`. Un token nuovo va aggiunto lì e nel blocco del tema scuro. I token di colore restano **pieni** (`#rrggbb`): la trasparenza si applica dove il token viene usato.

F-247: `tono-critico-forte-hover` e `tono-critico-forte-testo` (pulsante `critico`, contatore della campanella).

## Vetro (F-260)

| Cosa | Come |
|---|---|
| Sfumatura della pagina | Variabile `--sfondo-pagina` (una per tema) disegnata da `sfondo-pagina` in un `::before` fisso: non viene ridisegnata scorrendo. `bg-sfondo` resta sotto come riserva |
| Schede | Regola in fondo a `tema.css`: ogni elemento con `bg-superficie` **e** `shadow-scheda` (la primitiva `Scheda` e le schede scritte a mano) ha il fondo al `--vetro-scheda` (72%). **Niente sfocatura**: sotto c'è solo la sfumatura, quindi l'effetto è lo stesso e non pesa sui telefoni |
| Barre e pannelli | `vetro` (bianco al 72% con sfocatura 18 px) per ciò che resta fermo sopra il contenuto: sidebar, barra inferiore. `vetro-forte` (86%, sfocatura 28 px) per ciò che si apre sopra: menu, pannelli. `vetro-barra` per la barra blu |
| Ombre | I token `--shadow-*` contengono solo variabili (`--vetro-bordo`, `--ombra-*`): Tailwind copia il valore letterale nella utility, quindi un `--shadow-*` riscritto nel tema scuro non avrebbe effetto. Ogni tema ridefinisce le variabili |
| Meno trasparenza | Con `prefers-reduced-transparency: reduce` e in stampa le superfici tornano piene e la sfocatura va a zero |

Limiti, per non esagerare: stati e badge pieni; controlli dei moduli pieni (`bg-superficie` senza `shadow-scheda`); intestazioni di tabella ed evidenza al passaggio semitrasparenti ma leggibili (`classiTabella`, `classiRigaElenco`); nessuna sfocatura su elementi ripetuti in elenco.

## Banner, card e movimento (F-262)

| Cosa | Come |
|---|---|
| Banner | Classe `banner`: sfumatura `--sfumatura-banner` (una per tema), testo `text-barra-testo`, due luci Frosted Blue in alto a destra come pseudo-elementi dietro il contenuto, raggio 22 px. Un solo banner per pagina, testo a sinistra. In stampa diventa un riquadro con testo scuro |
| Pulsanti sul banner | Il primo: `bg-barra-testo/95 text-barra`. Gli altri: `vetro-scuro text-barra-testo` e al passaggio `hover:[--vetro-scuro-opacita:0.44]`. Focus con `focus-visible:outline-barra-testo` (l'accento sul blu non si vede) |
| Card che porta altrove | `scheda-viva` su un elemento `bg-superficie shadow-scheda`: al passaggio si alza di 2 px, bordo Steel Blue, fondo più pieno; con il focus dentro solo il bordo; ferma con `prefers-reduced-motion`. Il collegamento copre la card (`absolute inset-0`) con il nome in `aria-label` |
| Attesa | `Scheletro` con le misure del contenuto, `aria-busy` sul blocco e un testo `sr-only` «Caricamento…». Mai la pagina vuota né una rotella in mezzo al contenuto |

### Schermata di caricamento (F-270)

Si vede aprendo il software dalla pagina iniziale (una volta per scheda del browser) e dopo l'accesso, quando si apre a cerchio dal pulsante «Accedi». Sul fondo del banner c'è un registro di vetro con tre righe, che si spuntano quando arrivano davvero sessione, azienda e contenuto; poi la schermata si richiude nel banner di benvenuto (`data-arrivo-avvio`).

- **File:** `apps/web/index.html` e `public/avvio.css` (disegno, visibile prima del codice), `public/avvio-iniziale.js` (decide se mostrarla), `src/schermata-avvio.ts` (testi, spunte, chiusura).
- **Non trattiene nessuno:** un tocco la chiude, dopo 6 secondi lascia il posto alla pagina. Mai ricaricando, su una pagina interna, da un codice QR o con `prefers-reduced-motion`.
- `avvio.css` ripete la sfumatura e le luci di `tema.css`: un test controlla che restino uguali.

### Icona sullo sfondo di una card (F-270)

`IconaSfondo` (`colore` come `RiquadroIcona`): disegno grande in trasparenza e una luce tenue del suo colore che entra dal lato destro della card e svanisce in orizzontale (`luce-lato`; colori `--luce-azzurro`, `--luce-acciaio`, `--luce-ambra`, `--luce-rosso`, uno per tema). Mai un alone tondo dietro il disegno. La card è `relative isolate`; la posizione si dà con `className` e il testo le passa sopra. La usano gli indicatori dei due cruscotti e i riquadri di «Preparazione al controllo». Non in un elenco di righe: lì resta l'icona piccola.

### Barra di scorrimento sottile (F-270)

`scorrimento-fine`: un filo di 4 px semitrasparente, un po' più visibile al passaggio. Per ciò che scorre dentro un riquadro (menu laterale, finestre); la pagina tiene la barra del browser. Il colore si cambia con `--filo-colore`.

### Anteprima di un file (F-270)

`AnteprimaFile`, per ogni file del programma. Il documento si apre alla dimensione reale (100%), o più piccolo se non ci sta in larghezza; un'etichetta si apre ingrandita, al massimo il doppio; un'immagine si vede tutta. Le pagine di un PDF stanno una sotto l'altra e si disegnano man mano che si scorre.

- **Zoom dal 25% al 400%** in tutti e due i versi: pulsanti, elenco delle percentuali con «Adatta alla larghezza» e «Pagina intera», Ctrl e rotella. Il punto che si sta guardando resta fermo. Regole in `componenti/anteprima/zoom.ts`.
- Mai scegliere uno zoom iniziale che ingrandisce un documento A4: chi apre deve vedere la pagina, non un suo angolo.

### Stampa di una parte della pagina (F-270)

Etichette, report di un richiamo, avviso al pubblico, statistiche, testo di un documento: la parte da stampare ha `data-stampa`, e si stampa con `stampaSola()` o, per un foglio che compare già pronto, con `useStampaAppenaPronta()` (`componenti/stampa.ts`). In stampa il resto della pagina non c'è (`display: none` in `stili.css`). Mai nasconderlo con `visibility`: continua a occupare posto e dopo l'etichetta escono pagine bianche.

## Illustrazioni (F-262)

`apps/web/src/componenti/illustrazioni/`: dieci soggetti disegnati a mano come componenti React (termometro e frigorifero, lavagna dei controlli, documenti, etichetta con QR, scudo del piano, persone, calendario; da F-263 il modello con il segno della copia, la stampante e il foglio con la matita), 160×120, senza marchi né testi.

- **Stile:** una luce tenue dietro (`Luce`), una lastra arretrata, l'oggetto in primo piano con il tratto delle icone lucide (spessore 2, estremità tonde), una o due scintille (`Scintilla`), un eventuale tondo con il segno (`Bollo`). I livelli hanno colori fissi, in `livello` di `base.tsx`.
- **Colori:** solo classi `fill-*`/`stroke-*` dei token, così cambiano con il tema; verde e giallo solo dove dicono uno stato (spunta fatta, giorno in scadenza).
- **Uso:** card di suggerimento, guida «Per iniziare», stati vuoti, card che presentano una funzione (gli «Strumenti» di Documenti). Sempre decorative (`aria-hidden`): il significato sta nel testo accanto. Misura con `className` (`w-20` negli stati vuoti, `w-28` nelle card). Non al posto delle icone nei menu e nei pulsanti.
- **Una nuova illustrazione:** un file `Illustrazione<Nome>.tsx` con `Tela`, `Luce` e i livelli di `base.tsx`, esportato da `index.ts` e aggiunto all'elenco del test in `pagine/cruscotto/cruscotto.test.tsx`.

## Card di suggerimento e grafico (F-262)

- **Suggerimenti** (`pagine/cruscotto/CardSuggerimenti.tsx`, regole in `regole-suggerimenti.ts`): illustrazione, titolo, il fatto con il suo numero, che cosa fare, un collegamento e la X. Compaiono **solo** se un dato reale li giustifica; chiusi, restano chiusi per azienda su questo dispositivo (`localStorage`, chiave `haccp.suggerimenti.<azienda>`) finché il dato non cambia (la «firma»). Inviti a completare ciò che manca, mai obblighi o scadenze inventati. Su telefono scorrono di lato in una riga.
- **Guida «Per iniziare»** (`GuidaInizio.tsx`): per la sede senza punti di controllo, al posto di indicatori a zero; passi con stato «Fatto» dai dati veri e conteggio «1 di 3 completati».
- **Grafico** (`pagine/Andamento.tsx`, conti in `cruscotto/serie.ts`): schede delle metriche (gruppo di pulsanti `aria-pressed`) con valore sull'intervallo e mini-andamento SVG decorativo; sotto, barre in SVG **a percentuali, senza `viewBox`** (non si deformano a nessuna larghezza), griglia tratteggiata, etichette degli assi in HTML. Il valore si legge al passaggio e, da tastiera, con frecce, Inizio e Fine; l'immagine ha il riassunto in `aria-label` e sotto resta la tabella dei dati. Un solo colore per le barre: il colore forte è per gli stati.

## Pagina a card per tipo (F-263)

Documenti è il primo esempio; le prossime pagine a card (impostazioni, F-265) partono da qui.

| Cosa | Come |
|---|---|
| Card di categoria | `pagine/documenti/CardTipi.tsx`: `RiquadroIcona` grande, nome (`text-titolo-scheda`), numero, etichette di stato (`IndicatoreStato` con `px-2 text-xs`) solo se servono; `scheda-viva` e collegamento che copre la card, con il nome completo in `aria-label` («Contratti: 3 documenti, 1 scaduto»). Due colonne su telefono, poi `repeat(auto-fill,minmax(10.75rem,1fr))`. I riquadri dei tipi sono solo azzurri o acciaio: ambra e rosso restano a scadenze e non conformità |
| Icona dal nome | `pagine/documenti/tipi.ts`, `aspettoTipo(nome)`: regole per parole chiave nell'ordine in cui sono scritte, senza badare a maiuscole e accenti, con un'icona generica di riserva. Le categorie le crea l'azienda: niente elenchi fissi |
| Card vuota | Bordo tratteggiato, fondo `bg-superficie/35` senza ombra, riquadro dell'icona neutro. Il testo resta a pieno contrasto: si attenua la superficie, non le parole |
| Card-strumento | `pagine/documenti/Strumenti.tsx`: illustrazione su una fascia tenue (a sinistra su telefono), nome con freccia e una riga che dice a che cosa serve; il collegamento copre la card e ha come nome **solo** il nome dello strumento |
| Scheda con elenco | `componenti/SchedaElenco.tsx` (`SchedaElenco`, `VuotoElenco`): la scheda del cruscotto con icona, titolo, conteggio e collegamento, ora condivisa. È una regione che prende il nome dal titolo |
| Riga di scadenza | `componenti/RigaScadenza.tsx`: unico posto che sa dove porta ogni tipo di scadenza (documento, manutenzione, attestato, strumento, riesame, analisi). `titoloIntero` manda a capo il titolo dove l'elenco è completo |
| Elenco a colonne | `pagine/documenti/ElencoDocumenti.tsx`: una sola struttura, righe con dettagli sotto `xl` e colonne allineate da `xl` in su (`xl:grid` sulla riga, `xl:contents` sui gruppi). L'intestazione delle colonne è decorativa (`aria-hidden`): ogni riga è un collegamento descritto dai suoi dettagli (`aria-describedby`) |
| Stato nell'URL | Vista e filtri di una pagina stanno nei parametri di ricerca della rotta (`validateSearch` in un file del modulo, es. `pagine/documenti/ricerca.ts`). Campi non controllati che partono dall'URL e lo riscrivono con `replace`; al cambio di vista sulla stessa rotta la pagina torna in alto e il focus va a `main` |

## Card di argomento (F-265)

La pagina «Menu» raggruppa le pagine in card: intestazione con `RiquadroIcona` grande nel colore
dell'argomento, titolo (`text-titolo-scheda`), una riga di descrizione in `text-neutro-600`, poi
le pagine come righe di `ElencoRighe` (48 px su telefono, 44 px da 768 px). La descrizione sta
fuori dai collegamenti, così ogni collegamento ha per nome solo il nome della pagina. Griglia
`md:grid-cols-2 xl:grid-cols-3` con `items-start`: le card hanno l'altezza del loro contenuto.
Dove una card mescola voci diverse (le sezioni del menu) l'icona sta sulla riga, in un riquadro
piccolo, e l'intestazione ha solo il titolo.

## Elenchi e dettagli a tutta larghezza (F-266)

Registri e Non conformità sono i primi esempi (`pagine/registri/`, `pagine/nc/`); le altre aree
seguono lo stesso schema. Accanto alla barra laterale (288 px) il contenuto è largo 657 px a 1024,
913 px a 1280 e 1073 px a 1440: le soglie qui sotto vengono da queste misure.

### Pagina di elenco

| Cosa | Come |
|---|---|
| Larghezza | `ContenitorePagina larghezza="piena"` (1320 px) |
| Intestazione | Titolo; nel sottotitolo la sede e **quanti elementi si vedono**, in parole («3 registrazioni», «Le 30 più recenti» se ci sono altre pagine), dentro uno `span role="status"` sempre presente, così i lettori di schermo lo annunciano quando cambia. **Una** azione a destra: la primaria («Nuova non conformità», con icona). Esportazioni e stampe stanno nella barra strumenti, non qui |
| Conteggio per stato | Se gli elementi hanno uno stato, accanto al titolo (`accessori`) un elenco con `aria-label` di etichette (`IndicatoreStato` con `px-2 text-xs`: «9 aperte», «1 in trattamento»), contate sull'elenco già caricato. Solo gli stati presenti; non sono pulsanti |
| Filtri | Nella `BarraStrumenti` (F-270), non in una scheda: al massimo due in vista, gli altri nel pannellino «Filtri». La scelta tra poche viste (Da gestire · Tutte) è un `Segmenti` in `inizio`. Dopo «Togli i filtri» il focus torna alla ricerca o al primo campo della barra |
| Tabella | **Da 1280 px** (`hidden xl:block`, nelle pagine nuove `TabellaElenco`): tabella vera con `classiTabella`, `th scope="col"` in maiuscolo piccolo (`tracking-wide uppercase whitespace-nowrap`) e larghezze dichiarate sulle colonne fisse, prima cella `th scope="row"` con il collegamento («Apri …» in `aria-label`), stato sempre come etichetta nella sua colonna, freccia in fondo. Al massimo cinque colonne: i dati secondari vanno sotto il principale nella stessa cella (data sotto il codice, punto sotto il titolo). Tutta la riga apre il dettaglio (`onClick` sulla riga che ignora collegamenti, pulsanti e testo selezionato); il collegamento vero resta uno, per tastiera e lettori di schermo |
| Righe | **Sotto 1280 px** (`xl:hidden`): `ElencoRighe` con `classiRigaElenco`, come su telefono. In Registri e Non conformità le due forme stanno nel documento insieme e il CSS ne mostra una: nei test cercare dentro `within(tabella)`. Nelle pagine con `TabellaElenco` la forma è una sola; in jsdom è quella del telefono |
| Stati | Attesa: `Scheda aria-busy` con sagome di riga e «Caricamento…» `sr-only`. Errore: `AvvisoErrore`. **Nessun risultato** (ci sono filtri): una frase e l'invito a cambiarli. **Archivio vuoto** (nessun filtro): illustrazione, una frase, una riga che dice che cosa comparirà e, a chi può, l'azione per cominciare |
| Stato nell'URL | `ricerca.ts` del modulo con `validateSearch` (solo valori riconosciuti, ordine fisso). La pagina parte dall'URL, tiene i filtri in uno stato locale (campi controllati, risposta immediata) e a ogni cambio riscrive l'URL con `navigate({ search, replace: true })` |

### Pagina di dettaglio

| Cosa | Come |
|---|---|
| Colonne | **Da 1024 px** `grid lg:grid-cols-[minmax(0,1fr)_17.5rem] xl:grid-cols-[minmax(0,1fr)_22rem] lg:items-start`: contenuto a sinistra, riepilogo a destra. Su telefono una colonna |
| Ordine nel documento | Il riepilogo viene **prima** del contenuto (su telefono è in testa, i lettori di schermo sentono subito stato e azioni) e da 1024 px va a destra con `lg:col-start-2 lg:row-start-1`; il contenuto ha `lg:col-start-1 lg:row-start-1`. Niente copie nascoste: gli E2E cercano i testi con `getByText(...).first()` |
| Riepilogo | Una regione con `aria-label` («Riepilogo»): etichette di stato, eventuale indicatore dei passi, la frase «Rilevata il … da …», una `dl` di voci (etichetta piccola sopra, valore sotto; due colonne), collegamenti alle cose collegate (riga da 48 px con icona e freccia), azioni a tutta larghezza con **un solo** pulsante primario. Resta fermo con `lg:sticky lg:top-22` (sotto la barra in alto) |
| Riepilogo lungo | Se contiene le azioni può superare l'altezza della finestra: `lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto lg:pb-3`. Quando dentro si apre un modulo lungo (la firma) torna a scorrere con la pagina: `lg:has-[form]:static lg:has-[form]:max-h-none lg:has-[form]:overflow-visible` |
| Indicatore dei passi | `pagine/nc/RiepilogoNc.tsx`, `Passi`: elenco ordinato con `aria-label`, passo attuale con `aria-current="step"`. Fatto: cerchio pieno con la spunta; attuale: cerchio con il punto e nome in evidenza; da fare: cerchio vuoto; in più il testo `sr-only` («fatto», «stato attuale», «da fare»). Blu della palette, non i colori di stato. Solo gli stati che esistono davvero, nell'ordine della macchina a stati |
| Contenuto | Nell'ordine del lavoro, una scheda per argomento con il suo `h2` (`text-titolo-sezione`); i sottogruppi di un modulo lungo hanno un `h3` (`text-titolo-scheda`) sopra un divisore. Campi brevi (date, scelte) con `sm:max-w-xs`; il pulsante di invio non a tutta larghezza da 768 px (`md:min-w-40 md:self-start`) |
| Cronologia | Elenco ordinato con un punto per voce e una linea che li unisce (`StoricoNc`, `Cronologia` della registrazione): data e autore in piccolo, poi il fatto. Niente bordo colorato a sinistra |
| Moduli di creazione | Brevi o legati a un elenco: nel pannello laterale (F-270). Quelli che restano pagina: `ContenitorePagina larghezza="piena"`, una `Scheda` per sezione con `fieldset` e `legend` (`text-titolo-sezione`), le sezioni affiancate da 1024 px (nuova non conformità, matrice del rischio) perché i campi non si allunghino, invio a destra da 768 px |
| Pagine in cui si scrive a lungo | Testo di un documento, modello, compilazione: il contenuto a sinistra; a destra, fermi, dati e anteprima (o riepilogo). Il salvataggio sta in `BarraSalva`, in vista in fondo alla colonna da 768 px. Nell'editor i tipi di blocco sono una striscia di icone con la spiegazione al passaggio; sul telefono sta in basso, sopra il menu |

Nomi e testi cercati dagli E2E non cambiano: prima di spostare un testo si cerca in `e2e/test/`;
un testo cercato con `getByText` senza `.first()` deve restare in **un solo** elemento della pagina
(il titolo della non conformità, il motivo del ritardo, «Modifiche salvate.»).

#### Pezzi del dettaglio (F-270)

In `apps/web/src/componenti/dettaglio/Dettaglio.tsx`, usati da attrezzatura, strumento, analisi,
audit, piano, riesame, procedura e scheda del lotto:

- `DueColonne`: il lato viene prima nel documento (in testa sul telefono), da 1024 px resta fermo a
  destra; con un modulo lungo dentro (`data-modulo-lungo`, la firma) scorre con la pagina.
  Con `stampaLato` il lato si stampa con la pagina (il report di un'emergenza); senza, no.
- `BarraSalva` (`componenti/dettaglio/BarraSalva.tsx`): stato del salvataggio («Modifiche non
  salvate», «Bozza salvata alle 10:32.») e pulsanti di una pagina lunga, con il principale in fondo.
- `Riepilogo` e `Dato`: stato, dati principali e azioni sulla cosa aperta, in colonna. L'azione
  principale («Nuova verifica», «Registra un esito») sta nell'intestazione, come negli elenchi.
- `RigaDettaglio`, `CollegamentoDettaglio`, `VuotoDettaglio`, `AttesaDettaglio` per gli storici;
  `IndiceSezioni` per le pagine lunghe (piano HACCP).
- Ciò che si compila in più volte È la pagina (la checklist di un audit): resta in vista, con le
  azioni in fondo sul telefono. Tutto il resto si apre in `PannelloModulo`.

## Pagina a elenco con barra strumenti (F-270)

Schema delle pagine che elencano qualcosa e permettono di crearlo: prima l'elenco, il resto in una
striscia sopra e in un pannello che si apre. Esempi: `pagine/lotti/PaginaPreparazioni.tsx` (il più
semplice), `PaginaLottiProduzione.tsx` (filtri, CSV, dettaglio), `PaginaLotti.tsx` (menu di riga,
riquadro di riepilogo, aiuto). Ha sostituito la scheda dei filtri di F-266, anche in Registri e Non
conformità, e nelle pagine nuove la doppia forma tabella/righe; titolo, conteggio, stati vuoti e
stato nell'URL restano come lì.

### Struttura, dall'alto

1. `ContenitorePagina larghezza="piena"`.
2. `IntestazionePagina`: titolo, sede e conteggio in `role="status"`, **una** azione primaria a
   destra («Nuovo lotto», con `Plus`), solo a chi può scrivere. Nessun modulo aperto in pagina,
   nessun titolo ripetuto nella scheda dell'elenco, nessun collegamento che ripete il menu.
3. Se serve, un riepilogo basso (circa 52 px) che mostra solo ciò che chiede attenzione, come
   `ScorteMinime`: titolo, aiuto e una riga; i dettagli a richiesta.
4. `BarraStrumenti`.
5. Esito dell'ultima azione (`AvvisoOk`) ed errori.
6. `TabellaElenco`, oppure `AttesaElenco` o `ElencoVuoto`.

### Componenti

| Componente | Dove | Come |
|---|---|---|
| `BarraStrumenti` | `componenti/elenco/` | 44 px su desktop, 52 sul telefono, vetro; su desktop resta ferma sotto la barra in alto. A sinistra `ricerca` (l'etichetta è anche il segnaposto) e `filtri`; a destra `azioni` (gruppi divisi da una riga) e `aiuto`. `filtri` sta in linea su desktop e nel pannellino «Filtri» sul telefono; `altriFiltri` sempre nel pannellino. `filtriAttivi` dà il numero sul pulsante, `onTogliFiltri` fa comparire «Togli i filtri». Sul telefono le `azioni` vanno nel menu «⋯». `inizio`: ciò che resta in vista a sinistra anche sul telefono e non è un filtro |
| `FiltroBarra`, `FiltroCasella` | `componenti/elenco/BarraStrumenti.tsx` | Un filtro con la sua etichetta: di fianco nella barra, sopra nel pannellino. Al massimo due filtri in linea: gli altri in `altriFiltri` |
| `Azione` | `componenti/elenco/azioni.tsx` | `{ id, Icona, etichetta, nome?, spiegazione? }` più uno tra `onScegli`, `collegamento` (un `<Link>` senza contenuto) e `file` (si apre nel visualizzatore F-237). Pulsante a icona o voce di menu: il **nome accessibile** (`nome`, «Stampa l'etichetta del lotto L123 di Mozzarella») non cambia |
| `AzioniRiga` | idem | Una o due azioni `principali` in vista come icone, le `altre` nel menu «⋯» («Altre azioni per …»). In vista quella più usata **e** che non toglie nulla: un «Segna esaurito» a un clic di distanza sta nel menu. Una sola azione in più resta in vista |
| `Aiuto` | `componenti/elenco/` | Pulsante «?» con le spiegazioni che stavano in testa alla pagina. **In pagina restano solo gli avvisi normativi o di sicurezza** |
| `TabellaElenco` | idem | Da 1280 px tabella (cinque o sei colonne, i dati secondari sotto il principale; tutta la riga apre la voce), sotto righe da almeno 48 px. Nel documento c'è **una forma sola** (`useSchermoTabella`): le righe hanno pulsanti e menu, e due copie darebbero nomi doppi a lettori di schermo ed E2E. Senza `matchMedia` (jsdom) sono righe: per provare la tabella si sostituisce `matchMedia`. `divisore` mette una riga prima di una voce (gli scaduti). Senza `apri` l’elenco è di sola lettura; `apribile` esclude le singole voci |
| `PannelloModulo` | idem | Modulo nel pannello laterale: `<form>` con il nome del titolo, campi che scorrono, in fondo «Annulla» e l'azione. `avviso` (errori del salvataggio, conferme) sta sopra i pulsanti, sempre in vista. Se si è scritto qualcosa la chiusura chiede conferma; dopo un invio con errori il focus va al primo campo con `aria-invalid` |
| `PannelloConferma` | idem | Conferma di un'azione che toglie qualcosa, al posto di `window.confirm`: dice su che cosa agisce e che cosa succede |
| `ContenutoRiga`, `CellaNome` | idem | Il contenuto di una riga sotto 1280 px (nome, stato, dati secondari su una riga separati da un punto) e la prima cella della tabella: uguali in ogni elenco |
| `AzioniPagina` | idem | Le stesse `Azione` nell'intestazione di un dettaglio o di una configurazione, dove una barra senza ricerca né filtri sarebbe una striscia vuota |
| `Indietro` | idem | La freccia «torna all'elenco» per `IntestazionePagina indietro={…}`: solo nelle pagine fuori dal menu |
| `useEsportaPdf` | idem | PDF preparato dal worker chiesto da un'icona: `chiedi` nell'azione, `esito` sotto la barra |
| `PannelloLaterale`, `CorpoPannello`, `BarraPannello` | `@haccp/ui` | La finestra: 520 px, o fino a 880 con `larghezza="larga"`; da destra su desktop (240 ms), dal basso a tutto schermo sul telefono, sola dissolvenza con meno movimento. `<dialog>` come `Dialogo`: focus trattenuto, Esc, clic fuori, ritorno del focus |
| `Suggerimento` | `@haccp/ui` | Intorno a un pulsante a icona: nome e una riga dopo 300 ms, al passaggio e al focus da tastiera, mai al tocco. La riga è anche la descrizione del pulsante (`aria-describedby`). Non basta da solo: il pulsante ha sempre il suo nome |
| `Comparsa` | `@haccp/ui` | Il pannellino di filtri, aiuto e menu: accanto al pulsante su desktop, dal basso con fondo velato sul telefono. Nel «top layer» (`popover`), quindi nessuna scheda lo taglia e funziona dentro un pannello |

### Regole imparate facendo le pagine

- Elenchi semplici: ricerca e stato nell'URL con `useRicercaElenco` (`pagine/ricerca-elenco.ts`).
  La freccia `Indietro` di una scheda riporta l'elenco con gli stessi filtri (`ultima-ricerca.ts`).
- Un riepilogo in testa a una checklist è anche il suo filtro: pulsanti `aria-pressed`, il più
  grande è quello da cui cominciare. Dentro, prima ciò che richiede attenzione; lo stato della
  maggioranza non ha un'etichetta in vista. Esempio: `PaginaPreparazioneControllo.tsx`.
- I campi data nella barra hanno `md:w-36`: più stretti, l'etichetta va a capo.
- Restano in pagina i testi che dicono che cosa la legge chiede o non chiede; le fonti e il resto
  delle spiegazioni stanno in `Aiuto`.
- Una barra con una sola icona è una striscia vuota: l'icona va nell'intestazione con
  `AzioniPagina`.
- Dove la ricerca è la pagina stessa (Tracciabilità) resta in testa, nell'URL; sotto, il risultato
  con la sua barra. Esempio: `pagine/lotti/PaginaRichiamo.tsx`.
- Operazione delicata nel pannello (ritiro, richiamo, blocco): avviso critico sopra i pulsanti, con
  una casella da spuntare prima di confermare.
- Due viste della stessa pagina: `Segmenti` sopra la barra (Matrice e Menu, In giacenza e
  Consumate). Se un nome è lungo, `[&>button]:flex-auto`.
- Elenco con un riquadro accanto: `lg:grid-cols-[minmax(0,1fr)_20rem]`, da 1280 px 24–26rem
  (Addetti, Infestanti, Qualifica fornitori).
- Se la riga apre la modifica, la matita compare solo nella tabella: sul telefono ripeterebbe il
  tocco.
- Pagine di configurazione: sezioni affiancate su desktop, spiegazioni in `Aiuto`, avvisi normativi
  in vista.
- Un dato calcolato su ciò che è salvato lo dice quando ci sono modifiche non salvate.
- I riquadri con il numero sono `Indicatore` (`pagine/cruscotto/Indicatori.tsx`), lo stesso nei due
  cruscotti.

### Pannello, finestra o pagina

- **Pannello normale** (520 px): fino a una decina di campi in una colonna, o il dettaglio di una voce
  che si guarda senza lasciare l'elenco.
- **Pannello largo** (880 px): un modulo con due parti che si compilano guardandosi (i dati del lotto
  e i lotti consumati). Due colonne da 1024 px, una sotto.
- **Finestra** (`Finestra`, aperta da `componenti/FinestraProgramma.tsx`): ciò che non appartiene
  all'azienda in cui si sta lavorando, cioè profilo, clienti del consulente, nuova azienda, termini
  e privacy. Vedi sotto.
- **Pagina**: ciò che ha un indirizzo da condividere (la scheda del lotto aperta dal QR, una non
  conformità), che si compila in più volte, o che a sua volta apre elenchi e moduli.
- Mai un pannello sopra un altro pannello: una conferma si chiede dentro (`chiedeElimina` in
  `DettaglioLottoProduzione.tsx`), mai con `window.confirm`.
- Chiudendo un pannello con qualcosa di scritto, o dopo aver spostato, aggiunto o tolto una riga,
  `PannelloModulo` chiede conferma. La chiusura è animata (`packages/ui/src/uscita.ts`).
- Il pannello si monta quando si apre (`{nuovo ? <NuovoLotto … /> : null}`): ogni apertura parte
  pulita. Salvato, si chiude e la conferma compare in pagina.

```tsx
<ContenitorePagina larghezza="piena">
  <IntestazionePagina titolo={t('titolo')} sottotitolo={…} azioni={<Pulsante onClick={apri}>…</Pulsante>} />
  <BarraStrumenti
    ricerca={{ etichetta: t('cerca'), valore: filtri.cerca ?? '', onCambia: (cerca) => cambia({ cerca }) }}
    filtri={<FiltroBarra etichetta={t('filtroStato')}><Selezione …>…</Selezione></FiltroBarra>}
    filtriAttivi={filtri.stato ? 1 : 0}
    onTogliFiltri={() => cambia({ stato: '' })}
    azioni={[[{ id: 'csv', Icona: FileDown, etichetta: t('scaricaCsv'), spiegazione: t('spiegazioneCsv'), file: sorgenteUrl(…) }]]}
    aiuto={<Aiuto argomento={t('titolo')}><p>{t('spiegazione')}</p></Aiuto>}
  />
  <TabellaElenco
    etichetta={t('titolo')} voci={voci} chiave={(v) => v.id}
    colonne={[{ id: 'nome', titolo: t('colonne.nome'), cella: (v) => … }]}
    riga={(v) => …}
    apri={(v, p) => <Link to="…" aria-label={…} {...p} />}
    onApri={(v) => void navigate({ to: '…' })}
    azioni={(v) => <AzioniRiga nome={v.nome} principali={[…]} altre={[…]} />}
  />
  {nuovo ? (
    <PannelloModulo titolo={t('nuovo')} onChiudi={chiudi} onInvia={invia} azione={t('salva')} …>
      <Campo … />
    </PannelloModulo>
  ) : null}
</ContenitorePagina>
```

### Finestra sopra il programma

- **Niente barre sopra e sotto:** il contenuto parte subito e occupa tutto, con la sola X
  nell'angolo. Sul telefono è a tutto schermo. Contenuto in `CorpoFinestra`, o in colonne che
  scorrono ognuna per conto suo (il profilo: chi sei e indice a sinistra, una sezione a destra).
- **Sta nell'indirizzo** della pagina che c'è sotto (`?finestra=profilo`, `src/finestre.ts`): il
  tasto indietro la chiude, un ricaricamento la riapre, la pagina sotto non si muove. Si apre con
  `LinkFinestra`. Gli indirizzi `/profilo`, `/clienti` e `/crea-azienda` ci portano da soli; chi
  non ha ancora un'azienda vede la pagina semplice.
- **Una nuova finestra:** un nome in `FINESTRE`, una riga in `CONTENUTI` (`FinestraProgramma.tsx`).
  La pagina usa `useInFinestra()` per non disegnare la sua scheda né «Torna all'app».
- **Guida (F-276):** `?finestra=guida&argomento=oggi-registri`. Una pagina nuova del menu va spiegata
  in `apps/web/src/i18n/it/guida/<area>.ts` (lo chiede `guida.test.ts`). I nomi di pagine, pulsanti e
  stati si scrivono `[[namespace:chiave]]`, mai a mano: così seguono l'interfaccia se cambia.
- **Giro guidato (F-277):** `apps/web/src/giro/`. Un `<dialog>` trasparente sopra la pagina vera: un
  riquadro chiaro intorno all'elemento, il resto al buio (`--color-velo-giro`), la spiegazione
  accanto. Gli elementi si riconoscono da `data-giro="…"`, non dai testi né dai `data-testid`. Un
  passo è una riga in `giri.ts` e un testo in `i18n/it/giro.ts`; la visibilità segue `menu.ts`. Se
  l'elemento manca la scheda sta al centro e si va avanti; `e2e/test/giro.spec.ts` percorre tutti i
  giri e controlla che nessun elemento manchi.
- **Termini e privacy** stanno solo nella pagina Impostazioni. Restano accanto all'invio dove si
  accettano (registrazione e nuova azienda, in un'altra scheda) e nell'avviso dei cookie.

**E2E.** Il profilo si apre con `apriProfilo(page, sezione)` di `e2e/test/fixture.ts`. Il modulo si cerca dopo il clic su «Nuovo …»; dopo il salvataggio il pannello è chiuso e la
conferma è in pagina (`page.getByText`, non dentro il modulo). Il dettaglio è un `dialog` con il nome
della voce. Sul telefono i filtri stanno dietro «Filtri».

## Tema scuro (F-247)

- **Token:** in `tema.css` il blocco `:root[data-tema='scuro']` (solo `@media screen`: la stampa resta chiara, come i PDF) ridefinisce **ogni** token di colore e le variabili delle ombre e del vetro (F-260: blu notte della stessa tinta, primario Frosted Blue). Le utility Tailwind leggono le variabili, quindi le pagine non cambiano: niente `dark:` sparsi. Nel tema scuro il pulsante primario è chiaro; i toni restano verde/giallo/rosso/blu con testo chiaro su fondo scuro tenue.
- **Preferenza:** Chiaro · Scuro · Come il sistema, nel profilo (`componenti/SceltaTema.tsx`), salvata **su questo dispositivo** (`localStorage`, chiave `haccp.tema`; "Come il sistema" = nessun valore). Logica in `apps/web/src/tema.ts`: segue i cambi del sistema e le altre schede.
- **Niente lampo:** `apps/web/public/tema-iniziale.js`, script classico e sincrono nell'`<head>` (la CSP non ammette script inline), mette `data-tema` su `<html>` e aggiorna `<meta name="theme-color">` (chiaro `#275186`, scuro `#0d1a2e`) prima del primo disegno.
- **Carta:** ciò che riproduce un foglio o va letto da una macchina (anteprime di etichette, QR, firma disegnata) usa la classe `tema-chiaro`, che rimette i valori chiari sul sottoalbero.
- **Regola:** niente classi della tavolozza Tailwind (`bg-white`, `text-gray-600`…) né colori esadecimali nei componenti: lo vieta `apps/web/src/tema.test.tsx`. Per l'SVG usare `fill-*`/`stroke-*` con i token.
- **Verifica:** `e2e/test/accessibilita.spec.ts` esegue axe (contrasto compreso) sulle pagine principali in entrambi i temi, desktop e mobile; `e2e/test/tema.spec.ts` prova preferenza, assenza di lampo e stampa.

## Controlli dei moduli (F-269)

Menu a tendina, caselle, scelte, campo file e campo data restano **gli elementi del browser** (stessa semantica, tastiera, test E2E con `selectOption`/`check`) e prendono l'aspetto dell'app da un solo foglio, `packages/ui/src/controlli.css` (importato da `tema.css`, layer `base`: le classi delle pagine vincono su misure, bordi e fondo). Nessuna pagina va cambiata: vale per tutta l'app, corsia B compresa.

| Controllo | Come |
|---|---|
| Menu a tendina (`<select>` senza `multiple` né `size` > 1) | Dove c'è l'elenco personalizzabile (`@supports (appearance: base-select)`, Chromium): freccia `::picker-icon` disegnata (gira all'apertura), pannello `::picker(select)` nel vetro dei pannelli (`--vetro-pannello`, sfocatura forte, raggio 16 px, ombra), alto al massimo 22rem con scorrimento, largo almeno quanto il campo, fino a 20rem per le voci lunghe e mai fino al bordo; voci 48 px su telefono, 40 su desktop; scelta con spunta (`option::checkmark`) e colore primario; voce attiva al passaggio e da tastiera su `primario-tenue`; gruppi (`optgroup`) con titolo tenue e divisore; comparsa 150–200 ms con 4 px di discesa (solo dissolvenza con meno movimento). Una voce lunga va a capo nel campo chiuso. Altrove (Safari, Firefox): `appearance: none` con freccia disegnata col colore del testo, elenco del sistema |
| Selettore stretto | `<SceltaInRiga />` come primo figlio del `<select>`: la scelta in `<selectedcontent>` su una riga con i puntini (senza, un nome lungo spinge fuori la freccia) |
| Elenco con sigla | Classe `elenco-con-sigla` sul `<select>` e attributi `data-sigla` (iniziali in un riquadro) e `data-dettaglio` (seconda riga tenue) sulle voci: contenuto generato, fuori dal testo della voce, dal valore e dall'albero dell'accessibilità. Usato dal selettore dell'azienda |
| Caselle e scelte | `appearance: none`, 20 px, bordo `bordo-controllo` 1,5 px, raggio 6 px (cerchio per le scelte); accese: fondo `primario`, segno `primario-testo` (spunta, trattino per l'indeterminata, pallino) come maschera SVG; passaggio anche sull'etichetta che le avvolge; focus 2 px `accento`; `aria-invalid` con bordo `tono-critico-forte`; disattivate su `neutro-100`/`neutro-300`. L'area toccabile resta l'etichetta (`min-h-tocco`) |
| Interruttore | Classe `interruttore` (primitiva `Interruttore`): 40×24 px, pallino che scorre, fondo `primario` quando acceso |
| Campo file | `::file-selector-button` come pulsante secondario (48 px su telefono, 36 su desktop), testo accanto `neutro-700` |
| Campo data e ora | Solo l'icona (`::-webkit-calendar-picker-indicator`: calendario o orologio dalla palette, `accento` al passaggio), separatori tenui e parte attiva su `accento-tenue`; il calendario che si apre resta del sistema |
| Colori forzati | `@media (forced-colors: active)`: tornano menu, caselle e scelte di sistema |

Regole: colori solo dai token, segni SVG senza colori propri (`controlli.test.ts`); niente classi per cambiare l'aspetto di un controllo pagina per pagina (le utility restano per misure e bordi, come con `classiControllo()`).

## Primitive (`@haccp/ui`)

| Componente | Quando usarlo |
|---|---|
| `Pulsante` (`variante`: primario · secondario · fantasma · critico; `dimensione`: normale · grande · compatto; `asChild` per i link) | Ogni azione. Un solo primario per blocco |
| `IndicatoreStato` (`stato`: ok · attenzione · critico · neutro) | Stati HACCP: **sempre simbolo + testo**. `neutro` (grigio, trattino) quando non c'è nulla da valutare, come l'esito «senza limite» (F-274): mai il verde |
| `Badge` (`tono`, `icona` facoltativa) | Categorie e conteggi (bozza, in scadenza…), non gli stati HACCP |
| `Scheda` (`spaziatura`: normale · nessuno), `IntestazioneScheda` (titolo h2/h3, descrizione, azioni) | Ogni blocco di contenuto |
| `ContenitorePagina` (`larghezza`: stretta 672 · normale 896 · larga 1152 · piena 1320 px, F-266), `IntestazionePagina` (h1, sottotitolo, azioni, indietro, accessori) | Struttura di ogni pagina. `piena` per elenchi, dettagli e moduli con le sezioni affiancate; `stretta` per le pagine con uno scopo solo (un campo non si allarga a 1320 px) |
| `CampoTesto`, `Selezione`, `AreaTesto` (`errore`), `classiControllo()` | Controlli dei moduli; etichetta ed errore collegati da chi li usa (vedi `componenti/Campo.tsx`) |
| `Interruttore` — F-269 | Sì/no che vale subito (casella con `role="switch"` e classe `interruttore`). In un modulo che si salva con un pulsante resta una casella |
| `SceltaInRiga`, `elencoPersonalizzabile()` — F-269 | Primo figlio di un `<select>` stretto: dove il browser ha l'elenco personalizzabile mette la voce scelta in un `<selectedcontent>` su una riga con i puntini; altrove non disegna nulla |
| `Avviso` (`tono`: info · attenzione · critico · successo; `role` facoltativo) — F-201 | Riquadri di messaggio (limiti, valori di esempio, errori, esiti) con simbolo + testo; `AvvisoErrore` e `AvvisoOk` lo usano |
| `ElencoRighe` + `classiRigaElenco` — F-201 | Elenchi cliccabili dentro `Scheda spaziatura="nessuno"`: righe ≥ 48 px separate da divisori (Oggi, schede mobile dei registri) |
| `classiTabella` (`tabella`, `intestazione`, `cellaIntestazione`, `riga`, `cella`) — F-201 | Tabelle dei dati su desktop, dentro `Scheda spaziatura="nessuno"` |
| `RiquadroIcona` (`colore`: azzurro · acciaio · ambra · rosso; `dimensione`: piccolo 32 · normale 38 · grande 44 px) — F-262 | Icona lucide in un quadrato arrotondato dal fondo tenue. Il colore dice **di che cosa si parla** (controlli, magazzino e calendario, scadenze, non conformità), non come sta: lo stato resta a `IndicatoreStato` |
| `Segmenti` (`etichetta`, `opzioni`, `valore`, `onCambia`) — F-262 | Scelta di una vista tra poche (Oggi · 7 giorni · 30 giorni): gruppo di pulsanti `aria-pressed`, 48 px su telefono |
| `PannelloLaterale` (`larghezza`, `nonSalvato`, `testi`), `CorpoPannello`, `BarraPannello` — F-270 | Moduli «Nuovo …» e dettagli aperti da un elenco; nelle pagine di solito tramite `PannelloModulo`. `Dialogo` resta per le finestre ampie al centro (anteprime, emergenza) |
| `Finestra` (`misura`: ampia · media · stretta; `nonSalvato`, `testi`), `CorpoFinestra`, `useInFinestra()` — F-270 | Finestra grande sopra il programma, senza barre. Nelle pagine si apre con `LinkFinestra` |
| `IconaSfondo` (`colore`, `className`) — F-270 | Icona grande in trasparenza sullo sfondo di una card |
| `Suggerimento` (`titolo`, `testo`) — F-270 | Spiegazione di un pulsante a icona |
| `Comparsa` (`id`, `ancora`, `etichetta`, `allinea`) — F-270 | Pannellino che si apre da un pulsante: filtri, aiuto, menu |
| `Scheletro` (`className` con le misure) — F-262 | Sagoma al posto di un numero, una riga o un grafico che sta arrivando |

Esempio:

```tsx
<ContenitorePagina larghezza="stretta">
  <IntestazionePagina
    titolo={t('nc:titolo')}
    accessori={<Badge tono="critico">{t('nc:aperte', { count: 4 })}</Badge>}
    azioni={<Pulsante>{t('nc:nuova')}</Pulsante>}
  />
  <Scheda>
    <IntestazioneScheda titolo={t('nc:recenti')} />
    …
  </Scheda>
</ContenitorePagina>
```

## Regole

- Niente testo fisso nelle primitive: le etichette arrivano come prop (i testi stanno in `apps/web/src/i18n/it/`).
- Stati: mai il solo colore (icona + testo). Mai diciture "conforme", "a norma", "certificato".
- Vetro: una scheda è `bg-superficie` + `shadow-scheda` (meglio la primitiva `Scheda`); `vetro`/`vetro-forte` solo per barre, menu e pannelli sopra il contenuto. Niente `backdrop-blur` sparsi nelle pagine.
- Mobile: bersagli ≥ 48 px; le riduzioni di altezza solo con prefisso `md:`.
- Le pagine esistenti prendono già sfondo, font, controlli e focus dagli stili di base; il restyling pagina per pagina è in F-201…F-203 (sostituire le stringhe ripetute `rounded-lg bg-white p-4`, `text-2xl font-bold` ecc. con le primitive).
- Invarianti della shell usati dai test: `data-testid="sidebar"`, `"barra-inferiore"`, `"azienda-attiva"` (azienda e sede: barra laterale su desktop, barra in alto su telefono, una sola copia), `"menu-profilo"`, `main#contenuto` con focus al cambio pagina, link "Vai al contenuto". Negli E2E i link del contenuto che hanno lo stesso nome di una voce del menu si cercano dentro `getByRole('main')`.

## Screenshot

`docs/design/f-200/prima/` e `docs/design/f-200/dopo/` (F-200), `docs/design/f-201/dopo/` (F-201), `docs/design/f-247/` (tema scuro, file `*-scuro-*`) (desktop e mobile 360×740), generati da `e2e/test/design-system.spec.ts` (gira con lo schema chiaro e scuro):

```
HACCP_SCREENSHOT_DIR=docs/design/f-200/dopo pnpm --filter @haccp/e2e exec playwright test design-system
```
