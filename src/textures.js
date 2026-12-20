/**
 * textures.js — Fase 1 (Pessoa A)
 * Texturas procedurais desenhadas em <canvas>: superfície de cada planeta/Sol e céu estrelado com a
 * Via Láctea. Nada é descarregado (AGENTS.md §2). As texturas são equirretangulares (largura = 2×altura),
 * o formato que a geometria `sphere` do A-Frame espera.
 * Emite: — · Consome: — (módulo de funções, usado por solar-system.js)
 *
 * Porquê ruído 3D: em vez de gerar ruído no plano (u, v) — que deixa uma costura em u = 0/1 e
 * estica tudo junto aos polos — cada píxel é convertido no ponto correspondente da esfera e o ruído
 * é lido em 3D. Assim a textura fecha sem costura e os detalhes têm o mesmo tamanho em toda a esfera.
 */
import { CONFIG } from './config.js';

// --- Aleatoriedade determinística --------------------------------------------------------------
// Tudo usa geradores com seed derivada do id do planeta: recarregar a página dá sempre a mesma
// textura (teste manual da fase) e o Júpiter do quiz é igual ao do modo explorar.

/**
 * Hash FNV-1a de uma string → inteiro de 32 bits, usado como seed.
 * @param {string} text
 * @returns {number}
 */
function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Gerador pseudo-aleatório mulberry32: rápido, com seed, suficiente para gráficos.
 * @param {number} seed
 * @returns {() => number} função que devolve valores em [0, 1)
 */
function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Ruído --------------------------------------------------------------------------------------

/**
 * Cria uma função de *value noise* 3D (valores aleatórios nos vértices de uma grelha, interpolados
 * com curva suave). Mais simples do que simplex e chega para texturas de 512 px.
 * @param {() => number} random gerador com seed
 * @returns {(x: number, y: number, z: number) => number} ruído em [0, 1]
 */
function makeNoise3(random) {
  const perm = new Uint8Array(512);
  const values = new Float32Array(256);
  const order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = order[i & 255];
  for (let i = 0; i < 256; i++) values[i] = random();

  const fade = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;

  return (x, y, z) => {
    const xf = Math.floor(x), yf = Math.floor(y), zf = Math.floor(z);
    const X = xf & 255, Y = yf & 255, Z = zf & 255;
    const u = fade(x - xf), v = fade(y - yf), w = fade(z - zf);
    const a = perm[X] + Y, b = perm[X + 1] + Y;
    const aa = perm[a] + Z, ab = perm[a + 1] + Z, ba = perm[b] + Z, bb = perm[b + 1] + Z;
    return lerp(
      lerp(lerp(values[perm[aa]], values[perm[ba]], u), lerp(values[perm[ab]], values[perm[bb]], u), v),
      lerp(lerp(values[perm[aa + 1]], values[perm[ba + 1]], u), lerp(values[perm[ab + 1]], values[perm[bb + 1]], u), v),
      w,
    );
  };
}

/**
 * Soma de várias oitavas de ruído (fBm): detalhe grande + pequeno, como relevo ou nuvens reais.
 * @param {(x: number, y: number, z: number) => number} noise
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} octaves
 * @returns {number} valor em [0, 1]
 */
function fbm(noise, x, y, z, octaves) {
  let sum = 0, amp = 0.5, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x * f, y * f, z * f);
    norm += amp;
    amp *= 0.5;
    f *= 2.03; // não exatamente 2, para as oitavas não alinharem e criarem padrões em grelha
  }
  return sum / norm;
}

// --- Cores --------------------------------------------------------------------------------------

/** @param {string} hex '#rrggbb' @returns {number[]} [r, g, b] 0..255 */
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mistura duas cores RGB para `out`. t fora de [0,1] é cortado. */
function mix(out, a, b, t) {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  out[0] = a[0] + (b[0] - a[0]) * k;
  out[1] = a[1] + (b[1] - a[1]) * k;
  out[2] = a[2] + (b[2] - a[2]) * k;
  return out;
}

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smoothstep = (e0, e1, t) => { const k = clamp01((t - e0) / (e1 - e0)); return k * k * (3 - 2 * k); };
const WHITE = [255, 255, 255];

// --- Estilos de superfície ----------------------------------------------------------------------
// Cada estilo recebe o ponto da esfera (x, y, z), a latitude em radianos e escreve a cor em `out`.
// A Terra, Vénus e os pormenores de Júpiter/Marte têm afinações próprias; o resto vem do `tipo`.

/**
 * Cria o "pintor" de um planeta: função (x, y, z, lat, lon, out) → cor RGB em `out`.
 * @param {import('./planets-data.js').Planet} planet
 * @param {(x: number, y: number, z: number) => number} noise
 */
function makePainter(planet, noise) {
  const base = hexToRgb(planet.cores.base);
  const detail = hexToRgb(planet.cores.detalhe);
  const tmp = [0, 0, 0];

  switch (planet.id) {
    case 'sun': {
      const hot = [255, 236, 150];
      return (x, y, z, lat, lon, out) => {
        // Granulação: células pequenas e brilhantes sobre manchas maiores mais escuras.
        const gran = fbm(noise, x * 9, y * 9, z * 9, 4);
        const large = fbm(noise, x * 2 + 7, y * 2, z * 2, 3);
        mix(out, detail, base, 0.35 + gran * 0.9 - (1 - large) * 0.3);
        return mix(out, out, hot, smoothstep(0.6, 0.85, gran));
      };
    }
    case 'earth': {
      const deep = [8, 40, 100];
      const desert = [176, 150, 98];
      const mountain = [110, 92, 70];
      return (x, y, z, lat, lon, out) => {
        const h = fbm(noise, x * 2.2, y * 2.2, z * 2.2, 5);
        const seaLevel = 0.5;
        if (h < seaLevel) {
          mix(out, deep, base, smoothstep(0.3, seaLevel, h)); // mais claro junto à costa
        } else {
          const dry = fbm(noise, x * 3 + 11, y * 3, z * 3, 3);
          mix(out, detail, desert, smoothstep(0.45, 0.65, dry));
          mix(out, out, mountain, smoothstep(0.62, 0.75, h));
        }
        // Calotes polares, com bordo irregular.
        const ice = Math.abs(y) + (noise(x * 6, y * 6, z * 6) - 0.5) * 0.08;
        if (ice > 0.95) mix(out, out, WHITE, smoothstep(0.95, 0.97, ice));
        // Nuvens leves por cima: dão escala e "vida" sem tapar os continentes.
        const cloud = fbm(noise, x * 4 + 23, y * 4, z * 4, 4);
        return mix(out, out, WHITE, smoothstep(0.55, 0.75, cloud) * 0.75);
      };
    }
    case 'venus':
      // Vénus é rochoso, mas o que se vê é o topo das nuvens: faixas suaves e retorcidas.
      return (x, y, z, lat, lon, out) => {
        const warp = fbm(noise, x * 2, y * 2, z * 2, 3);
        const t = 0.5 + 0.25 * Math.sin(lat * 6 + warp * 5) + 0.3 * (fbm(noise, x * 5, y * 5, z * 5, 3) - 0.5);
        return mix(out, detail, base, t);
      };
    default:
      break;
  }

  switch (planet.tipo) {
    case 'gasoso': {
      const jupiter = planet.id === 'jupiter';
      const freq = jupiter ? 14 : 20;        // nº de faixas
      const turbulence = jupiter ? 3 : 1.2;  // Saturno tem faixas mais calmas
      const light = mix([0, 0, 0], base, WHITE, 0.45);
      const storm = [181, 80, 44];
      const random = makeRandom(hashString(planet.id + '-bands'));
      const phase = random() * Math.PI * 2;
      return (x, y, z, lat, lon, out) => {
        const w = fbm(noise, x * 3, y * 3, z * 3, 4);
        const band = 0.5 + 0.35 * Math.sin(lat * freq + w * turbulence) + 0.15 * Math.sin(lat * freq * 2.3 + phase);
        mix(out, detail, base, band);
        mix(out, out, light, smoothstep(0.75, 1, band) * 0.6);
        if (jupiter) {
          // Grande Mancha Vermelha: elipse a ~22° sul, com a borda deformada pela turbulência.
          let dLon = lon - Math.PI;
          if (dLon > Math.PI) dLon -= 2 * Math.PI;
          if (dLon < -Math.PI) dLon += 2 * Math.PI;
          const d = (dLon / 0.4) ** 2 + ((lat + 0.38) / 0.13) ** 2 + (w - 0.5) * 0.6;
          if (d < 1.2) mix(out, out, storm, smoothstep(1.2, 0.3, d));
        }
        return out;
      };
    }
    case 'gelado': {
      // Úrano quase liso; Neptuno com faixas e uma mancha escura (como a vista pela Voyager 2).
      const contrast = planet.id === 'uranus' ? 0.35 : 1;
      const spot = mix([0, 0, 0], detail, [0, 0, 0], 0.4);
      return (x, y, z, lat, lon, out) => {
        const w = fbm(noise, x * 2.5, y * 2.5, z * 2.5, 3);
        const t = 0.6 + contrast * (0.18 * Math.sin(lat * 9 + w * 2) + 0.2 * (w - 0.5));
        mix(out, detail, base, t);
        if (planet.id === 'neptune') {
          const d = ((lon - 2) / 0.25) ** 2 + ((lat + 0.35) / 0.09) ** 2;
          if (d < 1) mix(out, out, spot, smoothstep(1, 0.2, d));
        }
        return out;
      };
    }
    default: {
      // Rochoso (Mercúrio, Marte): relevo com ruído; as crateras são desenhadas depois, no canvas.
      const polar = planet.id === 'mars';
      return (x, y, z, lat, lon, out) => {
        const h = fbm(noise, x * 3, y * 3, z * 3, 4);
        const fine = noise(x * 24, y * 24, z * 24);
        mix(out, detail, base, h * 1.4 - 0.25 + (fine - 0.5) * 0.15);
        if (polar) {
          const ice = Math.abs(y) + (noise(x * 8, y * 8, z * 8) - 0.5) * 0.06;
          if (ice > 0.975) mix(out, out, WHITE, smoothstep(0.975, 0.99, ice));
        }
        return out;
      };
    }
  }
}

/** Nº de crateras a desenhar por planeta (os outros não têm superfície visível ou têm poucas). */
const CRATERS = { mercury: 160, mars: 30, moon: 90 };

/**
 * Calcula os píxeis RGBA da textura de um planeta, sem tocar no DOM (por isso também corre em Node,
 * útil para medir o tempo).
 * @param {import('./planets-data.js').Planet} planet
 * @param {number} width largura (altura = width / 2)
 * @returns {Uint8ClampedArray} píxeis RGBA, linha a linha
 */
export function paintPlanetPixels(planet, width) {
  const height = width / 2;
  const noise = makeNoise3(makeRandom(hashString(planet.id)));
  const paint = makePainter(planet, noise);
  const data = new Uint8ClampedArray(width * height * 4);
  const out = [0, 0, 0];

  // Senos/cossenos da longitude são iguais em todas as linhas: calculados uma vez.
  const cosLon = new Float32Array(width), sinLon = new Float32Array(width), lons = new Float32Array(width);
  for (let i = 0; i < width; i++) {
    lons[i] = ((i + 0.5) / width) * Math.PI * 2;
    cosLon[i] = Math.cos(lons[i]);
    sinLon[i] = Math.sin(lons[i]);
  }

  let p = 0;
  for (let j = 0; j < height; j++) {
    const lat = (0.5 - (j + 0.5) / height) * Math.PI; // +π/2 no topo (polo norte)
    const y = Math.sin(lat), r = Math.cos(lat);
    for (let i = 0; i < width; i++) {
      paint(r * cosLon[i], y, r * sinLon[i], lat, lons[i], out);
      data[p++] = out[0];
      data[p++] = out[1];
      data[p++] = out[2];
      data[p++] = 255;
    }
  }
  return data;
}

/**
 * Desenha crateras (sombra + bordo claro). Na projeção equirretangular um círculo da esfera fica
 * mais largo perto dos polos, por isso a largura é dividida por cos(latitude). Crateras que passam
 * a borda u = 0/1 são desenhadas duas vezes para não haver corte.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} id
 * @param {number} width
 */
function drawCraters(ctx, id, width) {
  const count = CRATERS[id];
  if (!count) return;
  const height = width / 2;
  const random = makeRandom(hashString(id + '-craters'));
  for (let c = 0; c < count; c++) {
    const u = random();
    const v = Math.acos(2 * random() - 1) / Math.PI;           // uniforme na esfera, não no plano
    const radius = height * (0.008 + 0.05 * random() ** 3);    // muitas pequenas, poucas grandes
    const stretch = 1 / Math.max(Math.cos((0.5 - v) * Math.PI), 0.15);
    for (const dx of [0, -width, width]) {
      const cx = u * width + dx, cy = v * height;
      if (cx + radius * stretch < 0 || cx - radius * stretch > width) continue;
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * stretch, radius, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fill();
      ctx.lineWidth = Math.max(1, radius * 0.18);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.stroke();
    }
  }
}

/** @param {number} w @param {number} h @returns {HTMLCanvasElement} */
function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// Cache: cada textura é gerada uma única vez por sessão (são caras e nunca mudam).
const cache = new Map();

/**
 * Guarda a textura em cache e dá-lhe um id único. O A-Frame identifica as texturas de `material.src`
 * pelo id do elemento: canvases sem id partilhavam todos a primeira textura carregada (o céu).
 * @param {string} key
 * @param {HTMLCanvasElement} canvas
 */
function remember(key, canvas) {
  canvas.id = `tex-${key.replace(/[^a-z0-9-]/gi, '-')}`;
  cache.set(key, canvas);
}

/**
 * Textura equirretangular de um planeta ou do Sol. Determinística (seed = id) e guardada em cache.
 * @param {import('./planets-data.js').Planet} planet
 * @param {number} [size=CONFIG.scene.textureSize] largura em píxeis (altura = metade)
 * @returns {HTMLCanvasElement}
 */
export function makePlanetTexture(planet, size = CONFIG.scene.textureSize) {
  const key = `${planet.id}@${size}`;
  if (cache.has(key)) return cache.get(key);

  const canvas = createCanvas(size, size / 2);
  const ctx = canvas.getContext('2d');
  ctx.putImageData(new ImageData(paintPlanetPixels(planet, size), size, size / 2), 0, 0);
  drawCraters(ctx, planet.id, size);

  remember(key, canvas);
  return canvas;
}

// --- Anéis e brilho ----------------------------------------------------------------------------

/**
 * Textura dos anéis de Saturno. A geometria `ring` do A-Frame usa coordenadas UV planas (a textura
 * é "pousada" por cima do anel como uma folha quadrada), por isso desenha-se um quadrado com anéis
 * concêntricos: o centro do canvas é o centro do planeta e a borda é o raio exterior.
 * Cada faixa tem a sua transparência; a Divisão de Cassini é uma faixa quase vazia.
 * @param {number} innerFraction raio interior / raio exterior (0..1)
 * @param {number} [size=512] lado do canvas
 * @returns {HTMLCanvasElement}
 */
export function makeRingTexture(innerFraction, size = 512) {
  const key = `ring@${innerFraction}@${size}`;
  if (cache.has(key)) return cache.get(key);

  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const random = makeRandom(hashString('saturn-rings'));
  const c = size / 2;
  const inner = innerFraction * c;
  const cassini = inner + (c - inner) * 0.62;   // posição relativa da Divisão de Cassini
  ctx.lineWidth = 1.5;
  for (let r = inner; r < c - 1; r += 1) {
    const k = (r - inner) / (c - inner);
    // Mais densos no meio (anel B), ténues nas bordas, com variação fina tipo "disco de vinil".
    let alpha = (0.35 + 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.3)) ** 0.7) * (0.75 + 0.25 * random());
    if (Math.abs(r - cassini) < c * 0.02) alpha *= 0.12;
    const shade = 190 + 50 * random();
    ctx.strokeStyle = `rgba(${shade}, ${shade * 0.92}, ${shade * 0.78}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  remember(key, canvas);
  return canvas;
}

/**
 * Brilho radial (branco no centro → transparente), usado como sprite à volta do Sol.
 * @param {number} [size=256]
 * @returns {HTMLCanvasElement}
 */
export function makeGlowTexture(size = 256) {
  const key = `glow@${size}`;
  if (cache.has(key)) return cache.get(key);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255, 220, 140, 0.9)');
  g.addColorStop(0.25, 'rgba(255, 170, 60, 0.35)');
  g.addColorStop(1, 'rgba(255, 120, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  remember(key, canvas);
  return canvas;
}

/**
 * Disco branco com um ligeiro sombreado, para o tamanho mínimo dos planetas (solar-system.js): a cor
 * vem do material, e o sombreado evita que pareça uma bolinha chapada ao lado das esferas.
 * @param {number} [size]
 * @returns {HTMLCanvasElement}
 */
export function makeDiscTexture(size = 64) {
  const key = `disc@${size}`;
  if (cache.has(key)) return cache.get(key);
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  // Luz de cima à esquerda, como se viesse do lado do Sol na maior parte da vista geral.
  const g = ctx.createRadialGradient(c * 0.7, c * 0.7, 0, c, c, c);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#8a8a8a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, c - 1, 0, Math.PI * 2);
  ctx.fill();
  remember(key, canvas);
  return canvas;
}

/**
 * Rótulo de texto (nome do planeta) para um sprite, na fonte e na cor da interface, com um halo escuro
 * suave: lê-se sobre o céu e por cima do Sol sem o contorno grosso de legenda. Desenhado em canvas para
 * não depender de fontes descarregadas (o componente `text` do A-Frame vai buscar a fonte a um CDN).
 * @param {string} text
 * @returns {HTMLCanvasElement} canvas com proporção 4:1
 */
export function makeLabelTexture(text) {
  const key = `label@${text}`;
  if (cache.has(key)) return cache.get(key);
  // O rótulo ocupa ~50–70 píxeis de altura no ecrã, por isso 128 chega para ecrãs de alta densidade.
  // Maior obrigava a GPU a reduzir muito a textura, e as letras perdiam nitidez em vez de a ganhar.
  const canvas = createCanvas(512, 128);
  const ctx = canvas.getContext('2d');
  ctx.font = '500 62px "Bahnschrift", "DIN Alternate", "Avenir Next", "Roboto Condensed", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  // Halo: traço fino com sombra desfocada, em vez de um contorno duro.
  ctx.shadowColor = 'rgba(5, 6, 15, 0.9)';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(5, 6, 15, 0.6)';
  ctx.strokeText(text, 256, 66);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#f4efe4'; // --ink
  ctx.fillText(text, 256, 66);
  remember(key, canvas);
  return canvas;
}

// --- Céu ----------------------------------------------------------------------------------------

/** Cores das estrelas: a maioria branca, algumas azuladas, amareladas ou alaranjadas. */
const STAR_TINTS = ['255,255,255', '255,255,255', '200,220,255', '255,244,214', '255,210,160'];

/**
 * Céu estrelado equirretangular com uma faixa difusa da Via Láctea, para um `<a-sky>`.
 * A Via Láctea é calculada em baixa resolução (é difusa, não precisa de mais) e ampliada; as
 * estrelas são desenhadas por cima em resolução total. Fazer ruído píxel a píxel em 4096×2048
 * custaria segundos.
 * @param {number} [width=CONFIG.scene.skyTextureSize] largura (altura = metade)
 * @returns {HTMLCanvasElement}
 */
export function makeSkyTexture(width = CONFIG.scene.skyTextureSize) {
  const key = `sky@${width}`;
  if (cache.has(key)) return cache.get(key);

  const height = width / 2;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#01020a';
  ctx.fillRect(0, 0, width, height);

  const random = makeRandom(hashString('sky'));
  const noise = makeNoise3(random);

  // Plano da galáxia inclinado ~60° em relação ao "equador" da cena, para a faixa atravessar o céu
  // na diagonal em vez de ficar escondida no horizonte.
  const tilt = 1.05;
  const nx = 0, ny = Math.cos(tilt), nz = Math.sin(tilt);
  /** Distância (seno do ângulo) de um ponto da esfera ao plano galáctico. */
  const bandDistance = (x, y, z) => Math.abs(x * nx + y * ny + z * nz);

  // 1) Via Láctea em 512×256, depois ampliada com suavização.
  const lw = 512, lh = 256;
  const low = createCanvas(lw, lh);
  const lowData = new Uint8ClampedArray(lw * lh * 4);
  let p = 0;
  for (let j = 0; j < lh; j++) {
    const lat = (0.5 - (j + 0.5) / lh) * Math.PI;
    const y = Math.sin(lat), r = Math.cos(lat);
    for (let i = 0; i < lw; i++) {
      const lon = ((i + 0.5) / lw) * Math.PI * 2;
      const x = r * Math.cos(lon), z = r * Math.sin(lon);
      const d = bandDistance(x, y, z);
      // Faixa principal com nuvens de estrelas irregulares + halo largo e muito ténue.
      const clumps = fbm(noise, x * 4, y * 4, z * 4, 5);
      const glow = Math.exp(-((d / 0.26) ** 2)) * (0.15 + 0.85 * clumps * clumps) + 0.12 * Math.exp(-((d / 0.6) ** 2));
      // Faixa de poeira escura contínua, ligeiramente fora do centro (a "fenda" da Via Láctea real).
      const dust = 1 - 0.6 * Math.exp(-(((d - 0.03) / 0.07) ** 2)) * fbm(noise, x * 5 + 5, y * 5, z * 5, 3);
      const k = clamp01(glow * dust);
      lowData[p++] = 120 * k + 40 * k * k;   // centro mais quente, bordas mais azuladas
      lowData[p++] = 118 * k + 20 * k * k;
      lowData[p++] = 150 * k;
      lowData[p++] = 255 * clamp01(k * 1.2);
    }
  }
  low.getContext('2d').putImageData(new ImageData(lowData, lw, lh), 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(low, 0, 0, width, height);

  // 2) Estrelas: uniformes na esfera, com mais densidade perto da faixa (como no céu real).
  const scale = width / 4096;
  const count = Math.round((width * height) / 700);
  for (let s = 0; s < count; s++) {
    const u = random();
    const v = Math.acos(2 * random() - 1) / Math.PI;
    const lat = (0.5 - v) * Math.PI, lon = u * Math.PI * 2;
    const d = bandDistance(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
    if (random() > 0.35 + 0.65 * Math.exp(-((d / 0.3) ** 2))) continue;

    const bright = random() ** 6;                     // poucas estrelas muito brilhantes
    const radius = (0.6 + 1.6 * bright) * scale;
    const alpha = 0.35 + 0.65 * Math.max(bright, random() * 0.6);
    const tint = STAR_TINTS[Math.floor(random() * STAR_TINTS.length)];
    const stretch = Math.min(1 / Math.max(Math.cos(lat), 0.05), 12); // compensa a projeção nos polos
    const cx = u * width, cy = v * height;

    if (bright > 0.45) {
      // Brilho à volta das estrelas mais fortes.
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 3);
      halo.addColorStop(0, `rgba(${tint},${alpha * 0.5})`);
      halo.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * 3 * stretch, radius * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = `rgba(${tint},${alpha})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, radius * stretch, radius, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  remember(key, canvas);
  return canvas;
}
