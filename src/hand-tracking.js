/**
 * hand-tracking.js — Fase 2 (Pessoa B)
 * Lê a webcam com o MediaPipe HandLandmarker e traduz os landmarks em eventos de gesto:
 * apontar (posição do indicador), pinça, zoom com duas mãos e duas mãos abertas. Mostra também um preview
 * pequeno da webcam com os landmarks desenhados (heurística "visibilidade do estado do sistema").
 * O modelo corre num Web Worker (hand-worker.js, Fase 5) para não atrasar o desenho da cena.
 * Emite: hand-status, hand-move, hand-pinch-start, hand-pinch-end, hand-zoom,
 *        hand-palms, camera-error
 * Consome: app-start, mode-change
 *
 * Decisão sobre `handedness`: o MediaPipe classifica a mão assumindo uma imagem já espelhada
 * (selfie). Como lhe passamos o vídeo cru da webcam, o rótulo vem trocado: "Left" é a mão direita
 * do utilizador. Invertemos aqui, para que `hand: 'right'` seja sempre a mão direita real.
 */
import { EV, emit, on } from './events.js';
import { CONFIG } from './config.js';
import { createPalmsHold, isPalmOpen } from './hand-gestures.js';

const H = CONFIG.hands;

/** Índices dos landmarks usados (ver docs/fases/FASE-2-maos.md, Notas técnicas). */
const LM = { WRIST: 0, THUMB_TIP: 4, INDEX_TIP: 8, MIDDLE_BASE: 9 };

/** Ligações entre landmarks, para desenhar o esqueleto no preview. */
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10],
  [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

/** @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
const dist2d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Estado por mão ('left'|'right'): posição suavizada e máquinas de estado dos gestos.
 * @type {Map<string, {x:number, y:number, pinching:boolean, open:boolean, seen:number}>}
 */
const hands = new Map();

/** Worker com o MediaPipe (hand-worker.js): a deteção corre fora do fio que desenha a cena. */
let worker = null;
/** Há uma imagem no worker à espera de resultado: não se envia outra (o worker nunca acumula fila). */
let busy = false;
let video = null;
let previewCtx = null;
let running = false;
let lastDetect = 0;
/** Último estado anunciado em `hand-status`, para só emitir quando muda. */
let lastStatus = { detected: false, count: 0, cameraReady: false };
/** Distância entre os indicadores na última deteção com as duas mãos em pinça (zoom). */
let zoomBase = 0;
/** Cronómetro do gesto "duas mãos abertas paradas". */
const palmsHold = createPalmsHold(H);

/**
 * Emite `hand-status` só se algum campo mudou.
 * @param {{detected:boolean, count:number, cameraReady:boolean}} status
 */
function updateStatus(status) {
  if (status.detected === lastStatus.detected && status.count === lastStatus.count
      && status.cameraReady === lastStatus.cameraReady) return;
  lastStatus = status;
  emit(EV.HAND_STATUS, status);
}

/**
 * Cria o preview (vídeo + canvas) no canto inferior direito. O vídeo é a fonte do MediaPipe, por
 * isso tem de existir no DOM mesmo que o preview seja pequeno.
 */
function createPreview() {
  const box = document.createElement('div');
  box.id = 'hand-preview';
  box.setAttribute('aria-hidden', 'true');
  video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  const canvas = document.createElement('canvas');
  canvas.width = H.videoWidth;
  canvas.height = H.videoHeight;
  previewCtx = canvas.getContext('2d');
  box.append(video, canvas);
  (document.getElementById('ui') ?? document.body).appendChild(box);
}

/**
 * Arranca o worker e carrega lá o modelo de mãos (GPU primeiro, CPU se falhar). Antes o MediaPipe
 * corria aqui e cada deteção parava o desenho da cena; num telemóvel a app inteira ficava lenta.
 * @returns {Promise<Worker>} quando o modelo está pronto
 */
function createWorker() {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./hand-worker.js', import.meta.url), { type: 'module' });
    w.onerror = (event) => { w.terminate(); reject(new Error(event.message || 'O worker das mãos falhou.')); };
    w.onmessage = ({ data }) => {
      if (data.type === 'ready') {
        w.onmessage = onWorkerMessage;
        resolve(w);
      } else if (data.type === 'error') {
        w.terminate();
        reject(new Error(data.message));
      }
    };
    w.postMessage({ type: 'init', wasmUrl: H.wasmUrl, modelUrl: H.modelUrl });
  });
}

/**
 * Resultado de uma deteção vindo do worker.
 * @param {MessageEvent} event
 */
function onWorkerMessage({ data }) {
  if (data.type !== 'result') return;
  busy = false;
  if (!running) return;
  if (data.landmarks) processResult(data, performance.now());
  // Envia já a imagem seguinte em vez de esperar pelo próximo frame do vídeo: senão a espera somava-se
  // ao tempo da deteção e as mãos atualizavam metade das vezes.
  sendFrame();
}

/**
 * Traduz um erro de getUserMedia na `reason` do contrato.
 * @param {Error} err
 * @returns {'denied'|'not-found'|'other'}
 */
function cameraReason(err) {
  if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') return 'denied';
  if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') return 'not-found';
  return 'other';
}

/** Para a câmara e esconde o preview (após erro). */
function stopCamera() {
  running = false;
  worker?.terminate();
  worker = null;
  busy = false;
  video?.srcObject?.getTracks().forEach((t) => t.stop());
  document.getElementById('hand-preview')?.remove();
}

/**
 * Arranque: câmara primeiro (para o pedido de permissão aparecer logo), modelo depois.
 * Qualquer falha vira `camera-error`; o main.js (F1) passa então ao rato.
 */
async function startTracking() {
  if (running) return;
  running = true;
  createPreview();
  updateStatus({ detected: false, count: 0, cameraReady: false });

  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { width: H.videoWidth, height: H.videoHeight, facingMode: 'user' }, audio: false,
    });
    await video.play();
  } catch (err) {
    stopCamera();
    emit(EV.CAMERA_ERROR, { reason: cameraReason(err), message: err?.message ?? String(err) });
    return;
  }

  try {
    worker = await createWorker();
  } catch (err) {
    stopCamera();
    emit(EV.CAMERA_ERROR, { reason: 'model-failed', message: err?.message ?? String(err) });
    return;
  }

  updateStatus({ detected: false, count: 0, cameraReady: true });
  scheduleNext();
}

/**
 * Agenda a próxima deteção fora do `tick` do A-Frame: requestVideoFrameCallback corre só quando há
 * um frame novo de vídeo (não repete trabalho); requestAnimationFrame é o recurso noutros browsers.
 */
function scheduleNext() {
  if (!running) return;
  if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(detectFrame);
  else requestAnimationFrame(detectFrame);
}

/**
 * Um passo do ciclo: no máximo `detectionFps` vezes por segundo, e só quando o worker acabou a imagem
 * anterior, copia o frame do vídeo e envia-o. Num aparelho lento as mãos atualizam menos vezes, mas a
 * cena não espera por elas.
 */
function detectFrame() {
  sendFrame();
  scheduleNext();
}

/** Copia o frame atual do vídeo para o worker, se ele estiver livre e já tiver passado o intervalo. */
function sendFrame() {
  const now = performance.now();
  if (busy || !worker || now - lastDetect < 1000 / H.detectionFps || video.readyState < 2) return;
  lastDetect = now;
  busy = true;
  createImageBitmap(video)
    .then((bitmap) => {
      if (worker) worker.postMessage({ type: 'frame', bitmap, ts: now }, [bitmap]);
      else bitmap.close();
    })
    .catch(() => { busy = false; }); // vídeo sem imagem neste instante: tenta-se no próximo frame
}

/**
 * Processa o resultado do MediaPipe: gestos por mão, zoom com duas mãos e preview.
 * @param {{landmarks: Array, handedness: Array}} result
 * @param {number} now
 */
function processResult(result, now) {
  const present = new Set();
  result.landmarks.forEach((lm, i) => {
    // Ver nota no cabeçalho: o rótulo do MediaPipe vem trocado com o vídeo cru.
    const label = result.handedness[i]?.[0]?.categoryName;
    let hand = label === 'Left' ? 'right' : 'left';
    // Raramente o modelo dá o mesmo rótulo às duas mãos; a segunda fica com o outro.
    if (present.has(hand)) hand = hand === 'right' ? 'left' : 'right';
    present.add(hand);
    processHand(hand, lm, now);
  });

  // Mãos que deixaram de ser vistas: fechar a pinça em curso para não ficar "agarrado".
  for (const [hand, s] of hands) {
    if (present.has(hand)) continue;
    if (s.pinching) emit(EV.HAND_PINCH_END, { hand, x: s.x, y: s.y });
    hands.delete(hand);
  }

  processZoom();
  processPalms(now);
  drawPreview(result.landmarks);
  updateStatus({ detected: present.size > 0, count: present.size, cameraReady: true });
}

/**
 * Gestos de uma mão: posição suavizada, pinça com histerese e mão aberta.
 * @param {'left'|'right'} hand
 * @param {Array<{x:number,y:number,z:number}>} lm 21 landmarks normalizados
 * @param {number} now
 */
function processHand(hand, lm, now) {
  // Espelhar o x: o utilizador vê-se como num espelho, por isso mão para a direita → x aumenta.
  const rawX = 1 - lm[LM.INDEX_TIP].x;
  const rawY = lm[LM.INDEX_TIP].y;

  let s = hands.get(hand);
  if (!s) {
    s = { x: rawX, y: rawY, pinching: false, open: false, seen: now };
    hands.set(hand, s);
  }
  // Média exponencial: o indicador treme alguns píxeis mesmo parado; sem isto o cursor "vibra".
  s.x += (rawX - s.x) * H.smoothing;
  s.y += (rawY - s.y) * H.smoothing;
  s.seen = now;

  // Normalizar pelo tamanho da mão torna os limiares independentes da distância à câmara.
  const size = dist2d(lm[LM.WRIST], lm[LM.MIDDLE_BASE]) || 1e-6;
  const pinchRatio = dist2d(lm[LM.THUMB_TIP], lm[LM.INDEX_TIP]) / size;

  // Histerese: entra abaixo de pinchOn e só sai acima de pinchOff, senão a pinça "pisca" na fronteira.
  if (!s.pinching && pinchRatio < H.pinchOn) {
    s.pinching = true;
    emit(EV.HAND_PINCH_START, { hand, x: s.x, y: s.y });
  } else if (s.pinching && pinchRatio > H.pinchOff) {
    s.pinching = false;
    emit(EV.HAND_PINCH_END, { hand, x: s.x, y: s.y });
  }

  emit(EV.HAND_MOVE, { hand, x: s.x, y: s.y, pinching: s.pinching });

  s.open = !s.pinching && isPalmOpen(lm, H.palmOpenRatio);
}

/**
 * Zoom: com as duas mãos em pinça, a variação relativa da distância entre os indicadores vira
 * `hand-zoom`. A base só avança quando o delta é emitido, para movimentos lentos também contarem.
 */
function processZoom() {
  const l = hands.get('left');
  const r = hands.get('right');
  if (!l?.pinching || !r?.pinching) {
    zoomBase = 0;
    return;
  }
  const d = Math.hypot(l.x - r.x, l.y - r.y);
  if (!zoomBase) {
    zoomBase = d;
    return;
  }
  const delta = (d - zoomBase) / zoomBase;
  if (Math.abs(delta) < H.zoomMinDelta) return;
  zoomBase = d;
  emit(EV.HAND_ZOOM, { delta });
}

/**
 * Duas mãos abertas e paradas → `hand-palms`, com o progresso para a UI o mostrar. São precisas as
 * duas mãos e os dedos esticados: não se confunde com pinça nem com zoom (duas pinças).
 * @param {number} now
 */
function processPalms(now) {
  const left = hands.get('left');
  const right = hands.get('right');
  // Uma pinça é um gesto a sério, não uma falha de leitura: recomeça logo, sem a folga.
  const pinching = Boolean(left?.pinching || right?.pinching);
  const update = palmsHold(left?.open && right?.open ? { left, right } : null, now, pinching);
  if (update) emit(EV.HAND_PALMS, update);
}

/**
 * Desenha os landmarks no canvas do preview (o CSS espelha vídeo e canvas juntos).
 * @param {Array<Array<{x:number,y:number}>>} all
 */
function drawPreview(all) {
  const { canvas } = previewCtx;
  previewCtx.clearRect(0, 0, canvas.width, canvas.height);
  previewCtx.lineWidth = 4;
  for (const lm of all) {
    previewCtx.strokeStyle = '#ffb347';
    previewCtx.beginPath();
    for (const [a, b] of BONES) {
      previewCtx.moveTo(lm[a].x * canvas.width, lm[a].y * canvas.height);
      previewCtx.lineTo(lm[b].x * canvas.width, lm[b].y * canvas.height);
    }
    previewCtx.stroke();
    previewCtx.fillStyle = '#4fd1ff';
    previewCtx.beginPath();
    previewCtx.arc(lm[LM.INDEX_TIP].x * canvas.width, lm[LM.INDEX_TIP].y * canvas.height, 10, 0, Math.PI * 2);
    previewCtx.fill();
  }
}

// O tempo acumulado num modo não conta para o seguinte: senão o quiz podia abrir e fechar logo.
on(EV.MODE_CHANGE, () => palmsHold(null, performance.now(), true));

// Só arranca com a escolha "Com as mãos": o clique em "Começar" é o gesto que o browser exige.
on(EV.APP_START, ({ input } = {}) => {
  if (input === 'hands') startTracking();
});
