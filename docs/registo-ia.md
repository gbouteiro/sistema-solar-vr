# Registo de trabalho com IA

O enunciado pede que o relatório indique **claramente o que foi feito com ajuda humana / de IA**.
Cada sessão com um agente acrescenta uma entrada aqui (a mais recente no fim). Os humanos também
registam o que fizeram à mão quando for relevante.

Formato:

```
## AAAA-MM-DD — Fase N — Pessoa A|B — Agente: <nome/modelo> | Manual
- Pedido: o que o humano pediu ao agente (1–2 linhas)
- Feito pelo agente: ficheiros/funcionalidades
- Feito/alterado pelo humano: revisão, correções, decisões
- Commits: <hash curto> …
```

---

## 2026-12-12 — Fase 0 — Pessoa A — Agente: Claude (Opus 5.5)
- Pedido: escolher tema para o trabalho, planear o projeto para um grupo de 2 em que cada elemento usa o seu agente, e definir regras de trabalho.
- Feito pelo agente: propostas de tema; `PLANO.md`, `AGENTS.md`, `CLAUDE.md`, `docs/CONTRATOS.md`, `docs/fases/*`, este registo.
- Feito/alterado pelo humano: escolha do tema ("Sistema solar na palma da mão"), divisão por fases alternadas, revisão dos planos.
- Commits: (primeiro commit do repositório)
