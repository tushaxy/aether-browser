# Contributing to Aether Browser

Thank you for helping improve Aether Browser.

## Core Engineering Rules

1. **Preserve safety and privacy boundaries:** Never expose Node.js, filesystem, or shell APIs to web content. Always validate IPC inputs and URL schemes.
2. **Never fake privacy or metrics:** Do not report Tor or VPN as `online`/`Connected` without verified routing. Do not fabricate performance benchmarks or ad-blocking claims.
3. **Keep UI restrained and accessible:** Support both light and dark themes, visible keyboard focus (`:focus-visible`), and `prefers-reduced-motion`.
4. **Tests required:** Add or update Vitest tests under `tests/` for every bug fix or feature change.

## Development Workflow

```powershell
npm install
npm test
npm run typecheck
npm run build
```

1. Create a focused branch from `main`.
2. Keep commits small and descriptive (Conventional Commits, e.g., `fix(tabs): ...`, `feat(shield): ...`).
3. Ensure `npm test`, `npm run typecheck`, and `npm run build` pass before opening a pull request.
