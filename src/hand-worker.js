/**
 * hand-worker.js — Fase 5 (Pessoa A), usado pelo hand-tracking.js (Fase 2)
 * Web Worker que corre o MediaPipe HandLandmarker fora do fio principal. Cada deteção leva ~20 ms
 * num portátil e mais num telemóvel; no fio principal isso roubava o tempo de desenhar a cena e a app
 * inteira ficava lenta. Aqui a cena continua a 60 fps e só as mãos são atualizadas ao ritmo que o
 * aparelho consegue.
 * Não usa o barramento de eventos (os workers não partilham módulos com a página): fala só com o
 * hand-tracking.js por mensagens.
 *   recebe: { type: 'init', wasmUrl, modelUrl } e { type: 'frame', bitmap: ImageBitmap, ts }
 *   envia:  { type: 'ready', delegate }, { type: 'error', message } e
 *           { type: 'result', landmarks, handedness } (um por cada 'frame'; landmarks null se falhou)
 */
import { HandLandmarker, FilesetResolver }
  from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/vision_bundle.mjs';

/** @type {HandLandmarker|null} */
let landmarker = null;

/**
 * Carrega o modelo. O MediaPipe carrega o seu código WebAssembly com `importScripts`, que não existe
 * em workers de módulo; por isso esse ficheiro é descarregado e avaliado aqui antes, o que deixa a
 * fábrica do módulo (`ModuleFactory`) já definida. GPU primeiro e CPU se falhar, como na página.
 * @param {string} wasmUrl
 * @param {string} modelUrl
 * @returns {Promise<string>} delegate usado
 */
async function init(wasmUrl, modelUrl) {
  const vision = await FilesetResolver.forVisionTasks(wasmUrl);
  const loader = await fetch(vision.wasmLoaderPath);
  if (!loader.ok) throw new Error(`Não foi possível descarregar ${vision.wasmLoaderPath}`);
  const code = await loader.text();
  const loadFactory = () => (0, eval)(code); // eval indireto: as declarações ficam globais no worker
  loadFactory();
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: modelUrl, delegate },
    runningMode: 'VIDEO',
    numHands: 2,
  });
  try {
    landmarker = await HandLandmarker.createFromOptions(vision, options('GPU'));
    return 'GPU';
  } catch {
    loadFactory(); // o MediaPipe apaga a `ModuleFactory` ao usá-la; sem ela a segunda tentativa falhava sempre
    landmarker = await HandLandmarker.createFromOptions(vision, options('CPU'));
    return 'CPU';
  }
}

/**
 * Deteta as mãos numa imagem e liberta-a logo (cada ImageBitmap ocupa memória de vídeo).
 * @param {ImageBitmap} bitmap
 * @param {number} ts timestamp em ms, sempre a crescer (exigência do modo VIDEO)
 */
function detect(bitmap, ts) {
  let result = null;
  try {
    result = landmarker.detectForVideo(bitmap, ts);
  } catch {
    result = null; // um frame falhado não deve parar o ciclo
  } finally {
    bitmap.close();
  }
  // Frame falhado → landmarks null: a página ignora-o (não é o mesmo que "não há mãos").
  self.postMessage({
    type: 'result',
    landmarks: result?.landmarks ?? null,
    // Só o rótulo interessa; os objetos do MediaPipe têm mais campos que não vale a pena copiar.
    handedness: (result?.handedness ?? []).map((h) => [{ categoryName: h[0]?.categoryName }]),
  });
}

self.onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      self.postMessage({ type: 'ready', delegate: await init(data.wasmUrl, data.modelUrl) });
    } catch (err) {
      self.postMessage({ type: 'error', message: err?.message ?? String(err) });
    }
  } else if (data.type === 'frame') {
    if (landmarker) detect(data.bitmap, data.ts);
    else data.bitmap.close();
  }
};
