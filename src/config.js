/**
 * config.js — Fase 1 (Pessoa A) · ficheiro partilhado
 * Constantes da aplicação ("números mágicos"), agrupadas por fase. Cada pessoa só edita a sua
 * secção (ver AGENTS.md §1 e docs/CONTRATOS.md §6). Unidades: metros A-Frame, ms, segundos.
 * Emite: — · Consome: —
 */

export const CONFIG = {
  // === F1 (Pessoa A) — cena 3D ===
  scene: {
    // A escala real é impossível de ver (Neptuno ficaria a ~4500× o raio do Sol), por isso
    // comprimimos distâncias e raios com potências < 1: mantém a ordem e a sensação de
    // "longe/grande" sem que os planetas exteriores desapareçam.
    sunRadius: 2.2,            // raio visual do Sol (não segue a fórmula dos planetas, seria enorme)
    distanceOffset: 3.5,       // distância mínima à superfície do Sol, para Mercúrio não ficar colado
    distanceScale: 3.5,        // distância = distanceOffset + sunRadius + distanceScale * UA^distancePower
    distancePower: 0.6,
    radiusScale: 0.25,         // raio = radiusScale * (raioKm / raio da Terra)^radiusPower
    radiusPower: 0.55,
    minPlanetRadius: 0.2,      // nenhum planeta abaixo disto: tem de ser fácil de "agarrar" com a mão
    orbitSpeed: 20,            // dias terrestres por segundo real (Terra: 1 volta em ~18 s)
    spinSpeed: 0.5,            // fator sobre a rotação própria real (só visual)
    textureSize: 384,          // largura das texturas dos planetas (altura = metade); 512 passava os 500 ms no arranque
    skyTextureSize: 4096,      // largura do céu equirretangular (altura = metade)
    skyRadius: 400,            // raio da esfera do céu: muito maior do que a cena, para não haver paralaxe
    moonDistance: 2,           // raio da órbita da Lua, em raios da Terra (real seria ~60, cruzaria Vénus)
    moonOrbitSeconds: 8,       // uma volta da Lua; real (27 dias) daria 1,4 s com orbitSpeed = 20, frenético
    ringInner: 1.25,           // anéis de Saturno, em raios de Saturno
    ringOuter: 2.3,
    sunGlowScale: 3.2,         // tamanho do brilho à volta do Sol, em raios do Sol
    orbitLineWidth: 0.03,      // espessura dos anéis de órbita (m)
    orbitLineOpacity: 0.22,
    sunLightIntensity: 2.2,    // luz pontual no Sol, sem decaimento (com decaimento real Neptuno ficava às escuras)
    ambientIntensity: 0.12,    // só para o lado escuro dos planetas não ser preto absoluto
    highlightEmissive: '#3a3a3a', // realce do hover (highlight)
    reattachMs: 600,           // animação de regresso à órbita depois de largar um planeta
    labelHeight: 0.065,        // altura dos rótulos, em fração da altura do ecrã (tamanho constante a qualquer distância)
    labelGap: 0.25,            // folga entre o topo do planeta e o rótulo (m)
  },

  // === F1 (Pessoa A) — câmara / rig ===
  camera: {
    startPosition: { x: 0, y: 22, z: 42 }, // vê o sistema todo (Neptuno a ~33 m) ligeiramente de cima
    minDistance: 4,            // limites do zoom (F2): distância do rig ao Sol
    maxDistance: 60,
    focusDistance: 3,          // a que distância (× raio do planeta) o planet-focus pára
    focusDurationMs: 1000,     // ≥ 800 ms para não enjoar (F5, conforto)
  },

  // === F2 (Pessoa B) — mãos ===
  // (por preencher na Fase 2: pinchOn, pinchOff, fistHoldMs, smoothing, …)
  hands: {},

  // === F3 (Pessoa A) — áudio ===
  // (por preencher na Fase 3: masterVolume, …)
  audio: {},

  // === F4 (Pessoa B) — quiz ===
  // (por preencher na Fase 4: questionsPerRound, targetRadius, …)
  quiz: {},

  // === F5 (Pessoa A) — telemóvel / voz ===
  // (por preencher na Fase 5: gazeMs, …)
  mobile: {},
};
