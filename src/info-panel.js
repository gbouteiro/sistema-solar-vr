/**
 * info-panel.js — Fase 3 (Pessoa A)
 * Componente A-Frame `info-panel`: painel 3D preso à câmara com os dados do planeta escolhido.
 * O nome manda; por baixo, dois desenhos feitos com dados reais: o planeta ao lado da Terra, à mesma
 * escala, e a sua posição entre o Sol e Neptuno. Depois os números (ano, dia, temperatura, luas) e um facto.
 *
 * Aparece no `planet-selected` (só no modo explorar), desaparece ao fim de `CONFIG.infoPanel.visibleMs`
 * ao tocar/clicar fora de um planeta (`planet-deselected`) ou ao mudar de modo — no quiz nunca aparece, para não dar as respostas. Se já estiver aberto, os dados
 * transformam-se nos do novo planeta em vez de o painel fechar e voltar a abrir.
 *
 * É desenhado num <canvas> usado como textura, medido em píxeis do ecrã (1 píxel do desenho = 1 píxel CSS),
 * por isso o texto tem sempre um tamanho conhecido: à direita em ecrãs largos, folha em baixo ao alto.
 * Emite: —
 * Consome: planet-selected, planet-deselected, mode-change
 */
import { EV, on } from './events.js';
import { CONFIG } from './config.js';
import { PLANETS, byId } from './planets-data.js';
import { makePlanetTexture } from './textures.js';

const THREE = AFRAME.THREE;
const P = CONFIG.infoPanel;

/** Cores e fonte da interface (as mesmas variáveis do styles.css; um canvas não lê variáveis CSS). */
const INK = '#f4efe4';
const INK_DIM = '#b4b8cd';
const SOL = '#ffb000';
const ICE = '#9fdbe0';
const PANEL = 'rgba(8, 10, 26, 0.97)'; // mais opaco do que na UI 2D: sem desfoque, os rótulos da cena liam-se por trás
const LINE = 'rgba(159, 219, 224, 0.28)';
const FONT = '"Bahnschrift", "DIN Alternate", "Avenir Next", "Roboto Condensed", "Segoe UI", system-ui, sans-serif';

/** Nome do tipo de corpo, como aparece no painel. */
const TYPE_LABELS = {
  estrela: 'Estrela',
  rochoso: 'Planeta rochoso',
  gasoso: 'Gigante gasoso',
  gelado: 'Gigante gelado',
};

const KM_PER_UA = 149.6e6;
const DAYS_PER_YEAR = 365.25;
const EARTH_KM = byId('earth').raioKm;
const MOON_KM = 1737.4; // a Terra não se compara consigo própria: no caso dela a medida é a Lua
const MIN_REF_PX = 3; // raio mínimo da Terra no desenho dos tamanhos
const MAX_UA = Math.max(...PLANETS.map((p) => p.distanciaUA));

/** Anéis de Saturno no desenho: raio exterior/interior (em raios do planeta), achatamento e inclinação. */
const RING = { outer: CONFIG.scene.ringOuter, inner: CONFIG.scene.ringInner, flat: 0.3, tilt: -0.32 };

/**
 * Formata um número à portuguesa: vírgula decimal e espaço nos milhares, também com 4 algarismos
 * (`1 234,5`). Por omissão o pt-PT só agrupa a partir de 5 algarismos, daí `useGrouping: 'always'`.
 * O hífen dos negativos passa a sinal de menos verdadeiro, que se vê ao longe.
 * @param {number} n
 * @param {number} [decimals=1]  máximo de casas decimais
 * @returns {string}
 */
function formatNumber(n, decimals = 1) {
  return n.toLocaleString('pt-PT', { maximumFractionDigits: decimals, useGrouping: 'always' }).replace('-', '−');
}

/**
 * Números do planeta em destaque. A unidade depende do valor final (`p`), não do valor a meio da
 * animação (`v`): senão os dias passavam a anos enquanto a contagem sobe.
 * @param {import('./planets-data.js').Planet} p
 * @param {{year: number, day: number, temp: number, moons: number}} v valores animados
 * @returns {Array<[string, string]>} pares [rótulo, valor]
 */
function planetStats(p, v) {
  const stats = [];
  if (p.periodoDias > 0) {
    // Até dois anos terrestres em dias (88 dias diz mais do que 0,2 anos); depois disso, em anos.
    stats.push(['Ano', p.periodoDias <= 2 * DAYS_PER_YEAR
      ? `${formatNumber(v.year, 0)} dias`
      : `${formatNumber(v.year / DAYS_PER_YEAR, 1)} anos`]);
  }
  const day = Math.abs(p.diaHoras) <= 48 ? `${formatNumber(v.day, 1)} horas` : `${formatNumber(v.day / 24, 0)} dias`;
  const dayLabel = p.tipo === 'estrela' ? 'Rotação' : 'Dia';
  stats.push([p.diaHoras < 0 ? `${dayLabel} (ao contrário)` : dayLabel, day]);
  stats.push(['Temperatura', `${formatNumber(Math.round(v.temp), 0)} °C`]);
  stats.push(['Luas', formatNumber(Math.round(v.moons), 0)]);
  return stats;
}

/**
 * Frase da comparação de tamanhos, ex.: "9,1 vezes a Terra" ou "38% da Terra".
 * @param {import('./planets-data.js').Planet} p
 * @returns {string}
 */
function sizeSentence(p) {
  if (p.id === 'earth') return `${formatNumber(p.raioKm / MOON_KM, 1)} vezes a Lua`;
  const ratio = p.raioKm / EARTH_KM;
  if (ratio < 1) return `${formatNumber(ratio * 100, 0)}% da Terra`;
  return `${formatNumber(ratio, ratio < 100 ? 1 : 0)} vezes a Terra`;
}

/**
 * Parte um texto em linhas que caibam em `maxWidth`.
 * @param {CanvasRenderingContext2D} ctx  com a fonte já definida
 * @param {string} text
 * @param {number} maxWidth
 * @returns {string[]}
 */
function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Como `wrapText`, mas com linhas de comprimento parecido: evita uma última linha com uma só palavra.
 * @param {CanvasRenderingContext2D} ctx  com a fonte já definida
 * @param {string} text
 * @param {number} maxWidth
 * @returns {string[]}
 */
function wrapBalanced(ctx, text, maxWidth) {
  let best = wrapText(ctx, text, maxWidth);
  for (let w = maxWidth - 8; w > maxWidth * 0.6; w -= 8) {
    const lines = wrapText(ctx, text, w);
    if (lines.length > best.length) break;
    best = lines;
  }
  return best;
}

// --- Animação: curvas e valores intermédios -------------------------------------------------------

const clamp01 = (t) => Math.min(1, Math.max(0, t));
const lerp = (a, b, t) => a + (b - a) * t;
/** Começa rápido e pousa devagar (equivalente ao --ease-out da UI). */
const easeOut = (t) => 1 - (1 - t) ** 4;
/** Progresso suavizado do troço [a, b] de uma animação com progresso geral `t`. */
const segment = (t, a, b) => easeOut(clamp01((t - a) / (b - a)));

/**
 * Valores numéricos que o desenho usa. Tudo o que se transforma de um planeta para outro está aqui.
 * @param {import('./planets-data.js').Planet} p
 * @returns {Object<string, number>}
 */
function valuesOf(p) {
  const hex = parseInt(p.cores.base.slice(1), 16);
  return {
    radius: p.raioKm,
    reference: p.id === 'earth' ? MOON_KM : EARTH_KM,
    rings: p.aneis ? 1 : 0,
    ua: p.distanciaUA,
    year: p.periodoDias,
    day: Math.abs(p.diaHoras),
    temp: p.temperaturaC,
    moons: p.luas,
    r: hex >> 16, g: (hex >> 8) & 255, b: hex & 255,
  };
}

/**
 * Ponto de partida de uma entrada: tudo a zero, menos a cor (para não nascer preto) e a medida de
 * comparação (a Terra já lá está; o planeta é que cresce ao lado dela).
 * @param {Object<string, number>} target
 */
const startValues = (target) => ({
  ...target, radius: 0, ua: 0, year: 0, day: 0, temp: 0, moons: 0,
});

// --- Desenho --------------------------------------------------------------------------------------

/**
 * Medidas das três versões do painel, em unidades de desenho (= píxeis CSS com escala 1).
 * "tall" é a coluna dos ecrãs grandes, com o desenho dos tamanhos a toda a largura; "sheet" (ecrã ao
 * alto) e "narrow" (ecrã baixo) põem-no ao lado do nome (`beside`) para poupar altura.
 */
const SPECS = {
  tall: {
    pad: 24, name: 56, nameY: 62, type: 18, typeY: 87, figure: 96, figureY: 96, beside: false,
    caption: 15, axisGap: 25, value: 25, valueGap: 20, statStep: 51, fact: 17, factStep: 22,
  },
  sheet: {
    pad: 18, name: 42, nameY: 50, type: 16, typeY: 74, figure: 78, figureY: 12, beside: true,
    caption: 15, axisGap: 25, value: 22, valueGap: 20, statStep: 50, fact: 16, factStep: 20,
  },
  narrow: {
    pad: 16, name: 34, nameY: 39, type: 15, typeY: 59, figure: 58, figureY: 9, beside: true,
    caption: 14, axisGap: 21, value: 19, valueGap: 17, statStep: 38, fact: 15, factStep: 18,
  },
};

/**
 * Posições verticais de cada bloco, de cima para baixo.
 * @param {Object} s medidas (SPECS)
 * @param {number} statCount quantos números há (o Sol não tem ano)
 * @param {number} factLines linhas do facto (0 = sem facto: o painel acaba nos números)
 */
function measure(s, statCount, factLines) {
  const sizeY = s.figureY + s.figure + s.caption + 2;
  const axisTextY = sizeY + s.axisGap;
  const axisY = axisTextY + 15;
  const statsY = axisY + s.value + s.valueGap;
  const rows = Math.ceil(statCount / 2);
  const factRule = statsY + (rows - 1) * s.statStep + s.caption + 14;
  const factY = factRule + s.fact + 7;
  return { sizeY, axisTextY, axisY, statsY, factRule, factY, height: factLines ? factY + (factLines - 1) * s.factStep + s.pad - 2 : factRule };
}

/**
 * Um planeta: a textura da cena recortada num disco, com sombra para dar volume. `roll` desloca a
 * textura, e o planeta parece rodar enquanto cresce.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./planets-data.js').Planet} p
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {number} roll fração de volta
 */
function drawGlobe(ctx, p, x, y, r, roll) {
  const texture = makePlanetTexture(p); // em cache: é a mesma que a cena já gerou
  const size = 2 * r;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  // A textura dá a volta ao planeta (2:1); no disco só se vê metade. Duas cópias cobrem a emenda.
  const offset = (((roll % 1) + 1) % 1) * 2 * size;
  ctx.drawImage(texture, x - r - offset, y - r, 2 * size, size);
  ctx.drawImage(texture, x - r - offset + 2 * size - 0.5, y - r, 2 * size, size);
  if (p.id !== 'sun') {
    const shade = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.2, x - r * 0.15, y - r * 0.15, r * 1.25);
    shade.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    shade.addColorStop(0.45, 'rgba(0, 0, 0, 0)');
    shade.addColorStop(1, 'rgba(3, 4, 14, 0.82)');
    ctx.fillStyle = shade;
    ctx.fillRect(x - r, y - r, size, size);
  }
  ctx.restore();
}

/**
 * Metade dos anéis de Saturno (a de trás desenha-se antes do planeta, a da frente depois).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} r raio do planeta
 * @param {boolean} front
 * @param {string} color
 * @param {number} alpha
 */
function drawRings(ctx, x, y, r, front, color, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(RING.tilt);
  ctx.scale(1, RING.flat);
  ctx.strokeStyle = color;
  const from = front ? 0 : Math.PI;
  // Duas faixas com um intervalo (a divisão de Cassini): reconhece-se logo que é Saturno.
  for (const [a, b, bandAlpha] of [[RING.inner, 1.86, 0.85], [1.95, RING.outer, 0.5]]) {
    ctx.globalAlpha = bandAlpha * alpha;
    ctx.lineWidth = r * (b - a);
    ctx.beginPath();
    ctx.arc(0, 0, r * (a + b) / 2, from, from + Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

/** Etiqueta do corpo que serve de medida. */
const referenceLabel = (planet) => (planet.id === 'earth' ? 'Lua' : 'Terra');

/**
 * Onde ficam os dois discos (o planeta e a medida), à mesma escala, em repouso. A escala ajusta-se ao
 * maior dos dois. O Sol, 109 vezes a Terra, não cabe: enche o canto do painel e vê-se só a sua curva.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x: number, y: number, w: number, h: number, right: number, clear: number}} box zona livre;
 *   `right` é a borda do painel e `clear` onde acaba o nome
 * @param {import('./planets-data.js').Planet} planet
 * @param {number} caption tamanho da letra da etiqueta
 * @returns {{r: number, cx: number, cy: number, refR: number, refX: number, labelDy: number}} `labelDy` é
 *   a posição vertical da etiqueta em relação ao centro da medida
 */
function sizesGeometry(ctx, box, planet, caption) {
  const { radius, reference, rings } = valuesOf(planet);
  const reach = rings ? RING.outer * 0.95 : 1;
  // Os dois discos, o intervalo e a etiqueta têm de caber na zona: ao lado está o nome.
  ctx.font = `400 ${caption}px ${FONT}`;
  const labelW = ctx.measureText(referenceLabel(planet)).width;
  const gap = 12;
  const scale = Math.max(
    Math.min(
      box.h / 2 / Math.max(radius, reference),
      (box.w - gap - labelW / 2) / (2 * radius * reach + 2 * reference),
    ),
    // Abaixo disto a Terra deixava de se ver. Com anéis aceita-se um pouco menos: são largos, e na
    // versão estreita empurravam a etiqueta para cima do nome.
    (MIN_REF_PX * (rings ? 0.8 : 1)) / reference,
  );
  const r = radius * scale;
  const refR = reference * scale;
  const midY = box.y + box.h / 2;

  if (r > box.w) {
    // O Sol: a borda vai do topo do painel (a seguir ao nome) até ao lado direito (por cima da legenda).
    // O centro está na mediatriz desses dois pontos, para cima e para a direita, fora do painel.
    const dx = box.right - box.clear;
    const dy = box.y + box.h;
    const half = Math.hypot(dx, dy) / 2;
    const toCentre = Math.sqrt(Math.max(0, r * r - half * half)) / (2 * half);
    const cx = box.clear + dx / 2 + dy * toCentre;
    const cy = dy / 2 - dx * toCentre;
    const limbX = cx - Math.sqrt(Math.max(0, r * r - (midY - cy) ** 2));
    // Etiqueta por baixo: por cima da Terra está a borda do Sol.
    return { r, cx, cy, refR, refX: limbX - gap - labelW / 2, labelDy: refR + caption + 1 };
  }

  // Os outros: planeta encostado à direita, medida à esquerda. A etiqueta vai dentro do disco quando
  // cabe; senão por cima dele, para não ir bater no nome.
  const cx = box.x + box.w - r * reach;
  const inside = refR * 2 > labelW + 10;
  // Por cima, a etiqueta é mais larga do que a medida e precisa de mais folga para não tocar no
  // planeta. Saturno não: àquela altura já só há a ponta do anel, que desce para esse lado.
  const space = inside || rings ? gap : Math.max(gap, labelW / 2 + 7 - refR);
  return {
    r, cx, cy: midY, refR,
    refX: cx - r * reach - space - refR,
    labelDy: inside ? 5 : -refR - 7,
  };
}

/**
 * Desenha o planeta e a medida lado a lado.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Object} box a mesma zona de `sizesGeometry`
 * @param {Object} g geometria a desenhar (de repouso ou a meio de uma troca)
 * @param {Object} state ver `drawPanel`
 * @param {string} color cor do planeta
 * @param {number} caption tamanho da letra da etiqueta
 */
function drawSizes(ctx, box, g, state, color, caption) {
  const { values: v, planet, previous, progress: t } = state;
  const refY = box.y + box.h / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, box.right, box.y + box.h + 1);
  ctx.clip();
  if (g.r > 1) {
    const roll = 0.25 + (1 - segment(t, 0, 1)) * 0.5;
    // Ao cubo: ao sair de Saturno os anéis desaparecem logo, em vez de crescerem com o planeta seguinte.
    const rings = v.rings ** 3;
    if (rings > 0.01) drawRings(ctx, g.cx, g.cy, g.r, false, color, rings);
    const blend = previous ? segment(t, 0, 0.45) : 1;
    if (blend < 1) drawGlobe(ctx, previous, g.cx, g.cy, g.r, roll);
    ctx.globalAlpha = blend;
    drawGlobe(ctx, planet, g.cx, g.cy, g.r, roll);
    ctx.globalAlpha = 1;
    if (rings > 0.01) drawRings(ctx, g.cx, g.cy, g.r, true, color, rings);
  }
  ctx.restore();

  // A medida: só contorno, porque não é ela a protagonista.
  ctx.globalAlpha = previous ? 1 : segment(t, 0.05, 0.4);
  ctx.beginPath();
  ctx.arc(g.refX, refY, g.refR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(159, 219, 224, 0.14)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = ICE;
  ctx.stroke();
  ctx.fillStyle = ICE;
  ctx.font = `400 ${caption}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(referenceLabel(planet), g.refX, refY + g.labelDy);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}

/**
 * Régua do Sol a Neptuno, com um traço por planeta e o escolhido em destaque. Usa a mesma compressão
 * de distâncias da cena 3D: em escala real, os quatro planetas interiores ficavam em cima do Sol.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x0
 * @param {number} x1
 * @param {number} y
 * @param {Object} state ver `drawPanel`
 * @param {string} color
 */
function drawDistanceAxis(ctx, x0, x1, y, state, color) {
  const { values: v, progress: t, previous, planet } = state;
  const start = x0 + 6;
  const end = x1 - 6;
  const at = (ua) => start + (end - start) * (ua / MAX_UA) ** CONFIG.scene.distancePower;
  const drawnTo = lerp(start, end, previous ? 1 : segment(t, 0.1, 0.7));

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(180, 184, 205, 0.45)';
  ctx.beginPath();
  ctx.moveTo(start, y);
  ctx.lineTo(drawnTo, y);
  for (const p of PLANETS) {
    const x = at(p.distanciaUA);
    if (p.distanciaUA > 0 && x <= drawnTo) {
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x, y + 4);
    }
  }
  ctx.stroke();

  // Do Sol até ao planeta, na cor do planeta: é esta a distância.
  const x = at(v.ua);
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(start, y);
  ctx.lineTo(x, y);
  ctx.stroke();

  ctx.fillStyle = SOL;
  ctx.beginPath();
  ctx.arc(start, y, planet.id === 'sun' ? 7 : 5, 0, Math.PI * 2);
  ctx.fill();
  if (planet.id !== 'sun') {
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * Legenda de um desenho: explicação à esquerda, valor à direita.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} label
 * @param {string} value
 * @param {number} x0
 * @param {number} x1
 * @param {number} y
 * @param {number} size tamanho da letra
 */
function drawCaption(ctx, label, value, x0, x1, y, size) {
  ctx.font = `400 ${size}px ${FONT}`;
  ctx.fillStyle = INK_DIM;
  ctx.fillText(label, x0, y);
  ctx.fillStyle = INK;
  ctx.textAlign = 'right';
  ctx.fillText(value, x1, y);
  ctx.textAlign = 'left';
}

/**
 * Desenha o painel inteiro.
 * @param {CanvasRenderingContext2D} ctx já com a escala aplicada
 * @param {{spec: Object, width: number, height: number, sheet: boolean, texts: Map}} view ver `layout`
 * @param {{planet: Object, previous: Object|null, values: Object, progress: number, boxHeight: number, fromGeometry: Object|null}} state
 *   `previous` só existe durante uma troca; `progress` vai de 0 a 1 na animação dos dados;
 *   `fromGeometry` é a posição dos discos no início da troca
 * @returns {Object} geometria desenhada, ponto de partida se houver outra troca a meio desta
 */
function drawPanel(ctx, view, state) {
  const { spec: s, width } = view;
  const { planet, previous, values: v, progress: t, boxHeight } = state;
  const color = `rgb(${Math.round(v.r)}, ${Math.round(v.g)}, ${Math.round(v.b)})`;
  const x0 = s.pad;
  const x1 = width - s.pad;
  const stats = planetStats(planet, v);
  const texts = view.texts.get(planet.id);
  const m = measure(s, stats.length, texts.fact.length);

  ctx.clearRect(0, 0, width, view.height);
  ctx.save();
  // O canvas tem a altura do maior planeta; o fundo acompanha o conteúdo do atual. A folha ao alto
  // está presa por baixo, por isso aí o que sobra fica em cima.
  if (view.sheet) ctx.translate(0, view.height - boxHeight);
  ctx.beginPath();
  ctx.roundRect(1, 1, width - 2, boxHeight - 2, 20);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = LINE;
  ctx.stroke();
  ctx.clip();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // Na troca, o texto antigo desaparece antes de o novo subir: dois nomes sobrepostos não se leem.
  const leaving = previous ? 1 - clamp01(t / 0.14) : 0;
  const entering = previous ? segment(t, 0.12, 0.5) : segment(t, 0.08, 0.5);
  const dataIn = (delay) => (previous ? 1 - leaving : segment(t, 0.15 + delay, 0.55 + delay));

  // Tamanhos primeiro: o nome fica por cima de algum anel que chegue até ele.
  const headWidth = s.beside ? texts.headWidth + 10 : 0;
  const box = {
    x: x0 + headWidth, y: s.figureY, w: x1 - x0 - headWidth, h: s.figure, right: width, clear: x0 + texts.headWidth + 34,
  };
  const geometry = sizesGeometry(ctx, box, planet, s.caption);
  // Interpolam-se as posições no desenho e não os raios em km: do Sol para a Terra, um raio a meio
  // caminho ainda enchia o painel inteiro e tapava o nome.
  const from = state.fromGeometry ?? { ...geometry, r: 0 };
  for (const key of Object.keys(geometry)) geometry[key] = lerp(from[key], geometry[key], segment(t, 0, 0.9));
  drawSizes(ctx, box, geometry, state, color, s.caption);

  const heading = (p, alpha, dy) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = INK;
    ctx.font = `600 ${s.name}px ${FONT}`;
    ctx.fillText(p.nome, x0 - 2, s.nameY + dy); // −2: a margem interna das letras grandes desalinhava-as
    ctx.fillStyle = INK_DIM;
    ctx.font = `400 ${s.type}px ${FONT}`;
    ctx.fillText(TYPE_LABELS[p.tipo] ?? p.tipo, x0, s.typeY + dy * 0.6);
  };
  if (leaving > 0) heading(previous, leaving, -10 * (1 - leaving));
  heading(planet, entering, 18 * (1 - entering));

  ctx.globalAlpha = dataIn(0);
  drawCaption(ctx, `Raio de ${formatNumber(v.radius, t < 1 ? 0 : 1)} km`, sizeSentence(planet), x0, x1, m.sizeY, s.caption);
  const distance = planet.distanciaUA > 0
    ? `${formatNumber((v.ua * KM_PER_UA) / 1e6, 1)} milhões de km`
    : 'está no centro';
  drawCaption(ctx, planet.distanciaUA > 0 ? 'Distância ao Sol' : 'Do Sol a Neptuno', distance, x0, x1, m.axisTextY, s.caption);
  ctx.globalAlpha = 1;
  drawDistanceAxis(ctx, x0, x1, m.axisY, state, color);

  stats.forEach(([label, value], i) => {
    const k = dataIn(0.07 * (i + 1));
    const x = x0 + (i % 2) * ((x1 - x0) / 2);
    const y = m.statsY + Math.floor(i / 2) * s.statStep + 8 * (1 - k);
    ctx.globalAlpha = k;
    ctx.fillStyle = INK;
    ctx.font = `600 ${s.value}px ${FONT}`;
    ctx.fillText(value, x, y);
    ctx.fillStyle = INK_DIM;
    ctx.font = `400 ${s.caption}px ${FONT}`;
    ctx.fillText(label, x, y + s.caption + 3);
  });

  const factIn = previous ? segment(t, 0.15, 0.55) : segment(t, 0.45, 0.95);
  ctx.globalAlpha = 1;
  ctx.fillStyle = LINE;
  if (texts.fact.length) ctx.fillRect(x0, m.factRule, (x1 - x0) * (previous ? 1 : factIn), 1);
  ctx.globalAlpha = factIn;
  ctx.fillStyle = INK;
  ctx.font = `400 ${s.fact}px ${FONT}`;
  texts.fact.forEach((line, i) => ctx.fillText(line, x0, m.factY + i * s.factStep + 8 * (1 - factIn)));
  ctx.restore();
  return geometry;
}

// --- Componente -----------------------------------------------------------------------------------

AFRAME.registerComponent('info-panel', {
  /**
   * Cria o canvas, a textura e o plano, preso à câmara (`#camera`) para ficar sempre no mesmo sítio
   * do ecrã, onde quer que o visitante esteja a olhar.
   */
  init() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    // Textura e ecrã têm a mesma resolução: mipmaps só gastavam tempo em cada atualização.
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      opacity: 0,
      // Por cima de tudo: um planeta que passe à frente não pode tapar a informação.
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material);
    this.mesh.renderOrder = 999;
    this.mesh.visible = false;

    const cameraEl = document.getElementById('camera');
    cameraEl.object3D.add(this.mesh);

    this.mode = 'menu';
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    /** disposição para o tamanho de ecrã atual (ver `layout`); null = por calcular */
    this.view = null;
    /** planeta no painel e o anterior, se os dados estiverem a transformar-se */
    this.planet = null;
    this.previous = null;
    /** valores desenhados agora: ponto de partida de uma troca, mesmo a meio de outra */
    this.values = null;
    this.boxHeight = 0;
    /** posição dos discos no último desenho, e no início da troca em curso */
    this.geometry = null;
    this.fromGeometry = null;
    /** animação dos dados: { from, to, fromHeight, toHeight, start, last }; null = textura parada */
    this.reveal = null;
    /** animação do painel: { kind, duration, start, pose }; null = parado */
    this.motion = null;
    /** posição relativa à de repouso: `away` 0 = no sítio, 1 = fora; `turn` em radianos */
    this.pose = { away: 1, turn: 0, opacity: 0 };
    this.hideTimer = 0;
    this.onResize = this.onResize.bind(this);
    window.addEventListener('resize', this.onResize);

    this.unsubs = [
      on(EV.PLANET_SELECTED, ({ id } = {}) => this.show(id)),
      on(EV.PLANET_DESELECTED, () => this.hide()),
      on(EV.MODE_CHANGE, ({ mode } = {}) => { this.mode = mode; this.hide(); }),
    ];
  },

  /** Limpa listeners e objetos three.js. */
  remove() {
    this.unsubs.forEach((off) => off());
    window.removeEventListener('resize', this.onResize);
    cancelAnimationFrame(this.resizeFrame);
    clearTimeout(this.hideTimer);
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  },

  /**
   * O ecrã mudou de tamanho: a disposição volta a ser calculada. Com o painel aberto, no frame
   * seguinte, porque o A-Frame só ajusta o canvas e a câmara no seu próprio listener de `resize`.
   */
  onResize() {
    this.view = null;
    cancelAnimationFrame(this.resizeFrame);
    this.resizeFrame = requestAnimationFrame(() => {
      if (!this.mesh.visible) return;
      this.layout();
      this.finishReveal(); // a meio de uma animação mostra-se já o resultado
    });
  },

  /**
   * Monta uma versão do painel: parte os factos em linhas e calcula a altura para cada planeta.
   * @param {'tall'|'sheet'|'narrow'} name
   * @param {number} scale píxeis CSS por unidade de desenho
   * @param {number} pixelWidth largura no ecrã
   * @param {boolean} [withFact] com o facto por baixo dos números
   */
  buildView(name, scale, pixelWidth, withFact = true) {
    const spec = SPECS[name];
    const { ctx } = this;
    const width = pixelWidth / scale;
    const texts = new Map();
    let height = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const p of PLANETS) {
      ctx.font = `400 ${spec.fact}px ${FONT}`;
      const fact = withFact ? wrapBalanced(ctx, p.factos[0], width - 2 * spec.pad) : [];
      ctx.font = `600 ${spec.name}px ${FONT}`;
      const nameWidth = ctx.measureText(p.nome).width;
      ctx.font = `400 ${spec.type}px ${FONT}`;
      const headWidth = Math.max(nameWidth, ctx.measureText(TYPE_LABELS[p.tipo]).width);
      const boxHeight = Math.ceil(measure(spec, p.periodoDias > 0 ? 4 : 3, fact.length).height);
      texts.set(p.id, { fact, headWidth, boxHeight });
      height = Math.max(height, boxHeight);
    }
    return { spec, scale, width, height, texts };
  },

  /**
   * Escolhe a versão, o tamanho e o sítio do painel para o ecrã atual, tudo em píxeis CSS, e prepara
   * o canvas com a resolução certa. Só corre ao abrir e quando a janela muda de tamanho.
   */
  layout() {
    const { canvas } = this.el.sceneEl;
    const W = canvas.clientWidth || window.innerWidth; // 0 se a cena ainda estiver escondida
    const H = canvas.clientHeight || window.innerHeight;
    const sheet = W < H;
    const low = H < P.lowHeightPx;
    const margin = sheet || low ? P.marginPx * 0.75 : P.marginPx;
    const bottom = sheet ? P.sheetBottomPx : low ? margin : P.previewPx;
    const room = H - P.hudPx - bottom;
    const ideal = Math.min(P.maxScale, Math.max(1, Math.min(W / 1366, H / 768)));

    let view;
    if (sheet) {
      const sheetWidth = Math.min(W - 2 * margin, P.sheetWidth * P.sheetMaxScale);
      view = this.buildView('sheet', Math.max(1, sheetWidth / P.sheetWidth), sheetWidth);
    } else {
      view = this.buildView('tall', ideal, P.tallWidth * ideal);
      if (view.height * ideal > room) {
        // Amplia-se até encher a altura livre ou a fração permitida da largura; nunca encolhe ao
        // ponto de o texto deixar de se ler. A proporção é fixa, por isso basta mudar a escala.
        view = this.buildView('narrow', 1, P.narrowWidth);
        view.scale = Math.max(P.minScale, Math.min(room / view.height, (W * P.narrowMaxFraction) / P.narrowWidth));
        // Telemóvel deitado com a barra do browser: nem assim cabe e o fim ficava fora do ecrã. Sai o
        // facto, que o narrador diz de qualquer maneira, e os números voltam a caber.
        if (view.height * view.scale > room) {
          view = this.buildView('narrow', 1, P.narrowWidth, false);
          view.scale = Math.min(room / view.height, Math.max(P.minScale, (W * P.narrowMaxFraction) / P.narrowWidth));
        }
      }
    }

    const pixelW = Math.round(view.width * view.scale);
    const pixelH = Math.round(view.height * view.scale);
    const density = Math.min(window.devicePixelRatio || 1, P.maxPixelRatio, Math.sqrt(P.maxTexturePixels / (pixelW * pixelH)));
    this.canvas.width = Math.round(pixelW * density);
    this.canvas.height = Math.round(pixelH * density);
    this.texture.dispose(); // a GPU reserva a textura com tamanho fixo: ao mudar, tem de ser recriada

    // Píxeis → metros à distância do painel: assim 1 píxel do desenho cai em 1 píxel do ecrã.
    const left = sheet ? Math.round((W - pixelW) / 2) : W - margin - pixelW;
    const top = sheet ? H - bottom - pixelH : P.hudPx;
    this.view = {
      ...view,
      sheet,
      drawScale: view.scale * density,
      rect: { left, top, width: pixelW, height: pixelH }, // sítio no ecrã (px CSS), para os testes
    };
    this.fitLens();
    this.applyPose();
  },

  /**
   * Converte o sítio do painel de píxeis para metros com a lente atual. Está à parte do `layout`
   * porque o stage.js anima o campo de visão nos voos da câmara, sem a janela mudar de tamanho.
   */
  fitLens() {
    const { camera, canvas } = this.el.sceneEl;
    const { left, top, width, height } = this.view.rect;
    const W = canvas.clientWidth || window.innerWidth;
    const H = canvas.clientHeight || window.innerHeight;
    const metres = (2 * P.distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / H;
    this.mesh.scale.set(width * metres, height * metres, 1);
    Object.assign(this.view, {
      fov: camera.fov,
      restX: (left + width / 2 - W / 2) * metres,
      restY: (H / 2 - top - height / 2) * metres,
      travel: (this.view.sheet ? height : width) * metres * 0.6,
    });
  },

  /** Aplica `this.pose` ao plano: deslize a partir da margem mais próxima, com rotação e opacidade. */
  applyPose() {
    const { away, turn, opacity } = this.pose;
    const { restX, restY, travel, sheet } = this.view;
    this.mesh.position.set(
      restX + (sheet ? 0 : away * travel),
      restY - (sheet ? away * travel : 0),
      -P.distance,
    );
    this.mesh.rotation.set(sheet ? -turn : 0, sheet ? 0 : -turn, 0);
    this.material.opacity = opacity;
  },

  /**
   * Mostra os dados de um planeta. Fora do modo explorar não faz nada (no quiz daria as respostas).
   * @param {string} id
   */
  show(id) {
    const planet = byId(id);
    if (this.mode !== 'explore' || !planet) return;
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.hide(), P.visibleMs);

    const open = this.mesh.visible && this.motion?.kind !== 'exit';
    if (open && planet === this.planet) return; // já é este: só se renova o tempo
    if (!this.view) this.layout();
    else this.fitLens(); // a lente pode ter mudado com o painel escondido

    const now = performance.now();
    const to = valuesOf(planet);
    const toHeight = this.view.texts.get(id).boxHeight;
    this.reveal = {
      from: open ? this.values : startValues(to),
      to,
      fromHeight: open ? this.boxHeight : toHeight,
      toHeight,
      start: now,
      last: -Infinity, // o primeiro desenho é imediato: nunca se mostra o planeta anterior
    };
    this.previous = open ? this.planet : null;
    this.fromGeometry = open ? this.geometry : null;
    this.planet = planet;
    if (this.reducedMotion.matches) this.finishReveal();
    else this.stepReveal(now);

    this.mesh.visible = true;
    this.move(open ? 'swap' : 'enter', P.enterMs);
  },

  /** Esconde o painel. */
  hide() {
    clearTimeout(this.hideTimer);
    if (this.mesh.visible && this.motion?.kind !== 'exit') this.move('exit', P.exitMs);
  },

  /**
   * Começa um movimento do painel a partir da posição em que estiver.
   * @param {'enter'|'swap'|'exit'} kind
   * @param {number} duration ms
   */
  move(kind, duration) {
    if (kind === 'enter' && this.pose.opacity === 0) this.pose = { away: 1, turn: P.tilt, opacity: 0 };
    this.motion = { kind, duration, start: performance.now(), pose: { ...this.pose } };
  },

  /**
   * Avança o movimento do painel.
   * @param {number} now ms
   */
  stepMotion(now) {
    const { kind, duration, start, pose: from } = this.motion;
    const t = clamp01((now - start) / duration);
    const k = easeOut(t);
    const out = kind === 'exit';
    this.pose.opacity = out ? from.opacity * (1 - t) : lerp(from.opacity, 1, clamp01(t * 2.5));
    if (this.reducedMotion.matches) {
      this.pose.away = 0;
      this.pose.turn = 0;
    } else {
      this.pose.away = out ? lerp(from.away, 0.35, t * t) : lerp(from.away, 0, k);
      this.pose.turn = out ? lerp(from.turn, P.tilt * 0.4, t * t) : lerp(from.turn, 0, k);
      // Troca de planeta: um toque que volta ao sítio, para se notar mesmo pelo canto do olho.
      if (kind === 'swap') this.pose.turn += P.nudge * Math.sin(Math.PI * t) * (1 - t);
    }
    if (t >= 1) {
      this.motion = null;
      if (out) {
        this.mesh.visible = false;
        this.reveal = null;
        this.pose.opacity = 0;
      }
    }
    if (this.view) this.applyPose(); // sem disposição: a janela mudou neste frame, `onResize` trata
  },

  /**
   * Avança a animação dos dados e redesenha a textura, no máximo a cada `CONFIG.infoPanel.redrawMs`:
   * desenhar e enviar o canvas para a GPU é o custo maior, e aqui 30 fps chegam.
   * @param {number} now ms
   */
  stepReveal(now) {
    const a = this.reveal;
    const t = clamp01((now - a.start) / P.revealMs);
    if (!this.view || (t < 1 && now - a.last < P.redrawMs)) return;
    a.last = now;
    if (t >= 1) {
      this.finishReveal();
      return;
    }
    // A contagem acaba antes do resto, para os números pousarem enquanto se lê o facto.
    const k = segment(t, 0, 0.9);
    this.values = {};
    for (const key of Object.keys(a.to)) this.values[key] = lerp(a.from[key], a.to[key], k);
    this.boxHeight = lerp(a.fromHeight, a.toHeight, segment(t, 0, 0.45));
    this.draw(t);
  },

  /** Desenha o estado final dos dados e deixa a textura parada. */
  finishReveal() {
    this.reveal = null;
    this.previous = null;
    this.values = valuesOf(this.planet);
    this.boxHeight = this.view.texts.get(this.planet.id).boxHeight;
    this.draw(1);
  },

  /**
   * Redesenha a textura.
   * @param {number} progress 0..1 da animação dos dados
   */
  draw(progress) {
    const { drawScale } = this.view;
    this.ctx.setTransform(drawScale, 0, 0, drawScale, 0, 0);
    this.geometry = drawPanel(this.ctx, this.view, {
      planet: this.planet,
      previous: this.previous,
      values: this.values,
      progress,
      boxHeight: this.boxHeight,
      fromGeometry: this.fromGeometry,
    });
    this.texture.needsUpdate = true;
  },

  /** Avança o que estiver a animar; parado não faz nada. */
  tick() {
    if (this.view && this.mesh.visible && this.el.sceneEl.camera.fov !== this.view.fov) {
      this.fitLens();
      this.applyPose();
    }
    if (!this.motion && !this.reveal) return;
    const now = performance.now();
    if (this.motion) this.stepMotion(now);
    if (this.reveal) this.stepReveal(now);
  },
});
