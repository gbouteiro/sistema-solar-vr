/**
 * main.js — Fase 1 (Pessoa A)
 * Arranque da aplicação e máquina de modos `menu → explore ⇄ quiz`.
 * É o único módulo que muda de modo: os outros pedem com `mode-request` e todos ouvem `mode-change`.
 * Inclui o fallback de debug com rato (clicar num planeta → planet-selected).
 * Também liga o HUD: indicador da mão e botão de som.
 * Emite: app-start, mode-change, planet-selected (source 'mouse'), audio-toggle
 * Consome: mode-request, voice-command (quiz/explore), camera-error, hand-status
 */
import { EV, emit, on } from './events.js';

/** Modos válidos e o texto que o HUD mostra para cada um. */
const MODE_LABELS = { menu: 'Menu', explore: 'Explorar', quiz: 'Quiz' };

/** Quanto tempo a mensagem de erro fica visível (ms). Longa: o visitante pode estar longe do ecrã. */
const TOAST_MS = 8000;

/** Mensagens de erro de câmara em PT-PT, sempre com o que fazer a seguir (AGENTS.md §2). */
const CAMERA_ERROR_MESSAGES = {
  'denied': 'Não foi possível aceder à câmara porque a permissão foi recusada. Autoriza a câmara nas definições do browser e recarrega a página.',
  'not-found': 'Não foi encontrada nenhuma câmara. Liga uma webcam e recarrega a página.',
  'model-failed': 'Não foi possível carregar o reconhecimento de mãos. Verifica a ligação à internet e recarrega a página.',
  'other': 'Ocorreu um erro ao iniciar a câmara. Recarrega a página para tentar de novo.',
};
const FALLBACK_HINT = ' Entretanto, podes continuar com o rato ou o toque.';

const state = {
  mode: 'menu',
  /** @type {'hands'|'mobile'|'mouse'|null} input em uso; muda para 'mouse' se a câmara falhar */
  input: null,
  muted: false,
};

const ui = {
  startScreen: document.getElementById('start-screen'),
  startButton: document.getElementById('start-button'),
  hud: document.getElementById('hud'),
  hudMode: document.getElementById('hud-mode'),
  hudMenu: document.getElementById('hud-menu'),
  hudHand: document.getElementById('hud-hand'),
  hudSound: document.getElementById('hud-sound'),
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
  setMouseFallback(state.input === 'mouse');
  // O indicador da mão só faz sentido com a webcam; sem ela seria um "sem mão" permanente e confuso.
  ui.hudHand.hidden = state.input !== 'hands';
  emit(EV.APP_START, { input: state.input });
  setMode('explore');
}

// --- Fallback de debug com rato -------------------------------------------------------------
// Permite testar a app sem webcam: clicar num planeta emite `planet-selected {source:'mouse'}`,
// o mesmo evento que a mão (F2) e o toque (F5) emitem. Só fica ativo com input 'mouse' para não
// duplicar seleções com o cursor da mão ou com o toque do telemóvel.

const scene = document.querySelector('a-scene');

/**
 * Liga/desliga o cursor de rato do A-Frame (raycast a partir do ponteiro, só contra `.interactable`).
 * @param {boolean} enabled
 */
function setMouseFallback(enabled) {
  if (enabled) {
    scene.setAttribute('raycaster', 'objects: .interactable');
    scene.setAttribute('cursor', 'rayOrigin: mouse');
  } else {
    scene.removeAttribute('cursor');
    scene.removeAttribute('raycaster');
  }
}

/**
 * O componente `cursor` emite `click` na entidade atingida e o evento sobe até à cena, por isso
 * basta um listener aqui (os planetas podem ser criados depois, pela F1.4).
 * @param {Event} event
 */
function handleSceneClick(event) {
  const planetId = event.target?.dataset?.planetId;
  if (state.input !== 'mouse' || state.mode === 'menu' || !planetId) return;
  emit(EV.PLANET_SELECTED, { id: planetId, source: 'mouse' });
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
 * Câmara/modelo falhou: avisa o visitante e passa a toque (ecrã tátil) ou a rato. Num telemóvel o
 * cursor de rato do A-Frame também responde a toques e duplicaria as seleções do toque da F5, por
 * isso só se liga no computador. A F5 (mobile-fallback) também ouve `camera-error` e liga-se
 * sozinha, por isso aqui não reemitimos `app-start`.
 * @param {{reason?: string, message?: string}} detail
 */
function handleCameraError({ reason } = {}) {
  state.input = pointerInput();
  setMouseFallback(state.input === 'mouse');
  ui.hudHand.hidden = true;
  showToast((CAMERA_ERROR_MESSAGES[reason] ?? CAMERA_ERROR_MESSAGES.other) + FALLBACK_HINT);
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

// --- Ligações ---
ui.startButton.addEventListener('click', start);
ui.hudMenu.addEventListener('click', () => setMode('menu'));
ui.hudSound.addEventListener('click', toggleSound);
scene.addEventListener('click', handleSceneClick);

on(EV.MODE_REQUEST, ({ mode }) => setMode(mode));
on(EV.VOICE_COMMAND, ({ command }) => {
  if (command === 'quiz' || command === 'explore') setMode(command);
});
on(EV.CAMERA_ERROR, handleCameraError);
on(EV.HAND_STATUS, handleHandStatus);
