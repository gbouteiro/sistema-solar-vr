/**
 * main.js — Fase 1 (Pessoa A)
 * Arranque da aplicação e máquina de modos `menu → explore ⇄ quiz`.
 * É o único módulo que muda de modo: os outros pedem com `mode-request` e todos ouvem `mode-change`.
 * Inclui o modo rato (clicar num planeta → planet-selected).
 * Também liga o HUD: indicador da mão, botão do narrador e botão de som.
 * Emite: app-start, mode-change, planet-selected (source 'mouse'), planet-deselected, camera-zoom (roda do rato),
 *        audio-toggle, narrator-toggle
 * Consome: mode-request, voice-command (quiz/explore), camera-error, hand-status, orbits-state
 * Teclado: Escape sai do modo atual (quiz → explorar → menu).
 */
import { EV, emit, on } from './events.js';
import { CONFIG } from './config.js';

/** Modos válidos e o texto que o HUD mostra para cada um. */
const MODE_LABELS = { menu: 'Menu', explore: 'Explorar', quiz: 'Quiz' };

/** Mexer o rato mais do que isto entre carregar e largar é arrastar a vista, não clicar (px). */
const CLICK_MAX_MOVE_PX = 8;

/** Quanto tempo a mensagem de erro fica visível (ms). Longa: o visitante pode estar longe do ecrã. */
const TOAST_MS = 8000;

/** Mensagens de erro de câmara em PT-PT, sempre com o que fazer a seguir (AGENTS.md §2). */
const CAMERA_ERROR_MESSAGES = {
  'denied': 'Não foi possível aceder à câmara porque a permissão foi recusada. Autoriza a câmara nas definições do browser e recarrega a página.',
  'not-found': 'Não foi encontrada nenhuma câmara. Liga uma webcam e recarrega a página.',
  'lost': 'A câmara desligou-se. Liga-a outra vez, volta ao menu e escolhe «Com as mãos».',
  'model-failed': 'Não foi possível carregar o reconhecimento de mãos. Verifica a ligação à internet e recarrega a página.',
  'other': 'Ocorreu um erro ao iniciar a câmara. Recarrega a página para tentar de novo.',
};
const FALLBACK_HINT = ' Entretanto, podes continuar com o rato ou o toque.';

/** Sem https (ex.: telemóvel a abrir o portátil pela rede local) o browser nem chega a pedir a câmara. */
const INSECURE_MESSAGE = 'A câmara e o movimento do telemóvel só funcionam com a página aberta em https://.';

const state = {
  mode: 'menu',
  /** @type {'hands'|'mobile'|'mouse'|null} input em uso; muda para 'mouse' se a câmara falhar */
  input: null,
  muted: false,
  narratorMuted: false,
  paused: false,
};

const ui = {
  startScreen: document.getElementById('start-screen'),
  startButton: document.getElementById('start-button'),
  hud: document.getElementById('hud'),
  hudMode: document.getElementById('hud-mode'),
  hudMenu: document.getElementById('hud-menu'),
  hudHand: document.getElementById('hud-hand'),
  hudSound: document.getElementById('hud-sound'),
  hudVoice: document.getElementById('hud-voice'),
  hudPaused: document.getElementById('hud-paused'),
  toast: document.getElementById('toast'),
};

/**
 * Muda de modo, atualiza a UI e anuncia `mode-change`. Ignora modos desconhecidos e o modo atual,
 * para que pedidos repetidos (ex.: voz e botão ao mesmo tempo) não disparem eventos a dobrar.
 * @param {'menu'|'explore'|'quiz'} mode
 */
function setMode(mode) {
  if (!(mode in MODE_LABELS) || mode === state.mode) return;
  // Do menu só se sai com "Começar" (que é o gesto do utilizador que liberta câmara e áudio).
  if (state.mode === 'menu' && !state.input) return;

  const previous = state.mode;
  state.mode = mode;

  ui.startScreen.hidden = mode !== 'menu';
  ui.hud.hidden = mode === 'menu';
  ui.hudMode.textContent = MODE_LABELS[mode];
  document.body.dataset.mode = mode; // para o CSS adaptar a disposição ao modo
  updatePausedBadge();

  emit(EV.MODE_CHANGE, { mode, previous });
}

/**
 * Traduz a escolha do ecrã inicial no `input` do contrato. "Telemóvel / rato" vira `mobile` num
 * ecrã tátil e `mouse` num portátil, para a F5 só ligar giroscópio/toque onde fazem sentido.
 * @returns {'hands'|'mobile'|'mouse'}
 */
function readInputChoice() {
  const choice = document.querySelector('input[name="input"]:checked')?.value;
  return choice === 'hands' ? 'hands' : pointerInput();
}

/**
 * Input sem webcam adequado ao aparelho: toque num ecrã tátil, rato num computador.
 * @returns {'mobile'|'mouse'}
 */
function pointerInput() {
  return window.matchMedia('(pointer: coarse)').matches ? 'mobile' : 'mouse';
}

/** "Começar": regista o input, anuncia `app-start` e entra no modo explorar. */
function start() {
  state.input = readInputChoice();
  // O indicador da mão só faz sentido com a webcam; sem ela seria um "sem mão" permanente e confuso.
  ui.hudHand.hidden = state.input !== 'hands';
  emit(EV.APP_START, { input: state.input });
  setMode('explore');
}

// --- Rato ----------------------------------------------------------------------------------
// Sem webcam num computador: clicar num planeta emite `planet-selected {source:'mouse'}`, o mesmo
// evento que a mão (F2) e o toque (F5) emitem. Com as mãos está desligado, para não duplicar seleções
// com o cursor; os dedos são do mobile-fallback.js, por isso um rato ligado a um tablet também funciona. O planeta é escolhido por `planetAt` (solar-system),
// como nas outras formas de input: nome ou disco com folga, porque Mercúrio tem poucos píxeis.

const scene = document.querySelector('a-scene');

/** @returns {boolean} o rato escolhe planetas e faz zoom (fora do menu e sem ser com as mãos) */
const mouseActive = () => state.input !== 'hands' && state.mode !== 'menu';

/**
 * @param {PointerEvent} event
 * @returns {string|null} planeta debaixo do rato
 */
function planetUnderMouse(event) {
  const solar = document.getElementById('solar-system')?.components['solar-system'];
  return solar?.planetAt(event.clientX, event.clientY, { tolerancePx: CONFIG.scene.mouseTolerancePx }) ?? null;
}

/**
 * Clique sem arrastar a vista: num planeta escolhe-o, no vazio fecha a informação
 * (`planet-deselected`). Mede-se no próprio canvas para distinguir clicar de arrastar.
 */
let mouseDown = null;
function handleCanvasDown(event) {
  mouseDown = event.pointerType === 'mouse' ? { x: event.clientX, y: event.clientY } : null;
}
function handleCanvasUp(event) {
  const down = mouseDown;
  mouseDown = null;
  if (!down || !mouseActive()) return;
  if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > CLICK_MAX_MOVE_PX) return;
  const id = planetUnderMouse(event);
  if (id) emit(EV.PLANET_SELECTED, { id, source: 'mouse' });
  else emit(EV.PLANET_DESELECTED, { source: 'mouse' });
}

/** Limita `v` a ±`max`. */
const clampAbs = (v, max) => Math.max(-max, Math.min(max, v));

/**
 * Roda do rato → `camera-zoom`, o mesmo pedido da pinça do telemóvel e das duas mãos: rodar para
 * cima aproxima. Sem isto, no modo rato não havia forma de aproximar a cena.
 * @param {WheelEvent} event
 */
function handleWheel(event) {
  if (!mouseActive()) return;
  event.preventDefault(); // senão a página tentava fazer scroll
  const delta = clampAbs(-event.deltaY * CONFIG.scene.wheelZoomPerPx, CONFIG.scene.wheelZoomMax);
  if (delta) emit(EV.CAMERA_ZOOM, { delta });
}

/** Mão de "clicar" sobre um planeta: mostra que ali há alguma coisa para escolher. */
function handleCanvasMove(event) {
  if (event.pointerType !== 'mouse' || mouseDown) return;
  const over = mouseActive() && planetUnderMouse(event);
  scene.canvas.style.cursor = over ? 'pointer' : '';
}

/**
 * Mostra uma mensagem temporária por cima da cena.
 * @param {string} text
 */
let toastTimer = 0;
function showToast(text) {
  ui.toast.textContent = text;
  ui.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { ui.toast.hidden = true; }, TOAST_MS);
}

/**
 * Câmara/modelo falhou: avisa o visitante e passa a toque (ecrã tátil) ou a rato. A F5 (mobile-fallback) também ouve `camera-error` e liga-se
 * sozinha, por isso aqui não reemitimos `app-start`.
 * @param {{reason?: string, message?: string}} detail
 */
function handleCameraError({ reason } = {}) {
  state.input = pointerInput();
  ui.hudHand.hidden = true;
  const message = window.isSecureContext ? CAMERA_ERROR_MESSAGES[reason] ?? CAMERA_ERROR_MESSAGES.other : INSECURE_MESSAGE;
  showToast(message + FALLBACK_HINT);
}

// --- HUD -----------------------------------------------------------------------------------

/**
 * Texto e estado do indicador da mão. A forma e a cor do sinal vêm do CSS (`data-state`).
 * @param {'loading'|'ok'|'none'} status
 * @param {string} text
 */
function setHandLabel(status, text) {
  ui.hudHand.dataset.state = status;
  ui.hudHand.textContent = text;
}

/**
 * Atualiza o indicador da mão (evento da F2). Texto e não só cor, para quem não distingue cores.
 * @param {{detected?: boolean, count?: number, cameraReady?: boolean}} detail
 */
function handleHandStatus({ detected = false, count = 0, cameraReady = true } = {}) {
  if (!cameraReady) {
    setHandLabel('loading', 'A ligar a câmara');
  } else if (detected) {
    setHandLabel('ok', count > 1 ? 'Duas mãos' : 'Mão detetada');
  } else {
    setHandLabel('none', 'Sem mão');
  }
}

/** Botão de som: alterna o estado e avisa o audio.js (F3), que é quem silencia de facto. */
function toggleSound() {
  state.muted = !state.muted;
  ui.hudSound.setAttribute('aria-pressed', String(state.muted));
  ui.hudSound.title = state.muted ? 'Ligar som' : 'Desligar som';
  emit(EV.AUDIO_TOGGLE, { muted: state.muted });
}

/** Botão do narrador: cala só a voz; os sons continuam (o botão de som cala tudo, voz incluída). */
function toggleNarrator() {
  state.narratorMuted = !state.narratorMuted;
  ui.hudVoice.setAttribute('aria-pressed', String(state.narratorMuted));
  ui.hudVoice.title = state.narratorMuted ? 'Ligar narrador' : 'Desligar narrador';
  emit(EV.NARRATOR_TOGGLE, { muted: state.narratorMuted });
}

/** O indicador de pausa só aparece a explorar: no quiz as órbitas param sempre, não é novidade. */
function updatePausedBadge() {
  ui.hudPaused.hidden = !state.paused || state.mode !== 'explore';
}

/**
 * Escape sai do modo atual ("controlo e liberdade"). O tutorial e a ajuda tratam primeiro da tecla
 * (onboarding.js marca-a com preventDefault quando a usa para se fecharem).
 * @param {KeyboardEvent} event
 */
function handleKey(event) {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (state.mode === 'quiz') setMode('explore');
  else if (state.mode === 'explore') setMode('menu');
}

// --- Ligações ---
ui.startButton.addEventListener('click', start);
ui.hudMenu.addEventListener('click', () => setMode('menu'));
ui.hudSound.addEventListener('click', toggleSound);
ui.hudVoice.addEventListener('click', toggleNarrator);
ui.hudPaused.addEventListener('click', () => emit(EV.ORBITS_TOGGLE, { paused: false }));
document.addEventListener('keydown', handleKey);
// O canvas só existe depois de a cena carregar.
const bindCanvas = () => {
  scene.canvas.addEventListener('pointerdown', handleCanvasDown);
  scene.canvas.addEventListener('pointerup', handleCanvasUp);
  scene.canvas.addEventListener('pointermove', handleCanvasMove);
  scene.canvas.addEventListener('wheel', handleWheel, { passive: false });
};
if (scene.hasLoaded) bindCanvas();
else scene.addEventListener('loaded', bindCanvas, { once: true });

on(EV.MODE_REQUEST, ({ mode }) => setMode(mode));
on(EV.VOICE_COMMAND, ({ command }) => {
  if (command === 'quiz' || command === 'explore') setMode(command);
});
on(EV.CAMERA_ERROR, handleCameraError);
on(EV.HAND_STATUS, handleHandStatus);
on(EV.ORBITS_STATE, ({ paused } = {}) => {
  state.paused = Boolean(paused);
  updatePausedBadge();
});
