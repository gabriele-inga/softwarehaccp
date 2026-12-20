# Skill di Claude Code

Skill di progetto caricate automaticamente da Claude Code (una cartella per skill, con `SKILL.md`).

## Importate da ECC (everything-claude-code)

- Fonte: <https://github.com/affaan-m/everything-claude-code>, cartella `skills/`
- Commit: `58749dcbb288910eafe63fe521fe4180beb05596` (2026-12-20)
- Licenza: MIT, testo in [`LICENSE-ECC`](LICENSE-ECC)
- Copiate senza modifiche, per aggiornarle si ricopia la cartella dal repo di ECC.

ECC ha più di 300 skill: qui ci sono solo quelle che riguardano lo stack del progetto
(TypeScript, React + Vite PWA, Fastify/Node, PostgreSQL, Playwright, VPS):

| Area             | Skill                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------ |
| TypeScript       | `typescript-patterns`, `coding-standards`, `error-handling`                                                              |
| Frontend         | `react-patterns`, `react-performance`, `react-testing`, `vite-patterns`, `frontend-patterns`, `frontend-a11y`, `accessibility`, `design-system` |
| Backend e DB     | `backend-patterns`, `api-design`, `postgres-patterns`, `database-migrations`                                             |
| Test e verifiche | `e2e-testing`, `verification-loop`, `production-audit`                                                                   |
| Processo         | `git-workflow`, `architecture-decision-records`, `deployment-patterns`                                                   |

Escluse di proposito: `tdd-workflow` (richiede gli script di ECC installati in `~/.claude`),
`security-scan` e `documentation-lookup` (richiedono strumenti esterni non configurati),
`deep-research` e `security-review` (stesso nome di skill già presenti in Claude Code).

## Precedenza

Le skill sono consigli generali. **`CLAUDE.md` e i documenti in `docs/` prevalgono sempre**:
per esempio comandi (`pnpm`), migrazioni Drizzle (`pnpm db:generate`, mai journal a mano),
accesso al DB solo con `withTenant`/`withUtente`, branch e PR come da "Lavoro in parallelo",
testi UI solo in `apps/web/src/i18n/it/<modulo>.ts`, regole normative.
