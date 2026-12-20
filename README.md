# Sistema Solar na Palma da Mão

Exposição interativa de museu de ciência em **A-Frame** (WebXR). O visitante explora o sistema solar e
responde a um quiz **com gestos das mãos captados pela webcam**, sem teclado nem rato. Quem não tem
webcam pode usar o **telemóvel** (giroscópio e toque) e, em qualquer modo, **comandos de voz**.
Planetas, texturas, céu e som são **gerados por código**: não há imagens, vídeos nem áudio descarregados.

**Experimentar:** [gbouteiro.github.io/sistema-solar-vr](https://gbouteiro.github.io/sistema-solar-vr/)
(funciona no computador e no telemóvel)

Trabalho prático **IEU 2627 06 — VR(AR) Interaction Assignment**
Mestrado em Engenharia Informática · Interação e Experiência de Utilizador · IPVC-ESTG · 2026/2027
Gonçalo Outeiro e Simão

## O que a aplicação faz

### Explorar (UC1)
- O Sol, os 8 planetas, a Lua e os anéis de Saturno, com órbitas animadas e nomes que nunca se
  sobrepõem.
- Escolher um planeta abre um painel com os dados reais: o tamanho ao lado da Terra, a posição entre o
  Sol e Neptuno, o ano, o dia, a temperatura, as luas e um facto. Um narrador lê um facto em português
  de Portugal.
- Cada planeta tem um som próprio. Há um ambiente espacial gerado em tempo real e efeitos sonoros para
  apontar, agarrar, largar e acertar.
- Os planetas podem ser agarrados, trazidos para perto e largados, e a cena aproxima-se e afasta-se
  com zoom.

### Quiz "Arruma o Sistema Solar" (UC2)
- Cinco perguntas por ronda (por exemplo, "Arrasta o planeta mais quente para o Sol"). Responde-se
  agarrando o planeta e largando-o no portal à volta do Sol, ou tocando/clicando nele.
- Feedback com som, cor e narração. Depois de dois erros na mesma pergunta aparece uma dica. No fim
  aparece a pontuação.
- As respostas são calculadas a partir dos dados dos planetas, por isso continuam certas se os dados
  mudarem.

### Visita no telemóvel (UC3)
- Rodar o telemóvel para olhar à volta (giroscópio), ou arrastar o dedo.
- Tocar num planeta, ou no nome dele, para ver a informação. Tocar no vazio fecha-a.
- Tocar e manter para agarrar um planeta e arrastá-lo (também serve para o quiz).
- Dois dedos a afastar ou a juntar para o zoom.

### Ajuda e conforto
- Tutorial depois de "Começar", com uma versão para as mãos, outra para o toque e outra para o rato.
  Cada passo só avança quando o gesto é feito. Pode ser saltado e só aparece na primeira visita com
  cada forma de interagir; depois revê-se pelo botão **?**.
- Botão **?** no HUD com todos os gestos do modo em uso e os comandos de voz, e a opção de rever o
  tutorial.
- O HUD mostra o estado da mão, a pausa das órbitas e o microfone a ouvir. Tem botões para silenciar o
  som e o narrador em separado, para ecrã inteiro e para voltar ao menu.
- A câmara move-se sempre de forma suave e respeita a opção "reduzir movimento" do sistema.
- Os erros aparecem no ecrã em português e dizem o que fazer a seguir (câmara, microfone, giroscópio,
  som, voz).
- A interface adapta-se a ecrãs grandes, ao telemóvel ao alto e ao telemóvel deitado.

## Como se usa

### Gestos das mãos (webcam)
| Gesto | Efeito |
|---|---|
| Apontar com o indicador | move o cursor |
| Pinça (polegar e indicador) sobre um planeta | agarra-o e mostra a informação (no telemóvel, ao largar) |
| Abrir os dedos | larga o planeta |
| Pinça no vazio | fecha a informação |
| Pinça com as duas mãos e afastar | aproxima (juntar afasta) |
| Duas mãos abertas e paradas | sai do quiz |

### Toque (telemóvel)
| Gesto | Efeito |
|---|---|
| Rodar o telemóvel ou arrastar | olha à volta |
| Tocar num planeta ou no nome | mostra a informação |
| Tocar e manter | agarra o planeta (no quiz, arrasta-o até ao Sol) |
| Dois dedos a afastar | aproxima (juntar afasta) |

### Comandos de voz
Carregar no 🎤 do HUD para ligar o microfone. O microfone nunca fica ligado sem o utilizador saber e a
última frase ouvida aparece por baixo do HUD.

| Dizer | Efeito |
|---|---|
| «mostra Marte» ou só «Marte» | leva até ao planeta e mostra a informação |
| «quiz» | começa o jogo de perguntas |
| «explorar» | sai do quiz e volta a explorar |
| «pausa» / «continua» | para os planetas ou põe-nos outra vez a andar |
| «repete» | o narrador diz outra vez a última frase |
| «ajuda» | abre a ajuda |

### Rato e teclado
Num computador sem webcam, clicar num planeta (ou no nome dele) mostra a informação, clicar no vazio
fecha-a, arrastar olha à volta e a roda do rato aproxima ou afasta. A tecla **Escape** fecha a ajuda
ou o tutorial e, depois, sai do modo atual.

## Correr localmente
Não há build: basta servir a pasta.

```bash
python3 -m http.server 8000   # ou: npx serve
```

Abrir `http://localhost:8000`. A webcam, o microfone e o giroscópio só funcionam em `localhost` ou em
**HTTPS**. Para usar num telemóvel, abrir a versão publicada no
[GitHub Pages](https://gbouteiro.github.io/sistema-solar-vr/).

## Compatibilidade
| Browser | Mãos | Toque e giroscópio | Comandos de voz | Narração |
|---|---|---|---|---|
| Chrome / Edge (computador) | ✓ | — | ✓ | ✓ |
| Chrome (Android) | ✓ | ✓ | ✓ | ✓ |
| Safari (iOS) | ✓ | ✓ (pede autorização no "Começar") | ✓ | ✓ |
| Firefox | ✓ | ✓ | ✗ (o botão 🎤 não aparece) | ✓ |

A narração usa uma voz portuguesa do sistema. Se não houver voz de Portugal, a aplicação avisa e usa
outra voz portuguesa ou a voz pré-definida.

## Estrutura
```
index.html               cena A-Frame, ecrã inicial e HUD
styles.css               interface 2D (styles/quiz.css: interface do quiz)
src/
  main.js                arranque e modos (menu → explorar ⇄ quiz), rato e teclado
  events.js              nomes dos eventos e emit/on: os módulos só comunicam por aqui
  config.js              constantes (escalas, tempos, limiares)
  planets-data.js        dados reais do Sol e dos planetas
  textures.js            texturas procedurais e céu estrelado em <canvas>
  solar-system.js        planetas, órbitas, anéis, Lua, rótulos e animação
  stage.js               enquadramento da câmara, voos entre modos e posição dos nomes
  ui-shell.js            ecrã inteiro
  hand-tracking.js       webcam + MediaPipe → gestos (apontar, pinça, zoom, mãos abertas)
  hand-gestures.js       reconhecimento do gesto "duas mãos abertas"
  hand-worker.js         MediaPipe num Web Worker, para a deteção não atrasar a cena
  hand-cursor.js         cursor 3D, agarrar, largar e zoom com as mãos
  audio.js               som com tone.js (ambiente, planetas, efeitos)
  narrator.js            narração com speechSynthesis (pt-PT)
  info-panel.js          painel 3D com a informação do planeta
  quiz.js                jogo "Arruma o Sistema Solar"
  quiz-questions.js      banco de perguntas
  mobile-fallback.js     giroscópio, toque, toque longo e zoom com dois dedos
  voice-commands.js      comandos de voz (SpeechRecognition)
  onboarding.js          tutorial e cartão de ajuda
dev/                     páginas de teste isoladas (mãos, áudio, quiz, texturas)
docs/
  CONTRATOS.md           eventos e APIs entre módulos
  fases/                 descrição de cada fase do desenvolvimento
  testes-utilizador.md   guião dos testes com utilizadores (tarefas, grelha, SUS)
  resultados/            resultados das sessões, análise das heurísticas e folha SUS
  registo-ia.md          o que foi feito com ajuda de IA
PLANO.md                 conceito, casos de uso, tecnologias e calendário
```

## Tecnologias
Todas carregadas por CDN em versões fixas:

| Biblioteca | Versão | Uso |
|---|---|---|
| [A-Frame](https://aframe.io) | 1.8.0 | cena 3D (WebXR) |
| [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) | 1.4.0 | deteção das mãos (HandLandmarker) |
| [tone.js](https://tonejs.github.io) | 15.1.22 | síntese de som |
| Web Speech API | nativa do browser | narração (`speechSynthesis`) e comandos de voz (`SpeechRecognition`) |
