# Sistema Solar na Palma da Mão — Plano Geral

Trabalho **IEU 2627 06 — VR(AR) Interaction Assignment**
Mestrado em Engenharia Informática · Interação e Experiência de Utilizador · IPVC-ESTG · 2026/2027

> Este é o documento de topo. Os detalhes de cada fase estão em [`docs/fases/`](docs/fases/),
> os contratos técnicos entre módulos em [`docs/CONTRATOS.md`](docs/CONTRATOS.md) e as regras
> para humanos e agentes de IA em [`AGENTS.md`](AGENTS.md).

---

## 1. Conceito

Exposição interativa de um **museu de ciência**, feita em **A-Frame** (WebXR), em que o visitante
manipula o sistema solar **com as próprias mãos, sem tocar em nada**: a webcam do portátil segue as
mãos (MediaPipe Hands) e o visitante agarra planetas com um gesto de pinça, aproxima-os, faz zoom com
as duas mãos e ouve factos narrados por voz.

**Tudo é gerado por código** — sem filmagens, fotografias ou datasets:
- planetas e texturas desenhados proceduralmente em `<canvas>`;
- céu estrelado "360º" gerado num canvas equirretangular;
- som sintetizado em tempo real com **tone.js**;
- narração com a voz sintetizada do browser (`speechSynthesis`, pt-PT).

## 2. Requisitos do enunciado → como são cumpridos

| Requisito (enunciado) | Resposta neste projeto |
|---|---|
| Grupo máx. 2 | Gonçalo Outeiro (**Pessoa A**) + Simão (**Pessoa B**) |
| Contexto/tema | Museu de ciência — exposição do sistema solar |
| ≥ 2 cenários de uso | UC1 Exploração livre · UC2 Quiz "Arruma o Sistema Solar" · UC3 (extra) Visita em telemóvel |
| Hardware alternativo a teclado/rato (obrigatório) | **Webcam** (gestos de mão) · **giroscópio + toque** do telemóvel · **microfone** (comandos de voz) |
| Multimédia | Áudio (tone.js + voz sintetizada) · 3D (planetas, anéis, órbitas) · céu 360º procedural |
| Git com commits progressivos e código comentado | GitHub `gbouteiro/sistema-solar-vr`, branch por fase, commits pequenos, comentários em PT |
| Testes com utilizadores + análise com heurísticas NN/g VR e AR | Fase 6 — tarefas, métricas, SUS, grelha de heurísticas |
| Relatório 6–10 pág. (7 tópicos) | Fase 6 — inclui o que foi feito com ajuda humana/IA ([`docs/registo-ia.md`](docs/registo-ia.md)) |
| Vídeo 30–60 s | Fase 6 |

## 3. Cenários de uso

**UC1 — Exploração livre (visitante curioso)**
A Ana entra na sala do museu e coloca-se em frente ao ecrã. Levanta a mão; um anel luminoso segue o
seu indicador. Aponta para Saturno e faz pinça: o planeta "salta" para a mão, aproxima-se, ouve-se o
seu som característico e uma voz conta que Saturno flutuaria em água. Afasta as duas mãos para fazer
zoom à cena; fecha o punho para pausar as órbitas.

**UC2 — Quiz "Arruma o Sistema Solar" (visita de escola)**
Um professor ativa o modo Quiz. Aparece a pergunta "Arrasta o planeta mais quente para o Sol".
O aluno agarra Vénus e larga-o na zona-alvo: som de acerto, confettis de estrelas, +1 ponto.
5 perguntas, pontuação final e mensagem adequada.

**UC3 — Visita em telemóvel (extra / acessibilidade)**
Sem webcam, no telemóvel: o giroscópio serve para olhar à volta, tocar num planeta seleciona-o
(ou olhar fixo 1,5 s — *gaze*), e o comando de voz "mostra Júpiter" leva-o até ao planeta.

## 4. Tecnologias (sem build step)

| Biblioteca | Versão fixa | Origem |
|---|---|---|
| A-Frame | **1.8.0** | `https://aframe.io/releases/1.8.0/aframe.min.js` |
| tone.js | **15.1.22** | `https://cdn.jsdelivr.net/npm/tone@15.1.22/build/Tone.js` |
| MediaPipe Tasks Vision (HandLandmarker) | **1.4.0** | `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/vision_bundle.mjs` (+ `/wasm`) |
| Modelo de mãos | float16/1 | `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task` |
| Web Speech API | nativa | `speechSynthesis` (voz) e `SpeechRecognition` (comandos; Chrome/Edge) |

Código em **ES modules** (`<script type="module">`), servido por `python3 -m http.server` ou `npx serve`.
A webcam só funciona em `localhost` ou HTTPS → publicação final em **GitHub Pages**.

## 5. Fases e divisão de tarefas

Divisão escolhida: **fases alternadas**.

| Fase | Nome | Responsável | Datas previstas | Depende de |
|---|---|---|---|---|
| 0 | Planeamento (este commit) | Gonçalo (A) | 12 dez | — |
| 1 | Base técnica + Cena 3D | **Gonçalo (A)** | 13 – 18 dez | 0 |
| 2 | Interação por mãos (webcam) | **Simão (B)** | 14 – 21 dez | 1.1 (esqueleto) |
| 3 | Áudio, narração e painel de informação | **Gonçalo (A)** | 19 – 27 dez | 1 |
| 4 | Modo Quiz (UC2) | **Simão (B)** | 22 – 30 dez | 1, 2 |
| 5 | Alternativas de input (telemóvel, voz) + onboarding/UX | **Gonçalo (A)** | 28 dez – 4 jan | 1, 2, 3 |
| 6 | Testes com utilizadores, relatório, vídeo, entrega | **A + B** | 2 – 12 jan | 1–5 |

Equilíbrio: a Pessoa A tem mais fases (1, 3, 5), mas as fases da Pessoa B (hand tracking e quiz)
são as tecnicamente mais arriscadas; na Fase 6 a Pessoa B lidera os testes com utilizadores e a análise.

```
dez  12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 | jan 1  2  3  4  5  6  7  8  9 10 11 12 13
F0   ■
F1 A    ■  ■  ■  ■  ■  ■
F2 B       ■  ■  ■  ■  ■  ■  ■  ■
F3 A                      ■  ■  ■  ■  ■  ■  ■  ■  ■
F4 B                               ■  ■  ■  ■  ■  ■  ■  ■  ■
F5 A                                              ■  ■  ■  ■  ■    ■  ■  ■  ■
F6 AB                                                                 ■  ■  ■  ■  ■  ■  ■  ■  ■  ■  ■   ★entrega ★apresentação
```

**Marco crítico:** a sub-fase **1.1 (esqueleto)** tem de estar em `main` até **14 dez** — a Pessoa B
só começa a Fase 2 depois disso (até lá pode estudar o MediaPipe numa página isolada `dev/`).

## 6. Arquitetura

```
index.html                 cena A-Frame + ecrãs (início, HUD) — dono: A (F1); outros só adicionam nas zonas marcadas
styles.css                 estilos da UI 2D — dono: A
src/
  main.js                  arranque, máquina de modos (menu/explore/quiz) — A (F1)
  events.js                nomes de eventos + helpers emit/on (contrato) — A (F1), alterações por acordo
  config.js                constantes partilhadas (escalas, tempos, limiares) — A (F1), cada um acrescenta a sua secção
  planets-data.js          dados e factos dos planetas (PT) — A (F1)
  textures.js              texturas procedurais + céu — A (F1)
  solar-system.js          componente A-Frame: planetas, órbitas, animação, pausa — A (F1)
  hand-tracking.js         MediaPipe → eventos hand-* — B (F2)
  hand-cursor.js           cursor 3D, raycast, agarrar/largar/zoom — B (F2)
  audio.js                 tone.js — A (F3)
  narrator.js              speechSynthesis pt-PT — A (F3)
  info-panel.js            painel 3D de informação do planeta — A (F3)
  quiz.js                  modo quiz — B (F4)
  quiz-questions.js        banco de perguntas — B (F4)
  mobile-fallback.js       giroscópio + toque + gaze — A (F5)
  voice-commands.js        SpeechRecognition → eventos — A (F5)
  onboarding.js            tutorial de gestos — A (F5)
dev/                       páginas de teste isoladas por módulo (cada um as suas)
docs/                      planos, contratos, registo de IA, testes, relatório
```

Os módulos **não se importam uns aos outros diretamente** (exceto `events.js`, `config.js` e
`planets-data.js`): comunicam por **eventos na cena A-Frame**, definidos em
[`docs/CONTRATOS.md`](docs/CONTRATOS.md). Isto permite que A e B trabalhem em paralelo e que o
modo telemóvel (F5) reutilize tudo emitindo os mesmos eventos que as mãos.

## 7. Fluxo de trabalho Git (resumo — ver `AGENTS.md`)

- `main` está sempre a funcionar. Ninguém faz commit direto em `main` depois da Fase 0.
- Uma branch por fase/sub-fase: `fase-1-cena-3d`, `fase-2-maos`, …
- Pull Request para `main`, revisto pelo outro elemento (ou pelo menos aberto e lido) antes do merge.
- Commits pequenos e frequentes, mensagens em português no formato `tipo(fase-N): descrição`.
- Cada pessoa só edita os ficheiros de que é dona (tabela acima); mudanças em ficheiros partilhados
  (`events.js`, `config.js`, `index.html`, `CONTRATOS.md`) são combinadas antes e feitas num commit isolado.

## 8. Prazos oficiais

- Grupo + tema no Moodle e URL do repositório: **19 dez 2026, 23:00**
- Entrega (zip + relatório PDF + vídeo .mp4): **12 jan 2027, 23:00**
- Apresentação: **13 jan 2027**
