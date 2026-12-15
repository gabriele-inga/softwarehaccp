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
| Ombre | `--shadow-scheda` · `--shadow-pulsante` · `--shadow-pulsante-scuro` · `--shadow-voce-attiva` | Schede, pulsanti, voce di menu attiva |
| Testo | `--text-titolo-pagina` 26/32, peso 750 · `--text-titolo-sezione` 17/24 semibold · F-262: `--text-titolo-banner` 25/30, `--text-indicatore` 31/34 (numeri, con `tabular-nums`), `--text-titolo-scheda` 15/22 | `text-titolo-pagina`, `text-titolo-sezione`, `text-titolo-banner`, `text-indicatore`, `text-titolo-scheda`. Mai insieme a un colore del testo dentro `classi()`: tailwind-merge li scambia per colori e ne toglie uno |
| Dati (F-262) | `dato-alto` #5f98bf · `dato-basso` #275186 (tema scuro #97dff7 · #5f98bf) | Barre dei grafici (`fill` a sfumatura dall'alto al basso), barre di avanzamento (`bg-linear-to-r from-dato-alto to-dato-basso`), bordo delle card al passaggio |
| Movimento (F-262) | `--ease-uscita` · `--animate-comparsa` (220 ms, 8 px) · `--animate-dissolvenza` | `ease-uscita` nelle transizioni; `animate-comparsa motion-reduce:animate-dissolvenza` per ciò che compare dopo una scelta (mai all'apertura della pagina) |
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

## Tema scuro (F-247)

- **Token:** in `tema.css` il blocco `:root[data-tema='scuro']` (solo `@media screen`: la stampa resta chiara, come i PDF) ridefinisce **ogni** token di colore e le variabili delle ombre e del vetro (F-260: blu notte della stessa tinta, primario Frosted Blue). Le utility Tailwind leggono le variabili, quindi le pagine non cambiano: niente `dark:` sparsi. Nel tema scuro il pulsante primario è chiaro; i toni restano verde/giallo/rosso/blu con testo chiaro su fondo scuro tenue.
- **Preferenza:** Chiaro · Scuro · Come il sistema, nel profilo (`componenti/SceltaTema.tsx`), salvata **su questo dispositivo** (`localStorage`, chiave `haccp.tema`; "Come il sistema" = nessun valore). Logica in `apps/web/src/tema.ts`: segue i cambi del sistema e le altre schede.
- **Niente lampo:** `apps/web/public/tema-iniziale.js`, script classico e sincrono nell'`<head>` (la CSP non ammette script inline), mette `data-tema` su `<html>` e aggiorna `<meta name="theme-color">` (chiaro `#275186`, scuro `#0d1a2e`) prima del primo disegno.
- **Carta:** ciò che riproduce un foglio o va letto da una macchina (anteprime di etichette, QR, firma disegnata) usa la classe `tema-chiaro`, che rimette i valori chiari sul sottoalbero.
- **Regola:** niente classi della tavolozza Tailwind (`bg-white`, `text-gray-600`…) né colori esadecimali nei componenti: lo vieta `apps/web/src/tema.test.tsx`. Per l'SVG usare `fill-*`/`stroke-*` con i token.
- **Verifica:** `e2e/test/accessibilita.spec.ts` esegue axe (contrasto compreso) sulle pagine principali in entrambi i temi, desktop e mobile; `e2e/test/tema.spec.ts` prova preferenza, assenza di lampo e stampa.

## Primitive (`@haccp/ui`)

| Componente | Quando usarlo |
|---|---|
| `Pulsante` (`variante`: primario · secondario · fantasma · critico; `dimensione`: normale · grande · compatto; `asChild` per i link) | Ogni azione. Un solo primario per blocco |
| `IndicatoreStato` (`stato`: ok · attenzione · critico) | Stati HACCP: **sempre simbolo + testo** |
| `Badge` (`tono`, `icona` facoltativa) | Categorie e conteggi (bozza, in scadenza…), non gli stati HACCP |
| `Scheda` (`spaziatura`: normale · nessuno), `IntestazioneScheda` (titolo h2/h3, descrizione, azioni) | Ogni blocco di contenuto |
| `ContenitorePagina` (`larghezza`: stretta 672 · normale 896 · larga 1152 px), `IntestazionePagina` (h1, sottotitolo, azioni, indietro, accessori) | Struttura di ogni pagina |
| `CampoTesto`, `Selezione`, `AreaTesto` (`errore`), `classiControllo()` | Controlli dei moduli; etichetta ed errore collegati da chi li usa (vedi `componenti/Campo.tsx`) |
| `Avviso` (`tono`: info · attenzione · critico · successo; `role` facoltativo) — F-201 | Riquadri di messaggio (limiti, valori di esempio, errori, esiti) con simbolo + testo; `AvvisoErrore` e `AvvisoOk` lo usano |
| `ElencoRighe` + `classiRigaElenco` — F-201 | Elenchi cliccabili dentro `Scheda spaziatura="nessuno"`: righe ≥ 48 px separate da divisori (Oggi, schede mobile dei registri) |
| `classiTabella` (`tabella`, `intestazione`, `cellaIntestazione`, `riga`, `cella`) — F-201 | Tabelle dei dati su desktop, dentro `Scheda spaziatura="nessuno"` |
| `RiquadroIcona` (`colore`: azzurro · acciaio · ambra · rosso; `dimensione`: piccolo 32 · normale 38 · grande 44 px) — F-262 | Icona lucide in un quadrato arrotondato dal fondo tenue. Il colore dice **di che cosa si parla** (controlli, magazzino e calendario, scadenze, non conformità), non come sta: lo stato resta a `IndicatoreStato` |
| `Segmenti` (`etichetta`, `opzioni`, `valore`, `onCambia`) — F-262 | Scelta di una vista tra poche (Oggi · 7 giorni · 30 giorni): gruppo di pulsanti `aria-pressed`, 48 px su telefono |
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
