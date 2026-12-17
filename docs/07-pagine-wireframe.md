# 07 — Struttura pagine e wireframe testuali

## Linee guida UI
- **Mobile-first** (360 px), tablet in cucina (768–1024 px, anche in orizzontale), desktop per consulente e admin.
- Colori neutri (grigi caldi, bianco); stati: **verde** = ok/eseguito, **giallo** = in scadenza/da fare a breve/attenzione, **rosso** = fuori limite/mancato/NC aperta. Ogni stato ha anche **icona e testo** (✓, !, ✕) per daltonici e contrasto AA.
- Target touch ≥ 48 px, testo base 16 px (18 px sul tablet cucina), tastierino numerico nativo (`inputmode="decimal"`, virgola italiana).
- Verifica automatica (F-088, `e2e/test/accessibilita.spec.ts`): axe-core WCAG 2.1 A/AA nel browser vero (contrasto compreso) sulle pagine principali, bersagli toccabili ≥ 48 px su mobile (esclusi i link dentro il testo), tabelle scorrevoli raggiungibili da tastiera, "Vai al contenuto" come primo Tab, focus visibile, compilazione possibile senza mouse; a ogni cambio di pagina nell'app il focus va al contenuto (`<main>`).
- Barra inferiore su mobile (max 5 voci), sidebar su desktop. Il selettore **azienda/sede** è sempre visibile in alto.
- Stato offline: banner "Sei offline – N registrazioni da sincronizzare".
- Nessuna dicitura "certificato HACCP" / "conforme garantito".

## Mappa pagine (route)
```
/accedi (con il passo "Inserisci il codice che ti abbiamo inviato via email" se il ruolo lo richiede, F-236), /registrati, /recupero-password, /invito/:token
/dispositivo                      → scelta utente + PIN (tablet condiviso)
/clienti                          → [Consulente] I miei clienti
/t/:t/                            → Dashboard (per ruolo)
/t/:t/oggi                        → Controlli di oggi (operatore)            [sede]
/t/:t/compila/:puntoControllo     → Form di compilazione (anche da QR)
/t/:t/registri                    → Storico registrazioni, filtri, dettaglio versioni
/t/:t/nc, /t/:t/nc/:id            → Non conformità
/t/:t/piano, /t/:t/piano/:v/...   → Piano HACCP (sezioni, fasi, pericoli, CCP/CP, revisioni)
/t/:t/documenti, /t/:t/documenti/:id
/t/:t/formazione                  → Attestati per addetto
/t/:t/manutenzioni                → Attrezzature, piani, interventi
/t/:t/scadenze                    → Vista unificata
/t/:t/export                      → Export e pacchetto ispezione
/t/:t/notifiche
/t/:t/impostazioni/{azienda,sedi,persone,permessi,dispositivi,registri,punti-controllo,gravita,notifiche,categorie-documenti,riferimenti-normativi}
/t/:t/audit                       → Registro attività
/profilo, /guida, /clienti, /crea-azienda → Finestra sopra l'ultima azienda usata (F-270); pagina a sé senza azienda
/privacy, /termini                → Pubbliche; da dentro si aprono in una finestra dalle Impostazioni
```

## W-01 Controlli di oggi (operatore, mobile/tablet)
```
┌──────────────────────────────────────┐
│ Trattoria da Esempio ▾  Via Roma 1 ▾ │
│ Ciao Ahmed · mar 15 ott         [⎋]  │
├──────────────────────────────────────┤
│  [ 📷  Scansiona QR ]                 │  ← pulsante primario, grande
├──────────────────────────────────────┤
│ DA FARE ORA (3)                       │
│ ! Frigo latticini   08:00–10:00   ›   │  giallo
│ ! Frigo carni       08:00–10:00   ›   │
│ ! Pulizia piani lavoro  entro 11:00 › │
│ MANCATI (1)                           │
│ ✕ Congelatore 1   ieri 16:00      ›   │  rosso → inserimento tardivo
│ FATTI OGGI (5)                  ▾     │
│ ✓ Cella verdure   08:04  3,1 °C       │  verde
├──────────────────────────────────────┤
│ A EVENTO:  [+ Ricevimento merci]      │
│            [+ Non conformità]         │
├──────────────────────────────────────┤
│  Oggi   Registri   NC   Documenti  ☰ │
└──────────────────────────────────────┘
```

## W-02 Compilazione rapida (temperatura)
```
┌──────────────────────────────────────┐
│ ← Frigo latticini · Cucina            │
│ Limiti impostati: min 0 · max 4 °C    │  ← dal punto di controllo (ESEMPIO)
├──────────────────────────────────────┤
│           ┌───────────────┐           │
│           │     3,5  °C   │  ✓ Nei limiti (verde)
│           └───────────────┘           │
│   [7] [8] [9]                         │
│   [4] [5] [6]      [±]                │
│   [1] [2] [3]      [,]                │
│       [0]          [⌫]                │
│ Note (facoltative) ________________   │
│ [📷 Foto]                             │
│ ┌──────────────────────────────────┐  │
│ │           CONFERMA               │  │  ← 1 tap
│ └──────────────────────────────────┘  │
└──────────────────────────────────────┘
Fuori limite → il riquadro diventa rosso "✕ Fuori limite (max 4)" e compare, obbligatorio:
│ Azione correttiva: (•) Spostato il prodotto in altro frigo            │
│                    ( ) Regolato il termostato  ( ) Altro: ______      │
│ ⚠ Verrà aperta una non conformità e avvisato il responsabile          │
Configurazione mancante → "Questo controllo non ha ancora limiti definiti dal consulente": si può registrare, ma senza valutazione automatica.
```

## W-03 Dashboard responsabile / admin
```
┌──────────────────────────────────────────────────────────────┐
│ Dashboard · Via Roma 1 ▾ · Periodo: Oggi | 7 gg | 30 gg      │
├──────────────┬──────────────┬──────────────┬─────────────────┤
│ ✓ Eseguiti   │ ✕ Mancati    │ ! NC aperte  │ ✕ Fuori limite  │
│   38 / 40    │    2         │    1 (1 alta)│    1 oggi       │
├──────────────┴──────────────┴──────────────┴─────────────────┤
│ Indice di completamento controlli (30 gg)  95 %  ▁▂▃▅▆▇▇▆▇█  │
├──────────────────────────────────────────────────────────────┤
│ IN SCADENZA (30 gg)                                           │
│ ! Contratto disinfestazione         12/11   Documenti      ›  │
│ ! Attestato alimentarista – Ahmed   20/11   Formazione     ›  │
│ ! Manutenzione abbattitore          05/11   Manutenzioni   ›  │
├──────────────────────────────────────────────────────────────┤
│ NON CONFORMITÀ APERTE                                         │
│ ✕ NC-2026-0042 Frigo carni 8,9 °C · alta · Giulia · 1 g    ›  │
├──────────────────────────────────────────────────────────────┤
│ ⚠ Configurazione incompleta: 2 punti di controllo senza limiti│
└──────────────────────────────────────────────────────────────┘
Nota a piè di pagina: "Gli indicatori misurano il completamento dei controlli configurati, non la conformità normativa."
```

## W-04 I miei clienti (consulente)
```
┌──────────────────────────────────────────────────────────┐
│ I miei clienti (38)     🔍 Cerca…   Filtro: Tutti ▾       │
├──────────────────────────────────────────────────────────┤
│ ✕ Pizzeria Esempio      2 sedi  Mancati 6 · NC 3      ›  │
│ ! Trattoria da Esempio  1 sede  Mancati 2 · NC 1      ›  │
│ ✓ Bar Centrale Esempio  1 sede  tutto in ordine        ›  │
│ ⚙ Gastronomia Nuova     da configurare (5 punti)      ›  │
└──────────────────────────────────────────────────────────┘
```

## W-05 Dettaglio non conformità
```
NC-2026-0042 · ✕ Aperta · Gravità: alta                    [Cambia stato ▾]
Frigo carni · Cucina · rilevata 15/10 11:45 da Ahmed (automatica)
Valore 8,9 °C (limite max 4 °C – ESEMPIO)
Azione immediata: Spostato il prodotto in cella       [📷 foto 1]
──────────────────────────────────────────────
Responsabile: [Giulia ▾]     Scadenza azione: [16/10]
Causa:              [__________________________]
Azione correttiva:  [__________________________]
Verifica efficacia: ( ) Efficace  ( ) Non efficace   Note [____]
[Salva]     [Chiudi NC – richiede firma]
──────────────────────────────────────────────
Storico: 11:45 creata (sistema) · 12:10 assegnata a Giulia · …
```

## W-06 Piano HACCP
```
Piano HACCP – Trattoria da Esempio   Versione 2 · ✓ In vigore dal 01/10  [Nuova revisione]
Tab: Sezioni | Fasi di processo | Pericoli | CCP/CP | Riferimenti | Revisioni
Fasi:  1 Ricevimento → 2 Stoccaggio → 3 Preparazione → 4 Cottura → 5 Abbattimento → …
       [Diagramma allegato: diagramma.pdf]
CCP/CP: CCP-1 Cottura · limiti: definiti dal consulente · monitoraggio: … · collegato a: 2 punti di controllo
Revisioni: v1 superata (firma G. Bianchi 01/03) · v2 in vigore (01/10) · [Confronta]
```

## W-07 Documenti
```
Documenti   [+ Carica]    Categoria ▾  Sede ▾  Stato scadenza ▾   🔍
│ 📄 Contratto disinfestazione  v3  Aziendale  ! scade 12/11   ›  │
│ 📄 Analisi acqua 2026         v1  Via Roma 1 ✓               ›  │
Dettaglio: versioni (v1, v2, v3 con autore e data) · [Carica nuova versione] · [Approva] · [Scarica]
```

## W-08 Impostazioni punto di controllo (consulente)
```
Punto di controllo: Frigo latticini      Sede: Via Roma 1   Locale: Cucina
Modello: Temperatura frigoriferi (v2)    Attrezzatura: Frigo 2 porte #A12
Limiti  (da definire dal consulente HACCP)
  Temperatura:  min [   ] °C   max [   ] °C
Frequenza:  (•) Ricorrente: [Ogni giorno] alle [08:00] [16:00]  finestra [120] min
            ( ) A evento
Azioni correttive predefinite:  [+ Aggiungi]  • … • …
[✓] Apri automaticamente una NC se fuori limite    Gravità: [alta ▾]
Collegato a CCP/CP del piano: [nessuno ▾]
[Salva]   [Stampa etichetta QR]
```

## W-09 Tablet condiviso: scelta utente
```
Trattoria da Esempio · Via Roma 1
Chi sei?
[ Ahmed ]  [ Giulia ]  [ Luca ]  [ Sara ]
PIN: ● ● ● ○        [1][2][3] … [0] [⌫]
```
