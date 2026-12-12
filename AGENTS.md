# AGENTS.md — Regras para humanos e agentes de IA

Este repositório é desenvolvido por **duas pessoas**, cada uma com o seu próprio agente de IA
(Claude Code ou semelhante). Este ficheiro diz a qualquer agente **como trabalhar aqui sem pisar o
trabalho do outro**. Lê-o todo antes de mexer em código.

| Pessoa | Quem | Fases |
|---|---|---|
| **A** | Gonçalo Outeiro (`gbouteiro`) | 1, 3, 5 (+6) |
| **B** | Simão | 2, 4 (+6) |

---

## 0. Antes de começar qualquer sessão

1. `git fetch && git status` — confirma a branch e que estás atualizado com `origin/main`.
2. Lê, por esta ordem:
   1. [`PLANO.md`](PLANO.md) — visão geral, divisão, datas;
   2. [`docs/CONTRATOS.md`](docs/CONTRATOS.md) — eventos, API da cena, dados;
   3. o ficheiro da **tua fase** em [`docs/fases/`](docs/fases/).
3. Pergunta ao humano **qual é a fase/tarefa** desta sessão se não for óbvio. Não adivinhes.
4. Confirma que as dependências da fase (secção "Depende de") já estão em `main`.

## 1. Âmbito: o que podes e não podes fazer

- **Só editas os ficheiros da tua fase** (lista "Ficheiros" no ficheiro da fase). Para tudo o resto:
  - ficheiros de outra pessoa → **não editar**; se encontrares um bug, descreve-o num *issue*
    no GitHub (ou em `docs/notas-integracao.md`) e avisa o teu humano;
  - ficheiros partilhados (`index.html`, `src/events.js`, `src/config.js`, `docs/CONTRATOS.md`,
    `styles.css`) → só nas **zonas marcadas** (`<!-- F2: … -->`, `// === F3 ===`) ou num commit
    isolado combinado com o outro elemento.
- **Não mudes contratos** (nomes de eventos, payloads, API de `solar-system.js`, `PLANETS`) sem o
  humano confirmar que foi combinado. Acrescentar algo novo é ok — documenta-o em `CONTRATOS.md`
  no mesmo commit.
- **Não implementes fases futuras** "porque dá jeito". Se precisares de algo de outra fase que ainda
  não existe, cria um *stub* mínimo **dentro da tua página `dev/`** (nunca em `src/` de outra pessoa).
- Não adiciones dependências novas, frameworks, bundlers ou `package.json` sem o humano pedir.

## 2. Regras técnicas

- **Sem build step.** HTML + ES modules + bibliotecas por CDN nas versões fixas do `PLANO.md` §4.
  Nunca uses `@latest`.
- **Tudo gerado por código**: nada de imagens, vídeos ou áudio descarregados. Texturas em `<canvas>`,
  som em tone.js, voz em `speechSynthesis`.
- Componentes A-Frame registados com `AFRAME.registerComponent` antes de a cena os usar.
- Comunicação entre módulos **só por eventos** (`emit`/`on` de `src/events.js`) e pelas APIs de
  `CONTRATOS.md`. Não importes módulos de outra pessoa (exceto `events.js`, `config.js`, `planets-data.js`).
- Números mágicos vão para a tua secção de `src/config.js`.
- **Performance:** alvo 60 fps num portátil sem GPU dedicada. MediaPipe corre fora do `tick` do A-Frame
  (em `requestVideoFrameCallback` ou `requestAnimationFrame` próprio). Sem `console.log` em ciclos.
- **Erros visíveis ao utilizador**, em PT-PT e com o que fazer a seguir (ex.: "Não foi possível aceder à
  câmara. Verifica as permissões do browser ou usa o modo telemóvel.").
- Português de Portugal em toda a UI, narração e comentários ("ecrã", "utilizador", "carregar").

## 3. Código comentado (requisito de avaliação)

- Cabeçalho em cada ficheiro: o que faz, fase, autor (Pessoa A/B), eventos que emite e consome.
- JSDoc em todas as funções exportadas e métodos de componentes.
- Comentários a explicar o **porquê** (ex.: "histerese para a pinça não piscar quando a mão treme"),
  não o óbvio.

```js
/**
 * hand-tracking.js — Fase 2 (Pessoa B)
 * Lê a webcam com o MediaPipe HandLandmarker e traduz landmarks em eventos de gesto.
 * Emite: hand-status, hand-move, hand-pinch-start, hand-pinch-end, hand-zoom, hand-fist, camera-error
 * Consome: app-start
 */
```

## 4. Git

- **Branches:** `fase-<n>-<slug>` (ex.: `fase-2-maos`). Sub-tarefas grandes: `fase-2-maos-zoom`.
- **Nunca** commit direto em `main`. Merge só por Pull Request.
- **Commits pequenos e progressivos** (o professor avalia o histórico): um commit por tarefa da
  checklist da fase, no mínimo. Nada de um commit gigante no fim.
- **Mensagem:** `tipo(fase-N): descrição em português no imperativo`
  - tipos: `feat`, `fix`, `docs`, `refactor`, `style`, `test`, `chore`
  - ex.: `feat(fase-2): detetar pinça com histerese entre polegar e indicador`
- **Trabalho com IA:** commits em que o agente escreveu a maior parte do código levam o *trailer*
  `Assisted-by: <nome do agente/modelo>` (por ex. `Assisted-by: Claude`). Além disso, o agente regista
  a sessão em [`docs/registo-ia.md`](docs/registo-ia.md) — o relatório tem de dizer o que foi feito
  com ajuda humana/IA.
- Antes de abrir PR: `git fetch origin && git rebase origin/main`, resolver conflitos só nos teus
  ficheiros, voltar a testar.
- PR com descrição: o que foi feito, como testar, checklist da fase marcada, screenshots/GIF se UI.
- Nunca reescrever histórico de `main` (`push --force` só na tua própria branch).

## 5. Como testar (obrigatório antes de cada commit de código)

1. `node --check src/<ficheiro>.js` em cada ficheiro JS alterado.
2. Servir: `python3 -m http.server 8000` na raiz → abrir `http://localhost:8000`.
3. Abrir a consola do browser: **zero erros** ao carregar e ao usar a tua funcionalidade.
4. Correr a secção "Testes manuais" do ficheiro da tua fase e marcar o resultado no PR.
5. Se a tua funcionalidade tem página `dev/`, ela tem de continuar a funcionar.
6. Um agente sem acesso a webcam/microfone deve dizê-lo claramente e testar com os *fallbacks*
   (rato/teclado de debug ou eventos simulados na consola: `emit('hand-pinch-start', {...})`).

## 6. Fim de sessão (checklist do agente)

- [ ] Checklist da fase atualizada (`- [x]`) no ficheiro `docs/fases/FASE-N-*.md`
- [ ] Entrada nova em `docs/registo-ia.md`
- [ ] `CONTRATOS.md` atualizado se acrescentaste eventos/API
- [ ] Commits feitos na branch da fase, com push
- [ ] Resumo ao humano: o que ficou feito, o que falta, riscos, o que o outro elemento precisa de saber

## 7. Definição de "pronto" de uma fase

Uma fase está pronta quando: todos os critérios de aceitação do seu ficheiro estão cumpridos, os
testes manuais passam, não há erros na consola, o código está comentado, o PR foi integrado em `main`
e a app em `main` continua a arrancar.
