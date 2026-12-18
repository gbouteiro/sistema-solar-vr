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
  // Valores iniciais calibrados com dev/maos.html (métricas normalizadas pelo tamanho da mão,
  // distância pulso(0) → base do dedo médio(9), para não dependerem da distância à câmara).
  // A ajustar nos testes com 3 pessoas (tarefa 2.5).
  hands: {
    modelUrl: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    wasmUrl: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm',
    videoWidth: 640,
    videoHeight: 480,
    detectionFps: 30,          // limite de deteções/s: mais do que isto só gasta CPU sem ganho visível
    pinchOn: 0.35,             // razão polegar–indicador abaixo da qual começa a pinça (dedos juntos ≈ 0,15–0,3)
    pinchOff: 0.5,             // e acima da qual acaba; o intervalo entre os dois é a histerese anti-tremor
    fistRatio: 0.9,            // pontas dos 4 dedos a menos disto (× tamanho da mão) do ponto 9 = punho (mão aberta ≈ 1,6–2)
    fistHoldMs: 1000,          // punho mantido este tempo → hand-fist (uma vez por gesto)
    smoothing: 0.45,           // peso da nova amostra na média exponencial do cursor (1 = sem suavização)
    zoomMinDelta: 0.015,       // variações relativas da distância entre mãos menores do que isto são ignoradas (tremor)
    lostMs: 2000,              // sem mãos durante isto → esconder cursor e largar o planeta
    // Cursor e manipulação (hand-cursor.js)
    cursorDistance: 6,         // distância do cursor à câmara quando não aponta para nada (m)
    cursorRadius: 0.12,        // raio do anel do cursor a 1 m; escala com a distância para parecer constante
    hitRadiusPx: 40,           // tolerância em píxeis à volta de cada planeta (Mercúrio é minúsculo à distância)
    anchorDistance: 1.5,       // a que distância da câmara fica o planeta agarrado (m)
    grabbedRadius: 0.3,        // raio visual do planeta agarrado (m): Júpiter e Mercúrio ficam do mesmo tamanho
    grabMs: 400,               // animação de aproximação do planeta à mão
    grabSpin: 0.6,             // rotação lenta do planeta agarrado (rad/s)
    zoomGain: 1.5,             // multiplicador do delta das mãos no movimento do rig
    zoomEase: 0.15,            // fração do zoom pendente aplicada por frame (suavização)
  },

  // === F3 (Pessoa A) — áudio ===
  // Volumes em dB (0 = sem alteração). O limitador no fim da cadeia evita saturar quando vários
  // sons coincidem, por isso os volumes individuais podem ser generosos.
  audio: {
    masterVolume: -6,
    limiterDb: -1,
    ambientVolume: -24,        // drone de fundo: tem de se ouvir sem competir com a narração
    ambientFadeS: 3,           // entra e sai devagar, nunca "corta"
    ambientFilterMin: 180,     // o LFO move o passa-baixo entre estes valores (Hz): o drone "respira"
    ambientFilterMax: 650,
    ambientLfoHz: 0.04,        // ≈ 25 s por ciclo: lento o suficiente para não se notar como ritmo
    reverbDecayS: 9,           // "sala" enorme, sensação de espaço
    planetVolume: -4,          // som característico de cada planeta (planet-selected)
    planetReverbS: 3,          // reverberação dos planetas: mais curta do que a do ambiente, soa "mais perto"
    holdVolume: -20,           // som contínuo enquanto um planeta está agarrado: discreto
    sfxVolume: -10,            // efeitos de feedback (hover, grab, correct, …)
    sfxMinGapMs: { hover: 150, zoom: 300, default: 60 }, // intervalo mínimo entre repetições do mesmo efeito
    duckVolume: -36,           // ambiente enquanto o narrador fala: baixa para a voz se perceber
    duckFadeS: 0.3,            // descer depressa (a voz já começou)…
    unduckFadeS: 1.2,          // …e voltar devagar, para não "saltar" no fim de cada frase
  },
  // F3 (Pessoa A) — narrador (narrator.js)
  narrator: {
    rate: 1,                   // velocidade da voz (1 = normal); visitantes de várias idades
    pitch: 1,
    noticeMs: 8000,            // aviso de voz não pt-PT visível este tempo
  },
  // F3 (Pessoa A) — painel de informação (info-panel.js)
  infoPanel: {
    distance: 1.6,             // distância do painel à câmara (m); só conta para a perspetiva, o tamanho é relativo ao ecrã
    widthFraction: 0.3,        // largura do painel em fração da largura visível
    maxHeightFraction: 0.72,   // em ecrãs estreitos, não passar desta fração da altura
    topFraction: 0.16,         // espaço livre em cima (fração de meia-altura) para não tapar o HUD
    visibleMs: 15000,          // tempo até desaparecer sozinho: dá para ler tudo com calma
    animMs: 300,               // aparecer/desaparecer
  },

  // === F4 (Pessoa B) — quiz ===
  quiz: {
    questionsPerRound: 5,
    targetRadius: 6,           // raio do anel-alvo à volta do Sol (m); cabe dentro da órbita de Mercúrio (~7,7 m)
    errorsForHint: 2,          // erros na mesma pergunta até mostrar a dica e realçar a resposta
    feedbackMs: 2000,          // tempo mínimo entre acertar e a pergunta seguinte…
    feedbackMaxMs: 9000,       // …que espera pelo fim da narração, mas nunca mais do que isto
    flashMs: 900,              // anel verde/vermelho depois de responder
    flyMs: 350,                // voo do planeta largado até ao centro do alvo
    burstCount: 70,            // estrelas lançadas ao acertar
    burstMs: 1400,
    burstSpeed: 11,            // velocidade máxima das estrelas (m/s)
    clickTolerancePx: 24,      // folga à volta dos planetas ao clicar: Mercúrio tem 2–3 píxeis
    clickMaxMovePx: 8,         // mexer mais do que isto é arrastar a vista, não clicar
    buttonMarginPx: 24,        // folga à volta dos botões quando se carrega neles com a pinça
  },

  // === F5 (Pessoa A) — telemóvel / voz ===
  // (por preencher na Fase 5: gazeMs, …)
  mobile: {},
};
