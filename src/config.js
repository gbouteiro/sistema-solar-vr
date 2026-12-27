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
    minDiscPx: 5,              // raio mínimo de um planeta no ecrã (px): na vista geral Mercúrio tinha 2
    mouseTolerancePx: 24,      // folga à volta dos planetas ao clicar com o rato (planetAt)
    wheelZoomPerPx: 0.001,     // zoom com a roda do rato: delta do camera-zoom por píxel de deltaY…
    wheelZoomMax: 0.15,        // …limitado a isto por evento (um touchpad manda deltas enormes)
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
    focusDistance: 5,          // a que distância (× raio do planeta) o planet-focus pára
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
    palmOpenRatio: 1.15,       // dedo esticado: ponta a mais disto × a distância pulso–articulação (esticado ≈ 1,3; dobrado < 1)
    palmsHoldMs: 1500,         // duas mãos abertas e paradas este tempo → hand-palms concluído (sair do quiz)
    palmsMaxMove: 0.12,        // deslocação máxima de cada mão durante o gesto (fração da imagem)
    palmsGraceMs: 200,         // falhas de deteção mais curtas do que isto não interrompem o gesto
    smoothing: 0.45,           // peso da nova amostra na média exponencial do cursor (1 = sem suavização)
    zoomMinDelta: 0.015,       // variações relativas da distância entre mãos menores do que isto são ignoradas (tremor)
    pinchGraceMs: 250,         // mão em pinça que falha menos do que isto continua em pinça (não larga o planeta)
    sameHandDistance: 0.15,    // mão a menos disto da posição anterior é a mesma, mesmo com o rótulo trocado
    zoomCancelGrabMs: 500,     // segunda pinça até este tempo depois de agarrar: era zoom, o planeta volta
    lostMs: 2000,              // sem mãos durante isto → esconder cursor e largar o planeta
    // Cursor e manipulação (hand-cursor.js)
    cursorDistance: 6,         // distância do cursor à câmara quando não aponta para nada (m)
    cursorRadius: 0.12,        // raio do anel do cursor a 1 m; escala com a distância para parecer constante
    hitRadiusPx: 40,           // tolerância em píxeis à volta de cada planeta (Mercúrio é minúsculo à distância)
    anchorDistance: 1.5,       // a que distância da câmara fica o planeta agarrado (m)
    grabbedRadius: 0.3,        // raio visual do planeta agarrado (m): Júpiter e Mercúrio ficam do mesmo tamanho
    referenceFov: 80,          // campo de visão (graus) para o qual cursorRadius e grabbedRadius foram afinados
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
    noticeMs: 9000,            // aviso de que o som não arrancou: tempo para ler e perceber o que fazer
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
  // F3 (Pessoa A) — painel de informação (info-panel.js). Medidas em píxeis CSS: o painel é 3D, mas só
  // se garante que o texto se lê se o tamanho for pensado no ecrã e não em metros.
  infoPanel: {
    distance: 1.6,             // distância do painel à câmara (m); só conta para a perspetiva da entrada
    hudPx: 72,                 // faixa de cima reservada ao HUD
    marginPx: 16,              // folga até às margens do ecrã (¾ disto em telemóvel)
    previewPx: 227,            // canto inferior direito livre em ecrãs grandes: preview da webcam (195) + folgas
    sheetBottomPx: 96,         // ao alto, a folha acaba aqui: por baixo fica o botão do quiz
    lowHeightPx: 480,          // abaixo desta altura (telemóvel deitado) não se reserva espaço para a webcam
    tallWidth: 372,            // largura da versão em coluna (ecrãs grandes)
    sheetWidth: 400,           // largura para que a folha ao alto foi desenhada; mais larga, amplia…
    sheetMaxScale: 1.4,        // …até aqui: num tablet a folha fica centrada e deixa ver a cena
    narrowWidth: 300,          // largura da versão estreita (ecrãs baixos)…
    narrowMaxFraction: 0.4,    // …que se amplia até esta parte do ecrã, sem tapar o centro da cena
    maxScale: 2.2,             // ampliação máxima em ecrãs grandes de museu (1 = portátil de 1366×768)
    minScale: 0.93,            // redução máxima quando falta altura: o texto mais pequeno (14) fica com 13 px
    maxPixelRatio: 2,          // teto de resolução da textura: acima disto só custa memória
    maxTexturePixels: 2.5e6,   // …e teto absoluto, para ecrãs 4K
    redrawMs: 30,              // durante a animação redesenha-se a ~30 fps; o movimento do painel segue a 60
    visibleMs: 15000,          // tempo até desaparecer sozinho: dá para ler tudo com calma
    enterMs: 650,              // deslizar e endireitar
    exitMs: 200,               // sair depressa: quem fecha já decidiu
    revealMs: 1100,            // os dados a desenharem-se
    tilt: 0.75,                // rotação inicial da entrada (rad)
    nudge: 0.14,               // pequena rotação ao trocar de planeta (rad)
  },

  // === F4 (Pessoa B) — quiz ===
  quiz: {
    questionsPerRound: 5,
    targetRadius: 6,           // raio do anel-alvo à volta do Sol (m); cabe dentro da órbita de Mercúrio (~7,7 m)
    errorsForHint: 2,          // erros na mesma pergunta até mostrar a dica e realçar a resposta
    feedbackMs: 2000,          // tempo mínimo entre acertar e a pergunta seguinte…
    feedbackCharMs: 60,        // …ou este por letra da explicação, para se conseguir ler sem narrador…
    feedbackMaxMs: 9000,       // …que espera pelo fim da narração, mas nunca mais do que isto
    flashMs: 900,              // portal na cor do resultado depois de responder
    flyMs: 350,                // voo do planeta largado até ao centro do alvo
    portalTurnMs: 90000,       // uma volta da escala do portal: quase impercetível, como um relógio
    portalPulseMs: 3600,       // ciclo dos pulsos que convergem para o Sol
    portalEaseMs: 110,         // constante de tempo das transições do portal
    portalFullPx: 70,          // raio no ecrã abaixo do qual as linhas do portal engrossam
    labelMinPx: 17,            // letra de "Larga aqui" no ecrã
    labelMaxPx: 30,
    revealMs: 900,             // o anel do portal desenha-se ao começar a ronda
    shockMs: 900,              // onda de choque do acerto
    burstCount: 60,            // estrelas lançadas ao acertar…
    burstTrail: 6,             // …cada uma com este número de pontos (cabeça + rasto)
    burstMinPx: 7,             // tamanho das estrelas no ecrã
    burstMaxPx: 30,
    burstMs: 1500,
    burstSpeed: 24,            // velocidade inicial máxima das estrelas (m/s); travam até parar
    rimSpread: 0.7,            // fração da meia-largura do painel ocupada pelos corpos da órbita
    endDelayMs: 350,           // ecrã final: espera até acender o primeiro planeta…
    endStepMs: 260,            // …e intervalo entre planetas
    perfectBursts: 4,          // 5 em 5: lançamentos de estrelas extra…
    perfectBurstGapMs: 420,
    perfectBurstSpeed: 95,     // …mais longe, para saírem de trás do cartão
    clickMaxMovePx: 8,         // mexer mais do que isto é arrastar a vista, não clicar
    pinchClickGapMs: 500,      // intervalo mínimo entre cliques por pinça: uma falha de deteção repete a pinça
    endPinchGuardMs: 700,      // o ecrã final ignora pinças até se ver (o visitante podia ir a um planeta)
    buttonMarginPx: 24,        // folga à volta dos botões quando se carrega neles com a pinça
  },

  // === Encenação da câmara e rótulos (stage.js) ===
  stage: {
    flyMs: 1800,               // voo entre o menu e a vista geral
    shortFlyMs: 1100,          // voos entre vistas próximas (explorar ⇄ quiz)
    // Menu: x/y em coordenadas do ecrã (−1 a 1), raio do Sol em meias-alturas. A câmara acompanha um
    // planeta lento para ele estar sempre no mesmo sítio, entre o texto e o Sol: Saturno, pelos anéis.
    menuPlanet: 'saturn',
    menuLandscape: { fov: 40, sunX: 0.84, sunY: 0.04, sunRadius: 1.02, sunEdge: 0.27, planetGap: 0.17, planetY: -0.4, elevation: -5 }, // sunEdge: até onde o Sol pode avançar para o texto
    menuPortrait: { fov: 50, sunX: 0.45, sunY: 0.98, sunRadius: 0.5, planetX: -0.45, planetY: 0.5, elevation: -5 },
    driftDeg: 2.6,             // amplitude da deriva no menu (graus); lenta, quase impercetível
    driftPeriodS: 48,
    // Vista geral. Uma lente mais fechada do que os 80° do A-Frame quase duplica o tamanho aparente
    // dos planetas: com a grande angular, a frente da órbita de Neptuno ocupava o ecrã quase todo.
    overviewFov: 42,
    overviewMaxDistance: 56,   // abaixo de camera.maxDistance, para sobrar curso ao zoom
    pitchMin: 20,              // altura do ponto de vista (graus): usa-se a maior que não obrigue a recuar,
    pitchMax: 48,              // porque quanto mais de cima, mais separadas ficam as órbitas interiores
    portraitRoll: 62,          // ao alto, as órbitas inclinam-se para aproveitar a altura do ecrã (graus)
    insets: { top: 92, side: 44, bottom: 62 }, // margens livres à volta da órbita de Neptuno (px)
    quizTopMin: 150,           // no quiz, o espaço em cima é o do painel da pergunta e nunca menos do que isto
    quizPanelGap: 16,          // folga entre o painel da pergunta e a órbita mais afastada (px)
    quizPanelGapFraction: 0.03, // …ou esta fração da altura, em ecrãs grandes
    portalReach: 1.4,          // espaço que o portal precisa por cima do Sol, em raios (inclui as setas)
    quizBottom: 30,            // com o painel em cima falta altura: aproveita-se a de baixo (px)
    // Rótulos
    labelFont: { fraction: 0.026, min: 14, max: 30 }, // letra: fração do lado menor do ecrã e limites (px)
    labelGapPx: 5,             // entre o disco do planeta e o nome
    labelMarginPx: 5,          // folga mínima entre dois nomes
    labelTopPx: 60,            // os nomes não entram na faixa do HUD
    labelFollow: 9,            // rapidez com que um nome vai para o novo lugar (1/s)
    labelLookaheadS: 0.35,     // evita choques previstos neste horizonte, em vez de reagir tarde
    labelSwitchCost: 14,       // histerese: vantagem mínima para um nome mudar de lado
    labelFadeMs: 260,
    labelStaggerMs: 75,        // cascata dos nomes no fim do voo
  },

  // === F5 (Pessoa A) — telemóvel / voz ===
  mobile: {
    longPressMs: 500,          // dedo parado este tempo sobre um planeta → agarrá-lo
    tapMaxMovePx: 10,          // mexer mais do que isto é arrastar a vista, não tocar
    tapTolerancePx: 40,        // folga à volta dos planetas: a ponta do dedo é bem maior do que Mercúrio
    pinchMinDelta: 0.01,       // variações relativas da distância entre dedos menores do que isto são ignoradas
    vibrateMs: 30,             // vibração curta a confirmar que o planeta foi agarrado (se o aparelho vibrar)
    noticeMs: 7000,            // tempo do aviso quando o giroscópio não fica disponível
    recenterDelayMs: 400,      // depois de rodar o ecrã, recentra-se outra vez passado este tempo
  },
  onboarding: {
    stepPauseMs: 900,          // passo feito: fica verde este tempo antes do seguinte
    doneMs: 4000,              // a mensagem final fica visível este tempo
    lookAngle: 0.35,           // rodar a vista este ângulo (rad, ≈ 20°) conclui o passo "olhar à volta"
    zoomToComplete: 0.25,      // zoom acumulado (soma dos deltas) que conclui o passo do zoom
  },
  voice: {
    heardMs: 3500,             // tempo que a frase ouvida fica por baixo do HUD
    echoMs: 1500,              // o que se reconhece até este tempo depois de o narrador se calar ainda pode ser ele
    problemMs: 8000,           // erros do microfone ficam mais tempo: há uma coisa a fazer
  },
};
