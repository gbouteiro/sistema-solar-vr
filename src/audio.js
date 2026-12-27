/**
 * audio.js — Fase 3 (Pessoa A)
 * Motor de áudio com tone.js (global `Tone`, carregado por <script> no index.html): cadeia master,
 * ambiente espacial gerado em tempo real, som característico de cada planeta, efeitos de feedback
 * (`sfx`) e botão de silenciar.
 * Nada toca antes do "Começar": o contexto de áudio só é criado no `app-start`, que vem de um clique
 * (política de autoplay dos browsers). Se o som não arrancar, avisa no ecrã (#audio-notice) e a
 * aplicação continua sem som.
 * Emite: —
 * Consome: app-start, audio-toggle, sfx, planet-hover, planet-selected, planet-grab, planet-release,
 *          quiz-answer, narration-state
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
  /** @type {Tone.Volume} volume do ambiente (fade in e ducking) */
  ambient: null,
  /** instrumentos dos planetas, um por `tipo` (ver `buildPlanetVoices`) */
  planetVoices: {},
  /** @type {Tone.Synth} som contínuo enquanto um planeta está agarrado */
  hold: null,
  /** instrumentos dos efeitos (ver `buildSfx`) */
  sfx: {},
};

/** Último instante (ms) em que cada efeito tocou, para limitar repetições. */
const lastSfxAt = {};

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
 * Instrumentos dos efeitos sonoros. Separados por função para que um efeito não corte outro
 * (ex.: o tick do hover não interrompe o arpejo de acerto).
 */
function buildSfx() {
  const bus = new Tone.Volume(A.sfxVolume).connect(nodes.master);
  const zoomFilter = new Tone.Filter({ type: 'bandpass', frequency: 400, Q: 2 }).connect(bus);
  nodes.sfx = {
    tick: new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.02 },
    }).connect(bus),
    blip: new Tone.Synth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.005, decay: 0.1, sustain: 0.3, release: 0.1 },
    }).connect(bus),
    noise: new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.08, decay: 0.2, sustain: 0, release: 0.1 },
      volume: 12, // o passa-banda estreito deixa passar pouca energia do ruído
    }).connect(zoomFilter),
    zoomFilter,
    melody: new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.01, decay: 0.3, sustain: 0.2, release: 0.6 },
    }).connect(bus),
  };
}

/**
 * Glissando curto entre duas notas (sobe = "apanhar", desce = "largar").
 * @param {string} from @param {string} to @param {number} dur segundos
 */
function glide(from, to, dur) {
  const { blip } = nodes.sfx;
  const t = Tone.now();
  blip.triggerAttack(from, t);
  blip.frequency.exponentialRampTo(Tone.Frequency(to).toFrequency(), dur, t);
  blip.triggerRelease(t + dur);
}

/**
 * Toca uma sequência de notas na voz `melody`.
 * @param {Array<[string|string[], number, number]>} notes  [nota(s), início (s), duração (s)]
 * @param {number} [velocity=0.7]
 */
function sequence(notes, velocity = 0.7) {
  const t = Tone.now();
  for (const [note, at, dur] of notes) nodes.sfx.melody.triggerAttackRelease(note, dur, t + at, velocity);
}

/** Receitas de cada efeito do contrato (`sfx.name`). */
const SFX = {
  // tick muito curto, agudo e baixo: confirma o hover sem chamar a atenção
  hover: () => nodes.sfx.tick.triggerAttackRelease('C7', 0.03, undefined, 0.25),
  click: () => nodes.sfx.tick.triggerAttackRelease('E6', 0.05, undefined, 0.6),
  grab: () => glide('G4', 'D5', 0.12),
  release: () => glide('D5', 'G4', 0.15),
  // "whoosh": ruído rosa com um passa-banda a varrer de grave para agudo
  zoom: () => {
    const { noise, zoomFilter } = nodes.sfx;
    const t = Tone.now();
    zoomFilter.frequency.cancelScheduledValues(t);
    zoomFilter.frequency.setValueAtTime(300, t);
    zoomFilter.frequency.exponentialRampTo(2500, 0.35, t);
    noise.triggerAttackRelease(0.3, t);
  },
  // arpejo maior ascendente: Dó–Mi–Sol–Dó
  correct: () => sequence([['C5', 0, 0.12], ['E5', 0.08, 0.12], ['G5', 0.16, 0.12], ['C6', 0.24, 0.3]]),
  // dois tons descendentes, suaves (terceira maior, não um "buzzer"): errar não deve envergonhar
  wrong: () => sequence([['E4', 0, 0.18], ['C4', 0.2, 0.3]], 0.45),
  // pequena fanfarra: três notas rápidas e um acorde final
  'quiz-end': () => sequence([
    ['G4', 0, 0.1], ['G4', 0.12, 0.1], ['G4', 0.24, 0.1],
    [['C5', 'E5', 'G5', 'C6'], 0.4, 0.9],
  ]),
};

/**
 * Toca um efeito, respeitando o intervalo mínimo entre repetições (`CONFIG.audio.sfxMinGapMs`):
 * passar o cursor por vários planetas seguidos não pode virar uma metralhadora de ticks.
 * @param {{name?: string}} detail
 */
function playSfx({ name } = {}) {
  const play = SFX[name];
  if (!state.ready || !play) return;
  const now = performance.now();
  const gap = A.sfxMinGapMs[name] ?? A.sfxMinGapMs.default;
  if (now - (lastSfxAt[name] ?? -Infinity) < gap) return;
  lastSfxAt[name] = now;
  play();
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
  wake();
  return starting;
}

/**
 * Volta a ligar o som depois de uma interrupção: uma chamada ou o bloqueio do ecrã deixam o contexto
 * parado e ele não recomeça sozinho. No iOS só resulta dentro de um toque, por isso tenta-se ao voltar
 * à página e em cada toque; com o som a funcionar não faz nada.
 */
function wake() {
  if (!state.ready || Tone.getContext().rawContext.state === 'running') return;
  Tone.start().catch(() => {}); // recusado fora de um gesto: fica para o próximo toque
}

const NO_TONE = 'Não foi possível carregar o som. Verifica a ligação à internet e recarrega a página. '
  + 'Entretanto podes continuar a explorar sem som.';
const NO_CONTEXT = 'Não foi possível ligar o som neste browser. Recarrega a página ou experimenta o Chrome '
  + 'ou o Edge. Entretanto podes continuar a explorar sem som.';

/**
 * Mostra no ecrã que o som falhou: na consola ninguém o via e o silêncio parecia propositado.
 * @param {string} text
 */
function showProblem(text) {
  const notice = document.getElementById('audio-notice');
  if (!notice) return;
  notice.textContent = text;
  notice.hidden = false;
  setTimeout(() => { notice.hidden = true; }, A.noticeMs);
}

/** Corpo de `init()`: arranca o contexto e monta a cadeia. */
async function start() {
  if (typeof Tone === 'undefined') {
    console.error('audio.js: tone.js não carregou; a aplicação continua sem som.');
    showProblem(NO_TONE);
    return;
  }
  try {
    await Tone.start();
    buildMaster();
    buildSfx();
    await Promise.all([buildAmbient(), buildPlanetVoices()]);
    state.ready = true;
  } catch (err) {
    console.error('audio.js: não foi possível iniciar o áudio.', err);
    showProblem(NO_CONTEXT);
  }
}

/**
 * Ducking: enquanto o narrador fala, o ambiente baixa para a voz se perceber bem.
 * @param {{speaking?: boolean}} detail
 */
function handleNarrationState({ speaking } = {}) {
  if (!state.ready) return;
  nodes.ambient.volume.rampTo(speaking ? A.duckVolume : A.ambientVolume, speaking ? A.duckFadeS : A.unduckFadeS);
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
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
document.addEventListener('pointerup', wake, { capture: true });
on(EV.AUDIO_TOGGLE, handleAudioToggle);
on(EV.NARRATION_STATE, handleNarrationState);
on(EV.SFX, playSfx);
on(EV.PLANET_SELECTED, playPlanet);
// Hover, agarrar e largar têm efeito próprio sem que hand-cursor.js (F2) ou mobile-fallback.js (F5)
// precisem de emitir `sfx`: assim qualquer forma de input soa igual.
on(EV.PLANET_HOVER, ({ id } = {}) => { if (id) playSfx({ name: 'hover' }); });
on(EV.PLANET_GRAB, (detail) => { playSfx({ name: 'grab' }); startHold(detail); });
on(EV.PLANET_RELEASE, () => { playSfx({ name: 'release' }); stopHold(); });
on(EV.QUIZ_ANSWER, ({ correct } = {}) => playSfx({ name: correct ? 'correct' : 'wrong' }));
