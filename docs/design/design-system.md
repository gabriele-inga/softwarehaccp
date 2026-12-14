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
| Testo | `--text-titolo-pagina` 26/32, peso 750 · `--text-titolo-sezione` 17/24 semibold | `text-titolo-pagina`, `text-titolo-sezione` |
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
