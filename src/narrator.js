/**
 * narrator.js — Fase 3 (Pessoa A)
 * Narração com a voz sintetizada do browser (`speechSynthesis`), em português de Portugal.
 * Fala os textos pedidos por outros módulos (`narrate`), um facto do planeta escolhido no modo
 * explorar, as perguntas do quiz, e repete a última frase com o comando de voz "repetir".
 * Nada fala antes do "Começar" nem com o som desligado.
 * Emite: narration-state
 * Consome: app-start, mode-change, audio-toggle, narrator-toggle, narrate, planet-selected, quiz-question, voice-command
 */
import { EV, emit, on } from './events.js';
import { CONFIG } from './config.js';
import { byId } from './planets-data.js';

const N = CONFIG.narrator;
const synth = window.speechSynthesis;

const state = {
  started: false,
  /** som todo desligado (botão de som) */
  muted: false,
  /** só a voz desligada (botão do narrador) */
  voiceMuted: false,
  mode: 'menu',
  /** @type {SpeechSynthesisVoice|null} */
  voice: null,
  /** última frase dita, para o comando "repetir" */
  lastText: '',
  /** @type {Set<SpeechSynthesisUtterance>} frases em fila ou a ser ditas (ver `track`) */
  pending: new Set(),
  /** índice do último facto dito por planeta, para não repetir o mesmo seguido */
  lastFact: {},
  /** o aviso de voz alternativa só aparece uma vez */
  warned: false,
};

const notice = document.getElementById('narrator-notice');

/**
 * Escolhe a melhor voz disponível: pt-PT (de preferência uma "natural"/online, que soam muito melhor),
 * depois pt-BR, depois qualquer português, por fim a pré-definida do sistema.
 * @returns {{voice: SpeechSynthesisVoice|null, kind: 'pt-PT'|'pt-BR'|'pt'|'default'}}
 */
function pickVoice() {
  const voices = synth.getVoices();
  // Alguns sistemas usam "pt_PT" em vez de "pt-PT".
  const lang = (v) => v.lang.replace('_', '-').toLowerCase();
  const natural = (v) => /natural|online|neural/i.test(v.name);
  const ptPT = voices.filter((v) => lang(v) === 'pt-pt');
  if (ptPT.length) return { voice: ptPT.find(natural) ?? ptPT[0], kind: 'pt-PT' };
  const ptBR = voices.filter((v) => lang(v) === 'pt-br');
  if (ptBR.length) return { voice: ptBR.find(natural) ?? ptBR[0], kind: 'pt-BR' };
  const pt = voices.find((v) => lang(v).startsWith('pt'));
  if (pt) return { voice: pt, kind: 'pt' };
  return { voice: null, kind: 'default' };
}

/**
 * Atualiza a voz escolhida. As vozes chegam de forma assíncrona (no Chrome `getVoices()` começa
 * vazio e só se preenche no `voiceschanged`), por isso isto corre no arranque e em cada alteração.
 */
function updateVoice() {
  const { voice, kind } = pickVoice();
  state.voice = voice;
  // Só se avisa depois do "Começar" (antes o HUD não está visível) e quando já há vozes carregadas:
  // uma lista vazia é só o browser ainda a carregar, não falta de voz portuguesa.
  if (!state.started || state.warned || kind === 'pt-PT' || !synth.getVoices().length) return;
  state.warned = true;
  const messages = {
    'pt-BR': 'Não foi encontrada uma voz em português de Portugal: a narração vai usar português do Brasil.',
    'pt': 'Não foi encontrada uma voz em português de Portugal: a narração vai usar outra voz portuguesa.',
    'default': 'Não foi encontrada uma voz portuguesa neste browser: a narração vai usar a voz pré-definida. Experimenta o Chrome ou o Edge.',
  };
  showNotice(messages[kind]);
}

/**
 * Mostra o aviso de voz no ecrã durante uns segundos.
 * @param {string} text
 */
function showNotice(text) {
  if (!notice) return;
  notice.textContent = text;
  notice.hidden = false;
  setTimeout(() => { notice.hidden = true; }, N.noticeMs);
}

/**
 * Junta ou tira uma frase do conjunto das pendentes e emite `narration-state` só quando passa de
 * calado a falar ou o contrário. Um conjunto (e não um booleano) porque `cancel()` termina várias
 * frases de uma vez, cada uma com o seu `end`/`error`, e esses eventos chegam depois de a frase
 * seguinte já ter começado.
 * @param {SpeechSynthesisUtterance|null} utterance  null = esquecer todas
 * @param {boolean} active
 */
function track(utterance, active) {
  const wasSpeaking = state.pending.size > 0;
  if (!utterance) state.pending.clear();
  else if (active) state.pending.add(utterance);
  else state.pending.delete(utterance);
  const speaking = state.pending.size > 0;
  if (speaking !== wasSpeaking) emit(EV.NARRATION_STATE, { speaking });
}

/**
 * Diz um texto. Prioridade `high` interrompe o que estiver a ser dito (e a fila); `normal` entra
 * na fila do browser e espera pela vez. `high` sem texto só cala o que estiver a ser dito.
 * @param {string} text
 * @param {'high'|'normal'} [priority='normal']
 */
function speak(text, priority = 'normal') {
  if (!text && priority === 'high') stop();
  if (!synth || !state.started || state.muted || state.voiceMuted || !text) return;
  if (priority === 'high') synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = state.voice?.lang ?? 'pt-PT';
  if (state.voice) utterance.voice = state.voice;
  utterance.rate = N.rate;
  utterance.pitch = N.pitch;
  // `end` e `error` (o `cancel()` dá "interrupted") contam ambos como frase terminada.
  utterance.onend = () => track(utterance, false);
  utterance.onerror = () => track(utterance, false);
  track(utterance, true);
  state.lastText = text;
  synth.speak(utterance);
}

/** Cala tudo já (som desligado, voltar ao menu). */
function stop() {
  if (!synth) return;
  synth.cancel();
  // Alguns browsers não disparam `end` nas frases que ainda estavam em fila: não ficar "a falar".
  track(null, false);
}

/**
 * Escolhe um facto do planeta ao acaso, diferente do último que foi dito sobre ele.
 * @param {import('./planets-data.js').Planet} planet
 * @returns {string}
 */
function randomFact(planet) {
  const { factos } = planet;
  let i = Math.floor(Math.random() * factos.length);
  if (factos.length > 1 && i === state.lastFact[planet.id]) i = (i + 1) % factos.length;
  state.lastFact[planet.id] = i;
  return factos[i];
}

/**
 * No modo explorar, escolher um planeta diz o nome e um facto. Prioridade alta: selecionar vários
 * planetas seguidos interrompe o anterior em vez de acumular uma fila de vozes.
 * @param {{id?: string}} detail
 */
function handlePlanetSelected({ id } = {}) {
  const planet = byId(id);
  if (state.mode !== 'explore' || !planet) return;
  speak(`${planet.nome}. ${randomFact(planet)}`, 'high');
}

// --- Ligações ---
if (!synth) {
  console.warn('narrator.js: este browser não suporta speechSynthesis; a aplicação continua sem narração.');
} else {
  updateVoice();
  synth.addEventListener('voiceschanged', updateVoice);
}

on(EV.APP_START, () => {
  state.started = true;
  updateVoice();
});
on(EV.MODE_CHANGE, ({ mode, previous } = {}) => {
  state.mode = mode;
  // Ao sair do quiz, a pergunta ou a explicação a meio já não interessa.
  if (mode === 'menu' || previous === 'quiz') stop();
});
on(EV.AUDIO_TOGGLE, ({ muted } = {}) => {
  state.muted = typeof muted === 'boolean' ? muted : !state.muted;
  if (state.muted) stop();
});
on(EV.NARRATOR_TOGGLE, ({ muted } = {}) => {
  state.voiceMuted = typeof muted === 'boolean' ? muted : !state.voiceMuted;
  if (state.voiceMuted) stop();
});
on(EV.NARRATE, ({ text, priority } = {}) => speak(text, priority));
on(EV.PLANET_SELECTED, handlePlanetSelected);
// Uma pergunta nova substitui a anterior: não faz sentido acabar de ler a que já passou.
on(EV.QUIZ_QUESTION, ({ text } = {}) => speak(text, 'high'));
on(EV.VOICE_COMMAND, ({ command } = {}) => {
  if (command === 'repeat') speak(state.lastText, 'high');
});
