/**
 * solar-system.js — Fase 1 (Pessoa A)
 * Componente A-Frame `solar-system` (no `#solar-system`): cria o Sol, os 8 planetas, órbitas,
 * anéis de Saturno, a Lua, o céu e os rótulos com os nomes; anima órbitas e rotação; controla a vista da câmara (#rig).
 * API pública (docs/CONTRATOS.md §5), via `document.querySelector('#solar-system').components['solar-system']`:
 *   getPlanetEl, planetAt, detachPlanet, reattachPlanet, setPaused, isPaused, highlight
 * Emite: orbits-state
 * Consome: orbits-toggle, planet-focus, mode-change (menu → vista inicial)
 *
 * Hierarquia de cada planeta:
 *   #solar-system → pivô da órbita (roda em y) → "slot" (à distância do Sol) → planeta
 * O planeta (`.planet.interactable`) tem a inclinação do eixo na sua rotação; a rotação própria é
 * aplicada à malha (mesh) lá dentro, por isso gira à volta do eixo inclinado e os filhos (anéis,
 * Lua) não giram com ela.
 */
import { CONFIG } from './config.js';
import { EV, emit, on } from './events.js';
import { PLANETS } from './planets-data.js';
import { makePlanetTexture, makeSkyTexture, makeRingTexture, makeGlowTexture, makeLabelTexture, makeDiscTexture } from './textures.js';

const THREE = AFRAME.THREE;
const S = CONFIG.scene;
const EARTH_RADIUS_KM = 6371;
const TWO_PI = Math.PI * 2;

/** Dados visuais da Lua (não é um "planeta" do contrato: não é agarrável nem entra no quiz). */
const MOON = { id: 'moon', tipo: 'rochoso', raioKm: 1737.4, cores: { base: '#b8b5b0', detalhe: '#6f6c68' } };

/**
 * Raio visual de um corpo, com a compressão de `config.js` (ver comentário lá).
 * @param {{id: string, raioKm: number}} body
 * @param {boolean} [grabbable=true] corpos agarráveis nunca ficam abaixo de `minPlanetRadius`
 * @returns {number} metros A-Frame
 */
function visualRadius(body, grabbable = true) {
  if (body.id === 'sun') return S.sunRadius;
  const r = S.radiusScale * (body.raioKm / EARTH_RADIUS_KM) ** S.radiusPower;
  return grabbable ? Math.max(r, S.minPlanetRadius) : r;
}

/**
 * Distância visual ao centro do Sol.
 * @param {number} au distância real em UA
 * @returns {number} metros A-Frame
 */
function visualDistance(au) {
  return S.distanceOffset + S.sunRadius + S.distanceScale * au ** S.distancePower;
}

/** Curva de animação suave nos dois extremos (arranque e chegada sem solavancos). */
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Cria uma entidade A-Frame filha de `parent`.
 * @param {Element} parent
 * @param {Object<string, any>} [attrs] atributos/componentes
 * @returns {Element}
 */
function addEntity(parent, attrs = {}) {
  const el = document.createElement('a-entity');
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  parent.appendChild(el);
  return el;
}

AFRAME.registerComponent('solar-system', {
  /** Constrói a cena e liga os eventos. */
  init() {
    this.paused = false;
    /** @type {Map<string, {el: Element, slot: Element, pivot: Element, data: Object, radius: number,
     *   angle: number, spinRate: number, baseQuat: THREE.Quaternion, detached: boolean, returning: Object|null}>} */
    this.bodies = new Map();
    this.focusAnim = null;
    this.rig = document.getElementById('rig');

    const t0 = performance.now();
    this.buildSky();
    this.buildLights();
    PLANETS.forEach((planet, index) => this.buildBody(planet, index));
    this.buildSaturnRings();
    this.buildMoon();
    this.buildLabels();
    // Uma única medição no arranque (não é um ciclo): ajuda a ver se as texturas ficam < 500 ms.
    console.info(`solar-system: cena criada em ${Math.round(performance.now() - t0)} ms`);

    // A vista inicial só depois de a cena carregar: as entidades inicializam por ordem incerta e o
    // componente `position` do #rig repunha 0 0 0 por cima do que aqui fosse definido.
    const scene = this.el.sceneEl;
    if (scene.hasLoaded) this.resetView();
    else scene.addEventListener('loaded', () => this.resetView(), { once: true });

    this.unsubscribe = [
      on(EV.ORBITS_TOGGLE, ({ paused } = {}) => this.setPaused(paused ?? !this.paused)),
      on(EV.PLANET_FOCUS, ({ id } = {}) => this.focusPlanet(id)),
      on(EV.MODE_CHANGE, ({ mode } = {}) => { if (mode === 'menu') this.resetView(); }),
    ];
  },

  /** Cancela as subscrições se o componente for removido. */
  remove() {
    this.unsubscribe.forEach((off) => off());
  },

  // --- Construção -----------------------------------------------------------------------------

  /** Céu estrelado num `<a-sky>` grande, centrado na origem. */
  buildSky() {
    const sky = document.createElement('a-sky');
    sky.setAttribute('radius', S.skyRadius);
    sky.setAttribute('material', { shader: 'flat', src: makeSkyTexture(), fog: false });
    this.el.sceneEl.appendChild(sky);
  },

  /**
   * Luz pontual no Sol + ambiente fraca. Acrescentar luzes desliga as luzes por omissão do A-Frame,
   * que iluminariam os planetas de um lado fixo em vez de a partir do Sol.
   */
  buildLights() {
    addEntity(this.el, { light: { type: 'point', intensity: S.sunLightIntensity, decay: 0, distance: 0 } });
    addEntity(this.el, { light: { type: 'ambient', intensity: S.ambientIntensity } });
  },

  /**
   * Cria um corpo (Sol ou planeta) com a sua órbita.
   * @param {import('./planets-data.js').Planet} planet
   * @param {number} index posição na lista; define o ângulo inicial
   */
  buildBody(planet, index) {
    const isSun = planet.id === 'sun';
    const radius = visualRadius(planet);
    const distance = isSun ? 0 : visualDistance(planet.distanciaUA);

    const pivot = addEntity(this.el);
    const slot = addEntity(pivot, { position: `${distance} 0 0` });
    const el = addEntity(slot, {
      class: 'planet interactable',
      'data-planet-id': planet.id,
      geometry: { primitive: 'sphere', radius, segmentsWidth: isSun ? 64 : 48, segmentsHeight: isSun ? 32 : 24 },
      // O Sol não recebe luz (é a fonte): shader flat. Os planetas usam standard, iluminados pelo Sol.
      material: isSun
        ? { shader: 'flat', src: makePlanetTexture(planet) }
        : { shader: 'standard', src: makePlanetTexture(planet), roughness: 1, metalness: 0 },
    });

    // Inclinação do eixo (rotação em z). Acima de 90° o planeta "roda ao contrário" (Vénus, Úrano),
    // por isso usa-se |diaHoras|: o sinal negativo dos dados já está contido na inclinação.
    el.object3D.rotation.z = THREE.MathUtils.degToRad(planet.inclinacaoEixo ?? 0);

    if (!isSun) {
      this.addMinimumDisc(el, planet);
      addEntity(pivot, {
        geometry: { primitive: 'ring', radiusInner: distance - S.orbitLineWidth / 2, radiusOuter: distance + S.orbitLineWidth / 2, segmentsTheta: 160 },
        material: { shader: 'flat', color: '#8fa6ff', transparent: true, opacity: S.orbitLineOpacity, side: 'double', depthWrite: false },
        rotation: '-90 0 0',
      });
    } else {
      // Brilho à volta do Sol: um sprite fica sempre virado para a câmara, por isso parece uma coroa.
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(makeGlowTexture()),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }));
      sprite.material.map.colorSpace = THREE.SRGBColorSpace;
      sprite.scale.setScalar(radius * S.sunGlowScale * 2);
      sprite.raycast = () => {}; // o brilho não deve "roubar" cliques ao Sol nem aos planetas à frente
      slot.setObject3D('glow', sprite);
    }

    this.bodies.set(planet.id, {
      el, slot, pivot, data: planet, radius,
      // Ângulo inicial pelo ângulo de ouro: espalha os planetas à volta do Sol sem ficarem alinhados.
      angle: index * 2.39996,
      spinRate: S.spinSpeed * (24 / Math.abs(planet.diaHoras)),   // rad/s (Terra = spinSpeed)
      baseQuat: el.object3D.quaternion.clone(),
      detached: false,
      returning: null,
    });
    pivot.object3D.rotation.y = index * 2.39996;
  },

  /**
   * Disco com tamanho fixo no ecrã, na cor do planeta, no centro dele. Na vista geral os planetas
   * interiores têm 2–3 px de raio e, no quiz, ficam por cima do portal: via-se o nome e não o planeta.
   * Quando a esfera é maior do que o disco tapa-o (o disco está no centro dela), por isso só se nota
   * quando o planeta é demasiado pequeno para se ver.
   * @param {Element} el entidade do planeta
   * @param {import('./planets-data.js').Planet} planet
   */
  addMinimumDisc(el, planet) {
    this.discTexture ??= new THREE.CanvasTexture(makeDiscTexture());
    const ratio = this.el.sceneEl.renderer?.getPixelRatio() ?? window.devicePixelRatio ?? 1;
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
    const material = new THREE.PointsMaterial({
      color: planet.cores?.base ?? '#cccccc',
      map: this.discTexture,
      size: S.minDiscPx * 2 * ratio, // sem atenuação o tamanho é em píxeis do canvas, não CSS
      sizeAttenuation: false,
      transparent: true,
      alphaTest: 0.5,
    });
    const disc = new THREE.Points(geometry, material);
    disc.raycast = () => {}; // a escolha é feita por `planetAt`, em píxeis, e não por raycast
    el.setObject3D('disc', disc);
  },

  /** Anéis de Saturno: filhos do planeta, para acompanharem a inclinação e o "agarrar". */
  buildSaturnRings() {
    const saturn = [...this.bodies.values()].find((b) => b.data.aneis);
    if (!saturn) return;
    addEntity(saturn.el, {
      geometry: { primitive: 'ring', radiusInner: saturn.radius * S.ringInner, radiusOuter: saturn.radius * S.ringOuter, segmentsTheta: 128 },
      material: { shader: 'standard', src: makeRingTexture(S.ringInner / S.ringOuter), transparent: true, side: 'double', roughness: 1, depthWrite: false },
      rotation: '-90 0 0',
    });
  },

  /** Lua da Terra: pivô próprio, filho da Terra (vai com ela quando é agarrada). */
  buildMoon() {
    const earth = this.bodies.get('earth');
    if (!earth) return;
    this.moonPivot = addEntity(earth.el);
    addEntity(this.moonPivot, {
      position: `${earth.radius * S.moonDistance} 0 0`,
      geometry: { primitive: 'sphere', radius: visualRadius(MOON, false), segmentsWidth: 24, segmentsHeight: 12 },
      material: { shader: 'standard', src: makePlanetTexture(MOON), roughness: 1, metalness: 0 },
    });
  },

  /**
   * Rótulo com o nome por cima de cada corpo. São sprites (sempre virados para a câmara) sem
   * atenuação com a distância: o nome de Neptuno lê-se tão bem como o de Mercúrio.
   * Ficam fora da hierarquia dos planetas e seguem-nos no tick, para não herdarem a inclinação
   * do eixo (Úrano deitado tinha o nome ao lado) e acompanharem um planeta agarrado.
   */
  buildLabels() {
    this.labelsRoot = new THREE.Group();
    this.el.setObject3D('labels', this.labelsRoot);
    for (const body of this.bodies.values()) {
      const texture = new THREE.CanvasTexture(makeLabelTexture(body.data.nome));
      texture.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: texture,
        sizeAttenuation: false,
        depthTest: false,   // o nome nunca fica tapado por outro planeta
        transparent: true,
      }));
      sprite.renderOrder = 10;
      sprite.center.set(0.5, 0);           // ancorado pela base: cresce para cima do planeta
      sprite.scale.set(S.labelHeight * 4, S.labelHeight, 1);
      sprite.raycast = () => {};           // o texto não deve intercetar cliques nos planetas
      this.labelsRoot.add(sprite);
      body.label = sprite;
    }
  },

  // --- Animação -------------------------------------------------------------------------------

  /**
   * Por frame: órbitas, rotação própria, Lua, regresso de planetas largados e foco da câmara.
   * @param {number} time ms desde o arranque
   * @param {number} delta ms desde o último frame
   */
  tick(time, delta) {
    const dt = Math.min(delta, 100) / 1000; // limita saltos quando o separador volta a ficar visível

    if (!this.paused) {
      for (const body of this.bodies.values()) {
        if (body.data.periodoDias) {
          body.angle += (dt * S.orbitSpeed / body.data.periodoDias) * TWO_PI;
          body.pivot.object3D.rotation.y = body.angle;
        }
        const mesh = body.el.getObject3D('mesh');
        if (mesh) mesh.rotation.y += body.spinRate * dt;
      }
      if (this.moonPivot) this.moonPivot.object3D.rotation.y += (dt / S.moonOrbitSeconds) * TWO_PI;
    }

    for (const body of this.bodies.values()) {
      if (body.returning) this.stepReturn(body, time);
    }
    if (this.focusAnim) this.stepFocus(time);
    this.updateLabels();
  },

  /** Põe cada rótulo por cima do seu planeta (posição no mundo, mesmo se estiver agarrado). */
  updateLabels() {
    const pos = this.tmpVec || (this.tmpVec = new THREE.Vector3());
    for (const body of this.bodies.values()) {
      body.el.object3D.getWorldPosition(pos);
      const scale = body.el.object3D.getWorldScale(this.tmpScale || (this.tmpScale = new THREE.Vector3())).y;
      body.label.position.set(pos.x, pos.y + body.radius * scale + S.labelGap, pos.z);
    }
  },

  // --- API pública (CONTRATOS.md §5) ----------------------------------------------------------

  /**
   * @param {string} id id do planeta (CONTRATOS.md §4)
   * @returns {Element|null} entidade do planeta
   */
  getPlanetEl(id) {
    return this.bodies.get(id)?.el ?? null;
  },

  /**
   * Planeta num ponto do ecrã, para todas as formas de input (rato, mãos, toque, quiz): primeiro o
   * nome do planeta (stage.js), depois o disco no ecrã com uma folga à volta. Um raycast exato não
   * chegava: Mercúrio tem 2–3 px na vista geral e nem o rato lhe acertava.
   * @param {number} clientX píxeis CSS da janela
   * @param {number} clientY
   * @param {{tolerancePx?: number, exclude?: string[]}} [options] folga à volta do disco; ids a ignorar
   * @returns {string|null} id do planeta
   */
  planetAt(clientX, clientY, { tolerancePx = 0, exclude = [] } = {}) {
    const scene = this.el.sceneEl;
    const label = scene.systems.stage?.planetAtLabel(clientX, clientY);
    if (label && !exclude.includes(label)) return label;

    const { camera, canvas } = scene;
    const box = canvas?.getBoundingClientRect();
    if (!camera || !box?.height) return null;
    const camPos = camera.getWorldPosition(new THREE.Vector3());
    const pxPerUnit = box.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const centre = new THREE.Vector3();
    const scale = new THREE.Vector3();
    let hit = null;    // em cima de um disco: ganha o mais próximo da câmara (o que está à frente)
    let hitDepth = Infinity;
    let near = null;   // senão, o disco mais próximo do ponto, dentro da folga
    let nearGap = tolerancePx;
    for (const [id, body] of this.bodies) {
      if (exclude.includes(id)) continue;
      const obj = body.el.object3D;
      obj.getWorldPosition(centre);
      const depth = centre.distanceTo(camPos);
      const radius = body.radius * obj.getWorldScale(scale).x;
      // O disco visível nunca é menor do que `minDiscPx` (addMinimumDisc), e acerta-se no que se vê.
      const radiusPx = Math.max((radius / depth) * pxPerUnit, id === 'sun' ? 0 : S.minDiscPx);
      centre.project(camera);
      if (centre.z > 1) continue; // atrás da câmara
      const x = box.left + ((centre.x + 1) / 2) * box.width;
      const y = box.top + ((1 - centre.y) / 2) * box.height;
      const gap = Math.hypot(x - clientX, y - clientY) - radiusPx;
      if (gap <= 0 && depth < hitDepth) {
        hitDepth = depth;
        hit = id;
      } else if (gap < nearGap) {
        nearGap = gap;
        near = id;
      }
    }
    return hit ?? near;
  },

  /**
   * Tira o planeta da órbita e prende-o a `anchorEl`, mantendo a posição no mundo (sem "salto").
   * Só o object3D muda de pai; a entidade fica no mesmo sítio do DOM, para os componentes do
   * A-Frame não serem reiniciados.
   * @param {string} id
   * @param {Element} anchorEl ex.: `#hand-anchor` (F2)
   */
  detachPlanet(id, anchorEl) {
    const body = this.bodies.get(id);
    if (!body || !anchorEl?.object3D) return;
    body.returning = null;
    body.detached = true;
    anchorEl.object3D.attach(body.el.object3D);
  },

  /**
   * Devolve o planeta à sua órbita. Com animação, voa da posição atual até ao slot (que continuou
   * a orbitar entretanto) em `CONFIG.scene.reattachMs`.
   * @param {string} id
   * @param {{animate?: boolean}} [options]
   */
  reattachPlanet(id, { animate = true } = {}) {
    const body = this.bodies.get(id);
    if (!body || !body.detached) return;
    const obj = body.el.object3D;
    body.slot.object3D.attach(obj); // mantém a posição no mundo; agora relativa ao slot
    body.detached = false;
    if (!animate) {
      obj.position.set(0, 0, 0);
      obj.quaternion.copy(body.baseQuat);
      obj.scale.set(1, 1, 1);
      return;
    }
    body.returning = {
      start: null,
      fromPos: obj.position.clone(),
      fromQuat: obj.quaternion.clone(),
      fromScale: obj.scale.clone(),
    };
  },

  /**
   * Pausa ou retoma órbitas e rotações. Confirma sempre com `orbits-state`.
   * @param {boolean} paused
   */
  setPaused(paused) {
    this.paused = Boolean(paused);
    emit(EV.ORBITS_STATE, { paused: this.paused });
  },

  /** @returns {boolean} */
  isPaused() {
    return this.paused;
  },

  /**
   * Realce visual (hover): o planeta fica ligeiramente mais claro. No Sol (shader flat, sem
   * emissive) aumenta-se a cor acima de 1, que o deixa mais brilhante.
   * @param {string} id
   * @param {boolean} on
   */
  highlight(id, on) {
    const body = this.bodies.get(id);
    if (!body) return;
    if (id === 'sun') {
      const mesh = body.el.getObject3D('mesh');
      if (mesh) mesh.material.color.setScalar(on ? 1.35 : 1);
    } else {
      body.el.setAttribute('material', 'emissive', on ? S.highlightEmissive : '#000000');
    }
  },

  // --- Internos -------------------------------------------------------------------------------

  /**
   * Um passo da animação de regresso à órbita.
   * @param {Object} body
   * @param {number} time
   */
  stepReturn(body, time) {
    const r = body.returning;
    if (r.start === null) r.start = time;
    const k = easeInOutCubic(Math.min(1, (time - r.start) / S.reattachMs));
    const obj = body.el.object3D;
    obj.position.lerpVectors(r.fromPos, new THREE.Vector3(), k);
    obj.quaternion.slerpQuaternions(r.fromQuat, body.baseQuat, k);
    obj.scale.lerpVectors(r.fromScale, new THREE.Vector3(1, 1, 1), k);
    if (k >= 1) body.returning = null;
  },

  /**
   * Calcula posição e orientação do rig para olhar de `eye` para `target`.
   * @param {THREE.Vector3} eye
   * @param {THREE.Vector3} target
   * @returns {THREE.Quaternion}
   */
  lookQuat(eye, target) {
    // Matrix4.lookAt põe o eixo -z a apontar para o alvo, que é para onde a câmara olha.
    const m = new THREE.Matrix4().lookAt(eye, target, new THREE.Vector3(0, 1, 0));
    return new THREE.Quaternion().setFromRotationMatrix(m);
  },

  /**
   * Vista inicial: rig em `CONFIG.camera.startPosition`, a olhar para o Sol. Sem animação.
   * Num ecrã ao alto (telemóvel) o campo de visão horizontal é estreito e Úrano/Neptuno ficavam
   * cortados, por isso a câmara recua na proporção inversa do aspeto (largura/altura).
   */
  resetView() {
    if (!this.rig) return;
    this.focusAnim = null;
    const { x, y, z } = CONFIG.camera.startPosition;
    const aspect = this.el.sceneEl.camera?.aspect ?? 1;
    const eye = new THREE.Vector3(x, y, z).multiplyScalar(Math.max(1, 1 / aspect));
    this.rig.object3D.position.copy(eye);
    this.rig.object3D.quaternion.copy(this.lookQuat(eye, new THREE.Vector3()));
  },

  /**
   * Anula o olhar à volta do utilizador (rato, dedo e rotação horizontal do giroscópio), que o
   * `look-controls` soma à orientação do rig. Quem vai apontar a câmara chama isto antes.
   */
  resetLook() {
    const camera = this.el.sceneEl.camera?.el;
    const look = camera?.components['look-controls'];
    if (look?.pitchObject) look.pitchObject.rotation.x = 0;
    if (look?.yawObject) look.yawObject.rotation.y = 0;
    if (look?.magicWindowDeltaEuler) look.magicWindowDeltaEuler.y = 0;
    camera?.object3D.quaternion.identity();
  },

  /**
   * Leva a câmara (rig) para perto de um planeta. As órbitas são pausadas: senão os planetas
   * interiores fugiam do enquadramento em poucos segundos (a Terra dá a volta em ~18 s).
   * @param {string} id
   */
  focusPlanet(id) {
    const body = this.bodies.get(id);
    if (!body || !this.rig) return;
    if (!this.paused) this.setPaused(true);

    const target = body.el.object3D.getWorldPosition(new THREE.Vector3());
    // Ponto de vista: do lado do Sol, desviado para o lado e para cima ("três quartos"), para ver a
    // face iluminada com um pouco de sombra a dar volume. Do lado de fora só se via a face noturna.
    // No Sol, vem da direção da vista inicial.
    const up = new THREE.Vector3(0, 1, 0);
    let dir;
    if (id === 'sun') {
      const { x, y, z } = CONFIG.camera.startPosition;
      dir = new THREE.Vector3(x, y, z).normalize();
    } else {
      const inward = target.clone().setY(0).normalize().negate();
      const side = new THREE.Vector3().crossVectors(up, inward);
      dir = inward.multiplyScalar(0.7).addScaledVector(side, 0.6).addScaledVector(up, 0.35).normalize();
    }
    const eye = target.clone().addScaledVector(dir, body.radius * CONFIG.camera.focusDistance);

    // Parte do que se está a ver: o olhar do utilizador passa para o rig e é absorvido no movimento.
    // Se ficasse por cima, a câmara chegava ao pé do planeta virada para outro lado.
    const fromQuat = this.rig.object3D.quaternion.clone();
    const camera = this.el.sceneEl.camera?.el;
    if (camera) fromQuat.multiply(camera.object3D.quaternion);
    this.resetLook();
    this.rig.object3D.quaternion.copy(fromQuat);

    this.focusAnim = {
      start: null,
      fromPos: this.rig.object3D.position.clone(),
      fromQuat,
      toPos: eye,
      toQuat: this.lookQuat(eye, target),
    };
  },

  /**
   * Um passo da animação de foco da câmara.
   * @param {number} time
   */
  stepFocus(time) {
    const f = this.focusAnim;
    if (f.start === null) f.start = time;
    const k = easeInOutCubic(Math.min(1, (time - f.start) / CONFIG.camera.focusDurationMs));
    this.rig.object3D.position.lerpVectors(f.fromPos, f.toPos, k);
    this.rig.object3D.quaternion.slerpQuaternions(f.fromQuat, f.toQuat, k);
    if (k >= 1) this.focusAnim = null;
  },
});
