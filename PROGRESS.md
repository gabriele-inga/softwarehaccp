# PROGRESS.md — Diario delle iterazioni

## 2026-09-29 — Fase 1 completata (progettazione e backlog)
- Fatto: `DOMANDE_CONSULENTE.md` (25 normative, 13 tecniche, 7 di business); documenti `docs/01…11`; backlog completo in `FEATURES.md` (118 feature: Fase 0 = 16, MVP = 77, Pro = 16, Enterprise = 9); comandi previsti in `CLAUDE.md`. Nessun codice applicativo.
- Decisioni: stack TypeScript (React + Vite PWA, Fastify, PostgreSQL 16 + Drizzle, pnpm monorepo) — Q-101; multi-tenant a schema condiviso + RLS fail-closed — Q-102; Better Auth self-hosted + 2FA + PIN su tablet condiviso — Q-103; self-hosting su un computer sempre acceso con Docker Compose, portabile su VPS UE, backup off-site obbligatorio — Q-104; offline base nell'MVP — Q-105; modello a due livelli (azienda = tenant, consulente multi-azienda) — Q-201. Tutti i valori HACCP sono configurabili e i template sono solo strutturali. Una feature è `[!]` solo se richiede una scelta normativa non presa (regola in testa a `FEATURES.md`).
- Problemi / debito tecnico: sulla macchina di sviluppo **Docker e pnpm non sono installati** (Q-112): servono per F-001/F-002. `loop.sh` consente solo npm/npx/pnpm/git: per i test su Postgres va aggiunto `Bash(docker *)`. Le 24 domande normative restano aperte (si procede con i default); 16 feature bloccate `[!]`.
- Prossima feature suggerita: F-001
