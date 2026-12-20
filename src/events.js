/**
 * events.js — Fase 1 (Pessoa A) · ficheiro partilhado (alterações por acordo, ver AGENTS.md §1)
 * Barramento de eventos da aplicação: nomes de todos os eventos de docs/CONTRATOS.md §2 e os
 * helpers `emit`/`on`. Os módulos comunicam só por aqui, sem se importarem uns aos outros.
 * Emite: — (só transporta)
 * Consome: —
 */

/** Nomes dos eventos. Usar sempre `EV.X` em vez de strings soltas, para erros de escrita falharem cedo. */
export const EV = Object.freeze({
  // 2.1 Mãos (F2 — hand-tracking.js)
  HAND_STATUS: 'hand-status',
  HAND_MOVE: 'hand-move',
  HAND_PINCH_START: 'hand-pinch-start',
  HAND_PINCH_END: 'hand-pinch-end',
  HAND_ZOOM: 'hand-zoom',
  HAND_PALMS: 'hand-palms',
  CAMERA_ERROR: 'camera-error',

  // 2.2 Seleção e manipulação de planetas (F2 hand-cursor.js, F5 mobile-fallback.js)
  PLANET_HOVER: 'planet-hover',
  PLANET_GRAB: 'planet-grab',
  PLANET_RELEASE: 'planet-release',
  PLANET_SELECTED: 'planet-selected',
  PLANET_DESELECTED: 'planet-deselected',
  CAMERA_ZOOM: 'camera-zoom',

  // 2.3 Cena e modos (F1 — main.js, solar-system.js)
  APP_START: 'app-start',
  MODE_CHANGE: 'mode-change',
  MODE_REQUEST: 'mode-request',
  ORBITS_TOGGLE: 'orbits-toggle',
  ORBITS_STATE: 'orbits-state',
  PLANET_FOCUS: 'planet-focus',

  // 2.4 Quiz (F4 — quiz.js)
  QUIZ_QUESTION: 'quiz-question',
  QUIZ_ANSWER: 'quiz-answer',
  QUIZ_END: 'quiz-end',

  // 2.5 Áudio, narração e voz (F3, F5)
  NARRATE: 'narrate',
  NARRATION_STATE: 'narration-state',
  SFX: 'sfx',
  AUDIO_TOGGLE: 'audio-toggle',
  NARRATOR_TOGGLE: 'narrator-toggle',
  VOICE_COMMAND: 'voice-command',
});

/** @returns {HTMLElement & {hasLoaded: boolean, emit: Function}} a cena A-Frame */
function getScene() {
  const scene = document.querySelector('a-scene');
  if (!scene) throw new Error('events.js: <a-scene> não encontrada no documento.');
  return scene;
}

/**
 * `EV.X` inexistente dá `undefined`, e todos esses eventos passavam a chamar-se "undefined" e a
 * cruzar-se uns com os outros sem erro nenhum. Falha já, com o nome do problema.
 * @param {string} name
 */
function checkName(name) {
  if (typeof name !== 'string' || !name) throw new Error(`events.js: nome de evento inválido (${name}). Usa um nome de EV.`);
}

/**
 * Emite um evento na cena (sem bubbling, conforme CONTRATOS.md §1).
 * Se a cena ainda não terminou de carregar, o envio é adiado até ao `loaded`:
 * assim um módulo que arranca cedo não perde eventos para quem só subscreve depois.
 * @param {string} name   nome do evento (usar `EV.*`)
 * @param {Object} [detail={}] payload da tabela de CONTRATOS.md
 */
export function emit(name, detail = {}) {
  checkName(name);
  const scene = getScene();
  if (scene.hasLoaded) {
    scene.emit(name, detail, false);
  } else {
    scene.addEventListener('loaded', () => scene.emit(name, detail, false), { once: true });
  }
}

/**
 * Subscreve um evento da cena. O handler recebe só o payload (`event.detail`), não o evento DOM,
 * para que os módulos não dependam de detalhes do A-Frame.
 * @param {string} name   nome do evento (usar `EV.*`)
 * @param {(detail: Object) => void} handler
 * @returns {() => void} função que cancela a subscrição
 */
export function on(name, handler) {
  checkName(name);
  const scene = getScene();
  const listener = (event) => handler(event.detail);
  scene.addEventListener(name, listener);
  return () => scene.removeEventListener(name, listener);
}
