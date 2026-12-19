/**
 * mobile-fallback.js — Fase 5 (Pessoa A)
 * Modo telemóvel (UC3, sem webcam): olhar à volta com o giroscópio, tocar num planeta para o escolher,
 * toque longo para o agarrar e arrastar sem abrir a informação (o quiz funciona igual) e pinça com
 * dois dedos para zoom.
 * Emite os mesmos eventos que as mãos (CONTRATOS.md §2.2), por isso o resto da app não distingue.
 * Emite: planet-selected (source 'touch'), planet-deselected, planet-grab, planet-release, camera-zoom
 * Consome: app-start, camera-error, mode-change
 * Usa a API de `solar-system.js` (CONTRATOS.md §5): getPlanetEl, detachPlanet, reattachPlanet.
 *
 * O giroscópio é o `look-controls` do A-Frame (magic window), que já o lê nos telemóveis. Aqui só se
 * pede a autorização que o iOS exige, dentro do clique em "Começar": a janela própria do A-Frame
 * está desligada no index.html porque é em inglês e aparecia também no modo mãos.
 */
import { CONFIG } from './config.js';
import { EV, emit, on } from './events.js';

const THREE = AFRAME.THREE;
const M = CONFIG.mobile;
const H = CONFIG.hands; // o planeta agarrado fica igual ao das mãos: mesma distância e tamanho

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/** @returns {boolean} ecrã tátil (telemóvel/tablet), onde o toque e o giroscópio fazem sentido */
const isTouchScreen = () => window.matchMedia('(pointer: coarse)').matches;

/** Mostra um aviso no `#toast` da interface (o mesmo dos erros de câmara). */
let noticeTimer = 0;
function showNotice(text) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { toast.hidden = true; }, M.noticeMs);
}

const NO_GYRO = 'Não foi possível usar o movimento do telemóvel. Arrasta o dedo no ecrã para olhar à volta.';
const NO_GYRO_HTTPS = 'O movimento do telemóvel só funciona com a página aberta em https://. '
  + 'Entretanto, arrasta o dedo no ecrã para olhar à volta.';

/**
 * Pede acesso aos sensores de orientação. Só o iOS o exige, e só aceita o pedido dentro de um gesto
 * do utilizador (clique ou toque), por isso é chamado diretamente nesses handlers.
 * Ao ser autorizado avisa o `look-controls`, que fica à espera deste evento da cena.
 */
function requestOrientation() {
  if (!window.isSecureContext) {
    showNotice(NO_GYRO_HTTPS); // Chrome e Safari só dão os sensores em https (ou localhost)
    return;
  }
  const ask = window.DeviceOrientationEvent?.requestPermission;
  if (typeof ask !== 'function') return; // Android e computadores: não há pedido a fazer
  window.DeviceOrientationEvent.requestPermission()
    .then((answer) => {
      if (answer === 'granted') document.querySelector('a-scene')?.emit('deviceorientationpermissiongranted');
      else showNotice(NO_GYRO);
    })
    .catch(() => showNotice(NO_GYRO));
}

// "Começar" (e "Começar pelo quiz", que o reencaminha) com "Toque ou rato" num ecrã tátil: é o gesto
// do utilizador de que o iOS precisa. Corre antes do main.js tratar o clique, mas não depende dele.
document.getElementById('start-button')?.addEventListener('click', () => {
  const choice = document.querySelector('input[name="input"]:checked')?.value;
  if (choice !== 'hands' && isTouchScreen()) requestOrientation();
});

AFRAME.registerSystem('mobile-fallback', {
  /** Estado, âncora do planeta agarrado e ligações aos eventos. */
  init() {
    this.active = false;       // só no modo telemóvel
    this.mode = 'menu';
    this.pointers = new Map(); // dedos no ecrã: pointerId → { x, y } (píxeis)
    this.press = null;         // { pointerId, x, y, id, moved, timer } — toque de um dedo em curso
    this.grab = null;          // { pointerId, id, el, start, fromPos, fromScale, toScale, x, y }
    this.pinchDistance = 0;    // distância entre os dois dedos no último passo da pinça (0 = sem pinça)

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.tmp = new THREE.Vector3();
    this.tmp2 = new THREE.Vector3();

    this.unsubscribe = [
      on(EV.APP_START, ({ input } = {}) => { this.active = input === 'mobile'; }),
      // Escolheu as mãos mas a câmara falhou: num ecrã tátil o main.js passa a toque e este modo
      // liga-se sozinho. O pedido do iOS fica para o próximo toque, que é um gesto do utilizador.
      on(EV.CAMERA_ERROR, () => {
        if (!isTouchScreen()) return;
        this.active = true;
        // Sem https o aviso do main.js já explica que nem a câmara nem o movimento funcionam.
        if (window.isSecureContext) window.addEventListener('touchend', requestOrientation, { once: true });
      }),
      on(EV.MODE_CHANGE, ({ mode } = {}) => this.onModeChange(mode)),
    ];

    const { sceneEl } = this;
    if (sceneEl.hasLoaded) this.attach();
    else sceneEl.addEventListener('loaded', () => this.attach(), { once: true });
  },

  /** Cria a âncora (filha da câmara, como a das mãos) e ouve os dedos no canvas. */
  attach() {
    const camera = document.getElementById('camera');
    this.look = camera.components['look-controls'];
    this.relativeGyro();
    this.anchor = document.createElement('a-entity');
    this.anchor.id = 'touch-anchor';
    camera.appendChild(this.anchor);

    const canvas = this.sceneEl.canvas;
    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerup', (e) => this.onUp(e, true));
    canvas.addEventListener('pointercancel', (e) => this.onUp(e, false));
  },

  /** @returns {Object|null} componente solar-system (F1) */
  solar() {
    return document.getElementById('solar-system')?.components['solar-system'] ?? null;
  },

  /**
   * Giroscópio relativo à forma como se segura o telemóvel. O `look-controls` usa a inclinação
   * absoluta do sensor: a vista geral (stage.js) só aparecia como foi pensada com o telemóvel na
   * vertical. Segurado inclinado para trás, como é normal, a câmara olhava para baixo da vista e os
   * planetas nem apareciam; ao rodar o ecrã a rotação horizontal dava um salto. Aqui a inclinação
   * guardada na última recentragem passa a ser o "a direito". Recentra-se em cada mudança de modo
   * (quando o stage.js voa para a nova vista) e quando o ecrã roda.
   */
  relativeGyro() {
    const look = this.look;
    if (!look?.updateMagicWindowOrientation || look.recenterWrapped) return;
    look.recenterWrapped = true;
    const update = look.updateMagicWindowOrientation;
    const absolute = look.magicWindowAbsoluteEuler;
    const delta = look.magicWindowDeltaEuler;
    const zero = { x: 0, z: 0 };
    look.updateMagicWindowOrientation = function updateRelative() {
      update.call(this);
      // Só quando o A-Frame acabou de pôr os valores absolutos: sensor ligado e já com leituras.
      if (!this.magicWindowControls?.enabled || !this.previousMagicWindowYaw) return;
      if (this.recenterNext) {
        this.recenterNext = false;
        zero.x = absolute.x;
        zero.z = absolute.z;
        delta.y = 0;
      }
      // O A-Frame volta a pôr x e z absolutos em cada leitura, por isso subtrair não acumula.
      delta.x -= zero.x;
      delta.z -= zero.z;
    };
    const ask = () => { look.recenterNext = true; };
    // Ao rodar o ecrã, as primeiras leituras ainda podem vir na orientação antiga: repete-se depois.
    const turned = () => { ask(); setTimeout(ask, M.recenterDelayMs); };
    ask();
    on(EV.MODE_CHANGE, ask);
    if (screen.orientation) screen.orientation.addEventListener('change', turned);
    else window.addEventListener('orientationchange', turned);
  },

  /**
   * Ao voltar ao menu larga o que estiver agarrado e esquece os dedos.
   * @param {'menu'|'explore'|'quiz'} mode
   */
  onModeChange(mode) {
    this.mode = mode;
    if (mode !== 'menu') return;
    if (this.grab) this.release(0.5, 0.5);
    this.clearPress();
    this.pointers.clear();
    this.pinchDistance = 0;
    this.lockLook(false);
  },

  /** @param {PointerEvent} e */
  accepts(e) {
    return this.active && this.mode !== 'menu' && e.pointerType === 'touch';
  },

  /**
   * Dedo no ecrã: com um dedo começa um toque (e o temporizador do toque longo se estiver sobre um
   * planeta); com o segundo começa a pinça de zoom.
   * @param {PointerEvent} e
   */
  onDown(e) {
    if (!this.accepts(e)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.grab) return; // com um planeta na mão, outro dedo não faz nada

    if (this.pointers.size === 2) {
      this.clearPress();
      this.pinchDistance = this.fingerDistance();
      this.lockLook(true);
      return;
    }
    if (this.pointers.size > 2) return;

    const id = this.pick(e.clientX, e.clientY);
    this.press = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, id, moved: false, timer: 0 };
    if (id) this.press.timer = setTimeout(() => this.startGrab(), M.longPressMs);
  },

  /** @param {PointerEvent} e */
  onMove(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.grab) {
      if (e.pointerId === this.grab.pointerId) [this.grab.x, this.grab.y] = this.normalize(e);
      return;
    }
    if (this.pinchDistance && this.pointers.size === 2) {
      this.stepPinch();
      return;
    }
    const p = this.press;
    if (p && !p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > M.tapMaxMovePx) {
      // Está a arrastar a vista (look-controls): já não é toque nem toque longo.
      p.moved = true;
      clearTimeout(p.timer);
    }
  },

  /**
   * Dedo levantado. Toque curto sobre um planeta → escolhê-lo; no vazio → fechar a informação
   * (`planet-deselected`); fim do arrasto → largar.
   * @param {PointerEvent} e
   * @param {boolean} lifted false se o browser cancelou o toque (não conta como toque)
   */
  onUp(e, lifted) {
    if (!this.pointers.delete(e.pointerId)) return;

    if (this.grab) {
      if (e.pointerId === this.grab.pointerId) {
        const [x, y] = this.normalize(e);
        this.release(x, y);
      }
    } else if (this.press?.pointerId === e.pointerId) {
      const { id, moved } = this.press;
      if (lifted && !moved) {
        if (id) emit(EV.PLANET_SELECTED, { id, source: 'touch' });
        else emit(EV.PLANET_DESELECTED, { source: 'touch' });
      }
    }
    if (this.press?.pointerId === e.pointerId) this.clearPress();

    if (this.pointers.size < 2) this.pinchDistance = 0;
    if (!this.grab && !this.pinchDistance) this.lockLook(false);
  },

  /** Cancela o toque em curso (e o temporizador do toque longo). */
  clearPress() {
    if (this.press) clearTimeout(this.press.timer);
    this.press = null;
  },

  /**
   * O arrastar de um dedo roda a vista (look-controls). Enquanto se arrasta um planeta ou se faz
   * pinça, isso faria a cena fugir debaixo dos dedos, por isso desliga-se.
   * @param {boolean} locked
   */
  lockLook(locked) {
    const camera = document.getElementById('camera');
    if (camera && camera.getAttribute('look-controls')?.touchEnabled === locked) {
      camera.setAttribute('look-controls', 'touchEnabled', !locked);
    }
  },

  // --- Zoom com dois dedos ----------------------------------------------------------------------

  /** @returns {number} distância em píxeis entre os dois dedos no ecrã */
  fingerDistance() {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  },

  /**
   * Variação relativa da distância entre dedos → `camera-zoom`, como o zoom das duas mãos.
   * A base só avança quando o delta é emitido, para movimentos lentos também contarem.
   */
  stepPinch() {
    const distance = this.fingerDistance();
    const delta = (distance - this.pinchDistance) / this.pinchDistance;
    if (Math.abs(delta) < M.pinchMinDelta) return;
    this.pinchDistance = distance;
    emit(EV.CAMERA_ZOOM, { delta });
  },

  // --- Agarrar e arrastar -----------------------------------------------------------------------

  /** Toque longo sobre um planeta: tira-o da órbita para debaixo do dedo. */
  startGrab() {
    const p = this.press;
    const solar = this.solar();
    const el = solar?.getPlanetEl(p?.id);
    if (!el || p.moved || this.mode === 'menu') return;
    const [x, y] = this.normalize({ clientX: p.x, clientY: p.y });
    this.updateAnchor(x, y);
    solar.detachPlanet(p.id, this.anchor);
    const radius = el.getAttribute('geometry')?.radius ?? 1;
    const obj = el.object3D;
    this.grab = {
      pointerId: p.pointerId, id: p.id, el, x, y,
      start: performance.now(),
      fromPos: obj.position.clone(),
      fromScale: obj.scale.clone(),
      toScale: (H.grabbedRadius * this.lens()) / radius,
    };
    this.press = null;
    this.lockLook(true);
    // Confirmação no próprio dedo de que o toque longo resultou. Sem um toque real antes, o Chrome
    // recusa e escreve um erro na consola, por isso só se tenta depois de haver interação.
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(M.vibrateMs);
    // Agarrar não abre a informação, ao contrário das mãos (onde a pinça é a única forma de escolher):
    // no toque a informação já vem do toque curto e, ao alto, a folha tapava metade do ecrã enquanto se
    // arrasta. A que estiver aberta fecha-se, para o planeta agarrado se ver bem.
    emit(EV.PLANET_GRAB, { id: p.id });
    emit(EV.PLANET_DESELECTED, { source: 'touch' });
  },

  /**
   * Larga o planeta. No modo explore volta à órbita; no quiz quem decide é o quiz.js (F4).
   * @param {number} x
   * @param {number} y
   */
  release(x, y) {
    const { id } = this.grab;
    this.grab = null;
    if (this.mode !== 'quiz') this.solar()?.reattachPlanet(id, { animate: true });
    emit(EV.PLANET_RELEASE, { id, x, y });
  },

  /**
   * Por frame: o planeta agarrado segue o dedo, aproxima-se e encolhe; depois roda devagar.
   * @param {number} time
   * @param {number} dt ms desde o último frame
   */
  tick(time, dt) {
    const g = this.grab;
    if (!g) return;
    this.updateAnchor(g.x, g.y);
    const obj = g.el.object3D;
    const k = easeOutCubic(Math.min(1, (performance.now() - g.start) / H.grabMs));
    obj.position.lerpVectors(g.fromPos, this.tmp.set(0, 0, 0), k);
    const s = THREE.MathUtils.lerp(g.fromScale.x, g.toScale, k);
    obj.scale.set(s, s, s);
    obj.rotateY(H.grabSpin * (dt || 16) / 1000);
  },

  /**
   * Põe a âncora no raio que passa pelo dedo, a `anchorDistance` da câmara (coordenadas da câmara).
   * Um pouco acima do dedo seria mais visível, mas no quiz o ponto de largada tem de ser o do dedo.
   * @param {number} x 0..1
   * @param {number} y 0..1
   */
  updateAnchor(x, y) {
    const cam = this.sceneEl.camera;
    const p = this.tmp.set(x * 2 - 1, -(y * 2 - 1), 0.5).unproject(cam);
    cam.worldToLocal(p).normalize().multiplyScalar(H.anchorDistance);
    this.anchor.object3D.position.copy(p);
  },

  /**
   * Fator da lente atual em relação a `CONFIG.hands.referenceFov` (o stage.js muda o campo de visão
   * conforme o ecrã); assim o planeta agarrado tem sempre o mesmo tamanho aparente.
   * @returns {number}
   */
  lens() {
    const half = (deg) => Math.tan(THREE.MathUtils.degToRad(deg) / 2);
    return half(this.sceneEl.camera.fov) / half(H.referenceFov);
  },

  /**
   * @param {{clientX: number, clientY: number}} e
   * @returns {[number, number]} posição normalizada (0..1) no canvas
   */
  normalize(e) {
    const r = this.sceneEl.canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  },

  /**
   * Planeta debaixo do dedo: o nome dele (stage.js), o raycast exato e, se falharem, o planeta cujo
   * disco no ecrã está a menos de `tapTolerancePx` — Mercúrio visto de longe tem 2–3 píxeis e a ponta
   * de um dedo uns 40.
   * @param {number} clientX
   * @param {number} clientY
   * @returns {string|null} id do planeta
   */
  pick(clientX, clientY) {
    const scene = this.sceneEl;
    const label = scene.systems.stage?.planetAtLabel(clientX, clientY);
    if (label) return label;
    const cam = scene.camera;
    const [x, y] = this.normalize({ clientX, clientY });
    this.ndc.set(x * 2 - 1, -(y * 2 - 1));
    this.raycaster.setFromCamera(this.ndc, cam);
    const targets = [...scene.querySelectorAll('.interactable')].map((el) => el.object3D).filter(Boolean);
    const hit = this.raycaster.intersectObjects(targets, true)[0];
    for (let o = hit?.object; o; o = o.parent) {
      if (o.el?.dataset?.planetId) return o.el.dataset.planetId;
    }

    const canvas = scene.canvas;
    const halfW = canvas.clientWidth / 2;
    const halfH = canvas.clientHeight / 2;
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const camPos = cam.getWorldPosition(this.tmp2);
    let best = null;
    let bestGap = M.tapTolerancePx;
    for (const obj of targets) {
      const id = obj.el?.dataset?.planetId;
      if (!id) continue;
      const center = obj.getWorldPosition(new THREE.Vector3());
      const screen = center.clone().project(cam);
      if (screen.z > 1) continue; // atrás da câmara
      const radius = (obj.el.getAttribute('geometry')?.radius ?? 0) * obj.getWorldScale(this.tmp).x;
      const radiusPx = (radius / (center.distanceTo(camPos) * tanHalfFov)) * halfH;
      const gap = Math.hypot((screen.x - this.ndc.x) * halfW, (screen.y - this.ndc.y) * halfH) - radiusPx;
      if (gap < bestGap) {
        bestGap = gap;
        best = id;
      }
    }
    return best;
  },
});
