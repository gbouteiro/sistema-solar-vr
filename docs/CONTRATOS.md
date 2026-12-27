# Contratos entre módulos

Este ficheiro é a **fonte de verdade** para a comunicação entre módulos. Os dois elementos (e os seus
agentes) programam contra estes contratos, por isso podem trabalhar em paralelo sem se bloquearem.

**Regra:** alterar um contrato = commit isolado `docs(contratos): …` + aviso ao outro elemento
**antes** de usar a alteração. Acrescentar um evento novo é permitido; mudar ou remover um existente
exige acordo.

---

## 1. Barramento de eventos

Todos os eventos são emitidos **na cena A-Frame** (`document.querySelector('a-scene')`).
O ficheiro `src/events.js` (criado na Fase 1.1) exporta os nomes e dois helpers:

```js
// src/events.js — forma esperada
export const EV = {
  HAND_STATUS: 'hand-status',
  /* … todos os nomes da tabela abaixo … */
};

/** Emite um evento na cena. detail = payload da tabela. */
export function emit(name, detail = {}) { /* sceneEl.emit(name, detail, false) */ }

/** Subscreve um evento da cena; devolve função para cancelar. */
export function on(name, handler) { /* addEventListener + return () => removeEventListener */ }
```

- Payloads são objetos simples (sem instâncias de classes A-Frame/three, exceto onde indicado).
- Coordenadas de ecrã são **normalizadas 0..1** (x da esquerda para a direita, y de cima para baixo),
  já **espelhadas** como num espelho (mexer a mão para a direita → x aumenta).
- `bubbles = false` em todos.

## 2. Tabela de eventos

### 2.1 Mãos (emitidos pela Fase 2 — `hand-tracking.js`)

| Evento | Payload | Quando |
|---|---|---|
| `hand-status` | `{ detected: boolean, count: 0\|1\|2, cameraReady: boolean }` | quando muda o nº de mãos ou o estado da câmara |
| `hand-move` | `{ hand: 'left'\|'right', x, y, pinching: boolean }` | cada frame com mão detetada (≈ 30/s); usa a ponta do indicador (landmark 8) |
| `hand-pinch-start` | `{ hand, x, y }` | distância polegar(4)–indicador(8) desce abaixo do limiar (com histerese) |
| `hand-pinch-end` | `{ hand, x, y }` | distância volta a subir acima do limiar de saída |
| `hand-zoom` | `{ delta: number }` | duas mãos em pinça; `delta` = variação relativa da distância entre mãos (+ afastar, − aproximar) |
| `hand-palms` | `{ progress: 0..1, done: boolean }` | duas mãos abertas e paradas: emitido a cada deteção enquanto dura; `done: true` uma vez, ao fim de `CONFIG.hands.palmsHoldMs` (1500 ms); `progress: 0` se for interrompido |
| `camera-error` | `{ reason: 'denied'\|'not-found'\|'lost'\|'model-failed'\|'other', message }` | falha ao iniciar a câmara ou o modelo, ou durante o uso (`lost` = câmara desligada a meio) |

### 2.2 Seleção e manipulação de planetas (emitidos por `hand-cursor.js` (F2) **e** `mobile-fallback.js` (F5))

| Evento | Payload | Quando |
|---|---|---|
| `planet-hover` | `{ id }` / `{ id: null }` | o cursor passa a estar / deixa de estar sobre um planeta |
| `planet-grab` | `{ id }` | pinça (ou toque longo) sobre um planeta |
| `planet-release` | `{ id, x, y }` | largou o planeta (x,y normalizados do ponto onde largou) |
| `planet-selected` | `{ id, source: 'hand'\|'touch'\|'gaze'\|'voice'\|'mouse' }` | o utilizador "escolheu" um planeta para ver informação. Na mão: emitido no `planet-grab` num computador; num ecrã tátil, só ao largar o planeta no modo explorar (no telemóvel o painel tapava o planeta agarrado); no toque, só no toque curto (o toque longo agarra sem abrir a informação). `'mouse'` = fallback de debug de `main.js` (F1), desligado com `input: 'hands'`. |
| `planet-deselected` | `{ source: 'touch'\|'mouse'\|'hand' }` | toque/clique/pinça no vazio (sem planeta e sem arrastar a vista), ou planeta agarrado com toque longo ou com a pinça num ecrã tátil: fecha a informação do planeta |
| `camera-zoom` | `{ delta }` | pedido de zoom genérico (mãos ou pinch do telemóvel) — consumido pela câmara/rig (F2) |

### 2.3 Cena e modos (F1 — `main.js`, `solar-system.js`)

| Evento | Payload | Quando |
|---|---|---|
| `app-start` | `{ input: 'hands'\|'mobile'\|'mouse' }` | utilizador carregou em "Começar" (gesto de utilizador → pode iniciar áudio e câmara) |
| `mode-change` | `{ mode: 'menu'\|'explore'\|'quiz', previous }` | mudança de modo (só `main.js` emite; outros pedem com `mode-request`) |
| `mode-request` | `{ mode }` | qualquer módulo pede para mudar de modo |
| `orbits-toggle` | `{ paused?: boolean }` | pedir para pausar/retomar órbitas (sem `paused` = alternar) |
| `orbits-state` | `{ paused: boolean }` | `solar-system.js` confirma o novo estado |
| `planet-focus` | `{ id }` | pedir à câmara para se aproximar de um planeta (usado por voz e quiz) |

### 2.4 Quiz (F4 — `quiz.js`)

| Evento | Payload |
|---|---|
| `quiz-question` | `{ index, total, questionId, text }` |
| `quiz-answer` | `{ questionId, planetId, correct: boolean }` |
| `quiz-end` | `{ score, total }` |

### 2.5 Áudio, narração e voz (F3, F5)

| Evento | Emissor | Payload |
|---|---|---|
| `narrate` | qualquer módulo | `{ text, priority?: 'high'\|'normal' }` — `narrator.js` fala o texto (high interrompe; high com texto vazio só cala) |
| `narration-state` | `narrator.js` | `{ speaking: boolean }` |
| `sfx` | qualquer módulo | `{ name: 'grab'\|'release'\|'hover'\|'correct'\|'wrong'\|'click'\|'zoom'\|'quiz-end' }` — `audio.js` toca |
| `audio-toggle` | UI | `{ muted?: boolean }` — cala tudo, narrador incluído |
| `narrator-toggle` | UI | `{ muted?: boolean }` — cala só o narrador |
| `voice-command` | `voice-commands.js` | `{ command: 'show'\|'quiz'\|'explore'\|'pause'\|'resume'\|'repeat'\|'help', planetId? }` |

**Consumo esperado (quem reage a quê):**
- `audio.js` (F3): `planet-hover`, `planet-grab`, `planet-release`, `sfx`, `quiz-answer`, `app-start`.
- `narrator.js` (F3): `narrate`, `planet-selected` (no modo `explore`), `quiz-question`, `audio-toggle`, `narrator-toggle`.
- `info-panel.js` (F3): `planet-selected`, `planet-deselected`, `mode-change`.
- `solar-system.js` (F1): `orbits-toggle`, `planet-focus`.
- `quiz.js` (F4): `mode-change`, `planet-release`, `planet-grab`, `hand-move` e `hand-pinch-start` (botões do quiz), `hand-palms` (sai do quiz), `narration-state`.
- `main.js` (F1): `mode-request`, `voice-command` (quiz/explore), `camera-error` (→ modo alternativo).

## 3. Contrato da cena 3D (F1 garante, F2/F3/F4/F5 usam)

- Cada planeta (e o Sol) é uma entidade com:
  - `class="planet interactable"`
  - `data-planet-id="<id>"` (ids da secção 4)
  - geometria esférica; o **raycaster** deve usar o seletor `.interactable`.
- Contentor de todos os planetas: `<a-entity id="solar-system">`.
- Rig da câmara: `<a-entity id="rig">` com `<a-camera id="camera">` dentro. O zoom (F2) move o `rig`
  ao longo do eixo da câmara, limitado por `CONFIG.camera.minDistance/maxDistance`.
- Um planeta "agarrado" é re-parentado para uma entidade `#hand-anchor` (criada pela F2) ou, no modo
  telemóvel, `#touch-anchor` (criada pela F5), e devolvido à sua órbita no `planet-release` — `solar-system.js` expõe métodos para isso (ver secção 5).
- Zona-alvo do quiz: entidade `#quiz-target` criada pela F4 à volta do Sol, visível só durante o quiz.

## 4. Dados dos planetas — `src/planets-data.js` (F1)

```js
/** @typedef {Object} Planet
 * @property {string} id            'sun'|'mercury'|'venus'|'earth'|'mars'|'jupiter'|'saturn'|'uranus'|'neptune'
 * @property {string} nome          nome em português ('Mercúrio', …)
 * @property {number} raioKm        raio médio real em km
 * @property {number} distanciaUA   distância média ao Sol (UA); Sol = 0
 * @property {number} periodoDias   período orbital (dias terrestres); Sol = 0
 * @property {number} diaHoras      período de rotação (horas; negativo = retrógrado)
 * @property {number} temperaturaC  temperatura média à superfície/topo das nuvens (°C)
 * @property {number} luas          nº de luas conhecidas (indicar fonte e data no comentário)
 * @property {'rochoso'|'gasoso'|'gelado'|'estrela'} tipo
 * @property {string[]} factos      3–5 frases curtas em PT-PT para narração
 * @property {{ base: string, detalhe: string }} cores   cores para a textura procedural
 * @property {{ nota: string, timbre: string }} som     usado pelo audio.js (F3)
 * @property {number} [inclinacaoEixo]  inclinação do eixo (graus); > 90 = rotação retrógrada
 * @property {boolean} [aneis]
 */
export const PLANETS = [ /* Sol + 8 planetas, por ordem de distância */ ];
export const byId = (id) => PLANETS.find(p => p.id === id);
```
Escala visual **não** é real (seria impossível ver): `config.js` define fatores de compressão para raio
e distância; os dados reais ficam em `planets-data.js` para o quiz e a narração.

## 5. API pública de `solar-system.js` (F1)

Componente A-Frame `solar-system` no `#solar-system`. Acessível via
`document.querySelector('#solar-system').components['solar-system']`:

| Método | Descrição |
|---|---|
| `getPlanetEl(id)` | devolve a entidade do planeta |
| `planetAt(clientX, clientY, { tolerancePx, exclude })` | planeta num ponto do ecrã (px CSS): o nome dele ou o disco, com folga em píxeis; `exclude` = ids a ignorar. Usado pelo rato, mãos, toque e quiz |
| `detachPlanet(id, anchorEl)` | tira o planeta da órbita e prende-o a `anchorEl` (mantém posição no mundo) |
| `reattachPlanet(id, { animate = true })` | devolve o planeta à órbita (animação curta de regresso) |
| `setPaused(bool)` / `isPaused()` | pausa das órbitas |
| `highlight(id, on)` | realce visual (anel/emissivo) usado no hover |
| `resetLook()` | anula o olhar à volta do utilizador (rato, dedo, giroscópio); usado antes de apontar a câmara |
| `resetView()` | repõe a vista geral da câmara (usado pelo quiz ao entrar); com `stage.js` carregado é um voo animado que começa no frame seguinte, sem ele é instantâneo |

System `stage` (`src/stage.js`), via `document.querySelector('a-scene').systems.stage`:
`planetAtLabel(clientX, clientY)` devolve o id do planeta cujo nome está visível nesse ponto do ecrã (ou `null`).
Usado pelo toque (F5) e pelo clique do quiz (F4): tocar no nome é tocar no planeta.

## 6. `src/config.js` (F1 cria; cada fase acrescenta a sua secção)

```js
export const CONFIG = {
  scene:  { distanceScale, radiusScale, orbitSpeed, … },   // F1
  camera: { minDistance, maxDistance, startPosition },      // F1
  hands:  { pinchOn, pinchOff, smoothing, … },  // F2
  audio:  { masterVolume, … },                              // F3
  narrator:  { rate, pitch, noticeMs },                     // F3
  infoPanel: { distance, widthFraction, visibleMs, … },     // F3
  quiz:   { questionsPerRound: 5, targetRadius, … },        // F4
  mobile: { longPressMs, tapMaxMovePx, tapTolerancePx, pinchMinDelta, … },  // F5
};
```
Cada pessoa só edita a sua secção.
