/**
 * info-panel.js — Fase 3 (Pessoa A)
 * Componente A-Frame `info-panel`: painel 3D semitransparente, preso à câmara do lado direito, com os
 * dados do planeta escolhido (nome, tipo, distância ao Sol, ano, dia, temperatura, luas e um facto).
 * Aparece no `planet-selected` (só no modo explorar), desaparece ao fim de `CONFIG.infoPanel.visibleMs`,
 * ao escolher outro planeta (é substituído) ou ao mudar de modo — no quiz nunca aparece, para não dar
 * as respostas.
 * Desenhado num <canvas> (texto, cores e quebras de linha controlados por nós) usado como textura.
 * Emite: —
 * Consome: planet-selected, mode-change
 */
import { EV, on } from './events.js';
import { CONFIG } from './config.js';
import { byId } from './planets-data.js';

const P = CONFIG.infoPanel;

/** Tamanho do canvas em píxeis; a proporção é a do painel. */
const CANVAS_W = 900;
const CANVAS_H = 1100;

/** Nome do tipo de corpo, como aparece no painel. */
const TYPE_LABELS = {
  estrela: 'Estrela',
  rochoso: 'Planeta rochoso',
  gasoso: 'Gigante gasoso',
  gelado: 'Gigante gelado',
};

const KM_PER_UA = 149.6e6;
const DAYS_PER_YEAR = 365.25;

/**
 * Formata um número à portuguesa: vírgula decimal e espaço nos milhares, também com 4 algarismos
 * (`1 234,5`). Por omissão o pt-PT só agrupa a partir de 5 algarismos, daí `useGrouping: 'always'`.
 * @param {number} n
 * @param {number} [decimals=1]  máximo de casas decimais
 * @returns {string}
 */
function formatNumber(n, decimals = 1) {
  return n.toLocaleString('pt-PT', { maximumFractionDigits: decimals, useGrouping: 'always' });
}

/**
 * Linhas "rótulo: valor" de um corpo. O Sol não tem distância nem ano (é o centro), e no lugar
 * do "dia" mostra a rotação.
 * @param {import('./planets-data.js').Planet} p
 * @returns {Array<[string, string]>}
 */
function planetRows(p) {
  const rows = [];
  if (p.distanciaUA > 0) {
    const millionKm = (p.distanciaUA * KM_PER_UA) / 1e6;
    rows.push(['Distância ao Sol', `${formatNumber(millionKm, 1)} milhões de km`]);
  }
  rows.push(['Raio', `${formatNumber(p.raioKm, 1)} km`]);
  if (p.periodoDias > 0) {
    // Até dois anos terrestres em dias (88 dias diz mais do que 0,2 anos); depois disso, em anos.
    rows.push(['Ano', p.periodoDias <= 2 * DAYS_PER_YEAR
      ? `${formatNumber(p.periodoDias, 0)} dias`
      : `${formatNumber(p.periodoDias / DAYS_PER_YEAR, 1)} anos`]);
  }
  const hours = Math.abs(p.diaHoras);
  let day = hours <= 48 ? `${formatNumber(hours, 1)} horas` : `${formatNumber(hours / 24, 0)} dias`;
  if (p.diaHoras < 0) day += ' (ao contrário)';
  rows.push([p.tipo === 'estrela' ? 'Rotação' : 'Dia', day]);
  rows.push(['Temperatura', `${formatNumber(p.temperaturaC, 0)} °C`]);
  rows.push(['Luas', formatNumber(p.luas, 0)]);
  return rows;
}

/**
 * Parte um texto em linhas que caibam em `maxWidth` píxeis.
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
 * Desenha o painel de um planeta no canvas. A altura do fundo acompanha o conteúdo (os factos têm
 * comprimentos diferentes); o resto do canvas fica transparente. O painel está preso pelo topo,
 * por isso a parte vazia em baixo não se nota.
 * @param {HTMLCanvasElement} canvas
 * @param {import('./planets-data.js').Planet} p
 */
function drawPanel(canvas, p) {
  const ctx = canvas.getContext('2d');
  const pad = 52;
  const font = 'system-ui, "Segoe UI", Roboto, sans-serif';
  const rowStep = 64;
  const factLineStep = 50;
  const rows = planetRows(p);

  // Primeiro medir o facto, para saber a altura total antes de desenhar o fundo.
  ctx.font = `italic 400 38px ${font}`;
  const factLines = wrapText(ctx, p.factos[0], CANVAS_W - 2 * pad);
  const rowsTop = pad + 240;
  const factTop = rowsTop + rows.length * rowStep + 8;
  const height = Math.min(CANVAS_H, factTop + 30 + factLines.length * factLineStep + pad);

  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // Fundo quase opaco (os rótulos dos planetas passam por trás) com a cor do Sol na borda,
  // a mesma de destaque da UI 2D.
  ctx.beginPath();
  ctx.roundRect(4, 4, CANVAS_W - 8, height - 8, 36);
  ctx.fillStyle = 'rgba(5, 8, 20, 0.9)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.7)';
  ctx.stroke();

  // Cabeçalho: bolinha com a cor do planeta, nome e tipo.
  ctx.beginPath();
  ctx.arc(pad + 32, pad + 54, 32, 0, Math.PI * 2);
  ctx.fillStyle = p.cores.base;
  ctx.fill();
  ctx.fillStyle = '#f2f4ff';
  ctx.font = `700 84px ${font}`;
  ctx.fillText(p.nome, pad + 88, pad + 82);
  ctx.fillStyle = '#ffb347';
  ctx.font = `500 42px ${font}`;
  ctx.fillText(TYPE_LABELS[p.tipo] ?? p.tipo, pad, pad + 156);

  // Dados: rótulo à esquerda, valor alinhado à direita.
  let y = rowsTop;
  for (const [label, value] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#aab3d6';
    ctx.font = `400 38px ${font}`;
    ctx.fillText(label, pad, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f2f4ff';
    ctx.font = `600 38px ${font}`;
    ctx.fillText(value, CANVAS_W - pad, y);
    y += rowStep;
  }
  ctx.textAlign = 'left';

  // Facto em destaque, numa caixa própria.
  ctx.fillStyle = 'rgba(255, 179, 71, 0.14)';
  ctx.beginPath();
  ctx.roundRect(pad - 18, factTop - 8, CANVAS_W - 2 * pad + 36, height - factTop - pad + 26, 20);
  ctx.fill();
  ctx.fillStyle = '#f2f4ff';
  ctx.font = `italic 400 38px ${font}`;
  let fy = factTop + 46;
  for (const line of factLines) {
    ctx.fillText(line, pad, fy);
    fy += factLineStep;
  }
}

/** Suavização de saída (começa rápido, acaba devagar). */
const easeOut = (t) => 1 - (1 - t) ** 3;

AFRAME.registerComponent('info-panel', {
  /**
   * Cria o canvas, a textura e o plano, preso à câmara (`#camera`) para ficar sempre no mesmo sítio
   * do ecrã, onde quer que o visitante esteja a olhar.
   */
  init() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CANVAS_W;
    this.canvas.height = CANVAS_H;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      opacity: 0,
      // Por cima de tudo: um planeta que passe à frente não pode tapar a informação.
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, CANVAS_H / CANVAS_W), this.material);
    this.mesh.renderOrder = 999;
    this.mesh.visible = false;

    const cameraEl = document.getElementById('camera');
    cameraEl.object3D.add(this.mesh);

    this.mode = 'menu';
    /** largura do painel em metros (calculada em `layout`) */
    this.width = 1;
    /** animação em curso: { from, to, start } em opacidade 0..1; null = parado */
    this.anim = null;
    this.hideTimer = 0;
    this.layout = this.layout.bind(this);
    window.addEventListener('resize', this.layout);

    this.unsubs = [
      on(EV.PLANET_SELECTED, ({ id } = {}) => this.show(id)),
      on(EV.MODE_CHANGE, ({ mode } = {}) => { this.mode = mode; this.hide(); }),
    ];
  },

  /** Limpa listeners e objetos three.js. */
  remove() {
    this.unsubs.forEach((off) => off());
    window.removeEventListener('resize', this.layout);
    clearTimeout(this.hideTimer);
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  },

  /**
   * Coloca o painel no canto superior direito do campo de visão, a `CONFIG.infoPanel.distance`
   * da câmara. O tamanho é uma fração da largura visível, por isso ocupa sempre a mesma parte do
   * ecrã (seja um portátil ou um ecrã grande de museu); num ecrã estreito fica limitado pela altura.
   */
  layout() {
    const cam = this.el.sceneEl.camera;
    if (!cam) return;
    const halfH = P.distance * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const halfW = halfH * cam.aspect;
    const ratio = CANVAS_H / CANVAS_W;
    const width = Math.min(2 * halfW * P.widthFraction, (2 * halfH * P.maxHeightFraction) / ratio);
    const height = width * ratio;
    const margin = halfH * 0.05;
    // Em cima fica espaço para o HUD (2D, no topo do ecrã).
    const top = halfH * P.topFraction;
    this.width = width;
    this.mesh.scale.setScalar(width * (0.9 + 0.1 * this.material.opacity));
    this.mesh.position.set(halfW - margin - width / 2, halfH - top - height / 2, -P.distance);
  },

  /**
   * Mostra os dados de um planeta. Fora do modo explorar não faz nada (no quiz daria as respostas).
   * @param {string} id
   */
  show(id) {
    const planet = byId(id);
    if (this.mode !== 'explore' || !planet) return;
    drawPanel(this.canvas, planet);
    this.texture.needsUpdate = true;
    this.layout();
    this.mesh.visible = true;
    // Mesmo que já estivesse visível, recomeça do meio: o "salto" mostra que o conteúdo mudou.
    this.animate(Math.min(this.material.opacity, 0.4), 1);
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.hide(), P.visibleMs);
  },

  /** Esconde o painel (com fade). */
  hide() {
    clearTimeout(this.hideTimer);
    if (this.mesh.visible) this.animate(this.material.opacity, 0);
  },

  /**
   * Começa uma animação de opacidade (e escala, de 90 % a 100 %) até `to`.
   * @param {number} from @param {number} to
   */
  animate(from, to) {
    this.anim = { from, to, start: performance.now() };
  },

  /** Avança a animação, se houver; parado não faz nada. */
  tick() {
    if (!this.anim) return;
    const { from, to, start } = this.anim;
    const t = Math.min(1, (performance.now() - start) / P.animMs);
    const opacity = from + (to - from) * easeOut(t);
    this.material.opacity = opacity;
    this.mesh.scale.setScalar(this.width * (0.9 + 0.1 * opacity));
    if (t >= 1) {
      this.anim = null;
      if (to === 0) this.mesh.visible = false;
    }
  },
});
