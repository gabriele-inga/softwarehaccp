# Design system (F-200)

Fonte dei token: `packages/ui/src/tema.css` (Tailwind v4, blocco `@theme`). Primitive: `packages/ui/src/` (export da `@haccp/ui`). Stili di base: `apps/web/src/stili.css`.

## Direzione visiva

Gestionale chiaro e denso, nello stile dei pannelli di amministrazione moderni (riferimento di **direzione**, non di asset: nessun logo, icona, font o testo di terzi; icone lucide, font Inter con licenza OFL):

- sfondo grigio chiaro, contenuti su **schede bianche** con ombra leggera e raggio 12 px;
- **barra superiore scura** a tutta larghezza (nome, azienda/sede, ispezione, notifiche);
- **sidebar grigia** su desktop, voce attiva su bianco con ombra e icona nel colore d'accento; "Altro" in fondo;
- **pulsante primario scuro**, secondario bianco con bordo "in rilievo"; compatti su desktop (36 px);
- **badge colorati** saturi-tenui che staccano dal bianco;
- su mobile: tutto ≥ 48 px (docs/07, F-088), barra inferiore con l'icona attiva in una pillola colorata.

## Token

| Gruppo | Token (`--color-*` salvo dove indicato) | Uso |
|---|---|---|
| Superfici | `sfondo` #f1f1f1 · `superficie` #fff · `superficie-tenue` #f7f7f7 · `laterale` #ebebeb · `bordo` #e3e3e3 · `bordo-controllo` #8a8a8a | Pagina, schede, sidebar, divisori, bordi di input (≥ 3:1) |
| Barra | `barra` #1a1a1a · `barra-tenue` #303030 · `barra-bordo` · `barra-testo` #fff · `barra-testo-tenue` #d4d4d4 | Barra superiore e i suoi controlli |
| Neutri | `neutro-50…900` | Testi (`neutro-900` principale, `neutro-600/700` secondario) |
| Primario | `primario` #303030 · `primario-scuro` · `primario-testo` · `primario-tenue` | Pulsante primario, selezioni |
| Accento | `accento` #0f766e · `accento-scuro` · `accento-tenue` | Marchio, focus, voce attiva, link |
| Toni badge | `tono-{successo,attenzione,critico,info,neutro}` + `-sfondo`; `tono-critico-forte` | `Badge`, pulsante `critico` |
| Stati HACCP | `stato-{ok,attenzione,critico}` + `-sfondo` | `IndicatoreStato` (= toni successo/attenzione/critico) |
| Raggi | `--radius-sm` 6 · `md` 8 · `lg` 12 · `xl` 16 px | Controlli `rounded-md`, schede e pulsanti `rounded-lg` |
| Ombre | `--shadow-scheda` · `--shadow-pulsante` · `--shadow-pulsante-scuro` · `--shadow-voce-attiva` | Schede, pulsanti, voce di menu attiva |
| Testo | `--text-titolo-pagina` 24/32 bold · `--text-titolo-sezione` 17/24 semibold | `text-titolo-pagina`, `text-titolo-sezione` |
| Altezze | `--spacing-tocco` 48 px · `--spacing-controllo` 36 px · `--spacing-barra` 56 px | `min-h-tocco` (mobile), `md:min-h-controllo`, barra |

Tutte le coppie testo/sfondo hanno contrasto AA ≥ 4,5:1 e i bordi/focus ≥ 3:1, in entrambi i temi: lo verifica `packages/ui/src/tema.test.ts`. Un token nuovo va aggiunto lì e nel blocco del tema scuro.

F-247: `tono-critico-forte-hover` e `tono-critico-forte-testo` (pulsante `critico`, contatore della campanella).

## Tema scuro (F-247)

- **Token:** in `tema.css` il blocco `:root[data-tema='scuro']` (solo `@media screen`: la stampa resta chiara, come i PDF) ridefinisce **ogni** token di colore e le ombre. Le utility Tailwind leggono le variabili, quindi le pagine non cambiano: niente `dark:` sparsi. Nel tema scuro il pulsante primario è chiaro; i toni restano verde/giallo/rosso/blu con testo chiaro su fondo scuro tenue.
- **Preferenza:** Chiaro · Scuro · Come il sistema, nel profilo (`componenti/SceltaTema.tsx`), salvata **su questo dispositivo** (`localStorage`, chiave `haccp.tema`; "Come il sistema" = nessun valore). Logica in `apps/web/src/tema.ts`: segue i cambi del sistema e le altre schede.
- **Niente lampo:** `apps/web/public/tema-iniziale.js`, script classico e sincrono nell'`<head>` (la CSP non ammette script inline), mette `data-tema` su `<html>` e aggiorna `<meta name="theme-color">` (chiaro `#0f766e`, scuro `#0a0a0a`) prima del primo disegno.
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
- Mobile: bersagli ≥ 48 px; le riduzioni di altezza solo con prefisso `md:`.
- Le pagine esistenti prendono già sfondo, font, controlli e focus dagli stili di base; il restyling pagina per pagina è in F-201…F-203 (sostituire le stringhe ripetute `rounded-lg bg-white p-4`, `text-2xl font-bold` ecc. con le primitive).
- Invarianti della shell usati dai test: `data-testid="sidebar"` e `"barra-inferiore"`, `main#contenuto` con focus al cambio pagina, link "Vai al contenuto".

## Screenshot

`docs/design/f-200/prima/` e `docs/design/f-200/dopo/` (F-200), `docs/design/f-201/dopo/` (F-201), `docs/design/f-247/` (tema scuro, file `*-scuro-*`) (desktop e mobile 360×740), generati da `e2e/test/design-system.spec.ts` (gira con lo schema chiaro e scuro):

```
HACCP_SCREENSHOT_DIR=docs/design/f-200/dopo pnpm --filter @haccp/e2e exec playwright test design-system
```
