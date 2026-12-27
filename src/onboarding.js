/**
 * onboarding.js — Fase 5 (Pessoa A)
 * Tutorial curto depois de "Começar" e ajuda permanente no HUD (heurística "ajuda e documentação").
 *  - Tutorial: passos que só avançam quando o gesto é mesmo feito (aprende-se fazendo, não lendo).
 *    Há uma versão para as mãos, outra para o toque e outra para o rato. Cada uma aparece só na
 *    primeira visita ao site com esse input (fica guardado no browser) e pode ser saltada (botão ou
 *    duas mãos abertas); depois revê-se pela ajuda.
 *  - Botão "?" no HUD: cartão com todos os gestos do input em uso (e os comandos de voz, se houver),
 *    com a opção de rever o tutorial. A voz "ajuda" abre o mesmo cartão.
 * Emite: narrate, sfx
 * Consome: app-start, mode-change, camera-error, hand-status, hand-zoom, hand-palms, planet-hover,
 *          planet-selected, planet-grab, planet-release, camera-zoom, voice-command
 */
import { CONFIG } from './config.js';
import { EV, emit, on } from './events.js';

const T = CONFIG.onboarding;
const DONE_KEY = 'sistema-solar-tutorial-visto-'; // + 'hands' | 'touch' | 'mouse'

/**
 * Tutorial deste input já visto neste browser? Em `localStorage` e não na sessão: quem volta ao site
 * já sabe os gestos, e o "?" deixa revê-los. Com o armazenamento bloqueado (modo privado de alguns
 * browsers) o tutorial aparece sempre, o que é o mal menor.
 * @param {string} kind
 * @param {boolean} [mark] marcar como visto
 * @returns {boolean}
 */
function tutorialSeen(kind, mark = false) {
  try {
    if (mark) localStorage.setItem(DONE_KEY + kind, '1');
    return localStorage.getItem(DONE_KEY + kind) === '1';
  } catch {
    return false;
  }
}
const isTouchScreen = () => window.matchMedia('(pointer: coarse)').matches;

// --- Ilustrações dos gestos (SVG feito à mão, cor do texto; nada de imagens externas) -----------
const svg = (body) => `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
const PALM = '<path d="M20 58c-5-4-8-9-8-16v-9a3 3 0 0 1 6 0v5M18 38V16a3 3 0 0 1 6 0v18M24 34V11a3 3 0 0 1 6 0v23M30 34V13a3 3 0 0 1 6 0v22M36 35V19a3 3 0 0 1 6 0v19c0 11-6 20-16 20h-4"/>';
const PLANET = (x, y, r = 7) => `<circle class="fill" cx="${x}" cy="${y}" r="${r}"/>`;
const FINGER = (x, y) => `<circle class="fill" cx="${x}" cy="${y}" r="4.5"/>`;
const PHONE = '<rect x="16" y="6" width="32" height="52" rx="5"/><path d="M28 52h8"/>';
const MOUSE = '<rect x="20" y="12" width="24" height="40" rx="12"/><path d="M32 12v12"/>';
const ICONS = {
  raise: svg(`${PALM}<path class="move" d="M50 30v-14M45 21l5-5 5 5"/>`),
  point: svg(`<path d="M24 58c-6-3-10-9-10-16v-6a3 3 0 0 1 6 0M20 38v-6a3 3 0 0 1 6 0v4M26 34V12a3 3 0 0 1 6 0v22M32 34v-4a3 3 0 0 1 6 0v6M38 36v-2a3 3 0 0 1 6 0v6c0 10-6 18-16 18"/>${PLANET(48, 12)}<path class="move" d="M36 8l4 4"/>`),
  pinch: svg(`<path d="M14 50c4-10 10-16 18-18M32 32c2-6 0-12-6-16M32 32c6 0 12-2 16-8"/>${PLANET(46, 14, 6)}<circle class="move" cx="38" cy="22" r="11" fill="none"/>`),
  release: svg(`<path d="M14 50c4-10 10-16 18-18M32 32c-2-8-8-14-14-16M32 32c8-1 14-5 18-12"/>${PLANET(40, 50, 6)}<path class="move" d="M40 34v8M36 39l4 4 4-4"/>`),
  zoom: svg(`<path d="M6 44c3-6 7-9 12-10M18 34c1-4 0-8-4-10M18 34c4 0 7-2 9-5M58 44c-3-6-7-9-12-10M46 34c-1-4 0-8 4-10M46 34c-4 0-7-2-9-5"/><path class="move" d="M24 14H8M12 10l-4 4 4 4M40 14h16M52 10l4 4-4 4"/>`),
  look: svg(`${PHONE}<path class="move" d="M6 32c0-8 4-14 10-18M58 32c0-8-4-14-10-18M12 10l4 4-5 2M52 10l-4 4 5 2"/>`),
  mouseDrag: svg(`${MOUSE}<path class="move" d="M4 30h10M8 26l-4 4 4 4M60 30H50M56 26l4 4-4 4"/>`),
  wheel: svg(`${MOUSE}<path class="move" d="M32 4v6M29 7l3-3 3 3M32 30v-6M29 27l3 3 3-3"/>`),
  tap: svg(`${PHONE}${PLANET(32, 24, 6)}${FINGER(32, 24)}<circle class="move" cx="32" cy="24" r="11" fill="none"/>`),
  hold: svg(`${PHONE}${PLANET(32, 24, 6)}${FINGER(32, 24)}<circle class="move spin" cx="32" cy="24" r="12" fill="none" stroke-dasharray="50 26"/>`),
  drag: svg(`${PHONE}${FINGER(26, 38)}${PLANET(26, 38, 6)}<path class="move" d="M28 34l10-14M33 20h5v5"/>`),
  spread: svg(`${PHONE}${FINGER(26, 34)}${FINGER(38, 26)}<path class="move" d="M22 38l-4 4M42 22l4-4M17 37v6h6M47 23v-6h-6"/>`),
  click: svg(`${MOUSE}<path class="move" d="M10 16l5 4M8 28h6M54 16l-5 4M56 28h-6"/>`),
  palms: svg(`<g transform="translate(-6 0) scale(.6)">${PALM}</g><g transform="translate(70 0) scale(-.6 .6)">${PALM}</g><path class="move" d="M28 44h8"/>`),
};

/** Passos do tutorial, por input. `done` diz que evento (e com que condição) conclui o passo. */
const STEPS = {
  hands: [
    { icon: 'raise', text: 'Levanta uma mão em frente à câmara.', event: EV.HAND_STATUS, test: (d) => d.detected },
    { icon: 'point', text: 'Aponta com o indicador para a Terra.', event: EV.PLANET_HOVER, test: (d) => d.id === 'earth' },
    { icon: 'pinch', text: 'Junta o polegar e o indicador (pinça) para a agarrar.', event: EV.PLANET_GRAB },
    { icon: 'release', text: 'Abre os dedos para a largar.', event: EV.PLANET_RELEASE },
    { icon: 'zoom', text: 'Faz pinça com as duas mãos e afasta-as para aproximar.', event: EV.HAND_ZOOM, zoom: true },
  ],
  touch: [
    { icon: 'look', text: 'Roda o telemóvel ou arrasta o dedo para olhar à volta.', look: true },
    { icon: 'tap', text: 'Toca num planeta (ou no nome dele) para saberes mais.', event: EV.PLANET_SELECTED },
    { icon: 'hold', text: 'Toca num planeta e mantém o dedo para o agarrar.', event: EV.PLANET_GRAB },
    { icon: 'drag', text: 'Arrasta-o e levanta o dedo para o largar.', event: EV.PLANET_RELEASE },
    { icon: 'spread', text: 'Afasta dois dedos no ecrã para aproximar.', event: EV.CAMERA_ZOOM, zoom: true },
  ],
  mouse: [
    { icon: 'click', text: 'Clica num planeta (ou no nome dele) para saberes mais.', event: EV.PLANET_SELECTED },
    { icon: 'mouseDrag', text: 'Carrega no botão do rato e arrasta para olhar à volta.', look: true },
    { icon: 'wheel', text: 'Roda a roda do rato para aproximar ou afastar.', event: EV.CAMERA_ZOOM, zoom: true },
  ],
};

/** Conteúdo do cartão de ajuda, por input: [ícone, gesto, para que serve]. */
const HELP = {
  hands: [
    ['point', 'Apontar', 'move o cursor'],
    ['pinch', 'Pinça sobre um planeta', 'agarra-o e mostra a informação (no telemóvel, ao largar)'],
    ['release', 'Abrir os dedos', 'larga o planeta'],
    ['pinch', 'Pinça no vazio', 'fecha a informação'],
    ['zoom', 'Pinça com as duas mãos e afastar', 'aproxima (juntar afasta)'],
    ['palms', 'Duas mãos abertas e paradas', 'sai do quiz'],
  ],
  touch: [
    ['look', 'Rodar o telemóvel ou arrastar', 'olha à volta'],
    ['tap', 'Tocar num planeta ou no nome', 'mostra a informação'],
    ['hold', 'Tocar e manter', 'agarra o planeta (no quiz, arrasta-o até ao Sol)'],
    ['spread', 'Dois dedos a afastar', 'aproxima (juntar afasta)'],
  ],
  mouse: [
    ['click', 'Clicar num planeta ou no nome', 'mostra a informação (no quiz, envia-o para o Sol)'],
    ['mouseDrag', 'Arrastar com o rato', 'olha à volta'],
    ['wheel', 'Rodar a roda do rato', 'aproxima ou afasta'],
  ],
};

/** Comandos de voz e o que fazem: só o nome não chegava ("repete" o quê?). */
const VOICE_HELP = [
  ['«mostra Marte» ou só «Marte»', 'leva-te até ao planeta e mostra a informação'],
  ['«quiz»', 'começa o jogo de perguntas'],
  ['«explorar»', 'sai do quiz e volta a explorar'],
  ['«pausa» / «continua»', 'para os planetas ou põe-nos outra vez a andar'],
  ['«repete»', 'o narrador diz outra vez a última frase'],
  ['«ajuda»', 'abre esta ajuda'],
];

const state = {
  input: null,       // 'hands' | 'mobile' | 'mouse'
  mode: 'menu',
  due: false,        // falta mostrar o tutorial desde o último "Começar"
  steps: null,       // passos em curso (null = sem tutorial)
  index: 0,
  zoomSum: 0,        // zoom acumulado no passo do zoom
  lookFrom: null,    // orientação da câmara no início do passo de olhar à volta
  lookTimer: 0,
  nextTimer: 0,
};

const helpKind = () => (state.input === 'hands' ? 'hands' : state.input === 'mobile' ? 'touch' : 'mouse');

// --- Interface ----------------------------------------------------------------------------------

const ui = document.getElementById('ui');

const card = document.createElement('section');
card.id = 'tutorial';
card.className = 'guide-card';
card.hidden = true;
card.setAttribute('aria-live', 'polite');
card.innerHTML = `
  <p class="guide-count"></p>
  <div class="guide-icon"></div>
  <p class="guide-text"></p>
  <p class="guide-hint" hidden>Ou mostra as duas mãos abertas para saltar.</p>
  <button class="btn-secondary guide-skip" type="button">Saltar tutorial</button>`;
ui.append(card);
const $card = (sel) => card.querySelector(sel);
$card('.guide-skip').addEventListener('click', skip);

const help = document.createElement('section');
help.id = 'help';
help.className = 'guide-card help-card';
help.hidden = true;
help.setAttribute('role', 'dialog');
help.setAttribute('aria-labelledby', 'help-title');
ui.append(help);

const helpButton = document.createElement('button');
helpButton.id = 'hud-help';
helpButton.type = 'button';
helpButton.className = 'hud-btn hud-icon';
helpButton.title = 'Ajuda: como explorar';
helpButton.setAttribute('aria-label', helpButton.title);
helpButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.6.300-1 .9-1 1.600v.6"/><circle class="fill" cx="12" cy="17" r="1"/></svg>';
helpButton.addEventListener('click', () => (help.hidden ? openHelp() : closeHelp()));
document.querySelector('#hud .hud-space')?.after(helpButton);

// --- Tutorial -----------------------------------------------------------------------------------

/**
 * Começa o tutorial do input atual (mãos, toque ou rato).
 * @param {boolean} [force] mesmo que já tenha sido visto neste browser (botão "Rever o tutorial")
 */
function start(force = false) {
  const kind = helpKind();
  const steps = STEPS[kind];
  if (!steps || state.mode !== 'explore') return;
  if (!force && tutorialSeen(kind)) return;
  tutorialSeen(kind, true);
  closeHelp();
  state.steps = steps;
  $card('.guide-hint').hidden = state.input !== 'hands';
  card.hidden = false;
  showStep(0);
}

/** @param {number} index */
function showStep(index) {
  clearTimeout(state.nextTimer);
  clearInterval(state.lookTimer);
  state.index = index;
  state.zoomSum = 0;
  const step = state.steps[index];
  card.classList.remove('is-done');
  $card('.guide-count').textContent = `Passo ${index + 1} de ${state.steps.length}`;
  $card('.guide-icon').innerHTML = ICONS[step.icon];
  $card('.guide-text').textContent = step.text;
  emit(EV.NARRATE, { text: step.text });
  if (step.look) watchLook();
}

/**
 * Passo de olhar à volta: não há evento para isso, por isso compara-se a orientação da câmara
 * (giroscópio ou dedo) com a do início do passo, umas vezes por segundo.
 */
function watchLook() {
  const camera = document.getElementById('camera')?.object3D;
  if (!camera) return;
  state.lookFrom = camera.quaternion.clone();
  state.lookTimer = setInterval(() => {
    if (camera.quaternion.angleTo(state.lookFrom) > T.lookAngle) complete();
  }, 200);
}

/** O gesto do passo foi feito: mostra-o como feito e passa ao seguinte. */
function complete() {
  if (!state.steps || card.classList.contains('is-done')) return;
  clearInterval(state.lookTimer);
  card.classList.add('is-done');
  emit(EV.SFX, { name: 'click' });
  const next = state.index + 1;
  state.nextTimer = setTimeout(() => (next < state.steps.length ? showStep(next) : finish(true)), T.stepPauseMs);
}

/**
 * Fecha o tutorial.
 * @param {boolean} completed chegou ao fim (mostra um "pronto" antes de desaparecer)
 */
function finish(completed) {
  clearTimeout(state.nextTimer);
  clearInterval(state.lookTimer);
  state.steps = null;
  if (!completed) {
    card.hidden = true;
    return;
  }
  const text = 'Pronto! Carrega no ? em cima para rever os gestos.';
  $card('.guide-count').textContent = 'Tutorial concluído';
  $card('.guide-text').textContent = text;
  emit(EV.NARRATE, { text: 'Pronto! Já sabes explorar o Sistema Solar.' });
  state.nextTimer = setTimeout(() => { card.hidden = true; }, T.doneMs);
}

/** O utilizador saltou o tutorial: fecha-o e cala a instrução que estivesse a ser lida. */
function skip() {
  finish(false);
  emit(EV.NARRATE, { text: '', priority: 'high' });
}

/**
 * Evento que pode concluir o passo atual.
 * @param {string} event
 * @param {Object} detail
 */
function onEvent(event, detail = {}) {
  const step = state.steps?.[state.index];
  if (!step || step.event !== event || card.classList.contains('is-done')) return;
  if (step.test && !step.test(detail)) return;
  if (step.zoom) {
    // Um bocadinho de zoom não chega: tem de se perceber o efeito.
    state.zoomSum += Math.abs(detail.delta ?? 0);
    if (state.zoomSum < T.zoomToComplete) return;
  }
  complete();
}

// --- Ajuda --------------------------------------------------------------------------------------

/** Abre o cartão de ajuda com os gestos do input atual (e a voz, se o browser a tiver). */
function openHelp() {
  const rows = HELP[helpKind()].map(([icon, gesture, effect]) =>
    `<li><span class="guide-icon">${ICONS[icon]}</span><span><strong>${gesture}</strong> ${effect}</span></li>`).join('');
  const voice = document.getElementById('hud-mic')
    ? `<h3>Comandos de voz</h3><p>Liga o microfone (🎤 em cima) e diz:</p>
       <dl class="help-voice">${VOICE_HELP.map(([say, does]) => `<dt>${say}</dt><dd>${does}</dd>`).join('')}</dl>`
    : '';
  // No quiz não: o tutorial é do modo explorar e obrigava a perder a ronda.
  const replay = state.mode === 'explore'
    ? '<button class="btn-secondary help-replay" type="button">Rever o tutorial</button>' : '';
  help.innerHTML = `<h2 id="help-title">Como explorar</h2><ul class="help-list">${rows}</ul>${voice}
    <div class="help-actions">${replay}<button class="btn-primary help-close" type="button">Fechar</button></div>`;
  help.querySelector('.help-close').addEventListener('click', closeHelp);
  help.querySelector('.help-replay')?.addEventListener('click', () => start(true));
  finish(false); // também tira o "Pronto!" que ainda esteja à vista
  help.hidden = false;
  helpButton.setAttribute('aria-expanded', 'true');
  // Foco no "Fechar" (teclado e leitores de ecrã), mas sem o browser descer até ele: a ajuda lê-se de cima.
  help.querySelector('.help-close').focus({ preventScroll: true });
  help.scrollTop = 0;
}

function closeHelp() {
  help.hidden = true;
  helpButton.setAttribute('aria-expanded', 'false');
}

// --- Ligações -----------------------------------------------------------------------------------

on(EV.APP_START, ({ input } = {}) => { state.input = input; state.due = true; });
on(EV.MODE_CHANGE, ({ mode } = {}) => {
  state.mode = mode;
  if (mode !== 'explore') finish(false); // o tutorial é do modo explorar
  closeHelp(); // o conteúdo da ajuda depende do modo
  // "Começar pelo quiz" passa por explorar só por um instante: espera-se pelo fim do clique, senão o
  // tutorial ficava marcado como visto sem ninguém o ver. Assim aparece ao sair do quiz.
  queueMicrotask(() => {
    if (state.mode !== 'explore' || !state.due) return;
    state.due = false;
    start();
  });
});
// Câmara falhou: o main.js passa a toque (ecrã tátil) ou rato. O tutorial das mãos deixa de servir.
on(EV.CAMERA_ERROR, () => {
  const wasHands = state.input === 'hands';
  state.input = isTouchScreen() ? 'mobile' : 'mouse';
  if (!state.steps) return;
  // O das mãos não chegou a ser feito: volta a aparecer quando a câmara funcionar.
  if (wasHands) try { localStorage.removeItem(`${DONE_KEY}hands`); } catch { /* sem armazenamento */ }
  finish(false);
  start(); // o do novo input, se ainda não tiver sido visto
});
on(EV.HAND_PALMS, ({ done } = {}) => { if (done && state.steps && state.mode === 'explore') skip(); });
on(EV.VOICE_COMMAND, ({ command } = {}) => { if (command === 'help' && state.mode !== 'menu') openHelp(); });
for (const event of [EV.HAND_STATUS, EV.PLANET_HOVER, EV.PLANET_SELECTED, EV.PLANET_GRAB, EV.PLANET_RELEASE, EV.HAND_ZOOM, EV.CAMERA_ZOOM]) {
  on(event, (detail) => onEvent(event, detail));
}
// Escape fecha primeiro a ajuda ou o tutorial; só depois (main.js) sai do modo. Fase de captura e
// preventDefault para o main.js saber que a tecla já foi usada.
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!help.hidden) closeHelp();
  else if (state.steps) skip();
  else return;
  e.preventDefault();
}, { capture: true });
