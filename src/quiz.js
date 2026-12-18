/**
 * quiz.js — Fase 4 (Pessoa B)
 * Componente A-Frame `quiz`: jogo "Arruma o Sistema Solar". O visitante responde agarrando um planeta
 * e largando-o no portal à volta do Sol (`#quiz-target`), ou clicando/tocando no planeta.
 * Cria a sua própria UI 2D dentro de `#ui` (painel da pergunta, ecrã final, botões de entrada e saída).
 * Emite: quiz-question, quiz-answer, quiz-end, mode-request, orbits-toggle, narrate, sfx
 * Consome: mode-change, planet-grab, planet-release, hand-move, hand-pinch-start, hand-status,
 *          hand-fist, narration-state, app-start, camera-error
 * Usa a API de `solar-system.js` (CONTRATOS.md §5): getPlanetEl, detachPlanet, reattachPlanet,
 * isPaused, resetView.
 *
 * Fases internas: off → question → feedback → question … → end. Errar não sai de `question`.
 */
import { EV, emit, on } from './events.js';
import { CONFIG } from './config.js';
import { PLANETS, byId } from './planets-data.js';
import { nameOf, pickRound } from './quiz-questions.js';

const THREE = AFRAME.THREE;
const Q = CONFIG.quiz;

/** Cores do anel-alvo e dos realces. O resultado também é dito em texto, para não depender da cor. */
const COLORS = { idle: 0xffb347, over: 0x4fd1ff, correct: 0x5dde8a, wrong: 0xff6b6b, pointer: 0xffffff };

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
 * Etiqueta de texto num sprite de tamanho constante no ecrã.
 * @param {string} text
 * @returns {THREE.Sprite}
 */
function makeTextSprite(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.font = '700 60px system-ui, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(5, 8, 20, 0.9)';
  ctx.strokeText(text, 256, 48);
  ctx.fillStyle = '#ffb347';
  ctx.fillText(text, 256, 48);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, transparent: true }));
  sprite.center.set(0.5, 1); // pendurada pelo topo: fica por baixo do anel
  sprite.scale.set(0.3, 0.3 * (96 / 512), 1);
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
    this.burst = null;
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
      on(EV.APP_START, ({ input } = {}) => { this.input = input; }),
      on(EV.CAMERA_ERROR, () => { this.input = 'mouse'; this.updateHelp(); }),
      on(EV.MODE_CHANGE, ({ mode } = {}) => this.onModeChange(mode)),
      on(EV.PLANET_GRAB, ({ id } = {}) => this.onGrab(id)),
      on(EV.PLANET_RELEASE, (d) => this.onRelease(d)),
      on(EV.NARRATION_STATE, ({ speaking } = {}) => { this.speaking = Boolean(speaking); }),
      on(EV.HAND_MOVE, ({ x, y }) => this.hoverButtons(x, y)),
      on(EV.HAND_STATUS, ({ detected } = {}) => { if (!detected) this.hoverButtons(-1, -1); }),
      on(EV.HAND_PINCH_START, ({ x, y }) => this.buttonAt(x, y)?.click()),
      on(EV.HAND_FIST, () => this.onFist()),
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
    [this.panel, this.endScreen, this.toggleButton, this.menuButton].forEach((el) => el.remove());
  },

  /** @returns {Object|null} componente solar-system (F1) */
  solar() {
    return document.getElementById('solar-system')?.components['solar-system'] ?? null;
  },

  // --- Construção -----------------------------------------------------------------------------

  /** Cria o `#quiz-target` (anel + etiqueta + estrelas) e os anéis de realce dos planetas. */
  buildTarget() {
    this.target = document.createElement('a-entity');
    this.target.id = 'quiz-target';
    this.targetRing = makeRing(0.93, COLORS.idle, 0.95);
    this.targetFill = new THREE.Mesh(
      new THREE.CircleGeometry(0.93, 64),
      new THREE.MeshBasicMaterial({ color: COLORS.idle, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
    );
    const disc = new THREE.Group();
    disc.add(this.targetRing, this.targetFill);
    disc.scale.setScalar(Q.targetRadius);
    this.targetDisc = disc;
    const label = makeTextSprite('Larga aqui');
    label.position.y = -Q.targetRadius - 0.4;
    this.target.object3D.add(disc, label);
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
    const button = (id, className, textContent, onClick) => {
      const b = html('button', { id, type: 'button', className: `quiz-btn ${className}`, textContent });
      b.addEventListener('click', () => { emit(EV.SFX, { name: 'click' }); onClick(); });
      return b;
    };

    this.progress = html('p', { className: 'quiz-progress' });
    this.question = html('p', { className: 'quiz-question' });
    this.message = html('p', { className: 'quiz-message', role: 'status' });
    this.panel = html('section', { id: 'quiz-panel', hidden: true, ariaLabel: 'Pergunta do quiz' },
      [this.progress, this.question, this.message]);

    this.endScore = html('p', { className: 'quiz-score' });
    this.endMessage = html('p', { className: 'quiz-end-message' });
    this.endScreen = html('section', { id: 'quiz-end', hidden: true, ariaLabel: 'Resultado do quiz' }, [
      html('h2', { textContent: 'Fim do quiz' }),
      this.endScore,
      this.endMessage,
      html('div', { className: 'quiz-actions' }, [
        button('quiz-again', 'quiz-btn-main', 'Jogar outra vez', () => this.startRound()),
        button('quiz-explore', '', 'Explorar', () => emit(EV.MODE_REQUEST, { mode: 'explore' })),
      ]),
    ]);

    // Um só botão no mesmo sítio: entra no quiz a partir de explorar e sai dele a meio.
    this.toggleButton = button('quiz-toggle', '', 'Jogar quiz', () => {
      emit(EV.MODE_REQUEST, { mode: this.mode === 'quiz' ? 'explore' : 'quiz' });
    });
    this.toggleButton.hidden = true;

    // Entrada direta a partir do ecrã inicial. Passa pelo "Começar" porque é esse clique que
    // escolhe o input e liberta a câmara e o áudio (main.js).
    this.menuButton = button('quiz-menu-start', '', 'Começar pelo quiz', () => {
      document.getElementById('start-button')?.click();
      emit(EV.MODE_REQUEST, { mode: 'quiz' });
    });
    this.menuButton.hidden = !document.getElementById('start-button');

    ui.append(this.panel, this.endScreen, this.toggleButton, this.menuButton);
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
    this.toggleButton.textContent = this.mode === 'quiz' ? 'Sair do quiz' : 'Jogar quiz';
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
    this.flash = null;
    this.clearBurst();
    this.panel.hidden = true;
    this.endScreen.hidden = true;
    emit(EV.ORBITS_TOGGLE, { paused: this.wasPaused });
  },

  /**
   * Punho mantido = sair do quiz. Adiado para depois de todos os ouvintes do `hand-fist`: o
   * solar-system também o ouve para alternar a pausa, e desfazia a que o `exit` repõe.
   * Com um planeta na mão ignora-se: uma pinça muito fechada parece um punho.
   */
  onFist() {
    if (this.phase === 'off') return;
    queueMicrotask(() => {
      if (this.phase === 'off') return;
      if (this.held) emit(EV.ORBITS_TOGGLE, { paused: true });
      else emit(EV.MODE_REQUEST, { mode: 'explore' });
    });
  },

  // --- Fluxo ----------------------------------------------------------------------------------

  /** Sorteia as perguntas e mostra a primeira. */
  startRound() {
    this.round = pickRound(PLANETS, Q.questionsPerRound);
    this.index = 0;
    this.score = 0;
    this.endScreen.hidden = true;
    this.panel.hidden = false;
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
    this.progress.textContent = `Pergunta ${this.index + 1} de ${this.round.length} · ${this.score} ${this.score === 1 ? 'ponto' : 'pontos'}`;
    this.question.textContent = q.texto;
    this.updateHelp();
    emit(EV.QUIZ_QUESTION, { index: this.index, total: this.round.length, questionId: q.id, text: q.texto });
  },

  /** Instrução de como responder com o input em uso, enquanto não houver erros nem avisos. */
  updateHelp() {
    if (this.phase !== 'question' || this.errors) return;
    this.setMessage(this.input === 'hands'
      ? 'Junta o polegar e o indicador sobre o planeta, leva-o até ao Sol e abre os dedos.'
      : 'Clica ou toca no planeta para o enviares para o Sol.');
  },

  /**
   * @param {string} text
   * @param {''|'correct'|'wrong'} [kind]
   */
  setMessage(text, kind = '') {
    this.message.textContent = text;
    this.message.dataset.kind = kind;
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
      if (this.errors < Q.errorsForHint) this.score++;
      this.phase = 'feedback';
      this.feedbackStart = performance.now();
      this.hintRing.visible = false;
      this.startBurst();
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
    this.target.object3D.visible = false;
    this.panel.hidden = true;
    this.endScore.textContent = `${this.score} de ${total}`;
    this.endMessage.textContent = ratio === 1 ? 'Perfeito! Conheces o sistema solar como a palma da tua mão.'
      : ratio >= 0.6 ? 'Muito bem! Já sabes bastante sobre os planetas.'
        : 'Boa tentativa! Explora os planetas e volta a jogar.';
    this.endScreen.hidden = false;
    this.updateToggle();
    emit(EV.QUIZ_END, { score: this.score, total });
    emit(EV.SFX, { name: 'quiz-end' });
    emit(EV.NARRATE, { text: `Acertaste ${this.score} de ${total}. ${this.endMessage.textContent}`, priority: 'high' });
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

  /** Realça o botão sob a mão: o cursor 3D fica por trás da UI e não chega como feedback. */
  hoverButtons(x, y) {
    const hit = this.buttonAt(x, y);
    if (hit === this.hoverButton) return;
    this.hoverButton?.classList.remove('hand-hover');
    hit?.classList.add('hand-hover');
    this.hoverButton = hit;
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

  /** Lança as estrelas do acerto a partir do centro do portal. */
  startBurst() {
    this.clearBurst();
    const positions = new Float32Array(Q.burstCount * 3);
    const colors = new Float32Array(Q.burstCount * 3);
    const color = new THREE.Color();
    const velocities = [];
    for (let i = 0; i < Q.burstCount; i++) {
      const speed = Q.burstSpeed * (0.35 + 0.65 * Math.random());
      velocities.push(new THREE.Vector3().randomDirection().multiplyScalar(speed));
      color.setHSL(0.08 + Math.random() * 0.5, 0.9, 0.7).toArray(colors, i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({
      map: this.starTexture, size: 16, sizeAttenuation: false, vertexColors: true, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    points.frustumCulled = false; // os limites calculados no 1.º frame (tudo no centro) ficavam errados
    points.renderOrder = 22;
    this.target.object3D.add(points);
    this.burst = { points, velocities, start: performance.now() };
  },

  /** Remove as estrelas e liberta a memória da GPU. */
  clearBurst() {
    if (!this.burst) return;
    const { points } = this.burst;
    points.removeFromParent();
    points.geometry.dispose();
    points.material.dispose();
    this.burst = null;
  },

  /** Por frame: portal, realces, planeta em voo, estrelas e passagem à pergunta seguinte. */
  tick() {
    if (this.phase === 'off') return;
    const now = performance.now();
    const cam = this.el.sceneEl.camera;

    cam.getWorldQuaternion(this.target.object3D.quaternion); // portal sempre de frente
    const over = this.trackHeld();
    const flashing = this.flash && now < this.flash.until;
    const color = flashing ? this.flash.color : over ? COLORS.over : COLORS.idle;
    this.targetRing.material.color.setHex(color);
    this.targetFill.material.color.setHex(color);
    this.targetFill.material.opacity = flashing || over ? 0.35 : 0.12;
    this.targetDisc.scale.setScalar(Q.targetRadius * (1 + 0.025 * Math.sin(now / 300)));

    if (this.hintRing.visible) this.placeRing(this.hintRing, this.round[this.index].respostaId, 1 + 0.15 * Math.sin(now / 180));
    this.pointerRing.visible = this.phase === 'question' && Boolean(this.hoverId) && !this.flying;
    if (this.pointerRing.visible) this.placeRing(this.pointerRing, this.hoverId, 1);

    if (this.flying) this.stepFlying(now);
    if (this.burst) this.stepBurst(now);

    if (this.phase === 'feedback') {
      const elapsed = now - this.feedbackStart;
      // Não cortar a explicação a meio, mas também não ficar preso se a voz do browser falhar.
      if (elapsed >= Q.feedbackMaxMs || (elapsed >= Q.feedbackMs && !this.speaking)) this.next();
    }
  },

  /**
   * Acompanha o planeta agarrado: regista quando sai do portal.
   * @returns {boolean} está neste momento por cima do portal (e contaria como resposta)
   */
  trackHeld() {
    if (!this.held) return false;
    this.measurePlanet(this.held.id, this.tmp);
    this.tmp.project(this.el.sceneEl.camera);
    const inside = this.inTarget(this.ndc.set(this.tmp.x, this.tmp.y));
    if (!inside) this.held.left = true;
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
    f.obj.position.copy(f.fromPos).multiplyScalar(1 - k);
    f.obj.scale.setScalar(Math.max(TINY, f.fromScale * (1 - k)));
    if (k >= 1 && !f.correct) this.returnFlying();
  },

  /** @param {number} now */
  stepBurst(now) {
    const { points, velocities, start } = this.burst;
    const t = (now - start) / Q.burstMs;
    if (t >= 1) {
      this.clearBurst();
      return;
    }
    // Saem depressa e vão travando (ease-out), a desaparecer.
    const travel = (1 - (1 - t) ** 2) * (Q.burstMs / 1000);
    const { position } = points.geometry.attributes;
    velocities.forEach((v, i) => position.setXYZ(i, v.x * travel, v.y * travel, v.z * travel));
    position.needsUpdate = true;
    points.material.opacity = 1 - t;
  },
});
