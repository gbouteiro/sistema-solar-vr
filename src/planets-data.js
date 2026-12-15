/**
 * planets-data.js — Fase 1 (Pessoa A) · ficheiro partilhado (só leitura para as outras fases)
 * Dados reais do Sol e dos 8 planetas, usados pela cena (F1), narração e painel (F3) e quiz (F4).
 * A escala visual NÃO vem daqui: é comprimida em `config.js` (CONFIG.scene).
 * Emite: — · Consome: —
 *
 * Fontes:
 *  - NASA Planetary Fact Sheet (nssdc.gsfc.nasa.gov/planetary/factsheet), métrica — raio médio,
 *    distância média (convertida de 10⁶ km para UA, 1 UA = 149,6 × 10⁶ km), período orbital,
 *    período de rotação, inclinação do eixo (obliquidade) e temperatura média. Sol: NASA Sun Fact Sheet (temperatura da fotosfera).
 *  - Número de luas: NASA Science (science.nasa.gov/solar-system/moons), valores confirmados em 2025
 *    (Saturno 274 após o anúncio de mar. 2025; Úrano 29 após a descoberta pelo JWST em ago. 2025).
 * Consultado em: dezembro de 2026.
 */

/**
 * @typedef {Object} Planet
 * @property {string} id            'sun'|'mercury'|'venus'|'earth'|'mars'|'jupiter'|'saturn'|'uranus'|'neptune'
 * @property {string} nome          nome em português
 * @property {number} raioKm        raio médio real em km
 * @property {number} distanciaUA   distância média ao Sol (UA); Sol = 0
 * @property {number} periodoDias   período orbital (dias terrestres); Sol = 0
 * @property {number} diaHoras      período de rotação (horas; negativo = retrógrado)
 * @property {number} temperaturaC  temperatura média à superfície/topo das nuvens (°C)
 * @property {number} luas          nº de luas conhecidas
 * @property {'rochoso'|'gasoso'|'gelado'|'estrela'} tipo
 * @property {string[]} factos      3–5 frases curtas em PT-PT para narração
 * @property {{ base: string, detalhe: string }} cores   cores para a textura procedural
 * @property {{ nota: string, timbre: string }} som     nota e tipo de oscilador (tone.js) para o audio.js (F3)
 * @property {number} [inclinacaoEixo] inclinação do eixo de rotação (graus); > 90 = roda ao contrário
 * @property {boolean} [aneis]      só Saturno: os anéis dos outros gigantes são demasiado ténues para desenhar
 */

// Notas: quanto maior o corpo, mais grave a nota (escala de Dó maior, do Sol ao Mercúrio),
// para o visitante "ouvir" o tamanho. Timbre por tipo: estrela = sine (puro), rochoso = triangle,
// gasoso = sawtooth (mais rico), gelado = square (mais "frio").

/** @type {Planet[]} Sol + 8 planetas, por ordem de distância ao Sol. */
export const PLANETS = [
  {
    id: 'sun',
    nome: 'Sol',
    raioKm: 695700,
    distanciaUA: 0,
    periodoDias: 0,
    diaHoras: 609.1,
    inclinacaoEixo: 7.25,
    temperaturaC: 5500,
    luas: 0,
    tipo: 'estrela',
    factos: [
      'O Sol é uma estrela e concentra mais de 99% da massa de todo o sistema solar.',
      'A luz do Sol demora cerca de oito minutos a chegar à Terra.',
      'Cabiam mais de um milhão de Terras dentro do Sol.',
      'No seu núcleo, o hidrogénio transforma-se em hélio e liberta energia.',
    ],
    cores: { base: '#ffb000', detalhe: '#ff5a00' },
    som: { nota: 'C2', timbre: 'sine' },
  },
  {
    id: 'mercury',
    nome: 'Mercúrio',
    raioKm: 2439.7,
    distanciaUA: 0.387,
    periodoDias: 88.0,
    diaHoras: 1407.6,
    inclinacaoEixo: 0.03,
    temperaturaC: 167,
    luas: 0,
    tipo: 'rochoso',
    factos: [
      'Mercúrio é o planeta mais pequeno e o mais próximo do Sol.',
      'Dá uma volta ao Sol em apenas 88 dias.',
      'Quase não tem atmosfera, por isso de dia chega a 430 graus e de noite desce abaixo de 180 negativos.',
      'A sua superfície está cheia de crateras, parecida com a da nossa Lua.',
    ],
    cores: { base: '#9c9590', detalhe: '#5e5853' },
    som: { nota: 'E4', timbre: 'triangle' },
  },
  {
    id: 'venus',
    nome: 'Vénus',
    raioKm: 6051.8,
    distanciaUA: 0.723,
    periodoDias: 224.7,
    diaHoras: -5832.5,
    inclinacaoEixo: 177.4,
    temperaturaC: 464,
    luas: 0,
    tipo: 'rochoso',
    factos: [
      'Vénus é o planeta mais quente, mesmo não sendo o mais próximo do Sol.',
      'As suas nuvens grossas prendem o calor, num enorme efeito de estufa.',
      'Roda ao contrário da maioria dos planetas: lá, o Sol nasce a oeste.',
      'Um dia em Vénus é mais longo do que o seu ano.',
    ],
    cores: { base: '#e6c38a', detalhe: '#b8894a' },
    som: { nota: 'A3', timbre: 'triangle' },
  },
  {
    id: 'earth',
    nome: 'Terra',
    raioKm: 6371.0,
    distanciaUA: 1.0,
    periodoDias: 365.2,
    diaHoras: 23.9,
    inclinacaoEixo: 23.4,
    temperaturaC: 15,
    luas: 1,
    tipo: 'rochoso',
    factos: [
      'A Terra é o único planeta conhecido com vida.',
      'Cerca de 71% da sua superfície está coberta por água.',
      'Tem uma lua, que influencia as marés dos oceanos.',
      'A atmosfera protege-nos da radiação do Sol e de pequenos meteoritos.',
    ],
    cores: { base: '#1f5fa8', detalhe: '#3f8a3a' },
    som: { nota: 'G3', timbre: 'triangle' },
  },
  {
    id: 'mars',
    nome: 'Marte',
    raioKm: 3389.5,
    distanciaUA: 1.524,
    periodoDias: 687.0,
    diaHoras: 24.6,
    inclinacaoEixo: 25.2,
    temperaturaC: -65,
    luas: 2,
    tipo: 'rochoso',
    factos: [
      'Marte é conhecido como o planeta vermelho, por causa do óxido de ferro no solo.',
      'Tem o maior vulcão do sistema solar, o Monte Olimpo, três vezes mais alto do que o Evereste.',
      'Tem duas luas pequenas, Fobos e Deimos.',
      'Um dia em Marte dura pouco mais do que um dia na Terra.',
    ],
    cores: { base: '#c1440e', detalhe: '#7a2a0a' },
    som: { nota: 'C4', timbre: 'triangle' },
  },
  {
    id: 'jupiter',
    nome: 'Júpiter',
    raioKm: 69911,
    distanciaUA: 5.204,
    periodoDias: 4331,
    diaHoras: 9.9,
    inclinacaoEixo: 3.1,
    temperaturaC: -110,
    luas: 95,
    tipo: 'gasoso',
    factos: [
      'Júpiter é o maior planeta do sistema solar: cabiam lá dentro mais de mil Terras.',
      'A Grande Mancha Vermelha é uma tempestade maior do que a Terra, que dura há séculos.',
      'É o planeta que roda mais depressa: um dia dura menos de dez horas.',
      'Tem 95 luas conhecidas; Ganimedes é a maior lua do sistema solar.',
    ],
    cores: { base: '#d8b48a', detalhe: '#a0603a' },
    som: { nota: 'E2', timbre: 'sawtooth' },
  },
  {
    id: 'saturn',
    nome: 'Saturno',
    raioKm: 58232,
    distanciaUA: 9.582,
    periodoDias: 10747,
    diaHoras: 10.7,
    inclinacaoEixo: 26.7,
    temperaturaC: -140,
    luas: 274,
    tipo: 'gasoso',
    factos: [
      'Saturno é famoso pelos seus anéis, feitos de pedaços de gelo e rocha.',
      'É tão pouco denso que, numa banheira gigante, flutuaria na água.',
      'É o planeta com mais luas conhecidas: 274.',
      'A sua lua Titã tem lagos de metano líquido.',
    ],
    cores: { base: '#e3cf9a', detalhe: '#b39a64' },
    som: { nota: 'G2', timbre: 'sawtooth' },
    aneis: true,
  },
  {
    id: 'uranus',
    nome: 'Úrano',
    raioKm: 25362,
    distanciaUA: 19.20,
    periodoDias: 30589,
    diaHoras: -17.2,
    inclinacaoEixo: 97.8,
    temperaturaC: -195,
    luas: 29,
    tipo: 'gelado',
    factos: [
      'Úrano roda deitado, com o eixo quase paralelo à sua órbita.',
      'A sua cor azul-esverdeada vem do metano na atmosfera.',
      'Dá uma volta ao Sol a cada 84 anos.',
      'Foi o primeiro planeta descoberto com um telescópio, em 1781.',
    ],
    cores: { base: '#9fdbe0', detalhe: '#6fb8c2' },
    som: { nota: 'C3', timbre: 'square' },
  },
  {
    id: 'neptune',
    nome: 'Neptuno',
    raioKm: 24622,
    distanciaUA: 30.05,
    periodoDias: 59800,
    diaHoras: 16.1,
    inclinacaoEixo: 28.3,
    temperaturaC: -200,
    luas: 16,
    tipo: 'gelado',
    factos: [
      'Neptuno é o planeta mais distante do Sol.',
      'Tem os ventos mais fortes do sistema solar, acima de dois mil quilómetros por hora.',
      'Foi descoberto em 1846 graças a cálculos matemáticos, antes de ser visto.',
      'Demora 165 anos a dar uma volta ao Sol.',
    ],
    cores: { base: '#3a5fd0', detalhe: '#1f3590' },
    som: { nota: 'D3', timbre: 'square' },
  },
];

/**
 * Procura um corpo pelo id.
 * @param {string} id
 * @returns {Planet|undefined}
 */
export const byId = (id) => PLANETS.find((p) => p.id === id);
