/**
 * hand-gestures.js — Fase 2 (Pessoa B)
 * Reconhecimento do gesto "duas mãos abertas paradas" (sair do quiz). Funções puras, sem câmara nem
 * eventos, para se poderem testar com landmarks inventados. Usado por hand-tracking.js.
 * Emite: — · Consome: —
 */

/** Pares [ponta, articulação do meio] do indicador ao mindinho. */
const FINGERS = [[8, 6], [12, 10], [16, 14], [20, 18]];

/** @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * A mão está aberta? Os quatro dedos têm de estar esticados (ponta bem mais longe do pulso do que a
 * articulação do meio). Na pinça o indicador dobra e no punho dobram todos, por isso nenhum dos dois
 * passa, mesmo que a mão esteja de lado ou longe da câmara.
 * @param {Array<{x:number,y:number}>} lm 21 landmarks
 * @param {number} minRatio razão mínima ponta/articulação
 * @returns {boolean}
 */
export function isPalmOpen(lm, minRatio) {
  return FINGERS.every(([tip, pip]) => dist(lm[0], lm[tip]) > dist(lm[0], lm[pip]) * minRatio);
}

/**
 * Cronómetro do gesto: as duas mãos abertas e paradas durante `holdMs`.
 * @param {{palmsHoldMs: number, palmsMaxMove: number, palmsGraceMs: number}} cfg
 * @returns {(palms: {left: {x:number,y:number}, right: {x:number,y:number}}|null, now: number, abort?: boolean) =>
 *   ({progress: number, done: boolean}|null)} recebe a posição das duas mãos, ou null se não
 *   estiverem ambas abertas, e `abort` para recomeçar já (outro gesto, mudança de modo); devolve o
 *   que há a anunciar, ou null se nada mudou
 */
export function createPalmsHold({ palmsHoldMs, palmsMaxMove, palmsGraceMs }) {
  let start = 0;       // início do gesto; 0 = inativo
  let origin = null;   // onde estavam as mãos no início
  let lastGood = 0;
  let fired = false;   // já completou: só volta a contar depois de baixar as mãos

  return (palms, now, abort = false) => {
    const moved = palms && origin
      && Math.max(dist(palms.left, origin.left), dist(palms.right, origin.right)) > palmsMaxMove;
    if (palms && !moved && !abort) {
      lastGood = now;
      if (!start) {
        start = now;
        origin = { left: { ...palms.left }, right: { ...palms.right } };
      }
      if (fired) return null;
      const progress = Math.min(1, (now - start) / palmsHoldMs);
      fired = progress >= 1;
      return { progress, done: fired };
    }
    // Um frame mal lido pelo modelo não deve deitar fora o gesto: há uma folga curta.
    if (!abort && !moved && now - lastGood < palmsGraceMs) return null;
    const announce = start > 0 && !fired;
    start = 0;
    origin = null;
    // Mexer as mãos recomeça a contagem, mas não rearma um gesto já completo: para isso é preciso
    // baixá-las. Rearma mesmo que a contagem já estivesse parada, senão o gesto seguinte não contava.
    if (moved && !abort) lastGood = now;
    else fired = false;
    return announce ? { progress: 0, done: false } : null;
  };
}
