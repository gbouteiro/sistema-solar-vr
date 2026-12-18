# Fase 2 — Interação por mãos (webcam)

| | |
|---|---|
| **Responsável** | Simão (Pessoa B) |
| **Datas** | 14 – 21 dez 2026 |
| **Branch** | `fase-2-maos` |
| **Depende de** | Fase 1.1 (esqueleto em `main`). Antes disso: estudar o MediaPipe em `dev/maos.html` |
| **Desbloqueia** | Fase 4 (quiz usa agarrar/largar), Fase 5 (onboarding dos gestos) |

## Objetivo
Transformar a webcam num dispositivo de entrada: detetar as mãos com o MediaPipe HandLandmarker,
reconhecer os gestos (apontar, pinça, zoom com duas mãos, punho) e usá-los para mover um cursor 3D,
agarrar e largar planetas e fazer zoom à cena. **É o requisito "hardware alternativo" principal.**

## Ficheiros (dono: Pessoa B)
`src/hand-tracking.js`, `src/hand-cursor.js`, `dev/maos.html`, secção `hands` de `src/config.js`,
zona `<!-- F2 -->` do `index.html`, bloco `/* F2 */` em `styles.css` (preview da câmara)

## Tarefas (≈ 1 commit cada)

### 2.1 Protótipo isolado (pode começar já, antes da 1.1)
- [x] `dev/maos.html`: `<video>` da webcam + `<canvas>` por cima a desenhar os 21 landmarks de cada mão
- [x] Carregar `HandLandmarker` (ver Notas técnicas), `runningMode: 'VIDEO'`, `numHands: 2`
- [x] Mostrar fps de deteção e a distância polegar–indicador em texto — serve para calibrar limiares

### 2.2 `hand-tracking.js` — câmara e deteção
- [x] Iniciar no evento `app-start` com `input === 'hands'` (precisa de gesto do utilizador)
- [x] `getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' } })`; erros → `camera-error` com `reason` (`NotAllowedError`→`denied`, `NotFoundError`→`not-found`, falha do modelo→`model-failed`)
- [x] Ciclo de deteção com `requestVideoFrameCallback` (fallback `requestAnimationFrame`), **fora** do `tick` do A-Frame; limitar a ~30 deteções/s
- [x] Preview pequeno da webcam espelhado no canto inferior direito com os landmarks desenhados (ajuda o utilizador — heurística "visibilidade do estado do sistema")
- [x] Emitir `hand-status` só quando o estado muda

### 2.3 Reconhecimento de gestos
- [x] Coordenadas espelhadas e normalizadas 0..1; suavização exponencial (`config.hands.smoothing`) para o cursor não tremer
- [x] Usar `handedness` do resultado para `hand: 'left'|'right'` (atenção: com a imagem espelhada fica trocado — documentar a decisão)
- [x] **Pinça** com histerese: distância(4,8) normalizada pelo tamanho da mão (distância 0→9) — `pinchOn` < `pinchOff`; emitir `hand-pinch-start`/`-end`
- [x] `hand-move` a cada deteção
- [x] **Zoom**: duas mãos em pinça ao mesmo tempo → `hand-zoom` com `delta` relativo; ignorar variações < limiar
- [x] **Punho**: pontas dos dedos (8,12,16,20) perto do pulso/palma (0,9) durante `fistHoldMs` → `hand-fist` (uma vez por gesto)
- [x] **Duas mãos abertas** e paradas durante `palmsHoldMs` → `hand-palms` com progresso (acrescentado na Fase 4; reconhecimento em `src/hand-gestures.js`)
- [x] Todos os limiares em `config.hands`, com comentário de como foram calibrados

### 2.4 `hand-cursor.js` — cursor 3D e manipulação
- [x] Componente A-Frame `hand-cursor` (anel 3D) que segue `hand-move`: converter (x,y) em raio a partir da câmara (`THREE.Raycaster.setFromCamera` com NDC = `x*2-1`, `-(y*2-1)`) e intersetar `.interactable`
- [x] Cursor colocado à distância do objeto intersetado (ou distância fixa se nada); muda de cor/escala em hover e em pinça (feedback imediato)
- [x] `planet-hover` ao entrar/sair de um planeta; chamar `solar-system.highlight`
- [x] Pinça sobre planeta → `#hand-anchor` (criar no `#camera` a ~1,5 m) + `solarSystem.detachPlanet(id, anchor)` + animação de aproximação + `planet-grab` + `planet-selected {source:'hand'}`
- [x] Planeta agarrado segue a mão (o anchor move-se com o cursor) e roda lentamente
- [x] Fim da pinça → `planet-release {id,x,y}`; no modo `explore` chamar `reattachPlanet`; no modo `quiz` **não** devolver (o quiz decide — ver F4)
- [x] `hand-zoom` e `camera-zoom` → mover `#rig` (limites `config.camera`), com suavização
- [x] Sem mãos > 2 s → esconder cursor; se tinha planeta agarrado, largá-lo

### 2.5 Integração e fecho
- [x] Descomentar/ligar a zona `<!-- F2 -->` do `index.html`
- [ ] Testar com 3 pessoas diferentes (mãos/iluminação diferentes) e ajustar limiares
- [ ] Atualizar `CONTRATOS.md` se acrescentaste eventos; checklist; `registo-ia.md`; PR

## Critérios de aceitação
1. Com webcam, após "Começar → Com as mãos": preview aparece, HUD mostra 🟢 quando há mão.
2. O cursor segue o indicador sem tremer de forma incómoda; latência percetível < ~150 ms.
3. Pinça sobre um planeta agarra-o à primeira em ≥ 8 de 10 tentativas, em iluminação normal de sala.
4. Largar devolve o planeta à órbita (modo explore). Zoom com duas mãos funciona nos dois sentidos e respeita limites.
5. Punho 1 s pausa/retoma as órbitas (via `hand-fist`, tratado pela F1).
6. Permissão negada → mensagem clara em PT e a app continua utilizável com rato.
7. A cena mantém ≥ 45 fps com o tracking ligado.

## Testes manuais
- [ ] Mão esquerda e direita · [ ] luz fraca · [ ] fundo com outra pessoa · [ ] negar permissão · [ ] sem webcam
- [ ] Agarrar cada planeta (incluindo Mercúrio, o mais pequeno — se for difícil, aumentar a área de colisão)

## Notas técnicas
```js
import { HandLandmarker, FilesetResolver }
  from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/vision_bundle.mjs';
const vision = await FilesetResolver.forVisionTasks(
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm');
const landmarker = await HandLandmarker.createFromOptions(vision, {
  baseOptions: {
    modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    delegate: 'GPU',            // se falhar, tentar 'CPU'
  },
  runningMode: 'VIDEO',
  numHands: 2,
});
const result = landmarker.detectForVideo(videoEl, performance.now());
// result.landmarks[i][k] = {x,y,z} normalizados; result.handedness[i][0].categoryName = 'Left'|'Right'
```
Landmarks: 0 pulso · 4 ponta polegar · 8 ponta indicador · 9 base do dedo médio · 12/16/20 pontas dos outros dedos.
Área de colisão maior para planetas pequenos: entidade filha invisível com `class="interactable"` e raio mínimo, que aponta para o `data-planet-id` do pai.

## Prompt sugerido para o agente
> Lê AGENTS.md, PLANO.md, docs/CONTRATOS.md e docs/fases/FASE-2-maos.md. Vamos fazer a Fase 2 na
> branch `fase-2-maos`. Começa pela 2.1 (protótipo em dev/maos.html). Faz um commit por tarefa,
> não edites ficheiros da Pessoa A e pára no fim de cada sub-fase para eu testar com a webcam.

## Notas de implementação
- **handedness:** o MediaPipe assume imagem espelhada; como recebe o vídeo cru, o rótulo vem trocado.
  `hand-tracking.js` inverte-o, por isso `hand: 'right'` é a mão direita real do utilizador.
- **Área de colisão:** em vez de esferas invisíveis dentro das entidades da Pessoa A, `hand-cursor.js`
  usa uma tolerância em píxeis (`hands.hitRadiusPx`) à volta do disco projetado de cada planeta.
- **Zoom:** `hand-zoom` e `camera-zoom` são tratados pelo `hand-cursor` (move o `#rig` ao longo da
  direção da câmara, limitado pela distância ao Sol).
- **Por fazer:** testes com webcam real, com 3 pessoas, e calibração final dos limiares (2.5).
