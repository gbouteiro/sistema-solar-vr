/**
 * stage.js — Encenação (revamp da UI, Pessoa B)
 * System A-Frame `stage`: põe a câmara em cena e mantém os nomes dos planetas legíveis.
 *  - Menu: pose dramática com o Sol a sair pela margem (o texto ocupa a zona escura) e deriva lenta.
 *  - Mudança de modo: um único voo suave até à vista geral (ou de volta ao menu).
 *  - Vista geral: calculada para a órbita de Neptuno encher o espaço que a interface deixa livre.
 *  - Rótulos: escolhe um lado livre para cada nome, para nunca ficarem uns em cima dos outros.
 * Emite: —
 * Consome: mode-change, planet-focus, hand-zoom, camera-zoom
 * Usa do solar-system: bodies, rig, focusAnim, labelsRoot e resetView (que passa a ser animado).
 *
 * É um *system* e não um componente porque os systems correm depois de todos os componentes:
 * quando chega aqui, os planetas, os rótulos, o zoom e os look-controls deste frame já estão feitos.
 */
import { CONFIG } from './config.js';
import { EV, on } from './events.js';

const THREE = AFRAME.THREE;
const C = CONFIG.stage;
const RAD = Math.PI / 180;
const FORWARD = new THREE.Vector3(0, 0, -1);

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

/** Preferência do sistema por menos movimento: sem voos nem deriva. */
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

/**
 * Lugares possíveis de um nome à volta do planeta. `x`/`y` dizem de que lado do disco fica
 * (−1, 0, 1; y para cima), `lift` afasta-o mais (em alturas do nome) e `cost` é a preferência.
 */
const SPOTS = [
  { x: 0, y: 1, lift: 0, cost: 0 },
  { x: 0, y: -1, lift: 0, cost: 8 },
  { x: 1, y: 0, lift: 0, cost: 10 },
  { x: -1, y: 0, lift: 0, cost: 10 },
  { x: 0.7, y: 0.7, lift: 0, cost: 12 },
  { x: -0.7, y: 0.7, lift: 0, cost: 12 },
  { x: 0.7, y: -0.7, lift: 0, cost: 14 },
  { x: -0.7, y: -0.7, lift: 0, cost: 14 },
  { x: 0, y: 1, lift: 1.1, cost: 24 },
  { x: 0, y: -1, lift: 1.1, cost: 28 },
];

/**
 * No quiz, um planeta que no ecrã cai dentro do portal leva o nome para a margem do disco: na sua
 * direção ou rodado destes ângulos (graus), encostado ao disco ou numa segunda fila. Não roda mais do
 * que isto: do lado oposto, o nome parecia de outro planeta.
 */
const RIM_ANGLES = [0, 15, -15, 30, -30, 45, -45, 60, -60, 80, -80];
const RIM_ROWS = 3;

/**
 * Custo de um nome em cima de outro. Começa logo alto: um toque ligeiro já obrigava a esconder o nome,
 * por isso qualquer lugar livre, mesmo menos bom, é preferível.
 * @param {number} share fração do nome tapada
 * @returns {number}
 */
const clash = (share) => (share > 0 ? 150 + 400 * share : 0);

/** Pose da câmara: posição, orientação no mundo e tangente de metade do campo de visão vertical. */
const makePose = () => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), tan: 1 });

/**
 * Área comum a dois retângulos centrados (0 se não se tocam).
 * @returns {number} px²
 */
function overlapArea(ax, ay, aw, ah, bx, by, bw, bh) {
  const w = Math.min(ax + aw / 2, bx + bw / 2) - Math.max(ax - aw / 2, bx - bw / 2);
  if (w <= 0) return 0;
  const h = Math.min(ay + ah / 2, by + bh / 2) - Math.max(ay - ah / 2, by - bh / 2);
  return h <= 0 ? 0 : w * h;
}

/**
 * Mede a parte desenhada da textura de um nome. A textura tem largura fixa, mas "Sol" ocupa um
 * quinto dela: sem esta medida os nomes ao lado do planeta ficavam longe e pareciam chocar.
 * @param {HTMLCanvasElement} canvas
 * @returns {{w: number, h: number}} frações da largura e da altura
 */
function measureInk(canvas) {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
  let halfW = 0;
  let halfH = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (data[(y * width + x) * 4 + 3] < 60) continue;
      halfW = Math.max(halfW, Math.abs(x - width / 2));
      halfH = Math.max(halfH, Math.abs(y - height / 2));
    }
  }
  return { w: (2 * halfW) / width, h: (2 * halfH) / height };
}

AFRAME.registerSystem('stage', {
  /** Prepara o estado; a ligação ao solar-system é feita no primeiro tick, quando ele já existe. */
  init() {
    this.mode = 'menu';
    this.solar = null;
    this.pending = false;      // há um voo pedido, a começar no próximo tick
    this.flight = null;
    this.landed = null;        // pose final do último voo, para saber se o utilizador lhe mexeu
    this.viewKey = '';
    this.portrait = false;     // ecrã ao alto no último frame
    this.focused = false;      // a câmara foi levada para o pé de um planeta
    this.baseDistance = 0;     // distância ao Sol da última vista geral, para saber quanto zoom há por cima
    this.labels = [];
    this.labelsOn = false;
    this.labelTop = C.labelTopPx;
    this.portalText = { on: false, ink: null, x: 0, y: 0, w: 0, h: 0 };

    this.to = makePose();
    this.from = makePose();
    this.now = makePose();
    this.v = new THREE.Vector3();
    this.v2 = new THREE.Vector3();
    this.q = new THREE.Quaternion();
    this.seenQuat = new THREE.Quaternion(); // orientação no mundo no último frame
    this.m = new THREE.Matrix4();
    this.m2 = new THREE.Matrix4();
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.t = new THREE.Vector3();
    this.n = new THREE.Vector3();
    this.o = new THREE.Vector3();
    this.sphFrom = new THREE.Spherical();
    this.sphTo = new THREE.Spherical();

    on(EV.MODE_CHANGE, ({ mode } = {}) => { this.mode = mode; this.pending = true; });
    on(EV.PLANET_FOCUS, () => {
      if (this.mode === 'menu') return;
      this.pending = false;
      this.flight = null;
      this.landed = null;
      this.focused = true;
      this.showLabels(0);
    });
    const onZoom = () => {
      if (this.mode === 'menu' || !this.flight) return;
      // A posição passa já para o zoom; só a orientação acaba de chegar, para a vista não ficar torta.
      this.flight.aimOnly = true;
      this.landed = null;
      this.showLabels(0);
    };
    on(EV.HAND_ZOOM, onZoom);
    on(EV.CAMERA_ZOOM, onZoom);
  },

  /**
   * Liga-se ao solar-system e passa a tratar do `resetView`: quem o chama (o quiz, o próprio
   * solar-system ao voltar ao menu) acaba assim sempre na pose desta encenação, e a voar em vez de cortar.
   * @returns {boolean} se já está tudo pronto
   */
  attach() {
    const solar = document.getElementById('solar-system')?.components?.['solar-system'];
    if (!solar?.bodies?.size || !solar.labelsRoot || !this.el.camera) return false;
    this.solar = solar;
    this.rig = solar.rig.object3D;
    solar.resetView = () => {
      solar.focusAnim = null;
      this.pending = true;
    };

    // Do mais lento para o mais rápido: os nomes quietos escolhem primeiro e é Mercúrio que se desvia.
    const bodies = [...solar.bodies.values()];
    const order = [bodies[0], ...bodies.slice(1).reverse()];
    this.labels = order.map((body) => {
      const ink = measureInk(body.label.material.map.image);
      return {
        body, ink, sprite: body.label,
        rank: bodies.indexOf(body),  // ordem da cascata: do Sol para fora
        seen: false,                 // planeta à frente da câmara neste frame
        px: 0, py: 0, r: 0,          // planeta no ecrã (px, y para cima) e raio do disco
        lx: 0, ly: 0,                // ponto de ancoragem do sprite no ecrã
        vx: 0, vy: 0,                // velocidade no ecrã (px/s)
        w: 0, h: 0,                  // tamanho do nome (px)
        spot: -1, tx: 0, ty: 0,      // lugar escolhido, relativo ao centro do planeta
        ox: 0, oy: 0,                // posição atual, relativa ao centro do planeta
        x: 0, y: 0,                  // posição atual no ecrã
        showAt: Infinity, alpha: 0, crowded: false,
        muted: false,                // sem nome neste modo (o Sol no quiz)
      };
    });
    this.reach = Math.max(...bodies.map((b) => b.slot.object3D.position.x + b.radius));
    // Pontos da órbita mais afastada, para o enquadramento.
    this.orbit = Array.from({ length: 48 }, (_, i) => {
      const a = (i / 48) * 2 * Math.PI;
      const p = new THREE.Vector3();
      p.world = new THREE.Vector3(this.reach * Math.cos(a), 0, this.reach * Math.sin(a));
      return p;
    });
    return true;
  },

  /**
   * Por frame: pose da câmara (só no menu e durante um voo) e rótulos.
   * @param {number} time
   * @param {number} delta
   */
  tick(time, delta) {
    if (!this.solar && !this.attach()) return;
    const cam = this.el.camera;
    const { clientWidth: w, clientHeight: h } = this.el.canvas;
    if (!w || !h) return;
    this.w = w;
    this.h = h;
    const dt = Math.min(delta, 100) / 1000;

    const first = !this.viewKey;
    const key = `${w}x${h}`;
    if (key !== this.viewKey) {
      this.viewKey = key;
      this.onResize(first);
    }
    if (this.pending) this.startFlight(time);

    if (this.mode === 'menu') {
      this.solar.focusAnim = null; // um foco pedido tarde não pode levar a câmara do menu
      this.menuPose(time, this.to);
    }
    if (this.flight) this.stepFlight(time);
    else if (this.mode === 'menu') this.applyPose(this.to, 1);

    this.seenQuat.copy(this.rig.quaternion).multiply(cam.el.object3D.quaternion);

    this.updateLabels(time, dt, cam);
  },

  // --- Câmara ---------------------------------------------------------------------------------

  /**
   * O ecrã mudou de tamanho: refaz o enquadramento, mas só se o utilizador ainda estiver nele
   * (depois de um zoom ou de um foco, saltar para a vista geral seria desconcertante).
   * Rodar o telemóvel é diferente: ao alto as órbitas estão inclinadas e a lente é mais aberta, por
   * isso a vista antiga não serve. Refaz-se mantendo o zoom; ao pé de um planeta muda só a lente.
   * @param {boolean} first primeiro frame da aplicação
   */
  onResize(first) {
    const portrait = this.w < this.h;
    const turned = portrait !== this.portrait;
    this.portrait = portrait;
    if (first || this.mode === 'menu') return; // a pose do menu é recalculada em todos os frames
    if (this.flight) {
      this.overviewPose(this.to);
      this.baseDistance = this.to.pos.length();
    } else if (this.landed && !this.solar.focusAnim && this.rig.position.distanceTo(this.landed) < 0.01) {
      this.overviewPose(this.to);
      this.applyPose(this.to, 1);
      this.landed.copy(this.to.pos);
      this.baseDistance = this.to.pos.length();
    } else if (turned) {
      const { minDistance, maxDistance } = CONFIG.camera;
      const zoom = this.rig.position.length() / (this.baseDistance || this.rig.position.length());
      this.overviewPose(this.to);
      if (this.focused) {
        this.setLens(this.to.tan);
        return;
      }
      this.baseDistance = this.to.pos.length();
      this.to.pos.setLength(THREE.MathUtils.clamp(this.baseDistance * zoom, minDistance, maxDistance));
      this.applyPose(this.to, 0);
    }
  },

  /**
   * Começa um voo da pose atual para a do modo atual.
   * @param {number} time
   */
  startFlight(time) {
    this.pending = false;
    this.solar.focusAnim = null;
    const cam = this.el.camera;
    // Parte do que se viu no último frame: o quiz repõe o olhar do utilizador ao entrar e, se se lesse
    // a câmara agora, via-se um corte antes do voo.
    this.from.pos.copy(this.rig.position);
    this.from.quat.copy(this.seenQuat);
    this.from.tan = Math.tan(cam.fov * RAD / 2);

    // O arrastar do utilizador fica absorvido no voo; senão a vista geral chegava torta.
    // No telemóvel o giroscópio soma a sua rotação horizontal à parte (magicWindowDeltaEuler.y); sem
    // a anular, a vista geral chegava virada para onde o telemóvel apontava e o portal do quiz ficava
    // fora do ecrã. A inclinação (x, z) segue o telemóvel, medida a partir da posição em que é seguro
    // (o mobile-fallback.js recentra-a em cada mudança de modo e quando o ecrã roda).
    this.solar.resetLook();

    const toMenu = this.mode === 'menu';
    if (toMenu) this.menuPose(time, this.to);
    else this.overviewPose(this.to);
    this.baseDistance = this.to.pos.length();
    this.focused = false;
    this.landed = null;

    const far = toMenu || this.labelsOn === false;
    const duration = calm.matches ? 0 : far ? C.flyMs : C.shortFlyMs;
    this.flight = { start: time, duration, aimOnly: false };
    if (toMenu) this.hideLabels();
    else if (!this.labelsOn) this.showLabels(time + duration * 0.8);
  },

  /**
   * Um passo do voo. A posição anda em coordenadas esféricas à volta do Sol, com a distância em
   * escala logarítmica: afastar-se de 7 m para 56 m em linha reta parecia um salto logo no início.
   * @param {number} time
   */
  stepFlight(time) {
    const f = this.flight;
    const t = f.duration ? Math.min(1, (time - f.start) / f.duration) : 1;
    const k = easeInOutCubic(t);
    const { from, to, now, sphFrom, sphTo } = this;
    sphFrom.setFromVector3(from.pos);
    sphTo.setFromVector3(to.pos);
    let turn = sphTo.theta - sphFrom.theta;
    turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI; // pelo lado mais curto
    const radius = Math.exp(lerp(Math.log(sphFrom.radius), Math.log(sphTo.radius), k));
    now.pos.setFromSphericalCoords(radius, lerp(sphFrom.phi, sphTo.phi, k), sphFrom.theta + turn * k);
    now.quat.slerpQuaternions(from.quat, to.quat, k);
    now.tan = lerp(from.tan, to.tan, k);
    if (f.aimOnly) now.pos.copy(this.rig.position);
    this.applyPose(now, this.mode === 'menu' ? 1 : 0);
    if (t < 1) return;
    this.flight = null;
    if (this.mode !== 'menu' && !f.aimOnly) this.landed = to.pos.clone();
  },

  /**
   * Aplica uma pose ao rig e ao campo de visão.
   * @param {{pos: THREE.Vector3, quat: THREE.Quaternion, tan: number}} pose
   * @param {number} lock 1 = anula o olhar do utilizador (menu); 0 = deixa-o somar-se à pose
   */
  applyPose(pose, lock) {
    const cam = this.el.camera;
    this.rig.position.copy(pose.pos);
    this.rig.quaternion.copy(pose.quat);
    if (lock) this.rig.quaternion.multiply(this.q.copy(cam.el.object3D.quaternion).invert());
    this.setLens(pose.tan);
  },

  /**
   * Muda o campo de visão, só se for preciso (recalcular a projeção obriga a atualizar a matriz).
   * @param {number} tan tangente de metade do ângulo vertical
   */
  setLens(tan) {
    const cam = this.el.camera;
    const fov = 2 * Math.atan(tan) / RAD;
    if (Math.abs(cam.fov - fov) < 0.001) return;
    cam.fov = fov;
    cam.updateProjectionMatrix();
  },

  /**
   * Pose do menu: o tamanho que o Sol deve ter no ecrã dá a distância; a orientação é a que põe ao
   * mesmo tempo o Sol e o planeta convidado nos sítios pedidos. Como o planeta orbita, a câmara
   * anda com ele, muito devagar: é essa a deriva do fundo.
   * @param {number} time para a oscilação lenta
   * @param {Object} out pose a preencher
   */
  menuPose(time, out) {
    const aspect = this.w / this.h;
    const P = aspect >= 1 ? C.menuLandscape : C.menuPortrait;
    const tan = Math.tan(P.fov * RAD / 2);
    const phase = calm.matches ? 0 : (time / 1000 / C.driftPeriodS) * 2 * Math.PI;
    const elevation = (P.elevation + C.driftDeg * Math.sin(phase)) * RAD;
    const distance = CONFIG.scene.sunRadius / Math.sin(Math.atan(P.sunRadius * tan));
    out.tan = tan;

    // Em paisagem menos larga o texto ocupa mais: o Sol recua e o planeta vai com ele.
    let { sunX, planetX } = P;
    if (P.sunEdge !== undefined) {
      const half = P.sunRadius / aspect;
      const edge = Math.max(sunX - half, P.sunEdge + Math.max(0, 1.9 - aspect) * 0.3);
      sunX = edge + half;
      planetX = edge - P.planetGap;
    }

    // Direções, vistas da câmara, em que devem aparecer o Sol (a) e o planeta (b).
    const a = this.v.set(sunX * tan * aspect, P.sunY * tan, -1).normalize();
    const b = this.v2.set(planetX * tan * aspect, P.planetY * tan, -1).normalize();
    const separation = a.angleTo(b);

    // A câmara fica do lado oposto do Sol; o desvio é o que dá a separação pedida entre os dois.
    const guest = this.solar.bodies.get(C.menuPlanet);
    const angle = guest.pivot.object3D.rotation.y + Math.PI / 2; // ângulo do planeta, como o theta esférico
    const planet = this.p.setFromSphericalCoords(guest.slot.object3D.position.x, Math.PI / 2, angle);
    let lo = 0;
    let hi = Math.PI / 2;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      out.pos.setFromSphericalCoords(distance, Math.PI / 2 - elevation, angle + Math.PI - mid);
      this.s.copy(out.pos).negate();
      this.t.copy(planet).sub(out.pos);
      if (this.s.angleTo(this.t) < separation) lo = mid; else hi = mid;
    }
    // Duas direções conhecidas nos dois referenciais determinam a rotação entre eles.
    this.basis(this.m, a, b);
    this.basis(this.m2, this.s.normalize(), this.t.normalize());
    out.quat.setFromRotationMatrix(this.m2.multiply(this.m.transpose()));
  },

  /**
   * Base ortonormada assente em duas direções.
   * @param {THREE.Matrix4} out
   * @param {THREE.Vector3} a
   * @param {THREE.Vector3} b
   */
  basis(out, a, b) {
    this.n.crossVectors(a, b).normalize();
    this.o.crossVectors(this.n, a);
    out.makeBasis(a, this.o, this.n);
  },

  /**
   * Vista geral: a mais próxima em que a órbita do planeta mais afastado cabe na zona livre.
   * Se nem à distância máxima couber (ecrã ao alto), abre a lente até caber.
   * @param {Object} out pose a preencher
   */
  overviewPose(out) {
    const { w, h } = this;
    const aspect = w / h;
    const { side } = C.insets;
    let { top, bottom } = C.insets;
    let left = Math.min(side, w * 0.07);
    this.labelTop = C.labelTopPx;
    const low = h <= 480 && aspect > 0.8; // a mesma condição do CSS que passa a pergunta para a esquerda
    const right = left;
    if (this.mode === 'quiz') {
      const panel = document.getElementById('quiz-panel');
      // offset*: a posição final, sem a transformação da animação de entrada do painel.
      const panelBottom = panel?.offsetHeight ? panel.offsetTop + panel.offsetHeight : 0;
      if (low) left = panel?.offsetWidth ? panel.offsetLeft + panel.offsetWidth + 20 : left;
      else {
        top = Math.max(C.quizTopMin, panelBottom) + Math.max(C.quizPanelGap, h * C.quizPanelGapFraction);
        bottom = C.quizBottom;
        this.labelTop = panelBottom + 4;
      }
    }
    top = Math.min(top, h * 0.45);
    const safe = {
      x0: (2 * left) / w - 1, x1: 1 - (2 * right) / w,
      y0: (2 * Math.min(bottom, h * 0.1)) / h - 1, y1: 1 - (2 * top) / h,
      // No quiz o portal é o centro das atenções: fica ao meio e inteiro por baixo do painel.
      portal: this.mode === 'quiz' ? CONFIG.quiz.targetRadius * C.portalReach : 0,
      centred: this.mode === 'quiz' && !low,
    };
    const roll = C.portraitRoll * RAD * (1 - THREE.MathUtils.smoothstep(aspect, 0.6, 0.95));

    let tan = Math.tan(C.overviewFov * RAD / 2);
    let fit = this.fitView(roll, tan, aspect, safe);
    while (fit.length > C.overviewMaxDistance && tan < 2) {
      tan *= 1.05;
      fit = this.fitView(roll, tan, aspect, safe);
    }
    out.tan = tan;
    out.pos.copy(fit.eye);
    out.quat.copy(fit.quat);
  },

  /**
   * Escolhe a altura do ponto de vista: a maior que não obriga a câmara a recuar (margem de 2 %).
   * @returns {{eye: THREE.Vector3, quat: THREE.Quaternion, length: number, d: number}}
   */
  fitView(roll, tan, aspect, safe) {
    let best = null;
    for (let pitch = C.pitchMin; pitch <= C.pitchMax; pitch += 2) {
      const fit = this.fitOrbit(pitch * RAD, roll, tan, aspect, safe);
      if (best && fit.d > best.d * 1.02) continue;
      if (best) fit.d = Math.min(fit.d, best.d); // compara sempre com a melhor, para a margem não acumular
      best = fit;
    }
    return best;
  },

  /**
   * Menor distância a que o círculo da órbita exterior cabe no retângulo `safe`. Para uma distância
   * fixa, cada ponto da órbita limita linearmente o deslocamento lateral e vertical da câmara; se os
   * limites se cruzarem, não cabe. A distância encontra-se por bisseção.
   * @param {number} pitch inclinação para baixo (rad)
   * @param {number} roll rotação da imagem (rad)
   * @param {number} tan tangente de metade do campo vertical
   * @param {number} aspect
   * @param {{x0: number, x1: number, y0: number, y1: number}} safe em coordenadas −1…1
   * @returns {{eye: THREE.Vector3, quat: THREE.Quaternion, length: number, d: number}}
   */
  fitOrbit(pitch, roll, tan, aspect, safe) {
    const quat = new THREE.Quaternion().setFromAxisAngle(this.v.set(1, 0, 0), -pitch)
      .multiply(this.q.setFromAxisAngle(FORWARD, roll));
    const inverse = this.q.copy(quat).invert();
    const points = this.orbit.map((p) => p.copy(p.world).applyQuaternion(inverse));
    const tx = tan * aspect;
    let x0; let x1; let y0; let y1;
    const fits = (d) => {
      x0 = -Infinity; x1 = Infinity; y0 = -Infinity; y1 = Infinity;
      for (const p of points) {
        const depth = d - p.z;
        if (depth < 1) return false;
        x0 = Math.max(x0, p.x - safe.x1 * tx * depth);
        x1 = Math.min(x1, p.x - safe.x0 * tx * depth);
        y0 = Math.max(y0, p.y - safe.y1 * tan * depth);
        y1 = Math.min(y1, p.y - safe.y0 * tan * depth);
      }
      if (safe.portal) y0 = Math.max(y0, safe.portal - safe.y1 * tan * d);
      if (safe.centred && (x0 > 0 || x1 < 0)) return false;
      return x0 <= x1 && y0 <= y1;
    };
    let lo = this.reach * 0.5;
    let hi = 400;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) hi = mid; else lo = mid;
    }
    fits(hi);
    const d = hi;
    // Com folga num dos eixos, centra-se o desenho no ecrã (o meio do intervalo não serve: a parte da
    // frente da órbita, mais próxima, desloca-se mais do que a de trás).
    const centre = (axis, min, max, scale, target) => {
      let a = min;
      let b = max;
      for (let i = 0; i < 16; i++) {
        const mid = (a + b) / 2;
        let low = Infinity;
        let high = -Infinity;
        for (const p of points) {
          const n = (p[axis] - mid) / ((d - p.z) * scale);
          low = Math.min(low, n);
          high = Math.max(high, n);
        }
        if ((low + high) / 2 > target) a = mid; else b = mid;
      }
      return (a + b) / 2;
    };
    const sx = safe.centred ? 0 : centre('x', x0, x1, tx, (safe.x0 + safe.x1) / 2);
    const sy = centre('y', y0, y1, tan, (safe.y0 + safe.y1) / 2);
    const eye = new THREE.Vector3(sx, sy, d).applyQuaternion(quat);
    return { eye, quat, length: eye.length(), d };
  },

  // --- Rótulos --------------------------------------------------------------------------------

  /**
   * Faz aparecer os nomes em cascata, do Sol para fora.
   * @param {number} at instante do primeiro (0 = já)
   */
  showLabels(at) {
    this.labelsOn = true;
    for (const l of this.labels) {
      l.showAt = Math.min(l.showAt, at ? at + l.rank * (calm.matches ? 0 : C.labelStaggerMs) : 0);
    }
  },

  /** Esconde todos os nomes (menu). */
  hideLabels() {
    this.labelsOn = false;
    for (const l of this.labels) l.showAt = Infinity;
  },

  /**
   * Planeta cujo nome está visível neste ponto do ecrã. No telemóvel os planetas de fora têm poucos
   * píxeis, mas o nome tem sempre tamanho de letra legível: tocar no nome é tocar no planeta.
   * Usado pelo toque (mobile-fallback.js, F5) e pelo clique do quiz.
   * @param {number} clientX
   * @param {number} clientY
   * @returns {string|null} id do planeta
   */
  planetAtLabel(clientX, clientY) {
    const box = this.el.canvas?.getBoundingClientRect();
    if (!box || !this.labelsOn) return null;
    // Os nomes estão em píxeis relativos ao centro do ecrã, com y para cima.
    const x = clientX - box.left - box.width / 2;
    const y = box.height / 2 - (clientY - box.top);
    const slack = 4; // um dedo um pouco ao lado da letra ainda conta
    for (const l of this.labels) {
      if (!l.seen || l.muted || l.alpha < 0.5) continue;
      if (Math.abs(x - l.x) <= l.w / 2 + slack && Math.abs(y - l.y) <= l.h / 2 + slack) return l.body.data.id;
    }
    return null;
  },

  /**
   * Projeta planetas, escolhe lugares, move os nomes e aplica-os aos sprites.
   * @param {number} time
   * @param {number} dt segundos
   * @param {THREE.PerspectiveCamera} cam
   */
  updateLabels(time, dt, cam) {
    const visible = this.labelsOn || this.labels.some((l) => l.alpha > 0);
    this.solar.labelsRoot.visible = visible;
    if (!visible) return;

    this.projectLabels(dt, cam);
    const n = this.labels.length;
    for (let i = 0; i < n; i++) this.chooseSpot(i);
    this.moveLabels(dt);
    this.separate();
    this.paintLabels(time, dt, cam);
  },

  /**
   * Posição e tamanho no ecrã de cada planeta e do ponto onde o solar-system ancorou o nome.
   * @param {number} dt
   * @param {THREE.PerspectiveCamera} cam
   */
  projectLabels(dt, cam) {
    const { w, h, v, v2 } = this;
    cam.el.object3D.updateWorldMatrix(true, true);
    const tan = Math.tan(cam.fov * RAD / 2);
    const font = clamp(Math.min(w, h) * C.labelFont.fraction, C.labelFont.min, C.labelFont.max);
    this.portalR = 0;
    const view = cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    this.projectPortalText(view, tan);
    for (const l of this.labels) {
      const { body, sprite } = l;
      const image = sprite.material.map.image;
      // A letra ocupa metade da altura da textura (textures.js); o sprite é dimensionado para ela ter
      // `font` píxeis em qualquer ecrã e com qualquer campo de visão.
      const spriteH = font * 2;
      const spriteW = spriteH * (image.width / image.height);
      const unit = (2 * tan) / h;
      sprite.scale.set(spriteW * unit, spriteH * unit, 1);
      l.sw = spriteW;
      l.sh = spriteH;
      l.w = spriteW * l.ink.w + 2;
      l.h = spriteH * l.ink.h + 2;

      v.setFromMatrixPosition(body.el.object3D.matrixWorld).applyMatrix4(view);
      const wasSeen = l.seen;
      l.seen = v.z < -0.1;
      // No quiz o portal já assinala o Sol, e o nome ficava dentro dele.
      l.muted = this.mode === 'quiz' && l.rank === 0;
      if (!l.seen) continue;
      const f = h / 2 / (tan * -v.z);
      if (l.muted) this.portalR = CONFIG.quiz.targetRadius * 1.12 * f; // com a escala graduada à volta
      const x = v.x * f;
      const y = v.y * f;
      if (wasSeen && dt > 0) {
        // Velocidade suavizada: serve só para antecipar choques, não precisa de ser exata.
        l.vx = lerp(l.vx, (x - l.px) / dt, 0.2);
        l.vy = lerp(l.vy, (y - l.py) / dt, 0.2);
      } else {
        l.vx = 0;
        l.vy = 0;
        l.spot = -1;
      }
      l.px = x;
      l.py = y;
      l.r = body.radius * body.el.object3D.matrixWorld.getMaxScaleOnAxis() * f;
      v2.copy(sprite.position).applyMatrix4(view);
      const g = h / 2 / (tan * -v2.z);
      l.lx = v2.x * g;
      l.ly = v2.y * g;
    }
  },

  /**
   * Retângulo no ecrã da legenda do portal ("Larga aqui"), que os nomes também têm de respeitar.
   * Pertence ao quiz.js; aqui só se lê a posição.
   * @param {THREE.Matrix4} view
   * @param {number} tan
   */
  projectPortalText(view, tan) {
    const z = this.portalText;
    z.on = false;
    if (this.mode !== 'quiz') return;
    const quiz = document.getElementById('quiz')?.components?.quiz;
    const sprite = quiz?.label;
    if (!sprite?.isSprite || !sprite.visible || !quiz.target?.object3D.visible) return;
    if (!z.ink) z.ink = measureInk(sprite.material.map.image);
    const p = this.v.setFromMatrixPosition(sprite.matrixWorld).applyMatrix4(view);
    if (p.z > -0.1) return;
    const f = this.h / 2 / tan;
    z.x = (p.x / -p.z) * f;
    z.y = (p.y / -p.z - sprite.scale.y * (sprite.center.y - 0.5)) * f;
    z.w = sprite.scale.x * f * z.ink.w;
    z.h = sprite.scale.y * f * z.ink.h;
    z.on = true;
  },

  /**
   * Escolhe o lugar do nome `i`, sabendo onde ficam os dos planetas mais lentos (já escolhidos).
   * O custo de mudar de lugar evita que um nome ande a saltar entre dois sítios equivalentes.
   * @param {number} i
   */
  chooseSpot(i) {
    const { labels } = this;
    const l = labels[i];
    if (!l.seen || l.muted) return;
    const ahead = C.labelLookaheadS;
    const m = C.labelMarginPx * 2;
    const halfW = this.w / 2;
    const halfH = this.h / 2;
    const sun = labels[0]; // no quiz, o disco a evitar é o do portal, à volta do Sol
    const sunR = this.portalR || sun.r;
    let best = 0;
    let bestCost = Infinity;
    const inPortal = this.portalR > 0 && sun.seen && i > 0
      && Math.hypot(l.px - sun.px, l.py - sun.py) < this.portalR + l.r + l.h * 2;
    const count = SPOTS.length + (inPortal ? RIM_ANGLES.length * RIM_ROWS : 0);
    for (let s = 0; s < count; s++) {
      let dx;
      let dy;
      let base;
      if (s < SPOTS.length) {
        const spot = SPOTS[s];
        dx = spot.x * (l.r + C.labelGapPx + l.w / 2);
        dy = spot.y * (l.r + C.labelGapPx + l.h / 2 + spot.lift * l.h);
        base = spot.cost;
      } else {
        const turn = RIM_ANGLES[(s - SPOTS.length) % RIM_ANGLES.length] * RAD;
        const row = Math.floor((s - SPOTS.length) / RIM_ANGLES.length);
        const angle = Math.atan2(l.py - sun.py, l.px - sun.px) + turn;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const far = this.portalR + C.labelGapPx + row * l.h * 1.3 + Math.abs(cos) * l.w / 2 + Math.abs(sin) * l.h / 2;
        dx = sun.px + cos * far - l.px;
        dy = sun.py + sin * far - l.py;
        base = 18 + 16 * Math.abs(turn) + 14 * row;
      }
      const x = l.px + dx;
      const y = l.py + dy;
      let cost = base + (s === l.spot || l.spot < 0 ? 0 : C.labelSwitchCost);
      if (Math.abs(x) + l.w / 2 > halfW || y - l.h / 2 < -halfH || y + l.h / 2 > halfH - this.labelTop) cost += 150;
      const size = l.w * l.h;
      if (i > 0 && sun.seen) cost += this.portalR ? 500 * this.discHit(x, y, l, sun, sunR + 6) : 60 * this.discHit(x, y, l, sun, sunR);
      const z = this.portalText;
      if (this.portalR) {
        // As quatro setas do portal, nas diagonais.
        const reach = this.portalR * 1.02;
        const tip = Math.max(this.portalR * 0.3, 18); // em ecrãs pequenos o quiz engrossa-as
        for (let k = 0; k < 4; k++) {
          const ax = sun.px + (k & 1 ? reach : -reach);
          const ay = sun.py + (k & 2 ? reach : -reach);
          cost += 250 * Math.min(1, overlapArea(x, y, l.w, l.h, ax, ay, tip, tip) / (tip * l.h));
        }
      }
      if (z.on) cost += clash(overlapArea(x, y, l.w + m, l.h + m, z.x, z.y, z.w, z.h) / size);
      for (let j = 0; j < labels.length; j++) {
        if (j === i || !labels[j].seen || labels[j].muted) continue;
        const o = labels[j];
        // Discos dos outros planetas: tapá-los é feio, mas aceitável em último caso.
        if (j > 0) cost += 45 * overlapArea(x, y, l.w, l.h, o.px, o.py, o.r * 2, o.r * 2) / size;
        if (j > i) continue;
        const ox = o.px + o.tx;
        const oy = o.py + o.ty;
        cost += clash(overlapArea(x, y, l.w + m, l.h + m, ox, oy, o.w, o.h) / size);
        cost += 160 * overlapArea(x + l.vx * ahead, y + l.vy * ahead, l.w + m, l.h + m,
          ox + o.vx * ahead, oy + o.vy * ahead, o.w, o.h) / size;
      }
      if (cost < bestCost) { bestCost = cost; best = s; l.nx = dx; l.ny = dy; }
    }
    const fresh = l.spot < 0;
    l.spot = best;
    l.tx = l.nx;
    l.ty = l.ny;
    if (fresh) { l.ox = l.tx; l.oy = l.ty; }
  },

  /**
   * Quanto um nome entra num disco à volta do Sol.
   * @returns {number} 0 (fora) a 1 (chega ao centro)
   */
  discHit(x, y, l, sun, r) {
    const dx = Math.max(0, Math.abs(x - sun.px) - l.w / 2);
    const dy = Math.max(0, Math.abs(y - sun.py) - l.h / 2);
    return r > 0 ? Math.max(0, 1 - Math.hypot(dx, dy) / r) : 0;
  },

  /**
   * Aproxima cada nome do seu lugar. Guarda-se a posição relativa ao planeta, por isso o nome
   * acompanha-o sem atraso e só a mudança de lado é suavizada.
   * @param {number} dt
   */
  moveLabels(dt) {
    const k = 1 - Math.exp(-dt * C.labelFollow);
    for (const l of this.labels) {
      if (!l.seen) continue;
      // Invisível: vai logo para o lugar, em vez de aparecer a meio do caminho.
      const f = l.alpha > 0 ? k : 1;
      l.ox += (l.tx - l.ox) * f;
      l.oy += (l.ty - l.oy) * f;
      l.x = l.px + l.ox;
      l.y = l.py + l.oy;
    }
  },

  /**
   * Garantia final: durante as mudanças de lugar dois nomes podem cruzar-se. Aqui empurram-se pelo
   * lado mais curto, e cede sobretudo o do planeta mais rápido. O que não couber fica `crowded`
   * e desvanece-se até voltar a ter espaço.
   */
  separate() {
    const { labels } = this;
    const gap = C.labelMarginPx;
    for (let pass = 0; pass < 12; pass++) {
      let moved = false;
      for (let i = 0; i < labels.length; i++) {
        const a = labels[i];
        if (!a.seen || a.muted || a.crowded) continue;
        for (let j = i + 1; j < labels.length; j++) {
          const b = labels[j];
          if (!b.seen || b.muted || b.crowded) continue;
          const px = (a.w + b.w) / 2 + gap - Math.abs(a.x - b.x);
          const py = (a.h + b.h) / 2 + gap - Math.abs(a.y - b.y);
          if (px <= 0 || py <= 0) continue;
          moved = true;
          if (py <= px) {
            const s = b.y >= a.y ? 1 : -1;
            a.y -= s * py * 0.15;
            b.y += s * py * 0.85;
          } else {
            const s = b.x >= a.x ? 1 : -1;
            a.x -= s * px * 0.15;
            b.x += s * px * 0.85;
          }
        }
      }
      if (!moved) break;
    }
    const z = this.portalText;
    for (let i = 0; i < labels.length; i++) {
      const l = labels[i];
      if (!l.seen || l.muted) continue;
      if (!l.crowded) {
        l.ox = l.x - l.px;
        l.oy = l.y - l.py;
      }
      // Histerese: para reaparecer tem de haver mais folga do que a que o fez desaparecer.
      const slack = l.crowded ? gap : gap * 0.6; // começa a sair antes de se tocarem
      const far = Math.hypot(l.ox - l.tx, l.oy - l.ty) > l.h * 2.2;
      let blocked = far || (z.on && overlapArea(l.x, l.y, l.w + slack, l.h + slack, z.x, z.y, z.w, z.h) > 1);
      for (let j = 0; j < i && !blocked; j++) {
        const o = labels[j];
        if (o.seen && !o.muted && !o.crowded) {
          blocked = overlapArea(l.x, l.y, l.w + slack * 2, l.h + slack * 2, o.x, o.y, o.w, o.h) > 1;
        }
      }
      l.crowded = blocked;
    }
  },

  /**
   * Passa as posições para os sprites. O solar-system é dono de `sprite.position`; desloca-se só o
   * `sprite.center` (o ponto da imagem que assenta nessa posição), que não afeta mais nada.
   * @param {number} time
   * @param {number} dt
   * @param {THREE.PerspectiveCamera} cam
   */
  paintLabels(time, dt) {
    const step = calm.matches ? 1 : (dt * 1000) / C.labelFadeMs;
    for (const l of this.labels) {
      const { sprite } = l;
      const on = l.seen && !l.crowded && !l.muted && time >= l.showAt;
      // Um nome sem espaço tem de sair mais depressa do que entra: enquanto sai ainda está por cima.
      l.alpha = clamp(l.alpha + (on ? step : -step * 4), 0, 1);
      sprite.visible = l.seen && l.alpha > 0;
      if (!sprite.visible) continue;
      // Na cascata cada nome sobe uns píxeis até ao lugar.
      const rise = (1 - l.alpha) * (l.crowded ? 0 : 6);
      sprite.material.opacity = l.alpha;
      sprite.center.set(0.5 - (l.x - l.lx) / l.sw, 0.5 - (l.y - rise - l.ly) / l.sh);
    }
  },
});
