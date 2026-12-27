/**
 * voice-commands.js — Fase 5 (Pessoa A)
 * Comandos de voz em PT-PT com o reconhecimento de fala do browser (Chrome, Edge, Safari).
 * Um botão 🎤 no HUD liga e desliga o microfone: nunca fica a ouvir sem o utilizador saber, e desliga-se
 * ao voltar ao menu. A última frase ouvida aparece por baixo do HUD, para se perceber o que foi entendido.
 *
 * Gramática por palavras-chave, sem acentos nem maiúsculas:
 *   "mostra / vai para / leva-me a <planeta>" ou só "<planeta>" → planet-focus + planet-selected (só a explorar)
 *   "quiz / jogo / jogar" → quiz · "explorar" → explore · "pausa / parar" → pause · "continua / retoma" → resume
 *   "repete" → repeat · "ajuda" → help
 * Emite: voice-command, planet-focus, planet-selected (source 'voice'), orbits-toggle
 * Consome: mode-change, narration-state
 *
 * Num browser sem reconhecimento de fala (Firefox) o botão nem aparece e nada dá erro.
 */
import { CONFIG } from './config.js';
import { EV, emit, on } from './events.js';
import { PLANETS } from './planets-data.js';

const V = CONFIG.voice;
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

/** Minúsculas e sem acentos: "Vénus" e "venus" valem o mesmo, diga o reconhecedor o que disser. */
const normalize = (text) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/** Nomes de cada planeta como podem ser ditos ou ouvidos ("netuno" é a grafia brasileira). */
const PLANET_WORDS = PLANETS.map(({ id, nome }) => ({ id, words: [normalize(nome)] }));
PLANET_WORDS.find((p) => p.id === 'neptune')?.words.push('netuno');

/** Palavras-chave de cada comando, por ordem de prioridade (o planeta vem antes: "mostra o sol"). */
const COMMANDS = [
  { command: 'quiz', words: ['quiz', 'quis', 'jogo', 'jogar'] },
  { command: 'explore', words: ['explorar', 'explora'] },
  // Sem "para": é preposição ("vai para Marte") e aparece em qualquer frase do narrador.
  { command: 'pause', words: ['pausa', 'parar'] },
  { command: 'resume', words: ['continua', 'continuar', 'retoma', 'retomar', 'anda'] },
  { command: 'repeat', words: ['repete', 'repetir', 'outra vez'] },
  { command: 'help', words: ['ajuda', 'ajudar', 'comandos'] },
];

/**
 * Traduz uma frase num comando do contrato (`voice-command`).
 * @param {string} phrase frase reconhecida
 * @returns {{command: string, planetId?: string}|null}
 */
export function parseCommand(phrase) {
  const text = ` ${normalize(phrase).replace(/[^a-z0-9 ]/g, ' ')} `;
  const has = (word) => text.includes(` ${word} `);
  const planet = PLANET_WORDS.find((p) => p.words.some(has));
  if (planet) return { command: 'show', planetId: planet.id };
  const found = COMMANDS.find((c) => c.words.some(has));
  return found ? { command: found.command } : null;
}

const state = {
  mode: 'menu',
  listening: false,     // o utilizador ligou o microfone
  speaking: false,      // o narrador está a falar: o microfone também o ouve a ele
  spokeAt: -Infinity,   // quando o narrador se calou pela última vez
  /** @type {SpeechRecognition|null} */
  recognition: null,
};

let button = null;
let heard = null;
let heardTimer = 0;

/**
 * Mostra a frase ouvida (ou um erro) por baixo do HUD durante `V.heardMs`.
 * @param {string} text
 * @param {boolean} [problem] mensagem de erro (outra cor)
 */
function showHeard(text, problem = false) {
  heard.textContent = text;
  heard.classList.toggle('is-problem', problem);
  heard.hidden = false;
  clearTimeout(heardTimer);
  heardTimer = setTimeout(() => { heard.hidden = true; }, problem ? V.problemMs : V.heardMs);
}

/** Atualiza o botão: estado (aria-pressed) e texto de ajuda. */
function renderButton() {
  button.setAttribute('aria-pressed', String(state.listening));
  button.title = state.listening ? 'Desligar microfone' : 'Ligar microfone (comandos de voz)';
  button.setAttribute('aria-label', button.title);
}

/**
 * Executa um comando reconhecido: anuncia-o e trata dos que não têm dono noutro módulo.
 * "quiz"/"explorar" são do main.js, "repete" do narrador e "ajuda" do tutorial (onboarding.js).
 * @param {{command: string, planetId?: string}} cmd
 */
function run(cmd) {
  if (cmd.command === 'show') {
    // No quiz levar a câmara a um planeta tirava o portal de vista (e dava pistas).
    if (state.mode !== 'explore') return;
    emit(EV.PLANET_FOCUS, { id: cmd.planetId });
    emit(EV.PLANET_SELECTED, { id: cmd.planetId, source: 'voice' });
  } else if (cmd.command === 'pause' || cmd.command === 'resume') {
    if (state.mode !== 'explore') return; // no quiz as órbitas estão paradas de propósito
    emit(EV.ORBITS_TOGGLE, { paused: cmd.command === 'pause' });
  }
  emit(EV.VOICE_COMMAND, cmd);
}

/** @param {SpeechRecognitionEvent} event */
function handleResult(event) {
  const result = event.results[event.results.length - 1];
  if (!result?.isFinal) return;
  const phrase = result[0].transcript.trim();
  if (!phrase) return;
  const cmd = parseCommand(phrase);
  // Com o narrador a falar, o microfone apanha-o: ele diz nomes de planetas a toda a hora, por isso
  // nessa altura só valem os outros comandos (pausa, quiz, ajuda…), e frases soltas não dão aviso.
  // O resultado chega depois da frase, muitas vezes já com ele calado: daí a folga de `echoMs`.
  const echo = state.speaking || performance.now() - state.spokeAt < V.echoMs;
  if (echo && (!cmd || cmd.command === 'show')) return;
  if (cmd) {
    showHeard(`🎤 «${phrase}»`);
    run(cmd);
  } else {
    showHeard(`🎤 Não percebi «${phrase}». Diz «ajuda» para ver os comandos.`);
  }
}

/** Mensagens dos erros que o utilizador consegue resolver, em PT-PT e com o que fazer. */
const ERRORS = {
  'not-allowed': 'Sem acesso ao microfone. Autoriza o microfone nas definições do browser (a página tem de estar em https://).',
  'service-not-allowed': 'Este browser não deixa usar o reconhecimento de voz. Experimenta o Chrome.',
  'language-not-supported': 'Este browser não reconhece português de Portugal. Experimenta o Chrome.',
  'audio-capture': 'Não foi encontrado nenhum microfone. Liga um e tenta outra vez.',
  'network': 'O reconhecimento de voz precisa de internet. Verifica a ligação e tenta outra vez.',
};

/** @param {SpeechRecognitionErrorEvent} event */
function handleError(event) {
  // "no-speech" e "aborted" são normais (silêncio, ou fomos nós a parar): o `end` volta a ligar.
  const message = ERRORS[event.error];
  if (!message) return;
  setListening(false);
  showHeard(message, true);
}

/**
 * Liga ou desliga o microfone. O Chrome para o reconhecimento sozinho após uns segundos de silêncio;
 * enquanto o utilizador o quiser ligado, o `end` recomeça-o.
 * @param {boolean} on
 */
function setListening(on) {
  if (on === state.listening) return;
  state.listening = on;
  renderButton();
  if (on) {
    try {
      state.recognition.start();
      showHeard('🎤 A ouvir. Experimenta «mostra Marte» ou «ajuda».');
    } catch {
      // Já estava a arrancar (cliques seguidos): não faz mal.
    }
  } else {
    state.recognition.abort();
  }
}

/** Cria o reconhecedor, o botão no HUD e a linha da última frase ouvida. */
function setup() {
  const recognition = new Recognition();
  recognition.lang = 'pt-PT';
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.addEventListener('result', handleResult);
  recognition.addEventListener('error', handleError);
  recognition.addEventListener('end', () => {
    if (!state.listening) return;
    try { recognition.start(); } catch { setListening(false); }
  });
  state.recognition = recognition;

  // Botão criado aqui (e não no index.html) para não existir em browsers sem reconhecimento de voz.
  button = document.createElement('button');
  button.id = 'hud-mic';
  button.type = 'button';
  button.className = 'hud-btn hud-icon';
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/>'
    + '<path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7"/></svg>';
  button.addEventListener('click', () => setListening(!state.listening));
  const hud = document.getElementById('hud');
  hud.insertBefore(button, document.getElementById('hud-voice') ?? document.getElementById('hud-sound'));
  renderButton();

  heard = document.createElement('p');
  heard.id = 'voice-heard';
  heard.className = 'notice';
  heard.setAttribute('role', 'status');
  heard.setAttribute('aria-live', 'polite');
  heard.hidden = true;
  document.getElementById('ui').append(heard);
}

if (Recognition) {
  setup();
  on(EV.MODE_CHANGE, ({ mode } = {}) => {
    state.mode = mode;
    // No menu o HUD desaparece: o microfone não pode ficar ligado sem se ver.
    if (mode === 'menu') {
      setListening(false);
      heard.hidden = true;
    }
  });
  on(EV.NARRATION_STATE, ({ speaking } = {}) => {
    state.speaking = Boolean(speaking);
    if (!speaking) state.spokeAt = performance.now();
  });
}
