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
zona `<!-- F4 -->` do `index.html`, bloco `/* F4 */` em `styles.css`

## Tarefas (≈ 1 commit cada)

### 4.1 Banco de perguntas (`quiz-questions.js`)
- [ ] ≥ 15 perguntas em PT-PT, **geradas a partir de `PLANETS`** quando possível (para nunca ficarem erradas):
      "o maior", "o mais pequeno", "o mais quente", "o mais frio", "o mais próximo do Sol", "o que tem mais luas", "o que tem o dia mais longo", "o planeta onde vivemos", "o que tem anéis bem visíveis", "o 4.º a contar do Sol"…
- [ ] Formato: `{ id, texto, resposta: (planets) => planetId, dica }`
- [ ] Cada ronda: `config.quiz.questionsPerRound` (5) perguntas aleatórias sem repetir

### 4.2 Fluxo do quiz (`quiz.js`)
- [ ] Ativa-se no `mode-change {mode:'quiz'}`; pede pausa das órbitas (`orbits-toggle {paused:true}`) para os planetas ficarem quietos e fáceis de apanhar
- [ ] Criar `#quiz-target`: anel/portal brilhante perto do Sol com etiqueta "Larga aqui"
- [ ] Painel da pergunta fixo no topo da vista: "Pergunta 2 de 5 — Arrasta o planeta mais frio para o Sol"; emitir `quiz-question` (a F3 narra-a)
- [ ] No `planet-release`: verificar se o planeta foi largado dentro do alvo (distância 3D ao `#quiz-target` < `config.quiz.targetRadius`); fora do alvo → devolver à órbita (`reattachPlanet`) sem penalizar
- [ ] Dentro do alvo → `quiz-answer {correct}`, `sfx correct|wrong`, feedback visual (verde/vermelho + partículas de estrelas no acerto), `narrate` com a explicação curta ("Certo! Neptuno é o mais frio, com cerca de −200 °C."), devolver planeta, passar à seguinte após ~2 s
- [ ] Errou 2× a mesma pergunta → mostrar dica e realçar a resposta (prevenção de frustração)

### 4.3 Fim e estados
- [ ] Ecrã final: pontuação, mensagem conforme resultado, botões "Jogar outra vez" e "Explorar" (`mode-request`) — botões acionáveis por pinça (são `.interactable`) e por rato
- [ ] Emitir `quiz-end`; sair do quiz a meio (punho/menu) limpa tudo (alvo, painéis, planetas devolvidos, órbitas retomadas)
- [ ] Botão/entrada para o modo quiz no HUD e no ecrã inicial (combinar com a Pessoa A — é na zona F4)

### 4.4 Fecho
- [ ] `dev/quiz.html` com botões que simulam `planet-release` dentro/fora do alvo (testar sem webcam)
- [ ] Jogar 3 rondas completas com as mãos; checklist; `registo-ia.md`; PR

## Critérios de aceitação
1. Do modo explorar é possível entrar no quiz e voltar, sem recarregar e sem "lixo" na cena.
2. Uma ronda de 5 perguntas completa-se só com gestos das mãos.
3. As respostas certas estão corretas segundo `PLANETS` (verificadas por código, não à mão).
4. Largar fora do alvo não conta como resposta; feedback de acerto/erro é imediato (< 300 ms).
5. O painel de informação da F3 não aparece durante o quiz.

## Testes manuais
- [ ] Ronda só com mãos · [ ] ronda só com rato · [ ] sair a meio · [ ] jogar 2× seguidas · [ ] errar de propósito 2× (dica)

## Notas técnicas
- Posição no mundo de um planeta agarrado: `el.object3D.getWorldPosition(new THREE.Vector3())`.
- Confirmar com a Pessoa A que no `planet-release` em modo quiz o `hand-cursor` **não** devolve o planeta (CONTRATOS / F2 §2.4) — é o `quiz.js` que decide.

## Prompt sugerido para o agente
> Lê AGENTS.md, PLANO.md, docs/CONTRATOS.md e docs/fases/FASE-4-quiz.md. Vamos fazer a Fase 4 na
> branch `fase-4-quiz`. Gera as respostas a partir de PLANETS, testa primeiro em dev/quiz.html com
> eventos simulados e só depois com as mãos. Um commit por tarefa.
