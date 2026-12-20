# Fase 4 — Modo Quiz "Arruma o Sistema Solar" (UC2)

| | |
|---|---|
| **Responsável** | Simão (Pessoa B) |
| **Datas** | 22 – 30 dez 2026 |
| **Branch** | `fase-4-quiz` |
| **Depende de** | Fase 1 (cena, dados, modos) e Fase 2 (agarrar/largar). F3 é opcional: os sons/narração são pedidos por eventos (`sfx`, `narrate`) e simplesmente não tocam se a F3 ainda não estiver em `main` |
| **Desbloqueia** | Fase 6 (tarefa de teste "completar o quiz") |

## Objetivo
Segundo cenário de uso obrigatório: um jogo educativo em que o visitante responde a perguntas
**agarrando o planeta certo e largando-o na zona-alvo junto ao Sol**. Feedback imediato, pontuação e
mensagem final.

## Ficheiros (dono: Pessoa B)
`src/quiz.js`, `src/quiz-questions.js`, `dev/quiz.html`, secção `quiz` de `src/config.js`,
zona `<!-- F4 -->` do `index.html`, `styles/quiz.css`. O redesenho da UI acrescentou `src/stage.js` (câmara e rótulos) e `src/ui-shell.js` (ecrã inteiro)

## Tarefas (≈ 1 commit cada)

### 4.1 Banco de perguntas (`quiz-questions.js`)
- [x] ≥ 15 perguntas em PT-PT, **geradas a partir de `PLANETS`** quando possível (para nunca ficarem erradas):
      "o maior", "o mais pequeno", "o mais quente", "o mais frio", "o mais próximo do Sol", "o que tem mais luas", "o que tem o dia mais longo", "o planeta onde vivemos", "o que tem anéis bem visíveis", "o 4.º a contar do Sol"…
- [x] Formato: `{ id, texto, resposta: (planets) => planetId, dica }`
- [x] Cada ronda: `config.quiz.questionsPerRound` (5) perguntas aleatórias sem repetir

### 4.2 Fluxo do quiz (`quiz.js`)
- [x] Ativa-se no `mode-change {mode:'quiz'}`; pede pausa das órbitas (`orbits-toggle {paused:true}`) para os planetas ficarem quietos e fáceis de apanhar
- [x] Criar `#quiz-target`: anel/portal brilhante perto do Sol com etiqueta "Larga aqui"
- [x] Painel da pergunta fixo no topo da vista: "Pergunta 2 de 5 — Arrasta o planeta mais frio para o Sol"; emitir `quiz-question` (a F3 narra-a)
- [x] No `planet-release`: verificar se o planeta foi largado dentro do alvo (distância 3D ao `#quiz-target` < `config.quiz.targetRadius`); fora do alvo → devolver à órbita (`reattachPlanet`) sem penalizar
- [x] Dentro do alvo → `quiz-answer {correct}`, `sfx correct|wrong`, feedback visual (verde/vermelho + partículas de estrelas no acerto), `narrate` com a explicação curta ("Certo! Neptuno é o mais frio, com cerca de −200 °C."), devolver planeta, passar à seguinte após ~2 s
- [x] Errou 2× a mesma pergunta → mostrar dica e realçar a resposta (prevenção de frustração)

### 4.3 Fim e estados
- [x] Ecrã final: pontuação, mensagem conforme resultado, botões "Jogar outra vez" e "Explorar" (`mode-request`) — botões acionáveis por pinça (botões HTML, ver Notas de implementação) e por rato
- [x] Emitir `quiz-end`; sair do quiz a meio (duas mãos abertas/menu) limpa tudo (alvo, painéis, planetas devolvidos, órbitas retomadas)
- [x] Botão/entrada para o modo quiz no HUD e no ecrã inicial (combinar com a Pessoa A — é na zona F4)

### 4.4 Fecho
- [x] `dev/quiz.html` com botões que simulam `planet-release` dentro/fora do alvo (testar sem webcam)
- [x] Checklist; `registo-ia.md`; PR
- [x] Jogar 3 rondas completas com as mãos (webcam real) — feito nos testes com utilizadores (T4, 4 rondas)

## Critérios de aceitação
1. Do modo explorar é possível entrar no quiz e voltar, sem recarregar e sem "lixo" na cena.
2. Uma ronda de 5 perguntas completa-se só com gestos das mãos.
3. As respostas certas estão corretas segundo `PLANETS` (verificadas por código, não à mão).
4. Largar fora do alvo não conta como resposta; feedback de acerto/erro é imediato (< 300 ms).
5. O painel de informação da F3 não aparece durante o quiz.

## Testes manuais
- [x] Ronda só com mãos (com webcam nos testes com utilizadores, T4) · [x] ronda só com rato · [x] sair a meio · [x] jogar 2× seguidas · [x] errar de propósito 2× (dica)

## Notas técnicas
- Posição no mundo de um planeta agarrado: `el.object3D.getWorldPosition(new THREE.Vector3())`.
- Confirmar com a Pessoa A que no `planet-release` em modo quiz o `hand-cursor` **não** devolve o planeta (CONTRATOS / F2 §2.4) — é o `quiz.js` que decide.

## Prompt sugerido para o agente
> Lê AGENTS.md, PLANO.md, docs/CONTRATOS.md e docs/fases/FASE-4-quiz.md. Vamos fazer a Fase 4 na
> branch `fase-4-quiz`. Gera as respostas a partir de PLANETS, testa primeiro em dev/quiz.html com
> eventos simulados e só depois com as mãos. Um commit por tarefa.

## Notas de implementação
- **Zona-alvo:** o `#quiz-target` é um anel à volta do próprio Sol. "Dentro do alvo" mede-se pela distância
  do Sol ao raio que sai da câmara pelo ponto onde se largou, e não pela distância 3D ao planeta: o planeta
  agarrado está a ~1,5 m da câmara e o Sol a ~47 m.
- **Largar sem querer:** um planeta que já aparece dentro do portal (ex.: Mercúrio) tem de sair dele antes
  de poder contar como resposta.
- **Rato e toque:** clicar num planeta envia-o para o portal. Um toque longo que emita `planet-grab` (F5)
  não conta como clique: responde pelo `planet-release`.
- **Botões:** são HTML e não entidades `.interactable`, porque o `hand-cursor` só reconhece planetas. A
  pinça é comparada com o retângulo de cada `.quiz-btn` no ecrã.
- **Pontuação:** só conta ponto quem acerta antes de aparecer a dica (2 erros), porque a dica mostra a resposta.
- **Pergunta seguinte:** espera pelo fim da explicação narrada (mínimo 2 s, máximo 9 s).
- **Sons:** `quiz-answer` já toca acerto/erro no `audio.js`; o quiz só pede `sfx` para `click` e `quiz-end`.
- **Sair com as mãos:** duas mãos abertas e paradas 1,5 s (`hand-palms`), com o progresso a encher o botão.
  O punho deixou de sair do quiz: colidia com a pausa das órbitas e com uma pinça muito fechada.
