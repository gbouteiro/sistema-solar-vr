# Fase 1 — Base técnica + Cena 3D

| | |
|---|---|
| **Responsável** | Gonçalo (Pessoa A) |
| **Datas** | 13 – 18 dez 2026 · ⚠️ **sub-fase 1.1 em `main` até 14 dez** (desbloqueia a Pessoa B) |
| **Branches** | `fase-1-esqueleto` (1.1) → PR rápido · `fase-1-cena-3d` (1.2–1.6) |
| **Depende de** | Fase 0 |
| **Desbloqueia** | Fase 2 (precisa de 1.1), Fases 3, 4, 5 (precisam de 1 completa) |

## Objetivo
Criar a aplicação base (página, modos, barramento de eventos, configuração) e a cena 3D do sistema
solar com texturas procedurais, órbitas animadas e céu estrelado — tudo gerado por código.

## Ficheiros (dono: Pessoa A)
`index.html`, `styles.css`, `src/main.js`, `src/events.js`, `src/config.js`, `src/planets-data.js`,
`src/textures.js`, `src/solar-system.js`, `dev/cena.html` (opcional)

## Tarefas (≈ 1 commit cada)

### 1.1 Esqueleto partilhado — **prioridade máxima**
- [x] `index.html` com A-Frame 1.8.0, `<a-scene>` vazia, `#rig` + `#camera`, `#solar-system` vazio,
      `<div id="ui">` com ecrã inicial (título, botão **Começar**, escolha: "Com as mãos (webcam)" / "Telemóvel / rato")
      e HUD (`#hud`: estado da mão, modo atual, botão de som)
- [x] **Zonas marcadas** para os outros módulos no `index.html`:
      `<!-- F2: hand-tracking -->`, `<!-- F3: audio/info -->`, `<!-- F4: quiz -->`, `<!-- F5: mobile/voz/onboarding -->`
      (cada zona com o `<script type="module">` correspondente comentado, para quem chega só descomentar)
- [x] `src/events.js` com **todos** os nomes de `CONTRATOS.md` §2 + `emit()`/`on()` (espera pelo `loaded` da cena)
- [x] `src/config.js` com as secções `scene`, `camera` preenchidas e `hands`, `audio`, `quiz`, `mobile` vazias com comentário `// === Fn (Pessoa X) ===`
- [x] `src/main.js`: máquina de modos `menu → explore ⇄ quiz`; trata `mode-request`, emite `mode-change`; no "Começar" emite `app-start` com o input escolhido; trata `camera-error` mostrando mensagem e passando a `input: 'mouse'`
- [x] **Fallback de debug com rato** (em `main.js`, isolado e comentado): `cursor="rayOrigin: mouse"` + `raycaster="objects: .interactable"`; clicar num planeta emite `planet-selected` `{source:'mouse'}` — permite a todos testar sem webcam
- [x] PR → merge em `main` e **avisar a Pessoa B**

### 1.2 Dados dos planetas
- [x] `src/planets-data.js` conforme `CONTRATOS.md` §4: Sol + 8 planetas, dados reais (NASA Planetary Fact Sheet), 3–5 factos curtos em PT-PT cada, cores e `som.nota` (ex.: planetas maiores = notas mais graves)
- [x] Indicar fonte e data dos dados num comentário no topo

### 1.3 Texturas procedurais e céu
- [x] `src/textures.js`: função `makePlanetTexture(planet, size=512)` → `<canvas>` equirretangular por tipo:
      rochoso (manchas/crateras com ruído), gasoso (bandas horizontais com turbulência — Júpiter com a Grande Mancha Vermelha), gelado (gradiente suave), Terra (oceano + continentes por ruído + calotes polares), Sol (granulação + brilho)
- [x] Ruído: implementar *value noise*/*simplex* simples no próprio ficheiro (sem bibliotecas), com *seed* por planeta para ser determinístico
- [x] `makeSkyTexture(4096x2048)`: estrelas com tamanhos/brilhos variados + faixa da Via Láctea difusa → `<a-sky>`
- [x] Gerar as texturas uma vez no arranque (cache) — medir o tempo; se > 500 ms, reduzir tamanho (medido: 512 px ≈ 560 ms → 384 px ≈ 370 ms, ver `dev/texturas.html`)

### 1.4 Componente `solar-system`
- [x] Cria Sol + planetas como `<a-entity class="planet interactable" data-planet-id>` com `geometry: sphere` e material com a textura (`src` a partir do canvas)
- [x] Escala comprimida (`config.scene.distanceScale/radiusScale`) — tudo visível a partir da posição inicial da câmara; Sol com `emissive` + luz pontual; luz ambiente fraca
- [x] Órbitas: anel fino (`ring`/`torus`) por planeta; animação no `tick` com velocidade relativa ao período real (comprimida); rotação própria
- [x] Anéis de Saturno (textura procedural com faixas e transparência) e Lua da Terra
- [x] API pública de `CONTRATOS.md` §5: `getPlanetEl`, `detachPlanet`, `reattachPlanet` (animação de regresso ~600 ms), `setPaused`/`isPaused`, `highlight`
- [x] Consome `orbits-toggle`, `hand-fist` (alterna pausa), `planet-focus` (anima o `#rig` para perto do planeta); emite `orbits-state`

### 1.5 Ecrã inicial e HUD
- [x] Ecrã inicial legível de longe (é uma exposição de museu): título grande, subtítulo, 2 botões grandes
- [x] HUD discreto: modo atual, indicador de mão (consome `hand-status` — ⚪ sem mão / 🟢 mão detetada), botão som (emite `audio-toggle`), botão "Menu"
- [x] Rótulo com o nome do planeta por cima de cada planeta (texto A-Frame, sempre virado para a câmara)

### 1.6 Fecho
- [x] Testar fps (inspetor A-Frame `Ctrl+Alt+I` ou `stats`) ≥ 50 fps — custo medido: 1,3 ms por frame (render + tick, 890×842) numa GPU integrada AMD Radeon, 39 draw calls, ~82 mil triângulos
- [ ] Atualizar checklist, `registo-ia.md`, PR para `main`

## Critérios de aceitação
1. Abrir `localhost:8000` mostra o ecrã inicial sem erros na consola.
2. "Começar" entra no modo `explore`: Sol + 8 planetas com texturas distintas e reconhecíveis, a orbitar; Saturno com anéis; céu estrelado à volta.
3. Clicar num planeta com o rato (debug) emite `planet-selected` (verificável na consola).
4. `emit('orbits-toggle')` na consola pausa/retoma as órbitas; `emit('planet-focus', {id:'jupiter'})` leva a câmara a Júpiter.
5. `detachPlanet`/`reattachPlanet` funcionam a partir da consola sem o planeta "saltar".
6. ≥ 50 fps num portátil comum. Nenhum ficheiro de imagem/vídeo no repositório.

## Testes manuais
- [x] Chrome e Firefox, desktop · [x] telemóvel Android (só ver a cena) · [x] redimensionar janela (1280×600 e 375×812: a câmara recua em ecrãs ao alto para caber tudo)
- [x] Recarregar 3× — texturas iguais (seed determinística; ver impressões digitais em `dev/texturas.html`)

## Notas técnicas
- Textura a partir de canvas: `const tex = new THREE.CanvasTexture(canvas); mesh.material.map = tex; mesh.material.needsUpdate = true;` (após `object3dset`) — ou registar o canvas como asset com id e usar `src: #id`.
- `THREE` está disponível como global `AFRAME.THREE` / `THREE` com o build não-módulo do A-Frame.
- Para `detachPlanet` manter a posição no mundo: `anchor.object3D.attach(planet.object3D)` (three.js `Object3D.attach`).

## Prompt sugerido para o agente
> Lê AGENTS.md, PLANO.md, docs/CONTRATOS.md e docs/fases/FASE-1-cena-3d.md. Vamos fazer a Fase 1,
> começando pela sub-fase 1.1 na branch `fase-1-esqueleto`. Faz um commit por tarefa da checklist,
> testa como diz o AGENTS.md §5 e pára no fim da 1.1 para eu rever e fazer o PR.
