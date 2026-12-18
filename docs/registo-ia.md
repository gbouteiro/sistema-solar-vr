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

## 2026-12-16 — Fase 2 — Pessoa B — Agente: Claude (Opus 5.5)
- Pedido: clonar o repositório e fazer a Fase 2 (interação por mãos).
- Feito pelo agente: `dev/maos.html` (protótipo + métricas de calibração), `src/hand-tracking.js` (câmara, deteção, pinça com histerese, zoom, punho, preview), `src/hand-cursor.js` (cursor 3D, hover, agarrar/largar, zoom do rig), secção `hands` de `config.js`, zona F2 de `index.html` e `styles.css`.
- Feito/alterado pelo humano: (por preencher — testes com webcam e calibração dos limiares)
- Commits: ver branch `fase-2-maos`

## 2026-12-18 — Fase 4 — Pessoa B — Agente: Claude (Opus 5.5)
- Pedido: atualizar o repositório e fazer a Fase 4 (modo quiz).
- Feito pelo agente: `src/quiz-questions.js` (18 perguntas com respostas calculadas a partir de `PLANETS`), `src/quiz.js` (portal, fluxo, dica, pontuação, ecrã final, botões acionáveis por pinça), `dev/quiz.html`, secção `quiz` de `config.js`, zona F4 de `index.html` e `styles.css`. Testado no Edge com rato e com eventos de mão simulados, sem webcam.
- Feito/alterado pelo humano: (por preencher — rondas com webcam)
- Commits: ver branch `fase-4-quiz`
