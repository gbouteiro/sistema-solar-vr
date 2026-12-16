/**
 * audio.js — Fase 3 (Pessoa A)
 * Motor de áudio com tone.js (global `Tone`, carregado por <script> no index.html): cadeia master,
 * ambiente espacial gerado em tempo real e botão de silenciar.
 * Nada toca antes do "Começar": o contexto de áudio só é criado no `app-start`, que vem de um clique
 * (política de autoplay dos browsers).
 * Emite: —
 * Consome: app-start, audio-toggle
 */
import { EV, on } from './events.js';
import { CONFIG } from './config.js';

const A = CONFIG.audio;

const state = {
  /** true depois de Tone.start() e de a cadeia estar montada */
  ready: false,
  /** o botão de som pode ser usado antes de o áudio arrancar; guardamos para aplicar depois */
  muted: false,
};

/** Nós de áudio partilhados, criados em `init()`. */
const nodes = {
  /** @type {Tone.Volume} entrada comum de todos os sons */
  master: null,
  /** @type {Tone.Volume} volume do ambiente (fade in e, na 3.4, ducking) */
  ambient: null,
};

/**
 * Monta a cadeia master: tudo → Volume → Limiter → altifalantes. O limitador é a rede de segurança
 * para quando ambiente, som de planeta e efeitos coincidem.
 */
function buildMaster() {
  const limiter = new Tone.Limiter(A.limiterDb).toDestination();
  nodes.master = new Tone.Volume(A.masterVolume).connect(limiter);
  nodes.master.mute = state.muted;
}

/**
 * Ambiente espacial ("drone"): três osciladores ligeiramente desafinados entre si criam batimentos
 * lentos (som que "ondula"); um passa-baixo movido por um LFO muito lento muda o brilho ao longo do
 * tempo e uma reverberação longa dá a sensação de espaço. Volume baixo e fade in, nunca um corte.
 * @returns {Promise<void>}
 */
async function buildAmbient() {
  // O impulso da reverberação é gerado de forma assíncrona: ligar antes de estar pronto dá silêncio.
  const reverb = new Tone.Reverb({ decay: A.reverbDecayS, wet: 0.7 });
  await reverb.ready;

  nodes.ambient = new Tone.Volume(-Infinity).connect(nodes.master);
  reverb.connect(nodes.ambient);

  const filter = new Tone.Filter({ type: 'lowpass', frequency: A.ambientFilterMin, Q: 1 }).connect(reverb);
  new Tone.LFO({ frequency: A.ambientLfoHz, min: A.ambientFilterMin, max: A.ambientFilterMax })
    .connect(filter.frequency)
    .start();

  // Lá1 (55 Hz) + Lá1 desafinado 7 cents + Mi2: quinta aberta, sem terceira → nem alegre nem triste.
  const voices = [
    { note: 'A1', detune: 0, type: 'sawtooth' },
    { note: 'A1', detune: 7, type: 'sawtooth' },
    { note: 'E2', detune: -5, type: 'triangle' },
  ];
  for (const v of voices) {
    new Tone.Oscillator({ frequency: v.note, detune: v.detune, type: v.type, volume: -8 })
      .connect(filter)
      .start();
  }

  nodes.ambient.volume.rampTo(A.ambientVolume, A.ambientFadeS);
}

/**
 * Arranca o áudio. Tem de ser chamado dentro do gesto do utilizador (o `app-start` é emitido de forma
 * síncrona no clique de "Começar"), senão o browser deixa o contexto suspenso.
 */
async function init() {
  if (state.ready) return;
  if (typeof Tone === 'undefined') {
    console.error('audio.js: tone.js não carregou; a aplicação continua sem som.');
    return;
  }
  try {
    await Tone.start();
    buildMaster();
    await buildAmbient();
    state.ready = true;
  } catch (err) {
    console.error('audio.js: não foi possível iniciar o áudio.', err);
  }
}

/**
 * Botão de som do HUD (main.js muda o ícone; aqui silencia de facto).
 * @param {{muted?: boolean}} detail  sem `muted` = alternar
 */
function handleAudioToggle({ muted } = {}) {
  state.muted = typeof muted === 'boolean' ? muted : !state.muted;
  if (nodes.master) nodes.master.mute = state.muted;
}

on(EV.APP_START, init);
on(EV.AUDIO_TOGGLE, handleAudioToggle);
