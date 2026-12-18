/**
 * quiz-questions.js — Fase 4 (Pessoa B)
 * Banco de perguntas do quiz "Arruma o Sistema Solar". As respostas e as explicações são calculadas
 * a partir de `PLANETS`, para continuarem certas se os dados mudarem.
 * Emite: — · Consome: —
 */

/** @typedef {import('./planets-data.js').Planet} Planet */

/**
 * @typedef {Object} Question
 * @property {string} id
 * @property {string} texto                             pergunta mostrada e narrada
 * @property {(planets: Planet[]) => string} resposta   id do planeta certo
 * @property {string} dica                              mostrada ao fim de vários erros
 * @property {(p: Planet) => string} explicacao         frase curta dita ao acertar
 */

/** O Sol está em `PLANETS`, mas é uma estrela: nunca pode ser resposta. */
const onlyPlanets = (planets) => planets.filter((p) => p.tipo !== 'estrela');

/** Planetas por ordem crescente de `key`. */
const sorted = (planets, key) => onlyPlanets(planets).sort((a, b) => key(a) - key(b));

/** Cria uma `resposta`: planeta com o menor / maior valor de `key`. */
const lowest = (key) => (planets) => sorted(planets, key)[0].id;
const highest = (key) => (planets) => sorted(planets, key).at(-1).id;

/** Cria uma `resposta`: o n.º planeta (a partir de 1) a contar do Sol. */
const nthFromSun = (n) => (planets) => sorted(planets, (p) => p.distanciaUA)[n - 1].id;

/** Cria uma `resposta`: o único planeta que cumpre a condição. */
const only = (test) => (planets) => onlyPlanets(planets).find(test).id;

/** Número arredondado à portuguesa. */
const num = (n) => Math.round(n).toLocaleString('pt-PT');

/** Temperatura por extenso: a voz lê mal o sinal "−". */
const degrees = (t) => `${num(Math.abs(t))} graus${t < 0 ? ' negativos' : ''}`;

/**
 * Nome com artigo quando o português o pede ("a Terra", mas "Marte").
 * @param {Planet} p
 * @param {boolean} [start=false] em início de frase (maiúscula)
 * @returns {string}
 */
export function nameOf(p, start = false) {
  const article = { earth: 'a ', sun: 'o ' }[p.id] ?? '';
  const name = article + p.nome;
  return start ? name[0].toUpperCase() + name.slice(1) : name;
}

/** @type {Question[]} */
export const QUESTIONS = [
  {
    id: 'maior',
    texto: 'Arrasta o maior planeta para o Sol.',
    resposta: highest((p) => p.raioKm),
    dica: 'É um gigante gasoso com uma grande mancha vermelha.',
    explicacao: (p) => `${nameOf(p, true)} é o maior, com cerca de ${num(p.raioKm * 2)} quilómetros de diâmetro.`,
  },
  {
    id: 'menor',
    texto: 'Arrasta o planeta mais pequeno para o Sol.',
    resposta: lowest((p) => p.raioKm),
    dica: 'É rochoso, cheio de crateras e parecido com a nossa Lua.',
    explicacao: (p) => `${nameOf(p, true)} é o mais pequeno, com cerca de ${num(p.raioKm * 2)} quilómetros de diâmetro.`,
  },
  {
    id: 'mais-quente',
    texto: 'Arrasta o planeta mais quente para o Sol.',
    resposta: highest((p) => p.temperaturaC),
    dica: 'Não é o mais próximo do Sol: as suas nuvens grossas prendem o calor.',
    explicacao: (p) => `${nameOf(p, true)} é o mais quente, com cerca de ${degrees(p.temperaturaC)}.`,
  },
  {
    id: 'mais-frio',
    texto: 'Arrasta o planeta mais frio para o Sol.',
    resposta: lowest((p) => p.temperaturaC),
    dica: 'A luz do Sol chega lá muito fraca: procura bem longe.',
    explicacao: (p) => `${nameOf(p, true)} é o mais frio, com cerca de ${degrees(p.temperaturaC)}.`,
  },
  {
    id: 'mais-proximo',
    texto: 'Arrasta o planeta mais próximo do Sol.',
    resposta: nthFromSun(1),
    dica: 'É o que tem a órbita mais pequena.',
    explicacao: (p) => `${nameOf(p, true)} é o mais próximo do Sol, a cerca de ${num(p.distanciaUA * 149.6)} milhões de quilómetros.`,
  },
  {
    id: 'mais-distante',
    texto: 'Arrasta para o Sol o planeta que está mais longe dele.',
    resposta: highest((p) => p.distanciaUA),
    dica: 'É azul e tem a órbita maior de todas.',
    explicacao: (p) => `${nameOf(p, true)} é o mais distante, cerca de ${num(p.distanciaUA)} vezes mais longe do Sol do que a Terra.`,
  },
  {
    id: 'mais-luas',
    texto: 'Arrasta para o Sol o planeta com mais luas conhecidas.',
    resposta: highest((p) => p.luas),
    dica: 'Além de muitas luas, tem uns anéis famosos.',
    explicacao: (p) => `${nameOf(p, true)} tem ${num(p.luas)} luas conhecidas.`,
  },
  {
    id: 'dia-mais-longo',
    texto: 'Arrasta para o Sol o planeta que demora mais tempo a rodar sobre si próprio.',
    resposta: highest((p) => Math.abs(p.diaHoras)),
    dica: 'Roda ao contrário da maioria e é vizinho da Terra.',
    explicacao: (p) => `${nameOf(p, true)} demora cerca de ${num(Math.abs(p.diaHoras) / 24)} dias terrestres a dar uma volta sobre si próprio.`,
  },
  {
    id: 'dia-mais-curto',
    texto: 'Arrasta para o Sol o planeta que roda mais depressa sobre si próprio.',
    resposta: lowest((p) => Math.abs(p.diaHoras)),
    dica: 'Apesar de rodar tão depressa, é enorme.',
    explicacao: (p) => `${nameOf(p, true)} dá uma volta sobre si próprio em cerca de ${num(Math.abs(p.diaHoras))} horas.`,
  },
  {
    id: 'onde-vivemos',
    texto: 'Arrasta o planeta onde vivemos para o Sol.',
    resposta: only((p) => p.id === 'earth'),
    dica: 'É azul e verde, e tem uma lua.',
    explicacao: (p) => `${nameOf(p, true)} é a nossa casa e o único planeta conhecido com vida.`,
  },
  {
    id: 'aneis',
    texto: 'Arrasta para o Sol o planeta com anéis bem visíveis.',
    resposta: only((p) => p.aneis),
    dica: 'Olha para a forma: há um com um disco à volta.',
    explicacao: (p) => `Os anéis de ${p.nome} são feitos de pedaços de gelo e rocha.`,
  },
  {
    id: 'quarto',
    texto: 'Arrasta o quarto planeta a contar do Sol.',
    resposta: nthFromSun(4),
    dica: 'Vem logo a seguir à Terra.',
    explicacao: (p) => `${nameOf(p, true)} é o quarto planeta a contar do Sol.`,
  },
  {
    id: 'segundo',
    texto: 'Arrasta o segundo planeta a contar do Sol.',
    resposta: nthFromSun(2),
    dica: 'Fica entre Mercúrio e a Terra.',
    explicacao: (p) => `${nameOf(p, true)} é o segundo planeta a contar do Sol.`,
  },
  {
    id: 'setimo',
    texto: 'Arrasta o sétimo planeta a contar do Sol.',
    resposta: nthFromSun(7),
    dica: 'É o penúltimo, logo antes de Neptuno.',
    explicacao: (p) => `${nameOf(p, true)} é o sétimo planeta a contar do Sol.`,
  },
  {
    id: 'ano-mais-curto',
    texto: 'Arrasta para o Sol o planeta com o ano mais curto.',
    resposta: lowest((p) => p.periodoDias),
    dica: 'Quanto mais perto do Sol, mais rápida é a volta.',
    explicacao: (p) => `${nameOf(p, true)} dá a volta ao Sol em apenas ${num(p.periodoDias)} dias.`,
  },
  {
    id: 'ano-mais-longo',
    texto: 'Arrasta para o Sol o planeta com o ano mais longo.',
    resposta: highest((p) => p.periodoDias),
    dica: 'Quanto mais longe do Sol, mais demorada é a volta.',
    explicacao: (p) => `${nameOf(p, true)} demora cerca de ${num(p.periodoDias / 365.25)} anos a dar a volta ao Sol.`,
  },
  {
    id: 'duas-luas',
    texto: 'Arrasta para o Sol o planeta que tem exatamente duas luas.',
    resposta: only((p) => p.luas === 2),
    dica: 'As luas chamam-se Fobos e Deimos, e o planeta é avermelhado.',
    explicacao: (p) => `${nameOf(p, true)} tem duas luas pequenas, Fobos e Deimos.`,
  },
  {
    id: 'deitado',
    texto: 'Arrasta para o Sol o planeta que roda deitado.',
    resposta: lowest((p) => Math.abs((p.inclinacaoEixo ?? 0) - 90)),
    dica: 'É azul-esverdeado e fica entre Saturno e Neptuno.',
    explicacao: (p) => `${nameOf(p, true)} tem o eixo inclinado cerca de ${num(p.inclinacaoEixo)} graus, por isso roda deitado.`,
  },
];

/**
 * Baralha uma cópia da lista (Fisher–Yates).
 * @template T
 * @param {T[]} list
 * @returns {T[]}
 */
function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Sorteia as perguntas de uma ronda, sem repetir perguntas nem planetas-resposta: responder duas
 * vezes com o mesmo planeta (ex.: "mais próximo" e "ano mais curto") tornava a ronda monótona.
 * @param {Planet[]} planets
 * @param {number} count   no máximo 8 (um por planeta)
 * @returns {Array<Question & {respostaId: string}>}
 */
export function pickRound(planets, count) {
  const used = new Set();
  const round = [];
  for (const question of shuffle(QUESTIONS)) {
    const respostaId = question.resposta(planets);
    if (used.has(respostaId)) continue;
    used.add(respostaId);
    round.push({ ...question, respostaId });
    if (round.length === count) break;
  }
  return round;
}
