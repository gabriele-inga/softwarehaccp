# Ricerche documentate (dal 2026-12-10)

Sostituiscono le domande al consulente (`DOMANDE_CONSULENTE.md` è ora un archivio). Quando una feature ha bisogno di un valore o di una scelta normativa, **prima di implementarla** Claude fa una ricerca online approfondita e la salva qui: `docs/ricerche/F-XXX-<tema>.md`.

## Regole
1. **Fonti primarie prima di tutto:** EUR-Lex (testi consolidati), Gazzetta Ufficiale, Ministero della Salute, EFSA, Garante privacy, siti istituzionali regionali, linee guida di settore validate dal Ministero. Fonti secondarie (associazioni di categoria, manuali pubblicati, articoli) solo a supporto e indicate come tali.
2. **Per ogni valore o regola:** testo della fonte (articolo, allegato, punto), URL, data di consultazione. Niente valori senza fonte.
3. **Dove le fonti non fissano un valore** (frequenze, soglie interne, durate): lo si scrive, e nel software il valore resta **vuoto e configurabile**, oppure è un esempio marcato tale con l'indicazione "prassi, non obbligo".
4. Nel codice i valori presi dalla ricerca stanno in file di dati con il commento `// ESEMPIO – fonte: docs/ricerche/F-XXX-<tema>.md` e restano **configurabili per azienda/sede**.
5. Mai scrivere nell'interfaccia che il software è "certificato", "a norma" o che garantisce la conformità: la responsabilità resta dell'operatore.
6. La ricerca entra nella **stessa PR** della feature e la rivede l'altra persona.

## Formato
```
# F-XXX — <tema> (ricerca del AAAA-MM-GG, corsia A|B)
## Domanda
## Fonti consultate (URL, data, articolo/punto)
## Cosa dicono (citazioni brevi)
## Cosa NON fissano (resta configurabile)
## Scelte per il software (valori di esempio, campi, testi)
## Limiti e punti da far verificare a un professionista prima della pubblicazione
```
