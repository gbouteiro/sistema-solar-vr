/**
 * hand-cursor.js — Fase 2 (Pessoa B)
 * Componente A-Frame `hand-cursor`: um anel 3D que segue o indicador (eventos `hand-move`),
 * deteta planetas por raycast a partir da câmara e permite agarrá-los com pinça, trazê-los para
 * perto, movê-los com a mão e largá-los. Faz também o zoom da cena (move o `#rig`).
 * Emite: planet-hover, planet-grab, planet-release, planet-selected (source 'hand')
 * Consome: app-start, mode-change, hand-move, hand-pinch-start, hand-pinch-end, hand-zoom,
 *          camera-zoom, hand-status
 * Usa a API de `solar-system.js` (CONTRATOS.md §5): highlight, detachPlanet, reattachPlanet.
 */
import { EV, emit, on } from './events.js';
import { CONFIG } from './config.js';

const H = CONFIG.hands;

/** Se a mão principal não for vista durante isto (ms), a outra mão passa a controlar o cursor. */
const PRIMARY_SWITCH_MS = 300;

/** Cores do anel: normal, sobre um planeta, em pinça (feedback imediato do estado). */
const COLORS = { idle: 0xffffff, hover: 0x4fd1ff, pinch: 0xffb347 };

/** @param {number} k 0..1 */
const easeOutCubic = (k) => 1 - Math.pow(1 - k, 3);

AFRAME.registerComponent('hand-cursor', {
  /** Cria o anel, o `#hand-anchor` e liga os eventos. */
  init() {
    this.active = false;       // só com input 'hands' e fora do menu
    this.mode = 'menu';
    this.primary = null;       // mão que controla o cursor ('left'|'right')
    this.hands = {};           // por mão: { x, y, pinching, seen }
    this.hoverId = null;
    this.grab = null;          // { id, hand, start, fromPos, fromScale, toScale }
    this.zoomPending = 0;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.tmp = new THREE.Vector3();
    this.tmp2 = new THREE.Vector3();

    // Anel sempre por cima de tudo (depthTest off), para nunca ficar escondido atrás de um planeta.
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1, 40),
      new THREE.MeshBasicMaterial({ color: COLORS.idle, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }),
    );
    ring.renderOrder = 999;
    this.ring = ring;
    this.el.setObject3D('mesh', ring);
    this.el.object3D.visible = false;

    // Âncora do planeta agarrado: filha da câmara, para acompanhar o zoom e o olhar.
    const camera = document.getElementById('camera');
    this.anchor = document.createElement('a-entity');
    this.anchor.id = 'hand-anchor';
    this.anchor.setAttribute('position', `0 0 ${-H.anchorDistance}`);
    camera.appendChild(this.anchor);

    this.unsubscribe = [
      on(EV.APP_START, ({ input } = {}) => { this.active = input === 'hands'; }),
      on(EV.MODE_CHANGE, ({ mode } = {}) => this.onModeChange(mode)),
      on(EV.CAMERA_ERROR, () => { this.active = false; this.hide(); }),
      on(EV.HAND_MOVE, (d) => this.onMove(d)),
      on(EV.HAND_PINCH_START, (d) => this.onPinchStart(d)),
      on(EV.HAND_PINCH_END, (d) => this.onPinchEnd(d)),
      on(EV.HAND_ZOOM, ({ delta = 0 } = {}) => { this.zoomPending += delta * H.zoomGain; }),
      on(EV.CAMERA_ZOOM, ({ delta = 0 } = {}) => { this.zoomPending += delta * H.zoomGain; }),
    ];
  },

  /** Cancela as subscrições. */
  remove() {
    this.unsubscribe.forEach((off) => off());
    this.anchor?.remove();
  },

  /**
   * Fator da lente atual em relação à de `CONFIG.hands.referenceFov`. O stage.js muda o campo de visão
   * conforme o ecrã; sem isto o cursor e o planeta agarrado mudavam de tamanho aparente com ele.
   * @returns {number}
   */
  lens() {
    const half = (deg) => Math.tan(THREE.MathUtils.degToRad(deg) / 2);
    return half(this.el.sceneEl.camera.fov) / half(H.referenceFov);
  },

  /** @returns {Object|null} componente solar-system (F1) */
  solar() {
    return document.getElementById('solar-system')?.components['solar-system'] ?? null;
  },

  /**
   * Ao voltar ao menu larga o que tiver na mão; no quiz o planeta agarrado mantém-se.
   * @param {'menu'|'explore'|'quiz'} mode
   */
  onModeChange(mode) {
    this.mode = mode;
    if (mode === 'menu') {
      if (this.grab) this.release(0.5, 0.5);
      this.zoomPending = 0;
      this.hide();
    }
  },

  /**
   * Guarda a posição da mão e escolhe a mão principal.
   * @param {{hand:string, x:number, y:number, pinching:boolean}} d
   */
  onMove({ hand, x, y, pinching }) {
    if (!this.active || this.mode === 'menu') return;
    const now = performance.now();
    this.hands[hand] = { x, y, pinching, seen: now };
    // Enquanto agarra, o cursor fica preso à mão que agarrou; senão, a principal só muda se sumir.
    const current = this.hands[this.primary];
    if (!this.grab && (!current || now - current.seen > PRIMARY_SWITCH_MS)) this.primary = hand;
  },

  /**
   * Pinça sobre um planeta → agarrá-lo.
   * @param {{hand:string}} d
   */
  onPinchStart({ hand }) {
    if (!this.active || this.mode === 'menu' || this.grab) return;
    if (hand !== this.primary || !this.hoverId) return;
    this.grabPlanet(this.hoverId, hand);
  },

  /**
   * Fim da pinça da mão que agarrou → largar.
   * @param {{hand:string, x:number, y:number}} d
   */
  onPinchEnd({ hand, x, y }) {
    if (this.grab && hand === this.grab.hand) this.release(x, y);
  },

  /**
   * Tira o planeta da órbita para a âncora e anima-o até à mão, reduzido a `grabbedRadius`.
   * @param {string} id
   * @param {string} hand
   */
  grabPlanet(id, hand) {
    const solar = this.solar();
    const el = solar?.getPlanetEl(id);
    if (!el) return;
    solar.highlight(id, false);
    this.updateAnchor(this.hands[hand]);
    solar.detachPlanet(id, this.anchor);
    const radius = el.getAttribute('geometry')?.radius ?? 1;
    const obj = el.object3D;
    this.grab = {
      id, hand, el,
      start: performance.now(),
      fromPos: obj.position.clone(),
      fromScale: obj.scale.clone(),
      toScale: (H.grabbedRadius * this.lens()) / radius,
    };
    this.setHover(null);
    emit(EV.PLANET_GRAB, { id });
    emit(EV.PLANET_SELECTED, { id, source: 'hand' });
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
   * Muda o planeta em hover, com realce e evento só quando muda.
   * @param {string|null} id
   */
  setHover(id) {
    if (id === this.hoverId) return;
    const solar = this.solar();
    if (this.hoverId) solar?.highlight(this.hoverId, false);
    this.hoverId = id;
    if (id) solar?.highlight(id, true);
    emit(EV.PLANET_HOVER, { id });
  },

  /** Esconde o cursor e limpa o hover. */
  hide() {
    this.el.object3D.visible = false;
    this.setHover(null);
  },

  /**
   * Põe a âncora no raio da mão, a `anchorDistance` da câmara (coordenadas locais da câmara).
   * @param {{x:number, y:number}} h
   */
  updateAnchor(h) {
    if (!h) return;
    const cam = this.el.sceneEl.camera;
    // Ponto no plano a 0.5 de profundidade NDC → direção do raio no espaço da câmara.
    const p = this.tmp.set(h.x * 2 - 1, -(h.y * 2 - 1), 0.5).unproject(cam);
    cam.worldToLocal(p).normalize().multiplyScalar(H.anchorDistance);
    this.anchor.object3D.position.copy(p);
  },

  /**
   * Procura o planeta sob o cursor: raycast exato e, se falhar, o planeta cujo disco no ecrã está
   * a menos de `hitRadiusPx` — Mercúrio visto de longe tem 2–3 píxeis, impossível de acertar à mão.
   * @returns {{id: string, point: THREE.Vector3}|null}
   */
  pick() {
    const scene = this.el.sceneEl;
    const cam = scene.camera;
    this.raycaster.setFromCamera(this.ndc, cam);
    const targets = [];
    scene.querySelectorAll('.interactable').forEach((el) => {
      if (el !== this.grab?.el && el.object3D) targets.push(el.object3D);
    });
    const hit = this.raycaster.intersectObjects(targets, true)[0];
    if (hit) {
      let o = hit.object;
      while (o && !o.el?.dataset?.planetId) o = o.parent;
      if (o) return { id: o.el.dataset.planetId, point: hit.point };
    }

    // Tolerância em píxeis à volta do disco projetado de cada planeta.
    const canvas = scene.canvas;
    const halfH = canvas.clientHeight / 2;
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const camPos = cam.getWorldPosition(this.tmp2);
    let best = null;
    let bestGap = H.hitRadiusPx;
    for (const obj of targets) {
      const el = obj.el;
      const id = el?.dataset?.planetId;
      if (!id) continue;
      const center = obj.getWorldPosition(new THREE.Vector3());
      const depth = center.distanceTo(camPos);
      const radius = (el.getAttribute('geometry')?.radius ?? 0) * obj.getWorldScale(this.tmp).x;
      const screen = center.clone().project(cam);
      if (screen.z > 1) continue; // atrás da câmara
      const dx = (screen.x - this.ndc.x) * canvas.clientWidth / 2;
      const dy = (screen.y - this.ndc.y) * halfH;
      const radiusPx = (radius / (depth * tanHalfFov)) * halfH;
      const gap = Math.hypot(dx, dy) - radiusPx;
      if (gap < bestGap) {
        bestGap = gap;
        best = { id, point: center };
      }
    }
    return best;
  },

  /**
   * Por frame: timeout das mãos, cursor + hover, planeta agarrado e zoom.
   * @param {number} time
   * @param {number} dt ms desde o último frame
   */
  tick(time, dt) {
    if (this.mode === 'menu') return;
    // O zoom aplica-se com qualquer input: o `camera-zoom` também vem do toque (F5), sem webcam.
    if (this.zoomPending) this.stepZoom();
    if (!this.active) return;
    const now = performance.now();
    const h = this.hands[this.primary];

    // Sem mãos há mais de `lostMs`: esconder e largar (o visitante pode ter-se ido embora).
    if (!h || now - h.seen > H.lostMs) {
      if (this.grab) this.release(h?.x ?? 0.5, h?.y ?? 0.5);
      if (this.el.object3D.visible) this.hide();
      return;
    }

    const cam = this.el.sceneEl.camera;
    this.ndc.set(h.x * 2 - 1, -(h.y * 2 - 1));

    if (this.grab) {
      this.updateAnchor(h);
      this.stepGrab(now, dt);
      this.placeRing(this.anchor.object3D.getWorldPosition(this.tmp2), COLORS.pinch);
      return;
    }

    const found = this.pick();
    this.setHover(found?.id ?? null);
    let point;
    if (found) {
      point = found.point;
    } else {
      this.raycaster.setFromCamera(this.ndc, cam);
      point = this.raycaster.ray.at(H.cursorDistance, this.tmp2);
    }
    this.placeRing(point, h.pinching ? COLORS.pinch : found ? COLORS.hover : COLORS.idle);
  },

  /**
   * Coloca o anel num ponto do mundo, virado para a câmara, com tamanho aparente constante.
   * @param {THREE.Vector3} point
   * @param {number} color
   */
  placeRing(point, color) {
    const cam = this.el.sceneEl.camera;
    const camPos = cam.getWorldPosition(this.tmp);
    // Um pouco à frente do ponto, do lado da câmara, para não entrar dentro do planeta.
    const pos = point.clone().lerp(camPos, 0.02);
    const obj = this.el.object3D;
    obj.position.copy(pos);
    cam.getWorldQuaternion(obj.quaternion);
    const s = pos.distanceTo(camPos) * H.cursorRadius * this.lens();
    obj.scale.set(s, s, s);
    this.ring.material.color.setHex(color);
    obj.visible = true;
  },

  /**
   * Animação do planeta agarrado: aproxima-se da mão e encolhe; depois roda lentamente.
   * @param {number} now
   * @param {number} dt
   */
  stepGrab(now, dt) {
    const g = this.grab;
    const obj = g.el.object3D;
    const k = easeOutCubic(Math.min(1, (now - g.start) / H.grabMs));
    obj.position.lerpVectors(g.fromPos, this.tmp.set(0, 0, 0), k);
    const s = THREE.MathUtils.lerp(g.fromScale.x, g.toScale, k);
    obj.scale.set(s, s, s);
    obj.rotateY(H.grabSpin * (dt || 16) / 1000);
  },

  /**
   * Aplica uma fração do zoom pendente: move o rig ao longo da direção da câmara, sem passar
   * os limites de distância ao Sol (`CONFIG.camera`). + aproxima, − afasta.
   */
  stepZoom() {
    const rig = document.getElementById('rig')?.object3D;
    if (!rig) return;
    const step = this.zoomPending * H.zoomEase;
    this.zoomPending -= step;
    if (Math.abs(this.zoomPending) < 1e-4) this.zoomPending = 0;

    const dir = this.el.sceneEl.camera.getWorldDirection(this.tmp);
    const distance = rig.position.length();
    const next = rig.position.clone().addScaledVector(dir, step * distance);
    const nextDistance = next.length();
    const { minDistance, maxDistance } = CONFIG.camera;
    if (nextDistance < minDistance || nextDistance > maxDistance) {
      this.zoomPending = 0; // bateu no limite: descartar o resto para não "colar" ao limite
      return;
    }
    rig.position.copy(next);
  },
});
