/**
 * audio.js — Fase 3 (Pessoa A)
 * Motor de áudio com tone.js (global `Tone`, carregado por <script> no index.html): cadeia master,
 * ambiente espacial gerado em tempo real, som característico de cada planeta e botão de silenciar.
 * Nada toca antes do "Começar": o contexto de áudio só é criado no `app-start`, que vem de um clique
 * (política de autoplay dos browsers).
 * Emite: —
 * Consome: app-start, audio-toggle, planet-selected, planet-grab, planet-release
 */
import { EV, on } from './events.js';
import { CONFIG } from './config.js';
import { byId } from './planets-data.js';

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
  /** instrumentos dos planetas, um por `tipo` (ver `buildPlanetVoices`) */
  planetVoices: {},
  /** @type {Tone.Synth} som contínuo enquanto um planeta está agarrado */
  hold: null,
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

  // A1 (55 Hz) + A1 desafinado 7 cents + E2: quinta aberta, sem terceira → nem alegre nem triste.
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
 * Um instrumento por tipo de corpo, para que o visitante associe o som à natureza do planeta:
 * - estrela: pad grave e lento (o Sol "zumbe");
 * - rochoso: sino curto (FM), duro como a superfície;
 * - gasoso: pad longo e grave, filtrado (volume difuso, sem superfície);
 * - gelado: som cristalino, agudo, com eco.
 * A nota e o timbre (forma de onda) de cada planeta vêm de `planet.som` (planets-data.js): a nota
 * é mais grave quanto maior o corpo; o timbre entra como oscilador (pads) ou modulador (FM).
 * Todos partilham uma reverberação curta, mais "próxima" do que a do ambiente.
 * @returns {Promise<void>}
 */
async function buildPlanetVoices() {
  const reverb = new Tone.Reverb({ decay: A.planetReverbS, wet: 0.35 });
  await reverb.ready;
  const bus = new Tone.Volume(A.planetVolume).connect(nodes.master);
  reverb.connect(bus);

  const padFilter = new Tone.Filter({ type: 'lowpass', frequency: 900 }).connect(reverb);
  const echo = new Tone.FeedbackDelay({ delayTime: 0.28, feedback: 0.45, wet: 0.4 }).connect(reverb);

  nodes.planetVoices = {
    estrela: new Tone.AMSynth({
      harmonicity: 1.5,
      envelope: { attack: 0.6, decay: 0.5, sustain: 0.8, release: 2.5 },
      volume: 8, // C2 (65 Hz) é muito grave: sem este ganho perdia-se debaixo do ambiente
    }).connect(padFilter),
    rochoso: new Tone.FMSynth({
      harmonicity: 3.01,
      modulationIndex: 10,
      envelope: { attack: 0.002, decay: 1.2, sustain: 0, release: 1.2 },
      modulationEnvelope: { attack: 0.002, decay: 0.4, sustain: 0, release: 0.4 },
    }).connect(reverb),
    gasoso: new Tone.Synth({
      envelope: { attack: 0.5, decay: 0.8, sustain: 0.6, release: 2.5 },
    }).connect(padFilter),
    gelado: new Tone.FMSynth({
      harmonicity: 8,
      modulationIndex: 2,
      envelope: { attack: 0.005, decay: 0.8, sustain: 0, release: 0.8 },
    }).connect(echo),
  };

  // Som de "estar a segurar": seno suave com tremolo lento, para não cansar se o planeta ficar
  // muito tempo na mão.
  const tremolo = new Tone.Tremolo({ frequency: 1.2, depth: 0.5 }).connect(reverb).start();
  nodes.hold = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.8, decay: 0, sustain: 1, release: 1.2 },
    volume: A.holdVolume,
  }).connect(tremolo);
}

/**
 * Toca o som característico de um planeta (no `planet-selected`).
 * @param {{id?: string}} detail
 */
function playPlanet({ id } = {}) {
  const planet = byId(id);
  const voice = planet && nodes.planetVoices[planet.tipo];
  if (!state.ready || !voice) return;
  const { nota, timbre } = planet.som;
  // Os gelados sobem duas oitavas: "cristalino" pede agudos, e as notas de Úrano/Neptuno são graves.
  const note = planet.tipo === 'gelado' ? Tone.Frequency(nota).transpose(24).toNote() : nota;
  if (voice instanceof Tone.FMSynth) voice.modulation.type = timbre;
  else voice.oscillator.type = timbre;
  const duration = planet.tipo === 'rochoso' || planet.tipo === 'gelado' ? 0.3 : 1.6;
  voice.triggerAttackRelease(note, duration);
}

/**
 * Começa o som contínuo do planeta agarrado. A nota é a do planeta, subida por oitavas até ficar
 * acima de ~130 Hz: um seno mais grave do que isso quase não se ouve nos altifalantes de um portátil.
 * @param {{id?: string}} detail
 */
function startHold({ id } = {}) {
  const planet = byId(id);
  if (!state.ready || !planet) return;
  let freq = Tone.Frequency(planet.som.nota).toFrequency();
  while (freq < 130) freq *= 2;
  nodes.hold.triggerAttack(freq);
}

/** Larga o planeta: o som contínuo desaparece com o release do envelope (sem corte). */
function stopHold() {
  if (state.ready) nodes.hold.triggerRelease();
}

/** @type {Promise<void>|null} arranque em curso ou feito */
let starting = null;

/**
 * Arranca o áudio. Tem de ser chamado dentro do gesto do utilizador (o `app-start` é emitido de forma
 * síncrona no clique de "Começar"), senão o browser deixa o contexto suspenso.
 * @returns {Promise<void>}
 */
function init() {
  // Voltar ao menu e carregar outra vez em "Começar" emite um novo app-start: montar só uma vez.
  starting ??= start();
  return starting;
}

/** Corpo de `init()`: arranca o contexto e monta a cadeia. */
async function start() {
  if (typeof Tone === 'undefined') {
    console.error('audio.js: tone.js não carregou; a aplicação continua sem som.');
    return;
  }
  try {
    await Tone.start();
    buildMaster();
    await Promise.all([buildAmbient(), buildPlanetVoices()]);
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
on(EV.PLANET_SELECTED, playPlanet);
on(EV.PLANET_GRAB, startHold);
on(EV.PLANET_RELEASE, stopHold);
