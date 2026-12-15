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
