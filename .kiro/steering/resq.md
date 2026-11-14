# ResQ project rules

- The full spec is RESQ-SPEC.md at the repo root. It is the source of truth. Read only the sections a prompt names.
- Stack: TypeScript, Cloudflare Workers + Hono + D1 (backend), React + Vite + Tailwind (frontend).
- Everything must be free-tier with NO credit card. Never add paid services. Never use Cloudflare R2.
- Never fabricate hospital data. Unknown values are null / "unreported".
- Environment: Windows with Git Bash. Use bash-compatible commands.
- Before installing packages, check current stable versions. Do not rely on memory.
- Do exactly the phase/step asked, then STOP and summarise what works and what was not verified.
- Do not start the next phase. Do not create extra docs or README files unless asked.
- Do not run git commit or git push. The user does that.
- Never commit or print secrets. Local secrets go in backend/.dev.vars (git-ignored).
- Keep code simple and readable. No unnecessary abstractions.
- Today is November 2026. When searching for versions or docs, use 2026, not older years.
- `wrangler d1 migrations apply` asks for confirmation. Run it as `echo y | npx wrangler d1 migrations apply resq --local` so it does not hang.
