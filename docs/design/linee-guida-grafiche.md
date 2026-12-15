# Registri HACCP — linee guida grafiche

Dicembre 2026. Regole di grafica e di interazione del prodotto, complete di valori, da usare per
tutto ciò che porta il nome Registri HACCP: l'app, la pagina web di presentazione (prodotto,
prezzi, piani), le email, i PDF di accompagnamento.

- **Riferimento visivo:** [`proposta-ux-2026-12/anteprima.html`](proposta-ux-2026-12/anteprima.html)
  (cruscotto, Documenti, telefono). Il risultato finale deve avere quell'aspetto.
- **Fonte dei valori nell'app:** `packages/ui/src/tema.css` (token) e
  [`design-system.md`](design-system.md) (componenti). Se un valore qui e uno nel codice
  divergono, vale il codice e questo file va corretto.
- Direzione scelta da Gabriele il 14/12/2026: **palette blu e vetro satinato «leggero», in stile
  Apple, senza esagerare.**

## 1. Principi

1. **Prima si legge, poi si ammira.** È uno strumento di lavoro: numeri, stati e azioni devono
   essere chiari a colpo d'occhio. Il vetro è un materiale, non una decorazione.
2. **Un solo blu, molte trasparenze.** Tutto il colore viene dalla palette blu; la profondità
   nasce da trasparenze, sfocature e luci, non da colori in più.
3. **Il colore forte è per gli stati.** Verde, giallo e rosso servono solo a dire come sta una
   cosa (nei limiti, attenzione, fuori limite) e sono sempre accompagnati da icona e testo.
4. **Stessa grafica su ogni schermo.** Desktop, telefono e pagina di presentazione usano gli
   stessi materiali, raggi, ombre e caratteri.
5. **Mai promettere la conformità.** Vedi la sezione 13.

## 2. Colori

### 2.1 Palette

| Nome | Hex | RGB | Uso |
|---|---|---|---|
| Frosted Blue | `#97DFF7` | 151 223 247 | Luci dello sfondo e dei banner, icona della voce attiva, pillola attiva nella barra del telefono, pulsante primario nel tema scuro |
| Sky Blue | `#84C7E4` | 132 199 228 | Luci dello sfondo, link e accento nel tema scuro |
| Sky Reflection | `#72B0D1` | 114 176 209 | Dettagli e bordi luminosi |
| Steel Blue | `#5F98BF` | 95 152 191 | Parte alta delle barre dei grafici, bordo delle card al passaggio del mouse, sfumatura dell'avatar |
| Steel Blue 2 | `#4C80AC` | 76 128 172 | Sfumature intermedie. **Mai sotto testo bianco piccolo** (contrasto 4,2:1) |
| Baltic Blue | `#3A6999` | 58 105 153 | Parte bassa della barra laterale, fine dei banner, stati «premuto» |
| Dusk Blue | `#275186` | 39 81 134 | **Colore principale**: pulsanti, link, parte alta della barra laterale, barra in alto del telefono, inizio dei banner, focus |

### 2.2 Colori derivati (stessa tinta)

| Ruolo | Hex | Note |
|---|---|---|
| Testo principale | `#10294A` | Titoli, numeri, testo dei moduli. Su scheda: oltre 12:1 |
| Testo secondario | `#3F5576` | Sottotitoli, descrizioni. Regge anche sulle luci dello sfondo |
| Testo terziario | `#566B8A` | Didascalie, segnaposto. Solo su bianco o scheda |
| Primario premuto | `#1F4372` | Stato al passaggio e alla pressione dei pulsanti primari |
| Fondo pieno di riserva | `#DCEDF8` | Dove la sfumatura non si può usare (email, PDF, stampa) |
| Superficie tenue | `#F1F7FB` | Intestazioni di tabella, righe al passaggio del mouse |
| Bordo | `#D3E1ED` | Divisori dentro le schede |
| Bordo dei controlli | `#6F87A6` | Contorno di campi e selezioni (almeno 3:1) |
| Selezione primaria tenue | `#D5E6F4` | Elemento selezionato, etichette neutre |
| Accento tenue | `#CFEAF8` | Selezione del testo, fondo dell'icona attiva |
| Blu notte | `#0D1A2E` | Barra e fondo del tema scuro, piè di pagina scuro |

### 2.3 Stati (pieni, mai trasparenti)

| Stato | Testo | Fondo | Quando |
|---|---|---|---|
| Nei limiti, fatto, valido | `#0C5132` | `#B4F3C8` | Controllo riuscito, documento valido |
| Attenzione, da fare, in scadenza | `#4F4200` | `#FFE680` | Scadenza vicina, controllo in arrivo |
| Fuori limite, scaduto, mancato | `#8E1022` | `#FECDD3` | Valore fuori limite, non conformità |
| Informazione | `#00466E` | `#C6E6FF` | Note e spiegazioni |
| Neutro | `#27406A` | `#DDE8F2` | Conteggi, categorie |
| Azione critica (emergenza, elimina) | `#FFFFFF` | `#C41230` | Pulsante rosso pieno; al passaggio `#8E1022` |

Ogni stato porta sempre **icona e parola** (✓ nei limiti, ! in scadenza, ✕ fuori limite): mai il
solo colore.

### 2.4 Sfumature

```css
/* Sfondo di pagina: chiarissimo, con tre luci morbide. È ciò che il vetro lascia intravedere. */
--sfondo-pagina:
  radial-gradient(58% 48% at 10% 0%, rgb(151 223 247 / 0.6), transparent 70%),
  radial-gradient(46% 42% at 100% 28%, rgb(132 199 228 / 0.5), transparent 70%),
  radial-gradient(52% 46% at 58% 100%, rgb(95 152 191 / 0.3), transparent 70%),
  linear-gradient(160deg, #f0f9fd, #deeef8 55%, #d3e6f3);

/* Banner e fasce in evidenza: dal Dusk Blue al Baltic Blue. Il testo bianco ci sta sempre sopra. */
--sfumatura-banner: linear-gradient(112deg, #275186 0%, #2d5a90 45%, #3a6999 100%);

/* Luce Frosted Blue in un angolo del banner (pseudo-elemento, mai sotto il testo). */
--luce-banner: radial-gradient(circle, rgb(151 223 247 / 0.62), transparent 66%);

/* Barra laterale: vetro blu. */
--sfumatura-laterale: linear-gradient(180deg, rgb(39 81 134 / 0.95), rgb(47 93 145 / 0.95) 58%, rgb(58 105 153 / 0.95));

/* Marchio e avatar. */
--sfumatura-marchio: linear-gradient(135deg, #97dff7, #5f98bf);
--sfumatura-avatar: linear-gradient(135deg, #5f98bf, #275186);

/* Barre dei grafici e barre di avanzamento. */
--sfumatura-dato: linear-gradient(180deg, #5f98bf, #275186);
```

Regole: le sfumature vanno sempre dal più scuro al più chiaro nella direzione di lettura; il
testo sta sulla parte scura; niente testo a sfumatura.

### 2.5 Tema scuro

Stessi materiali su blu notte. Fondo `#0B1422`, schede `#131F31`, testo `#EDF4FB`, testo
secondario `#ADBED4`, pulsante primario Frosted Blue `#97DFF7` con testo `#0B1F38`, link Sky Blue
`#84C7E4`, barra `#0D1A2E`. Le luci dello sfondo diventano Dusk Blue al 55% e Baltic Blue al 32%;
il bordo luminoso del vetro scende al 9% di bianco.

## 3. Il vetro

| Superficie | Fondo | Sfocatura | Bordo | Ombra | Dove |
|---|---|---|---|---|---|
| **Scheda** | bianco al 72% | nessuna | 1 px interno, bianco all'85% | `0 12px 28px -18px rgb(39 81 134 / 0.4)` | Tutti i blocchi di contenuto, card, tabelle |
| **Barra o pannello fisso** | bianco al 72% | 18 px, saturazione 1,5 | come la scheda | come la scheda | Barra in alto, barra in basso del telefono, intestazioni che restano ferme |
| **Pannello che si apre** | bianco all'86% | 28 px, saturazione 1,6 | come la scheda | `0 24px 48px -16px rgb(16 41 74 / 0.45)` | Menu, pannelli dal basso, finestre |
| **Vetro blu** | sfumatura laterale al 95% | 24 px, saturazione 1,6 | 1 px interno, bianco al 13%, luce in alto al 28% | `0 22px 44px -20px rgb(16 41 74 / 0.6)` | Barra laterale, navigazione del sito su fondo scuro |
| **Vetro scuro** (sui banner) | `rgb(16 41 74 / 0.3)` | 12 px | 1 px interno, bianco al 30% | nessuna | Pulsanti secondari sopra un banner blu |

```css
.scheda {
  background: rgb(255 255 255 / 0.72);
  border-radius: 16px;
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.85),
    0 1px 2px 0 rgb(39 81 134 / 0.06),
    0 12px 28px -18px rgb(39 81 134 / 0.4);
}
.vetro {
  background: rgb(255 255 255 / 0.72);
  -webkit-backdrop-filter: blur(18px) saturate(1.5);
  backdrop-filter: blur(18px) saturate(1.5);
}
```

Regole:

- **La sfocatura si usa solo dove sotto passa del contenuto** (barre fisse, menu, pannelli). Le
  schede stanno sulla sfumatura di pagina: trasparenti sì, sfocate no. Il risultato è lo stesso e
  non pesa sui telefoni.
- **Mai due vetri sfocati uno dentro l'altro.**
- **Campi dei moduli, stati, badge e pulsanti primari restano pieni.**
- Sotto le tabelle fitte la scheda non scende sotto il 72%.
- Se il sistema chiede meno trasparenza (`prefers-reduced-transparency`), o in stampa, tutte le
  superfici tornano piene e la sfocatura va a zero.
- Il vetro ha bisogno di qualcosa dietro: usarlo solo sopra la sfumatura di pagina, un banner o
  un'immagine. Su bianco pieno non serve.

## 4. Caratteri

**Inter** (variabile, licenza OFL), un solo carattere per tutto. Riserva:
`system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`.
Numeri con cifre allineate (`font-variant-numeric: tabular-nums`) in tabelle, indicatori e prezzi.

### 4.1 Scala dell'app

| Ruolo | Dimensione / interlinea | Peso | Spaziatura |
|---|---|---|---|
| Titolo di pagina | 26 / 32 px | 750 | −0,022 em |
| Titolo di banner | 25 / 30 px | 750 | −0,02 em |
| Numero di indicatore | 31 / 34 px | 750 | −0,03 em, cifre allineate |
| Titolo di sezione | 17 / 24 px | 650 | — |
| Titolo di scheda | 15 / 22 px | 680 | — |
| Testo | 14 / 20 px (16 px nei campi su telefono) | 400–520 | — |
| Etichetta, voce di menu | 13,5 px | 520–650 | — |
| Didascalia | 12,5 px | 400 | — |
| Titoletto di gruppo (menu, elenchi) | 10,5–12 px maiuscolo | 700 | +0,08 – +0,11 em |

### 4.2 Scala della pagina di presentazione

Stesso carattere, taglie più grandi; il resto delle regole non cambia.

| Ruolo | Desktop | Telefono | Peso | Spaziatura |
|---|---|---|---|---|
| Titolo principale | 56 / 60 px | 36 / 40 px | 750 | −0,03 em |
| Titolo di sezione | 36 / 42 px | 28 / 34 px | 750 | −0,025 em |
| Titolo di card | 22 / 30 px | 20 / 28 px | 700 | −0,01 em |
| Testo introduttivo | 19 / 30 px | 17 / 27 px | 450 | — |
| Testo | 16 / 26 px | 16 / 26 px | 400 | — |
| Nota | 14 / 22 px | 14 / 22 px | 400 | — |
| Prezzo | 44 / 48 px | 36 / 40 px | 750 | −0,03 em, cifre allineate |

Righe di testo larghe 65–75 caratteri al massimo. Titoli allineati a sinistra o al centro, mai
giustificati. Niente titoletto in maiuscolo sopra i titoli: il titolo regge da solo.

## 5. Forme, spazi e ombre

| Elemento | Raggio |
|---|---|
| Campi, pulsanti, voci di menu, riquadri delle icone | 12 px |
| Schede e card | 16 px |
| Banner, barra laterale, pannelli, finestre, card dei piani | 22 px |
| Etichette di stato, pillole, avatar | completamente arrotondati |

- **Spazi:** multipli di 4 px. Dentro una scheda 16–20 px; tra schede 16 px; tra sezioni dell'app
  24 px; tra sezioni della pagina di presentazione 96 px su desktop e 56 px su telefono.
- **Larghezza del contenuto:** 1320 px al massimo nell'app; 1200 px nella pagina di presentazione,
  con testi a 720 px.
- **Griglia:** 4 colonne di indicatori o card su desktop, 2 su tablet, 1–2 su telefono; distanza
  16 px.
- **Ombre:** sempre morbide, spostate verso il basso e tinte di blu (`rgb(39 81 134 / …)`), mai
  grigie o nere nel tema chiaro. Un solo livello di ombra per le schede, uno più profondo per ciò
  che si apre sopra.
- **Altezze:** pulsanti e campi 36 px su desktop e 48 px su telefono; bersagli al tocco mai sotto
  48 px; barra in alto 56–60 px.

## 6. Icone

- Libreria **lucide**, a tratto: spessore 1,9–2, estremità arrotondate, mai piene.
- Taglie: 18 px nelle voci di menu e nei pulsanti, 20 px nella barra del telefono, 22 px nelle
  card.
- **Riquadro dell'icona:** quadrato arrotondato (38 px, raggio 12 px; 44 px nelle card) con fondo
  tenue e icona nello stesso colore più scuro, con una luce in alto
  (`inset 0 1px 0 rgb(255 255 255 / 0.55)`).

| Riquadro | Fondo | Icona | Per |
|---|---|---|---|
| Azzurro | `rgb(151 223 247 / 0.6)` | `#275186` | Funzioni principali, controlli |
| Acciaio | `rgb(95 152 191 / 0.26)` | `#2F5D93` | Informazioni, magazzino, calendario |
| Ambra | `#FFEDC9` | `#A35207` | Scadenze, cose da guardare |
| Rosso | `#FFE1E6` | `#BE123C` | Non conformità, emergenza |

Il colore del riquadro dice **di che cosa si parla**, non come sta: lo stato lo danno le etichette
della sezione 2.3. Niente emoji al posto delle icone.

### 6.1 Illustrazioni

Aggiunte il 15/12/2026 (F-262) per le card di suggerimento, la guida «Per iniziare» e gli stati
vuoti dell'app. Sono disegni del prodotto, non immagini generiche: oggetti del lavoro quotidiano
(frigorifero e termometro, lavagna dei controlli, documenti, etichetta con QR, scudo del piano,
persone, calendario; dal 15/12/2026, con F-263, anche il modello da copiare, la stampante e il
foglio con la matita).

- **Come sono fatte:** tre livelli «di vetro»: una luce tenue dietro, una lastra arretrata,
  l'oggetto in primo piano con lo stesso tratto delle icone (spessore 2, estremità tonde), più una
  o due scintille Frosted Blue. Niente testi, marchi o personaggi.
- **Colori:** solo la palette blu e le sue trasparenze; verde e giallo compaiono solo dove dicono
  uno stato (una spunta fatta, un giorno in scadenza). Devono funzionare anche nel tema scuro.
- **Dove:** accanto a un testo che dice la stessa cosa, mai da sole; 80–110 px di larghezza.
  Non sostituiscono le icone in menu e pulsanti. Sul sito restano le schermate vere (sezione 10).
- **Quando:** una card di suggerimento compare solo se un dato reale la giustifica e si può
  chiudere; non invita mai a fare qualcosa che la legge non chiede come se fosse un obbligo.

## 7. Componenti

### 7.1 Pulsanti

| Tipo | Aspetto | Uso |
|---|---|---|
| Primario | Fondo `#275186` (sfumatura `#31629A` → `#275186` ammessa), testo bianco, peso 650, luce interna in alto `rgb(255 255 255 / 0.28)`, ombra `0 8px 16px -10px rgb(39 81 134 / 0.9)`; al passaggio `#1F4372` | Una sola azione principale per blocco |
| Secondario | Bianco al 72–80%, testo `#10294A`, bordo interno `rgb(39 81 134 / 0.2)`, luce bianca in alto | Azioni di contorno |
| Su banner, principale | Bianco al 95%, testo `#1F4372` | La prima azione sopra un banner blu |
| Su banner, secondario | Vetro scuro (sezione 3), testo bianco | Le altre azioni sopra un banner |
| Fantasma | Solo testo `#2C4263`, fondo `rgb(39 81 134 / 0.08)` al passaggio | Azioni terziarie, icone |
| Critico | Fondo `#C41230`, testo bianco | Emergenza, eliminazioni |

Stati di ogni pulsante: riposo, passaggio, premuto, focus (contorno 2 px `#275186` staccato di
2 px), disattivato (50% di opacità), in corso (testo «Salvataggio…»).

### 7.2 Campi

Fondo bianco pieno, bordo 1 px `#6F87A6`, raggio 12 px, testo `#10294A`, segnaposto `#566B8A`.
Etichetta sopra il campo, 13,5 px, peso 550. Errore: bordo `#C41230` e messaggio sotto il campo
che dice cosa correggere. Cursore e selezione del testo nella palette (`#275186`, `#CFEAF8`).

**Menu a tendina, caselle e scelte (F-269).** Mai l'aspetto del sistema: restano gli elementi del
browser, disegnati dal design system (`packages/ui/src/controlli.css`).

- **Menu a tendina:** campo come gli altri, freccia a V del colore del testo che si gira quando
  l'elenco è aperto. L'elenco è un pannello che si apre (sezione 3): bianco
  all'86% con sfocatura, raggio 16 px, 6 px di margine interno, voci con raggio 10 px alte 48 px
  su telefono e 40 su desktop, voce scelta in `#275186` semigrassetto con la spunta a destra,
  voce attiva su `#D5E6F4`, gruppi con titolo grigio-blu e divisore. Compare in 150–200 ms
  scendendo di 4 px. Dove il browser non permette di disegnare l'elenco (Safari, Firefox) resta
  quello del sistema, con il campo chiuso uguale.
- **Selettore dell'azienda:** come quello del negozio di Shopify: sigla dell'azienda in un
  riquadro bianco 32 px con raggio 8 px, ragione sociale semigrassetto su una riga, sede sotto
  allineata al nome; nell'elenco ogni azienda con la sigla e il ruolo.
- **Caselle e scelte:** 20 px, bordo 1,5 px `#6F87A6`, raggio 6 px (cerchio per le scelte),
  accese con fondo `#275186` e segno bianco (spunta, trattino o pallino); al passaggio sulla riga
  il bordo diventa `#2C4263`; focus come i pulsanti. L'area da toccare è tutta la riga
  dell'etichetta, alta 48 px.
- **Interruttore** (solo per un sì/no che vale subito): 40×24 px, pallino che scorre a destra,
  fondo `#275186` quando acceso.
- **Campo file:** il pulsante «Scegli file» è un pulsante secondario.
- **Data e ora:** icona del calendario o dell'orologio nella palette; il calendario che si apre
  resta del sistema.

### 7.3 Schede e card

- **Scheda di contenuto:** vetro della sezione 3, intestazione con icona, titolo 15 px e
  collegamento a destra, divisori `rgb(39 81 134 / 0.09)`.
- **Indicatore:** riquadro dell'icona con etichetta, numero grande, riga di dettaglio; al massimo
  una barra di avanzamento alta 6 px.
- **Card di categoria** (Documenti, funzioni del prodotto): riquadro dell'icona da 44 px, titolo
  14,5 px, riga di dettaglio, eventuale etichetta di stato. Al passaggio: si alza di 2 px, bordo
  Steel Blue, fondo all'86%.
- Niente card dentro card.

### 7.4 Navigazione

- **Barra laterale (desktop, 284 px):** vetro blu staccato dal bordo di 12 px, raggio 22 px.
  Marchio in alto, riquadro «Azienda attiva», voci raggruppate in sezioni con titoletto in
  maiuscolo Frosted Blue all'82%. Voce: 35 px, raggio 11 px, icona a sinistra, testo `#E3EEF8`.
  Voce attiva: fondo bianco al 18%, bordo bianco al 20%, icona Frosted Blue, testo bianco.
- **Barra in alto:** vetro bianco, raggio 18 px, staccata dai bordi. Ricerca a sinistra (campo
  largo con «Ctrl K»), a destra emergenza, ispezione, notifiche e l'utente (avatar, nome, ruolo).
- **Menu del profilo:** pannello che si apre (sezione 3), largo 316 px, raggio 18 px; su telefono
  esce dal basso con il fondo velato `rgb(16 41 74 / 0.38)`.
- **Telefono:** barra in alto in vetro blu con un solo riquadro azienda e sede; barra in basso in
  vetro bianco a cinque voci, etichette su due righe quando servono, voce attiva con pillola
  Frosted Blue.
- **Schede a segmenti** (Oggi / 7 giorni / 30 giorni): fondo `rgb(39 81 134 / 0.11)`, segmento
  attivo bianco al 95% con ombra leggera.

### 7.5 Tabelle ed elenchi

Intestazione in maiuscolo 11,5 px su fondo bianco al 38–60%, righe alte almeno 44 px, divisori
tenui, riga al passaggio con fondo superficie tenue al 70%. Stato sempre come etichetta nella sua
colonna. Su telefono le righe diventano schede.

**Barra strumenti (F-270).** Sopra un elenco una sola striscia di vetro, 44 px su desktop e 52 sul
telefono: ricerca e filtri a sinistra, azioni come pulsanti a icona a destra (36 px su desktop, 48
sul telefono), gruppi divisi da una linea `rgb(39 81 134 / 0.15)`. Ogni icona ha un suggerimento con
nome e una riga, su fondo `#10294A` pieno. Mai una scheda intera per caricare, scaricare o filtrare.

**Pannello laterale (F-270).** I moduli «Nuovo …» si aprono da destra, staccati dal bordo di 12 px,
raggio 22 px, 520 px di larghezza (fino a 880 su due colonne); sul telefono salgono dal basso a tutto
schermo. Titolo e azioni fermi, scorre solo il contenuto. Se ci sono dati non salvati la chiusura
chiede conferma dentro il pannello.

### 7.6 Banner

Sfumatura banner, raggio 22 px, testo bianco, una luce Frosted Blue in un angolo, luce interna in
alto `rgb(255 255 255 / 0.25)`, ombra `0 20px 38px -20px rgb(39 81 134 / 0.85)`. Titolo, una riga
di testo, poi le azioni. Un solo banner per pagina.

## 8. Movimento

- Durata 150–250 ms, andamento in uscita (`cubic-bezier(0.16, 1, 0.3, 1)`).
- Si muovono solo le cose che cambiano stato: card che si alzano di 1–2 px al passaggio, menu e
  pannelli che compaiono con dissolvenza e 8 px di spostamento, avvisi che entrano dall'alto.
- Niente animazioni all'apertura della pagina nell'app. Nella pagina di presentazione è ammessa
  una sola comparsa per sezione mentre si scorre, breve.
- Con `prefers-reduced-motion` restano solo le dissolvenze.

## 9. Accessibilità

- Testo e segnaposto almeno 4,5:1 sul fondo reale; testi grandi e bordi dei controlli almeno 3:1.
- Bianco solo su Dusk Blue (8:1) e Baltic Blue (5,7:1).
- Focus sempre visibile: contorno 2 px `#275186` (Sky Blue `#84C7E4` nel tema scuro).
- Mai un'informazione affidata al solo colore.
- Bersagli al tocco di almeno 48 px su telefono.
- Rispettare «meno trasparenza» e «meno movimento» del sistema.

## 10. Applicazione alla pagina di presentazione

Stessi materiali dell'app: chi arriva dal sito e apre il programma deve riconoscerlo.

| Sezione | Come si costruisce |
|---|---|
| Navigazione | Barra in vetro bianco fissa in alto, raggio 18 px, staccata dai bordi: marchio a sinistra, voci al centro, «Accedi» fantasma e un pulsante primario a destra. Su telefono: marchio, pulsante primario e menu a pannello |
| Apertura | Sfondo di pagina con le tre luci. Titolo principale `#10294A`, testo introduttivo `#3F5576`, un pulsante primario e uno secondario. Accanto o sotto, una schermata vera del prodotto dentro una cornice di vetro con raggio 22 px e ombra profonda |
| Funzioni | Griglia di card di categoria (sezione 7.3) a 3 colonne: riquadro dell'icona, titolo, due righe di testo. Sei–nove card al massimo |
| Come funziona | Tre passi affiancati, ognuno con una schermata vera e una frase. I numeri dei passi sono ammessi perché indicano una sequenza |
| Per chi è | Card per ruolo (titolare, responsabile HACCP, dipendente, consulente) con ciò che ognuno fa nel programma |
| Prezzi e piani | Card dei piani con raggio 22 px in vetro bianco; **il piano consigliato** è l'unico con fondo a sfumatura banner e testo bianco, con pulsante «su banner, principale». Prezzo con cifre allineate, periodo in testo secondario, elenco delle funzioni con spunta `#0C5132` (Frosted Blue sul piano consigliato). Scelta mensile/annuale con le schede a segmenti |
| Domande frequenti | Elenco a comparsa dentro una scheda di vetro; una domanda aperta alla volta |
| Invito finale | Banner (sezione 7.6) a tutta larghezza del contenuto, con titolo, una riga e un solo pulsante bianco |
| Piè di pagina | Fondo blu notte `#0D1A2E` pieno, testo `#C7D5E6`, link bianchi; qui niente vetro |

Regole in più per il sito:

- **Schermate vere del prodotto**, non illustrazioni generiche. Dati di esempio, mai dati reali.
- Un solo pulsante primario visibile per schermata.
- Prezzi, nomi dei piani e funzioni incluse si scrivono solo quando sono decisi: questo documento
  non li stabilisce.
- Le luci dello sfondo si possono spostare da sezione a sezione, ma restano tre al massimo e mai
  sotto un testo lungo.

## 11. Variabili pronte

```css
:root {
  /* palette */
  --blu-ghiaccio: #97dff7;
  --blu-cielo: #84c7e4;
  --blu-riflesso: #72b0d1;
  --blu-acciaio: #5f98bf;
  --blu-acciaio-2: #4c80ac;
  --blu-baltico: #3a6999;
  --blu-crepuscolo: #275186;

  /* testo e superfici */
  --testo: #10294a;
  --testo-secondario: #3f5576;
  --testo-terziario: #566b8a;
  --primario: #275186;
  --primario-premuto: #1f4372;
  --fondo-pieno: #dcedf8;
  --superficie: #ffffff;
  --superficie-tenue: #f1f7fb;
  --bordo: #d3e1ed;
  --bordo-controllo: #6f87a6;
  --blu-notte: #0d1a2e;

  /* stati */
  --ok: #0c5132;
  --ok-fondo: #b4f3c8;
  --attenzione: #4f4200;
  --attenzione-fondo: #ffe680;
  --critico: #8e1022;
  --critico-fondo: #fecdd3;
  --critico-pieno: #c41230;

  /* vetro */
  --vetro-scheda: rgb(255 255 255 / 0.72);
  --vetro-pannello: rgb(255 255 255 / 0.86);
  --vetro-bordo: rgb(255 255 255 / 0.85);
  --vetro-sfocatura: 18px;
  --vetro-sfocatura-forte: 28px;
  --ombra-scheda: 0 12px 28px -18px rgb(39 81 134 / 0.4);
  --ombra-pannello: 0 24px 48px -16px rgb(16 41 74 / 0.45);

  /* forme */
  --raggio-controllo: 12px;
  --raggio-scheda: 16px;
  --raggio-pannello: 22px;

  /* carattere */
  --carattere: 'Inter Variable', system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
}
```

Le sfumature sono nella sezione 2.4.

## 12. Da fare e da non fare

| Sì | No |
|---|---|
| Blu della palette e loro trasparenze | Altri colori di marca (verde petrolio, viola, arancione) |
| Vetro sopra la sfumatura di pagina o un banner | Vetro su bianco pieno, o sfocature una dentro l'altra |
| Testo bianco su Dusk Blue e Baltic Blue | Testo bianco su Steel Blue o più chiaro |
| Stati pieni con icona e parola | Stati trasparenti o solo colorati |
| Ombre morbide tinte di blu | Ombre nere, ombre dure senza sfumatura, aloni colorati |
| Un pulsante primario per blocco | File di pulsanti tutti uguali |
| Icone lucide a tratto | Emoji, icone piene, stili mescolati |
| Titoli che reggono da soli | Titoletti in maiuscolo sopra i titoli, testo a sfumatura |
| Angoli 12, 16 e 22 px | Angoli vivi o raggi a caso |
| Schermate vere con dati di esempio | Illustrazioni generiche, dati reali di clienti |

## 13. Parole

- Italiano semplice, frasi brevi, il «tu». I pulsanti dicono l'azione («Registra un controllo»,
  «Carica un documento»).
- Gli errori dicono che cosa è successo e come rimediare.
- **Mai scrivere** che il software è «certificato HACCP», «conforme», «a norma», o che
  «garantisce» la conformità. Vale per l'app, per il sito, per i prezzi e per ogni materiale.
- Formula corretta: *Registri HACCP supporta il lavoro dell'azienda e del consulente; non è
  «certificato HACCP» e non garantisce la conformità normativa.*
- Limiti, temperature e frequenze mostrati come esempio vanno sempre indicati come **valori di
  esempio**, da definire con il consulente.
