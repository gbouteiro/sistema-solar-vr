/**
 * quiz.js — Fase 4 (Pessoa B)
 * Componente A-Frame `quiz`: jogo "Arruma o Sistema Solar". O visitante responde agarrando um planeta
 * e largando-o no portal à volta do Sol (`#quiz-target`), ou clicando/tocando no planeta.
 * Cria a sua própria UI 2D dentro de `#ui` (painel da pergunta, ecrã final, botões de entrada e saída);
 * o aspeto está em styles/quiz.css.
 * Emite: quiz-question, quiz-answer, quiz-end, mode-request, orbits-toggle, narrate, sfx
 * Consome: mode-change, planet-grab, planet-release, hand-move, hand-pinch-start, hand-status,
 *          hand-fist (as órbitas ficam paradas), hand-palms (duas mãos abertas: sair), narration-state,
 *          app-start, camera-error
 * Usa a API de `solar-system.js` (CONTRATOS.md §5): getPlanetEl, detachPlanet, reattachPlanet,
 * isPaused, resetView.
 *
 * Fases internas: off → question → feedback → question … → end. Errar não sai de `question`.
 */
import { EV, emit, on } from './events.js';
import { CONFIG } from './config.js';
import { PLANETS, byId } from './planets-data.js';
import { QUESTIONS, nameOf, pickRound } from './quiz-questions.js';

const THREE = AFRAME.THREE;
const Q = CONFIG.quiz;

/** Cores do portal e dos realces (as da UI). O resultado também é dito em texto e muda de forma. */
const COLORS = { idle: 0xffb000, over: 0x9fdbe0, correct: 0x8fe0a0, wrong: 0xff8a70, pointer: 0xf4efe4 };

/** Como responder, conforme o input em uso. */
const HELP = {
  hands: 'Junta o polegar e o indicador sobre o planeta, leva-o até ao Sol e abre os dedos.',
  pointer: 'Clica ou toca no planeta para o enviares para o Sol.',
};

/** Quem pede menos movimento no sistema operativo vê os mesmos estados, sem as animações. */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Escala mínima do planeta "engolido": zero daria uma matriz sem inversa ao devolvê-lo à órbita. */
const TINY = 0.001;

/**
 * Cria um elemento HTML.
 * @param {string} tag
 * @param {Object} props  propriedades do elemento
 * @param {Element[]} [children]
 * @returns {HTMLElement}
 */
function html(tag, props, children = []) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

/**
 * Cria um anel que ignora a profundidade (nunca fica tapado por um planeta).
 * @param {number} inner
 * @param {number} color
 * @param {number} opacity
 * @returns {THREE.Mesh}
 */
function makeRing(inner, color, opacity) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(inner, 1, 64),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide }),
  );
  mesh.renderOrder = 20;
  return mesh;
}

/**
 * Etiqueta de texto num sprite de tamanho constante no ecrã (definido em `fitPortal`).
 * @param {string} text
 * @returns {THREE.Sprite}
 */
function makeTextSprite(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.font = '600 54px Bahnschrift, "DIN Alternate", "Avenir Next", "Roboto Condensed", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(5, 6, 15, 0.9)';
  ctx.strokeText(text, 256, 48);
  ctx.fillStyle = '#f4efe4';
  ctx.fillText(text, 256, 48);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, transparent: true }));
  sprite.center.set(0.5, 1); // pendurada pelo topo: fica por baixo do anel
  sprite.renderOrder = 21;
  return sprite;
}

/**
 * Textura de uma estrela de cinco pontas: sem ela, cada partícula seria um quadrado.
 * @returns {THREE.CanvasTexture}
 */
function makeStarTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 12 : 30;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    ctx.lineTo(32 + r * Math.cos(a), 32 + r * Math.sin(a));
  }
  ctx.fillStyle = '#fff';
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

/** Vértices do portal: passa a posição em raios do alvo (1 = `targetRadius`). */
const PORTAL_VERTEX = `
  varying vec2 vPos;
  void main() {
    vPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/**
 * Portal desenhado todo num só retângulo: anel, escala de instrumento, pontas, pulsos e onda de choque.
 * Um shader custa uma única chamada de desenho e as linhas ficam nítidas a qualquer distância.
 */
const PORTAL_FRAGMENT = `
  varying vec2 vPos;
  uniform vec3 uColor;
  uniform float uSpin, uPhase, uNear, uOver, uFlash, uWrong, uShock, uReveal, uBold;
  const float TAU = 6.2831853;

  // Linha de meia-espessura w à distância d, com a margem suavizada de um píxel.
  float stroke(float d, float w, float aa) { return 1.0 - smoothstep(w, w + aa, abs(d)); }

  // Traços radiais: n por volta, entre os raios a e b.
  float ticks(float turn, float n, float r, float a, float b, float w, float aa) {
    float d = (0.5 - abs(fract(turn * n) - 0.5)) / n * TAU * r;
    return stroke(d, w, aa) * smoothstep(a - aa, a, r) * (1.0 - smoothstep(b, b + aa, r));
  }

  void main() {
    float r = length(vPos);
    float aa = fwidth(r) * 1.2;
    float turn = atan(vPos.y, vPos.x) / TAU + 0.5;
    float lit = max(uOver, uFlash);

    // Anel do raio útil: quem larga dentro dele, responde. Num erro parte-se em traços.
    float ring = stroke(r - 1.0, 0.016 * uBold + 0.022 * lit, aa);
    ring *= 1.0 - uWrong * step(0.5, fract(turn * 14.0));
    float glow = exp(-abs(r - 1.0) * 9.0) * (0.22 + 0.4 * lit + 0.2 * uNear);

    // Escala a rodar devagar; os traços crescem quando um planeta se aproxima.
    // Com o portal pequeno (uBold > 1) há menos traços, mais grossos e compridos: continuam a ler-se.
    float grow = 0.09 * uNear + 0.06 * (uBold - 1.0);
    float fine = uBold > 1.35 ? 24.0 : 48.0;
    float scale = ticks(turn + uSpin, fine, r, 1.09, 1.14 + grow, 0.007 * uBold, aa) * 0.6;
    scale = max(scale, ticks(turn + uSpin, 8.0, r, 1.09, 1.22 + grow, 0.014 * uBold, aa));

    // Quatro pontas nas diagonais, viradas para dentro: "é aqui".
    vec2 q = abs(vPos);
    float along = (q.x + q.y) * 0.70710678 - 1.42 + 0.1 * uNear - 0.035 * sin(uPhase * TAU);
    float across = abs(q.x - q.y) * 0.70710678;
    float tip = smoothstep(0.0, aa, along) * (1.0 - smoothstep(0.17 * uBold, 0.17 * uBold + aa, along))
      * (1.0 - smoothstep(0.0, aa, across - along * 0.62));

    // Dois pulsos desfasados que convergem para o Sol.
    float p1 = fract(uPhase);
    float p2 = fract(uPhase + 0.5);
    float pulse = stroke(r - mix(0.97, 0.4, p1), 0.012, aa) * sin(p1 * 3.1415927)
      + stroke(r - mix(0.97, 0.4, p2), 0.012, aa) * sin(p2 * 3.1415927);
    float fill = (1.0 - smoothstep(1.0 - aa, 1.0, r)) * (0.05 + 0.2 * r * r * (0.35 + lit));

    // Onda de choque do acerto: uShock vai de 0 a 1 (1 = não há onda).
    float spread = 1.0 - pow(1.0 - uShock, 3.0);
    float fade = (1.0 - uShock) * (1.0 - uShock);
    float shock = stroke(r - (1.0 + 1.15 * spread), 0.02 + 0.05 * fade, aa * 2.0) * fade
      + stroke(r - (1.0 + 0.7 * spread), 0.012, aa) * fade * 0.7;

    float alpha = ring + glow + scale + tip * 0.9 + pulse * (0.45 + 0.4 * uNear) + fill;
    alpha *= smoothstep(0.0, 0.04, uReveal * 1.04 - fract(turn + 0.25));
    gl_FragColor = vec4(uColor, clamp(alpha + shock, 0.0, 1.0));
    #include <colorspace_fragment>
  }`;

/** Meio lado do retângulo do portal, em raios do alvo: tem de caber a onda de choque. */
const PORTAL_EXTENT = 2.25;

/** @returns {THREE.Mesh} o portal, com 1 unidade = raio útil */
function makePortal() {
  const uniforms = { uColor: { value: new THREE.Color(COLORS.idle) }, uShock: { value: 1 } };
  for (const name of ['uSpin', 'uPhase', 'uNear', 'uOver', 'uFlash', 'uWrong', 'uReveal', 'uBold']) uniforms[name] = { value: 0 };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(PORTAL_EXTENT * 2, PORTAL_EXTENT * 2),
    new THREE.ShaderMaterial({
      uniforms, vertexShader: PORTAL_VERTEX, fragmentShader: PORTAL_FRAGMENT, transparent: true, depthTest: false, depthWrite: false,
    }),
  );
  mesh.renderOrder = 20; // por cima dos planetas: nunca fica tapado
  return mesh;
}

/**
 * Estrelas do acerto. Cada uma tem um rasto: cópias mais pequenas e atrasadas no tempo. O movimento é
 * calculado na placa gráfica a partir do tempo, sem atualizar posições por frame.
 */
const STAR_VERTEX = `
  attribute vec3 aVelocity;
  attribute vec3 aColor;
  attribute float aLag;
  attribute float aSize;
  uniform float uTime, uTravel, uScale;
  varying vec3 vColor;
  varying float vAlpha, vAngle;
  void main() {
    float t = clamp(uTime - aLag * 0.07, 0.0, 1.0);
    // Saem depressa e vão travando.
    float travel = (1.0 - (1.0 - t) * (1.0 - t) * (1.0 - t)) * uTravel;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(aVelocity * travel, 1.0);
    gl_PointSize = aSize * uScale * (1.0 - 0.75 * aLag) * (1.0 - 0.5 * t);
    vColor = aColor;
    // A cabeça cintila no fim; o rasto é mais fraco e desaparece primeiro.
    float twinkle = 1.0 - 0.45 * t * (0.5 + 0.5 * sin(uTime * 34.0 + aSize * 9.0));
    vAlpha = step(0.0001, t) * (1.0 - t * t) * (1.0 - aLag) * (1.0 - aLag) * twinkle;
    vAngle = aSize + uTime * 2.5;
  }`;

const STAR_FRAGMENT = `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha, vAngle;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float s = sin(vAngle), k = cos(vAngle);
    vec4 star = texture2D(uMap, vec2(k * c.x - s * c.y, s * c.x + k * c.y) + 0.5);
    gl_FragColor = vec4(vColor, star.a * vAlpha);
    #include <colorspace_fragment>
  }`;

/**
 * Coloca um elemento na órbita, que é o bordo superior do painel: um arco de elipse.
 * `--u` é a posição horizontal (−1..1) e `--k` quanto o arco já desceu aí (0..1 do raio vertical).
 * @param {HTMLElement} el
 * @param {number} i posição na ronda
 * @param {number} total
 */
function placeOnRim(el, i, total) {
  const u = total > 1 ? (i / (total - 1) * 2 - 1) * Q.rimSpread : 0;
  el.style.setProperty('--u', u);
  el.style.setProperty('--k', 1 - Math.sqrt(1 - u * u));
}

/**
 * Corpo celeste em HTML, para a órbita do painel e para o ecrã final. A forma (cheio, vazio, riscado)
 * vem do `data-state`; a cor é a do planeta.
 * @param {number} i posição na ronda
 * @param {number} total
 * @returns {HTMLElement}
 */
function makeBody(i, total) {
  const el = html('li', { className: 'quiz-body' }, [
    html('span', { className: 'quiz-globe', ariaHidden: 'true' }),
    html('span', { className: 'quiz-body-text' }),
  ]);
  placeOnRim(el, i, total);
  return el;
}

/**
 * Pinta um corpo com as cores e o tamanho relativo do planeta.
 * @param {HTMLElement} el
 * @param {import('./planets-data.js').Planet} planet
 */
function paintBody(el, planet) {
  el.style.setProperty('--base', planet.cores.base);
  el.style.setProperty('--detail', planet.cores.detalhe);
  // Tamanhos muito comprimidos: Júpiter nota-se maior, mas Mercúrio continua visível.
  el.style.setProperty('--size', (0.76 * (planet.raioKm / 6371) ** 0.2).toFixed(2));
  el.classList.toggle('has-rings', Boolean(planet.aneis));
}

AFRAME.registerComponent('quiz', {
  /** Cria o alvo, os realces e a UI, e liga os eventos. */
  init() {
    this.phase = 'off';
    this.mode = 'menu';
    this.input = 'mouse';
    this.round = [];
    this.index = 0;
    this.score = 0;
    this.errors = 0;
    this.held = null;          // { id, left }: planeta na mão e se já esteve fora do alvo
    this.flying = null;        // { id, start, fromPos, fromScale, correct }: planeta a entrar no alvo
    this.hoverId = null;       // planeta sob o rato
    this.speaking = false;
    this.feedbackStart = 0;
    this.flash = null;         // { color, until }
    this.results = [];         // por pergunta: 'correct' | 'missed' (sem ponto) | undefined
    this.bursts = [];          // lançamentos de estrelas em curso
    this.timers = new Set();   // temporizadores da sequência final
    this.animations = new Set(); // animações da UI em curso, para as cancelar ao sair a meio
    this.hoverButton = {};     // botão sob cada mão, por 'left'|'right'
    this.lastPinchClick = -Infinity;
    this.endShownAt = -Infinity;
    this.starMaterial = null;  // o primeiro material das estrelas, nunca libertado (ver startBurst)
    this.near = 0;             // 0..1: proximidade do planeta agarrado ao portal
    this.shockStart = -Infinity;
    this.wasPaused = false;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.center = new THREE.Vector3(); // o alvo está à volta do Sol, na origem
    this.tmp = new THREE.Vector3();
    this.tmpScale = new THREE.Vector3();
    this.starTexture = makeStarTexture();

    this.buildTarget();
    this.buildUi();
    this.bindPointer();

    this.unsubscribe = [
      on(EV.APP_START, ({ input } = {}) => { this.input = input; this.updateHelp(); this.updateToggle(); }),
      on(EV.CAMERA_ERROR, () => { this.input = 'mouse'; this.updateHelp(); this.updateToggle(); }),
      on(EV.MODE_CHANGE, ({ mode } = {}) => this.onModeChange(mode)),
      on(EV.PLANET_GRAB, ({ id } = {}) => this.onGrab(id)),
      on(EV.PLANET_RELEASE, (d) => this.onRelease(d)),
      on(EV.NARRATION_STATE, ({ speaking } = {}) => { this.speaking = Boolean(speaking); }),
      on(EV.HAND_MOVE, ({ hand, x, y }) => this.hoverButtons(hand, x, y)),
      on(EV.HAND_STATUS, ({ detected } = {}) => {
        this.clearHover(); // mudou o número de mãos: a que ficou volta a marcar no próximo hand-move
        if (!detected) this.setPalms(0);
      }),
      on(EV.HAND_PINCH_START, ({ x, y }) => this.onPinch(x, y)),
      on(EV.HAND_FIST, () => this.onFist()),
      on(EV.HAND_PALMS, (d) => this.onPalms(d)),
    ];
  },

  /** Desfaz tudo o que o componente criou. */
  remove() {
    if (this.phase !== 'off') this.exit();
    this.unsubscribe.forEach((off) => off());
    this.pointerAbort.abort();
    this.target.remove();
    this.hintRing.removeFromParent();
    this.pointerRing.removeFromParent();
    this.starTexture.dispose();
    this.starMaterial?.dispose();
    [this.panel, this.endScreen, this.toggleButton, this.menuButton].forEach((el) => el.remove());
  },

  /** @returns {Object|null} componente solar-system (F1) */
  solar() {
    return document.getElementById('solar-system')?.components['solar-system'] ?? null;
  },

  // --- Construção -----------------------------------------------------------------------------

  /** Cria o `#quiz-target` (portal + etiqueta) e os anéis de realce dos planetas. */
  buildTarget() {
    this.target = document.createElement('a-entity');
    this.target.id = 'quiz-target';
    this.portal = makePortal();
    this.portal.scale.setScalar(Q.targetRadius);
    this.label = makeTextSprite('Larga aqui');
    this.target.object3D.add(this.portal, this.label);
    this.target.object3D.visible = false;
    this.el.appendChild(this.target);

    this.hintRing = makeRing(0.86, COLORS.correct, 0.95);
    this.pointerRing = makeRing(0.9, COLORS.pointer, 0.8);
    this.hintRing.visible = false;
    this.pointerRing.visible = false;
    this.el.object3D.add(this.hintRing, this.pointerRing);
  },

  /**
   * Cria a UI 2D. É feita aqui, e não no HTML, para `dev/quiz.html` e a app usarem a mesma.
   * Os botões `.quiz-btn` também se carregam com a pinça (ver `buttonAt`).
   */
  buildUi() {
    const ui = document.getElementById('ui');
    const button = (id, className, label, onClick) => {
      const b = html('button', { id, type: 'button', className }, [html('span', { className: 'quiz-btn-label', textContent: label })]);
      b.addEventListener('click', () => { emit(EV.SFX, { name: 'click' }); onClick(); });
      return b;
    };
    // Lembrete do gesto de sair, dentro do próprio botão: só aparece a quem joga com as mãos.
    const palmsHint = () => html('small', { className: 'quiz-btn-hint', textContent: 'Duas mãos abertas para sair', hidden: true });

    // A órbita é o bordo do painel: um corpo por pergunta e um marcador que viaja entre eles.
    this.orbit = html('ol', { className: 'quiz-orbit', ariaLabel: 'Progresso da ronda' });
    this.marker = html('span', { className: 'quiz-marker', ariaHidden: 'true' }, [html('span', {})]);
    this.progress = html('p', { className: 'quiz-progress' }, [html('span', {}), html('span', { className: 'quiz-points' })]);
    this.question = html('p', { className: 'quiz-question', ariaLive: 'polite' });
    this.message = html('p', { className: 'quiz-message', role: 'status' });
    this.questionSlot = html('div', { className: 'quiz-slot' }, [this.question, this.sizer('quiz-question', QUESTIONS.map((q) => q.texto))]);
    const messages = QUESTIONS.flatMap((q) => [
      `Certo! ${q.explicacao(byId(q.resposta(PLANETS)))}`, `Mercúrio não é a resposta. Dica: ${q.dica}`,
    ]);
    this.panel = html('section', { id: 'quiz-panel', hidden: true, ariaLabel: 'Pergunta do quiz' }, [
      this.marker, this.orbit, this.progress, this.questionSlot,
      html('div', { className: 'quiz-slot' }, [this.message, this.sizer('quiz-message', [...messages, ...Object.values(HELP)])]),
    ]);

    this.endTitle = html('h2', {});
    this.endOrbit = html('ol', { className: 'quiz-orbit', ariaLabel: 'Planetas da ronda' });
    this.endCount = html('strong', {});
    this.endTotal = html('span', {});
    this.endScore = html('p', { className: 'quiz-score' }, [this.endCount, this.endTotal]);
    this.endMessage = html('p', { className: 'quiz-end-message' });
    this.exploreButton = button('quiz-explore', 'quiz-btn', 'Explorar', () => emit(EV.MODE_REQUEST, { mode: 'explore' }));
    this.exploreButton.append(palmsHint());
    this.endScreen = html('section', { id: 'quiz-end', hidden: true, ariaLabel: 'Resultado do quiz' }, [
      this.endOrbit,
      html('div', { className: 'quiz-result' }, [this.endTitle, this.endScore]),
      html('div', { className: 'quiz-outro' }, [
        this.endMessage,
        html('div', { className: 'quiz-actions' }, [
          button('quiz-again', 'quiz-btn quiz-btn-main', 'Jogar outra vez', () => this.startRound()),
          this.exploreButton,
        ]),
      ]),
    ]);

    // Um só botão no mesmo sítio: entra no quiz a partir de explorar e sai dele a meio.
    this.toggleButton = button('quiz-toggle', 'quiz-btn', 'Jogar quiz', () => {
      emit(EV.MODE_REQUEST, { mode: this.mode === 'quiz' ? 'explore' : 'quiz' });
    });
    this.toggleButton.append(palmsHint());
    this.toggleButton.hidden = true;

    // Entrada direta a partir do ecrã inicial. Passa pelo "Começar" porque é esse clique que
    // escolhe o input e liberta a câmara e o áudio (main.js).
    this.menuButton = button('quiz-menu-start', 'btn-secondary', 'Começar pelo quiz', () => {
      document.getElementById('start-button')?.click();
      emit(EV.MODE_REQUEST, { mode: 'quiz' });
    });
    this.menuButton.hidden = !document.getElementById('start-button');

    ui.append(this.panel, this.endScreen, this.toggleButton);
    (document.querySelector('.start-actions') ?? ui).append(this.menuButton);
  },

  /**
   * Cópia invisível do texto mais comprido que pode aparecer num sítio, na mesma célula do texto real:
   * reserva logo a altura máxima, seja qual for o ecrã, e o painel nunca salta.
   * @param {string} className
   * @param {string[]} texts
   * @returns {HTMLElement}
   */
  sizer(className, texts) {
    const longest = texts.reduce((a, b) => (b.length > a.length ? b : a));
    return html('p', { className: `${className} quiz-sizer`, ariaHidden: 'true', textContent: longest });
  },

  /**
   * Responder com rato ou toque: clicar num planeta envia-o para o portal. Não se usa o
   * `planet-selected` do rato porque esse exige acertar em cheio, e Mercúrio tem 2–3 píxeis.
   */
  bindPointer() {
    this.pointerAbort = new AbortController();
    const { signal } = this.pointerAbort;
    const attach = () => {
      const { canvas } = this.el.sceneEl;
      canvas.addEventListener('pointerdown', (e) => {
        this.press = { x: e.clientX, y: e.clientY, grabbed: false };
      }, { signal });
      canvas.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse') {
          this.hoverId = this.phase === 'question' ? this.planetAtPointer(e) : null;
        }
      }, { signal });
      canvas.addEventListener('pointerleave', () => { this.hoverId = null; }, { signal });
      canvas.addEventListener('pointerup', (e) => {
        const press = this.press;
        this.press = null;
        // `grabbed`: um toque longo que agarrou o planeta (F5) responde pelo `planet-release`.
        if (!press || press.grabbed || this.held || this.phase !== 'question') return;
        if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > Q.clickMaxMovePx) return;
        const id = this.planetAtPointer(e);
        if (id) this.answer(id);
      }, { signal });
    };
    const { sceneEl } = this.el;
    if (sceneEl.hasLoaded) attach();
    else sceneEl.addEventListener('loaded', attach, { once: true });
  },

  // --- Entrada e saída ------------------------------------------------------------------------

  /** @param {'menu'|'explore'|'quiz'} mode */
  onModeChange(mode) {
    this.mode = mode;
    this.menuButton.hidden = mode !== 'menu' || !document.getElementById('start-button');
    if (mode === 'quiz') this.enter();
    else if (this.phase !== 'off') this.exit();
    this.updateToggle();
  },

  /** O botão de entrar/sair não aparece no menu nem no ecrã final (que já tem "Explorar"). */
  updateToggle() {
    this.toggleButton.hidden = this.mode === 'menu' || this.phase === 'end';
    this.toggleButton.querySelector('.quiz-btn-label').textContent = this.mode === 'quiz' ? 'Sair do quiz' : 'Jogar quiz';
    const gesture = this.input === 'hands' && this.mode === 'quiz';
    this.toggleButton.querySelector('.quiz-btn-hint').hidden = !gesture;
    this.exploreButton.querySelector('.quiz-btn-hint').hidden = !gesture;
  },

  /** Prepara a cena (órbitas paradas, vista inicial, portal visível) e começa uma ronda. */
  enter() {
    const solar = this.solar();
    this.wasPaused = solar?.isPaused() ?? false;
    emit(EV.ORBITS_TOGGLE, { paused: true });
    // O portal tem de estar à vista, mesmo que se viesse de um foco num planeta ou de olhar à volta.
    solar?.resetView();
    const look = document.getElementById('camera')?.components['look-controls'];
    if (look?.pitchObject) look.pitchObject.rotation.x = 0;
    if (look?.yawObject) look.yawObject.rotation.y = 0;
    this.startRound();
  },

  /** Repõe a cena como estava. Um planeta ainda na mão é devolvido por quem o agarrou. */
  exit() {
    this.phase = 'off';
    this.returnFlying();
    this.target.object3D.visible = false;
    this.hintRing.visible = false;
    this.pointerRing.visible = false;
    this.hoverId = null;
    this.stopEffects();
    this.panel.hidden = true;
    this.endScreen.hidden = true;
    emit(EV.ORBITS_TOGGLE, { paused: this.wasPaused });
  },

  /** Cancela tudo o que esteja a meio: sequência final, animações da UI, estrelas, onda e gesto. */
  stopEffects() {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.animations.forEach((a) => a.cancel());
    this.animations.clear();
    this.clearBursts();
    this.flash = null;
    this.shockStart = -Infinity;
    this.setPalms(0);
  },

  /**
   * O punho alterna a pausa das órbitas (solar-system), mas no quiz elas ficam sempre paradas: com os
   * planetas a andar era difícil responder. Adiado para depois de todos os ouvintes do `hand-fist`,
   * senão a ordem de registo decidia quem ganhava.
   */
  onFist() {
    queueMicrotask(() => {
      if (this.phase !== 'off') emit(EV.ORBITS_TOGGLE, { paused: true });
    });
  },

  /**
   * Duas mãos abertas e paradas = sair do quiz. Com um planeta na mão ignora-se: é engano.
   * @param {{progress: number, done: boolean}} d
   */
  onPalms({ progress = 0, done = false } = {}) {
    if (this.phase === 'off' || this.held) {
      this.setPalms(0);
      return;
    }
    this.setPalms(done ? 0 : progress);
    if (done) emit(EV.MODE_REQUEST, { mode: 'explore' });
  },

  /**
   * Enche o botão de sair à medida que o gesto avança (no ecrã final, o "Explorar").
   * @param {number} progress 0..1
   */
  setPalms(progress) {
    const active = this.phase === 'end' ? this.exploreButton : this.toggleButton;
    for (const b of [this.toggleButton, this.exploreButton]) {
      b.style.setProperty('--palms', b === active ? clamp01(progress) : 0);
    }
  },

  /**
   * Adia uma ação da sequência final; `stopEffects` cancela as que faltarem.
   * @param {number} ms
   * @param {() => void} action
   */
  later(ms, action) {
    const timer = setTimeout(() => { this.timers.delete(timer); action(); }, ms);
    this.timers.add(timer);
  },

  /**
   * Anima um elemento da UI, exceto com movimento reduzido.
   * @param {HTMLElement} el
   * @param {Keyframe[]} frames
   * @param {KeyframeAnimationOptions} options
   * @param {() => void} [done] chamada no fim ou se for cancelada
   */
  animate(el, frames, options, done = () => {}) {
    if (reducedMotion.matches) {
      done();
      return;
    }
    const animation = el.animate(frames, { easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards', ...options });
    const end = () => { this.animations.delete(animation); done(); };
    animation.onfinish = end;
    animation.oncancel = end;
    this.animations.add(animation);
  },

  // --- Fluxo ----------------------------------------------------------------------------------

  /** Sorteia as perguntas e mostra a primeira. */
  startRound() {
    this.stopEffects();
    this.returnFlying();
    this.round = pickRound(PLANETS, Q.questionsPerRound);
    this.index = 0;
    this.score = 0;
    this.results = [];
    this.orbit.replaceChildren(...this.round.map((_, i) => makeBody(i, this.round.length)));
    this.question.textContent = '';
    this.endScreen.hidden = true;
    this.panel.hidden = false;
    this.portal.material.uniforms.uReveal.value = 0; // o anel volta a desenhar-se
    this.target.object3D.visible = true;
    this.showQuestion();
    this.updateToggle();
  },

  /** Mostra a pergunta atual e anuncia-a (o narrador lê-a). */
  showQuestion() {
    const q = this.round[this.index];
    this.phase = 'question';
    this.errors = 0;
    this.hintRing.visible = false;
    this.progress.firstChild.textContent = `Pergunta ${this.index + 1} de ${this.round.length}`;
    this.updatePoints();
    this.updateOrbit();
    placeOnRim(this.marker, this.index, this.round.length);
    this.swapQuestion(q.texto);
    this.updateHelp();
    emit(EV.QUIZ_QUESTION, { index: this.index, total: this.round.length, questionId: q.id, text: q.texto });
  },

  /** Pontuação junto ao número da pergunta. */
  updatePoints() {
    this.progress.lastChild.textContent = `${this.score} ${this.score === 1 ? 'ponto' : 'pontos'}`;
  },

  /** Estado de cada corpo da órbita, com o mesmo em texto para leitores de ecrã. */
  updateOrbit() {
    [...this.orbit.children].forEach((el, i) => {
      const result = this.results[i];
      const planet = byId(this.round[i].respostaId);
      const state = result ?? (i === this.index ? 'current' : 'pending');
      if (result && el.dataset.state !== result) {
        paintBody(el, planet);
        this.animate(el.firstChild, [{ transform: 'scale(0.2)' }, { transform: 'scale(1.7)', offset: 0.45 }, { transform: 'scale(1)' }], { duration: 650 });
      }
      el.dataset.state = state;
      const text = { correct: `certa, ${planet.nome}`, missed: `sem ponto, era ${planet.nome}`, current: 'atual', pending: 'por responder' }[state];
      el.lastChild.textContent = `Pergunta ${i + 1}: ${text}`;
    });
  },

  /**
   * Troca a pergunta: a antiga sai para a esquerda e a nova entra da direita, como os corpos da órbita.
   * @param {string} text
   */
  swapQuestion(text) {
    const before = this.question.textContent;
    this.question.textContent = text;
    if (before) {
      const ghost = html('p', { className: 'quiz-question', ariaHidden: 'true', textContent: before });
      this.questionSlot.append(ghost);
      this.animate(ghost, [{ opacity: 1 }, { opacity: 0, transform: 'translateX(-2.5rem)' }], { duration: 220, easing: 'ease-in', fill: 'both' }, () => ghost.remove());
    }
    this.animate(this.question, [{ opacity: 0, transform: 'translateX(3rem)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: before ? 160 : 250 });
  },

  /** Instrução de como responder com o input em uso, enquanto não houver erros nem avisos. */
  updateHelp() {
    if (this.phase !== 'question' || this.errors) return;
    this.setMessage(this.input === 'hands' ? HELP.hands : HELP.pointer);
  },

  /**
   * @param {string} text
   * @param {''|'correct'|'wrong'} [kind]
   */
  setMessage(text, kind = '') {
    this.message.textContent = text;
    this.message.dataset.kind = kind;
    this.panel.dataset.kind = kind; // o bordo do painel acompanha
    if (kind === 'wrong') {
      // Abanar a cabeça: "não". Curto e pequeno, para se continuar a ler.
      const shake = [0, -10, 9, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` }));
      this.animate(this.panel, shake, { duration: 420, easing: 'ease-out' });
    } else if (kind === 'correct') {
      this.animate(this.message, [{ opacity: 0, transform: 'translateY(0.7rem)' }, { opacity: 1, transform: 'none' }], { duration: 500 });
    }
  },

  /** @param {string} id */
  onGrab(id) {
    if (this.press) this.press.grabbed = true;
    // Voltou a agarrar o planeta que ia a entrar no portal: agora é da mão.
    if (this.flying?.id === id) this.flying = null;
    this.held = { id, left: false };
  },

  /**
   * Planeta largado: no portal é uma resposta, fora dele volta à órbita sem penalização.
   * A decisão é adiada para depois dos outros ouvintes: ao voltar ao menu, o hand-cursor larga o
   * planeta no centro do ecrã (em cima do Sol) e isso não pode contar como resposta.
   * @param {{id: string, x: number, y: number}} d
   */
  onRelease({ id, x, y } = {}) {
    const held = this.held?.id === id ? this.held : null;
    this.held = null;
    queueMicrotask(() => {
      if (this.mode !== 'quiz') return; // quem largou já o devolveu
      const inside = this.inTarget(this.ndc.set(x * 2 - 1, 1 - y * 2));
      if (this.phase === 'question' && !this.flying && inside) {
        // Mercúrio e Vénus podem estar desenhados dentro do portal: agarrar e largar sem sair
        // dele é quase sempre engano, não uma resposta.
        if (!held || held.left) {
          this.answer(id);
          return;
        }
        this.setMessage(`Tira ${nameOf(byId(id))} do portal e volta a largar lá dentro.`);
      }
      this.solar()?.reattachPlanet(id, { animate: true });
    });
  },

  /**
   * Avalia uma resposta e dá o feedback.
   * @param {string} id planeta escolhido
   */
  answer(id) {
    if (this.phase !== 'question' || this.flying) return;
    if (id === 'sun') {
      this.setMessage('O Sol é uma estrela. Escolhe um planeta.');
      this.solar()?.reattachPlanet(id, { animate: true });
      return;
    }
    const q = this.round[this.index];
    const planet = byId(id);
    const correct = id === q.respostaId;
    this.flyToTarget(id, correct);
    this.hoverId = null;
    this.flash = { color: correct ? COLORS.correct : COLORS.wrong, until: performance.now() + Q.flashMs };
    // O audio.js toca o som de acerto/erro a partir deste evento; emitir também `sfx` duplicava-o.
    emit(EV.QUIZ_ANSWER, { questionId: q.id, planetId: id, correct });

    if (correct) {
      // Só conta ponto quem acerta antes de a dica mostrar a resposta.
      const scored = this.errors < Q.errorsForHint;
      if (scored) this.score++;
      this.results[this.index] = scored ? 'correct' : 'missed';
      this.updatePoints();
      this.updateOrbit();
      this.phase = 'feedback';
      this.feedbackStart = performance.now();
      this.hintRing.visible = false;
      this.say(`Certo! ${q.explicacao(planet)}`, 'correct');
      return;
    }
    this.errors++;
    if (this.errors >= Q.errorsForHint) {
      this.hintRing.visible = true;
      this.say(`${nameOf(planet, true)} não é a resposta. Dica: ${q.dica}`, 'wrong');
    } else {
      this.say(`${nameOf(planet, true)} não é a resposta. Tenta outra vez.`, 'wrong');
    }
  },

  /**
   * Mostra e narra um feedback.
   * @param {string} text
   * @param {'correct'|'wrong'} kind
   */
  say(text, kind) {
    this.setMessage(text, kind);
    emit(EV.NARRATE, { text, priority: 'high' });
  },

  /** Passa à pergunta seguinte ou ao fim. */
  next() {
    this.returnFlying();
    this.index++;
    if (this.index < this.round.length) this.showQuestion();
    else this.finish();
  },

  /** Ecrã final com pontuação e mensagem conforme o resultado. */
  finish() {
    const total = this.round.length;
    const ratio = this.score / total;
    this.phase = 'end';
    this.stopEffects();
    this.target.object3D.visible = false;
    this.panel.hidden = true;
    this.endTitle.textContent = ratio === 1 ? 'Ronda perfeita' : 'Fim do quiz';
    this.endTotal.textContent = ` de ${total}`;
    this.endMessage.textContent = ratio === 1 ? 'Perfeito! Conheces o sistema solar como a palma da tua mão.'
      : ratio >= 0.6 ? 'Muito bem! Já sabes bastante sobre os planetas.'
        : 'Boa tentativa! Explora os planetas e volta a jogar.';
    this.endScreen.hidden = false;
    this.endShownAt = performance.now();
    this.playEnding(ratio === 1);
    this.updateToggle();
    emit(EV.QUIZ_END, { score: this.score, total });
    emit(EV.SFX, { name: 'quiz-end' });
    emit(EV.NARRATE, { text: `Acertaste ${this.score} de ${total}. ${this.endMessage.textContent}`, priority: 'high' });
  },

  /**
   * Sequência do ecrã final: os planetas da ronda acendem um a um, cada ponto soma quando o seu planeta
   * acende, e no fim entra a mensagem. Os botões não se mexem: são alvos de pinça desde o início.
   * @param {boolean} perfect todas certas: estrelas com as cores dos planetas
   */
  playEnding(perfect) {
    const total = this.round.length;
    const bodies = this.round.map(({ respostaId }, i) => {
      const planet = byId(respostaId);
      const missed = this.results[i] === 'missed';
      const el = makeBody(i, total);
      paintBody(el, planet);
      el.dataset.state = missed ? 'missed' : 'correct';
      el.lastChild.textContent = planet.nome;
      el.lastChild.append(html('span', { className: 'quiz-sr', textContent: missed ? ', sem ponto' : ', certa' }));
      return el;
    });
    this.endOrbit.replaceChildren(...bodies);
    this.endScreen.classList.remove('is-done', 'is-perfect');
    this.endCount.textContent = '0';

    const light = (i) => {
      bodies[i].classList.add('is-lit');
      const lit = bodies.slice(0, i + 1).filter((b) => b.dataset.state === 'correct').length;
      const count = String(i === total - 1 ? this.score : Math.min(lit, this.score));
      if (count === this.endCount.textContent) return;
      this.endCount.textContent = count;
      this.animate(this.endCount, [{ transform: 'scale(0.6)' }, { transform: 'scale(1)' }], { duration: 400, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
    };
    const done = () => {
      this.endScreen.classList.add('is-done');
      this.endScreen.classList.toggle('is-perfect', perfect);
    };
    if (reducedMotion.matches) {
      bodies.forEach((_, i) => light(i));
      done();
      return;
    }
    bodies.forEach((_, i) => this.later(Q.endDelayMs + i * Q.endStepMs, () => light(i)));
    const end = Q.endDelayMs + total * Q.endStepMs;
    this.later(end, done);
    if (perfect) {
      const colors = this.round.map(({ respostaId }) => byId(respostaId).cores.base);
      for (let i = 0; i < Q.perfectBursts; i++) {
        this.later(end + i * Q.perfectBurstGapMs, () => this.startBurst(colors, Q.perfectBurstSpeed, 0.6));
      }
    }
  },

  // --- Geometria ------------------------------------------------------------------------------

  /**
   * Um ponto do ecrã está dentro do portal? Mede-se a distância do Sol ao raio que sai da câmara, e
   * não ao planeta: o planeta agarrado está a ~1,5 m da câmara e o Sol a ~47 m, por isso a
   * distância 3D entre os dois nunca seria pequena, mesmo com um por cima do outro.
   * @param {THREE.Vector2} ndc
   * @returns {boolean}
   */
  inTarget(ndc) {
    this.raycaster.setFromCamera(ndc, this.el.sceneEl.camera);
    return this.raycaster.ray.distanceToPoint(this.center) <= Q.targetRadius;
  },

  /**
   * Centro de um planeta no mundo e o seu raio visual.
   * @param {string} id
   * @param {THREE.Vector3} out recebe a posição
   * @returns {number} raio (m)
   */
  measurePlanet(id, out) {
    const el = this.solar()?.getPlanetEl(id);
    if (!el) return 0;
    el.object3D.getWorldPosition(out);
    return (el.getAttribute('geometry')?.radius ?? 1) * el.object3D.getWorldScale(this.tmpScale).x;
  },

  /**
   * Planeta sob o ponteiro, com folga de `clickTolerancePx` à volta do disco. O Sol fica de fora:
   * não é resposta e tapava Mercúrio quando este passa à frente.
   * @param {PointerEvent} e
   * @returns {string|null}
   */
  planetAtPointer(e) {
    const { camera, canvas } = this.el.sceneEl;
    const box = canvas.getBoundingClientRect();
    const camPos = camera.getWorldPosition(new THREE.Vector3());
    const pxPerUnit = box.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    let best = null;
    let bestGap = Q.clickTolerancePx;
    for (const { id, tipo } of PLANETS) {
      if (tipo === 'estrela') continue;
      const radius = this.measurePlanet(id, this.tmp);
      const radiusPx = (radius / this.tmp.distanceTo(camPos)) * pxPerUnit;
      this.tmp.project(camera);
      if (this.tmp.z > 1) continue; // atrás da câmara
      const px = box.left + (this.tmp.x + 1) / 2 * box.width;
      const py = box.top + (1 - this.tmp.y) / 2 * box.height;
      const gap = Math.hypot(px - e.clientX, py - e.clientY) - radiusPx;
      if (gap < bestGap) {
        bestGap = gap;
        best = id;
      }
    }
    return best;
  },

  // --- Botões com a mão -----------------------------------------------------------------------

  /**
   * Botão do quiz sob a mão. São botões HTML, invisíveis para o raycaster do hand-cursor, por isso
   * a pinça é comparada com o retângulo de cada um no ecrã.
   * @param {number} x normalizado 0..1
   * @param {number} y normalizado 0..1
   * @returns {HTMLButtonElement|null}
   */
  buttonAt(x, y) {
    if (this.mode === 'menu') return null;
    const px = x * window.innerWidth;
    const py = y * window.innerHeight;
    let best = null;
    let bestGap = Q.buttonMarginPx;
    for (const b of document.querySelectorAll('#ui .quiz-btn')) {
      const r = b.getBoundingClientRect();
      if (!r.width) continue; // escondido
      const gap = Math.hypot(Math.max(r.left - px, 0, px - r.right), Math.max(r.top - py, 0, py - r.bottom));
      if (gap < bestGap) {
        bestGap = gap;
        best = b;
      }
    }
    return best;
  },

  /**
   * Pinça sobre um botão = clique. Ignora a pinça logo a seguir a outra (se a deteção falha a meio, a
   * mesma pinça chega duas vezes) e a que apanha o ecrã final ainda a aparecer, por ir a um planeta.
   * @param {number} x @param {number} y
   */
  onPinch(x, y) {
    const now = performance.now();
    if (now - this.lastPinchClick < Q.pinchClickGapMs) return;
    if (this.phase === 'end' && now - this.endShownAt < Q.endPinchGuardMs) return;
    const button = this.buttonAt(x, y);
    if (!button) return;
    this.lastPinchClick = now;
    button.click();
  },

  /**
   * Realça o botão sob a mão: o cursor 3D fica por trás da UI e não chega como feedback. Cada mão tem
   * o seu, senão com duas mãos o realce piscava.
   * @param {'left'|'right'} hand @param {number} x @param {number} y
   */
  hoverButtons(hand, x, y) {
    const hit = this.buttonAt(x, y);
    const before = this.hoverButton[hand];
    if (hit === before) return;
    this.hoverButton[hand] = hit;
    if (before && !Object.values(this.hoverButton).includes(before)) before.classList.remove('hand-hover');
    hit?.classList.add('hand-hover');
  },

  /** Tira o realce de todos os botões. */
  clearHover() {
    Object.values(this.hoverButton).forEach((b) => b?.classList.remove('hand-hover'));
    this.hoverButton = {};
  },

  // --- Animação -------------------------------------------------------------------------------

  /**
   * Prende o planeta ao portal e começa o voo até ao centro.
   * @param {string} id
   * @param {boolean} correct
   */
  flyToTarget(id, correct) {
    const solar = this.solar();
    const obj = solar?.getPlanetEl(id)?.object3D;
    if (!obj) return;
    solar.detachPlanet(id, this.target);
    this.flying = { id, obj, correct, start: performance.now(), fromPos: obj.position.clone(), fromScale: obj.scale.x };
  },

  /** Devolve à órbita o planeta que está no portal, se houver. */
  returnFlying() {
    if (!this.flying) return;
    this.solar()?.reattachPlanet(this.flying.id, { animate: true });
    this.flying = null;
  },

  /**
   * O planeta certo chegou ao centro: onda de choque no portal e estrelas com a cor dele.
   * @param {string} id
   */
  impact(id) {
    this.shockStart = performance.now();
    this.startBurst(['#ffb000', '#f4efe4', byId(id).cores.base], Q.burstSpeed);
  },

  /**
   * Lança estrelas a partir do Sol.
   * @param {string[]} palette cores, escolhidas à sorte
   * @param {number} speed velocidade máxima (m/s)
   * @param {number} [slowest] fração de `speed` das estrelas mais lentas
   */
  startBurst(palette, speed, slowest = 0.3) {
    if (reducedMotion.matches) return;
    const data = { position: [], aVelocity: [], aColor: [], aLag: [], aSize: [] };
    const colors = palette.map((c) => new THREE.Color(c));
    const velocity = new THREE.Vector3();
    for (let i = 0; i < Q.burstCount; i++) {
      // Explosão achatada e virada para a câmara: a que vai em profundidade mal se via.
      velocity.randomDirection();
      velocity.z *= 0.4;
      velocity.normalize().applyQuaternion(this.target.object3D.quaternion)
        .multiplyScalar(speed * (slowest + (1 - slowest) * Math.random()));
      const color = colors[Math.floor(Math.random() * colors.length)];
      const size = Q.burstMinPx + (Q.burstMaxPx - Q.burstMinPx) * Math.random() ** 2.5; // muitas pequenas, poucas grandes
      for (let j = 0; j < Q.burstTrail; j++) {
        data.position.push(0, 0, 0);
        data.aVelocity.push(...velocity.toArray());
        data.aColor.push(...color.toArray());
        data.aLag.push(j / Q.burstTrail);
        data.aSize.push(size);
      }
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(data)) {
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, name === 'aLag' || name === 'aSize' ? 1 : 3));
    }
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.starTexture },
        uTime: { value: 0 },
        uTravel: { value: Q.burstMs / 1000 / 2 },
        // Com o portal pequeno (telemóvel), estrelas mais pequenas: senão tapavam-no.
        uScale: { value: this.el.sceneEl.renderer.getPixelRatio() / Math.max(1, this.portal.material.uniforms.uBold.value) },
      },
      vertexShader: STAR_VERTEX,
      fragmentShader: STAR_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    // Guardar um material vivo mantém o shader compilado: senão recompilava em cada acerto.
    this.starMaterial ??= material;
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false; // o movimento só existe na placa gráfica: os limites calculados seriam um ponto
    points.renderOrder = 22;
    this.el.object3D.add(points); // e não no portal, que no ecrã final está escondido
    this.bursts.push({ points, start: performance.now() });
  },

  /**
   * Remove estrelas e liberta a memória da placa gráfica.
   * @param {(b: {start: number}) => boolean} [which] por omissão, todas
   */
  clearBursts(which = () => true) {
    this.bursts = this.bursts.filter((b) => {
      if (!which(b)) return true;
      b.points.removeFromParent();
      b.points.geometry.dispose();
      if (b.points.material !== this.starMaterial) b.points.material.dispose();
      return false;
    });
  },

  /**
   * Por frame: portal, realces, planeta em voo, estrelas e passagem à pergunta seguinte.
   * @param {number} time
   * @param {number} dt ms desde o último frame
   */
  tick(time, dt) {
    if (this.phase === 'off') return;
    const now = performance.now();
    const cam = this.el.sceneEl.camera;

    cam.getWorldQuaternion(this.target.object3D.quaternion); // portal sempre de frente
    this.stepPortal(now, dt, this.trackHeld());

    if (this.hintRing.visible) this.placeRing(this.hintRing, this.round[this.index].respostaId, reducedMotion.matches ? 1 : 1 + 0.15 * Math.sin(now / 180));
    this.pointerRing.visible = this.phase === 'question' && Boolean(this.hoverId) && !this.flying;
    if (this.pointerRing.visible) this.placeRing(this.pointerRing, this.hoverId, 1);

    if (this.flying) this.stepFlying(now);
    for (const { points, start } of this.bursts) points.material.uniforms.uTime.value = (now - start) / Q.burstMs;
    this.clearBursts(({ start }) => now - start >= Q.burstMs);

    if (this.phase === 'feedback') {
      const elapsed = now - this.feedbackStart;
      // Não cortar a explicação a meio, mas também não ficar preso se a voz do browser falhar.
      if (elapsed >= Q.feedbackMaxMs || (elapsed >= Q.feedbackMs && !this.speaking)) this.next();
    }
  },

  /** Mantém o desenho do portal e a etiqueta legíveis quando o portal ocupa poucos píxeis (telemóvel). */
  fitPortal() {
    const { camera, canvas } = this.el.sceneEl;
    const pxPerUnit = canvas.clientHeight / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const radiusPx = (Q.targetRadius / camera.getWorldPosition(this.tmp).length()) * pxPerUnit;
    const bold = THREE.MathUtils.clamp(Q.portalFullPx / radiusPx, 1, 2.2);
    this.portal.material.uniforms.uBold.value = bold;
    const fontPx = THREE.MathUtils.clamp(canvas.clientHeight * 0.026, Q.labelMinPx, Q.labelMaxPx);
    const height = (fontPx * 96) / 54 / pxPerUnit; // a letra ocupa 54 dos 96 píxeis de altura do canvas
    this.label.scale.set(height * (512 / 96), height, 1);
    this.label.position.y = -Q.targetRadius * (1.28 + 0.24 * (bold - 1));
  },

  /**
   * Atualiza o portal: cor, rotação da escala, pulsos, aproximação de um planeta e onda de choque.
   * @param {number} now
   * @param {number} dt
   * @param {boolean} over há um planeta agarrado por cima, que contaria como resposta
   */
  stepPortal(now, dt, over) {
    if (!this.target.object3D.visible) return;
    this.fitPortal();
    const u = this.portal.material.uniforms;
    const flashing = Boolean(this.flash) && now < this.flash.until;
    u.uColor.value.setHex(flashing ? this.flash.color : over ? COLORS.over : COLORS.idle);
    u.uWrong.value = flashing && this.flash.color === COLORS.wrong ? 1 : 0;
    // Suavização independente dos fps: as mudanças de estado nunca são um salto.
    const ease = 1 - Math.exp(-dt / Q.portalEaseMs);
    const near = Math.max(this.near, this.pointerRing.visible ? 0.4 : 0); // o rato sobre um planeta também conta
    u.uNear.value += (near - u.uNear.value) * ease;
    u.uOver.value += (Number(over) - u.uOver.value) * ease;
    u.uFlash.value += (Number(flashing) - u.uFlash.value) * ease;
    if (reducedMotion.matches) {
      u.uReveal.value = 1;
      u.uShock.value = 1;
      u.uPhase.value = 0.25;
      return;
    }
    u.uShock.value = clamp01((now - this.shockStart) / Q.shockMs);
    u.uReveal.value = Math.min(1, u.uReveal.value + dt / Q.revealMs);
    // Acumulam-se aqui, em vez de multiplicar o tempo, para poderem acelerar sem saltos.
    const pace = 1 + 1.5 * u.uNear.value;
    u.uSpin.value = (u.uSpin.value + (dt / Q.portalTurnMs) * pace) % 1;
    u.uPhase.value = (u.uPhase.value + (dt / Q.portalPulseMs) * pace) % 1;
  },

  /**
   * Acompanha o planeta agarrado: regista quando sai do portal.
   * @returns {boolean} está neste momento por cima do portal (e contaria como resposta)
   */
  trackHeld() {
    this.near = 0;
    if (!this.held) return false;
    this.measurePlanet(this.held.id, this.tmp);
    this.tmp.project(this.el.sceneEl.camera);
    const inside = this.inTarget(this.ndc.set(this.tmp.x, this.tmp.y));
    if (!inside) this.held.left = true;
    // `inTarget` deixou o raio apontado ao planeta: 0 a três raios do centro, 1 no bordo do portal.
    this.near = clamp01((3 - this.raycaster.ray.distanceToPoint(this.center) / Q.targetRadius) / 2);
    return inside && this.held.left && this.phase === 'question';
  },

  /**
   * Põe um anel à volta de um planeta, virado para a câmara e com um tamanho mínimo no ecrã.
   * @param {THREE.Mesh} ring
   * @param {string} id
   * @param {number} pulse multiplicador do tamanho
   */
  placeRing(ring, id, pulse) {
    const cam = this.el.sceneEl.camera;
    const radius = this.measurePlanet(id, ring.position);
    const distance = ring.position.distanceTo(cam.getWorldPosition(this.tmp));
    ring.scale.setScalar(Math.max(radius * 1.6, distance * 0.03) * pulse);
    cam.getWorldQuaternion(ring.quaternion);
  },

  /**
   * Voo até ao centro do portal. À chegada, um planeta errado é logo devolvido; o certo fica lá
   * dentro até à pergunta seguinte.
   * @param {number} now
   */
  stepFlying(now) {
    const f = this.flying;
    const k = Math.min(1, (now - f.start) / Q.flyMs);
    const pull = k * k; // acelera: é o Sol que o puxa
    f.obj.position.copy(f.fromPos).multiplyScalar(1 - pull);
    f.obj.scale.setScalar(Math.max(TINY, f.fromScale * (1 - pull)));
    if (k < 1) return;
    if (!f.correct) this.returnFlying();
    else if (!f.landed) {
      f.landed = true;
      this.impact(f.id);
    }
  },
});
