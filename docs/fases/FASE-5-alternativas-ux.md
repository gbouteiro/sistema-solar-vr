# Fase 5 — Alternativas de input (telemóvel, voz) + onboarding e polimento UX

| | |
|---|---|
| **Responsável** | Gonçalo (Pessoa A) |
| **Datas** | 28 dez 2026 – 4 jan 2027 |
| **Branch** | `fase-5-alternativas` |
| **Depende de** | Fases 1, 2, 3 (a F4 pode estar a terminar em paralelo) |
| **Desbloqueia** | Fase 6 (testes com utilizadores precisam da app completa) |

## Objetivo
Acrescentar **mais hardware alternativo** (sensores do telemóvel, toque, microfone), tornar a app
utilizável por quem não tem webcam (UC3), ensinar os gestos a quem chega pela primeira vez e polir a
experiência com base nas heurísticas de VR/AR que serão avaliadas na Fase 6.

## Ficheiros (dono: Pessoa A)
`src/mobile-fallback.js`, `src/voice-commands.js`, `src/onboarding.js`, secção `mobile` de
`src/config.js`, zona `<!-- F5 -->` do `index.html`, `styles.css` (dono), `README.md`

## Tarefas (≈ 1 commit cada)

### 5.1 Modo telemóvel (`mobile-fallback.js`)
- [x] Ativa-se com `app-start {input:'mobile'}` ou automaticamente após `camera-error` (só em ecrãs táteis; num computador fica o rato do `main.js`)
- [x] **Giroscópio**: `look-controls` do A-Frame usa a orientação do dispositivo; no iOS pedir `DeviceOrientationEvent.requestPermission()` dentro do clique "Começar" (janela do A-Frame desligada; precisa de https)
- [x] **Toque** num planeta → `planet-selected {source:'touch'}`; toque longo (500 ms) → `planet-grab`, arrastar, largar → `planet-release` (o quiz funciona igual)
- [x] **Pinch com dois dedos** no ecrã → `camera-zoom {delta}`
- [ ] ~~**Gaze** (opcional, para Cardboard): retículo central; olhar fixo `config.mobile.gazeMs` num planeta → `planet-selected {source:'gaze'}` com anel de progresso~~ — não feito: sem modo VR/Cardboard ativo, o toque cobre o mesmo caso
- [x] Remover o fallback de rato de debug quando o modo é `mobile` (não duplicar eventos)

### 5.2 Comandos de voz (`voice-commands.js`)
- [x] `SpeechRecognition`/`webkitSpeechRecognition`, `lang='pt-PT'`, contínuo; botão 🎤 no HUD liga/desliga (o microfone nunca está ligado sem o utilizador saber)
- [x] Gramática simples por palavras-chave (sem acentos, minúsculas): "mostra/vai para <planeta>" → `planet-focus` + `planet-selected {source:'voice'}`; "quiz/jogo" → `mode-request quiz`; "explorar" → `mode-request explore`; "pausa/parar", "continua" (sem "para", que é preposição); "repete"; "ajuda"
- [x] Emite `voice-command`; mostra no HUD a última frase reconhecida (feedback)
- [x] Browser sem suporte (Firefox) → esconder o botão 🎤 e não dar erro

### 5.3 Onboarding (`onboarding.js`)
- [x] Tutorial curto (≤ 45 s) após "Começar" no modo mãos, com passos que só avançam quando o gesto é feito: 1) "Levanta a mão" (espera `hand-status`), 2) "Aponta para a Terra", 3) "Faz pinça para a agarrar", 4) "Larga", 5) "Duas mãos em pinça e afasta-as para fazer zoom"
- [x] Ilustrações dos gestos desenhadas em SVG/CSS (sem imagens externas)
- [x] Botão "Saltar tutorial"; só aparece na primeira visita com cada input (guardado no browser); versão adaptada para o modo telemóvel e outra para o rato
- [x] Botão "?" no HUD para rever os gestos a qualquer momento (heurística "ajuda e documentação")

### 5.4 Polimento UX (lista orientada pelas heurísticas NN/g VR/AR)
- [x] Visibilidade do estado: HUD consistente; indicador de "a ouvir" no microfone; indicador de pausa (carregar nele retoma)
- [x] Conforto: nenhuma animação de câmara brusca (`planet-focus` com easing ≥ 800 ms); sem movimento automático da câmara fora do menu (no menu a câmara deriva devagar, e para com "reduzir movimento" do sistema)
- [ ] Legibilidade: tamanhos de texto 3D/2D revistos a 1,5–2 m do ecrã; contraste
- [x] Controlo e liberdade: botão "Menu" sempre visível; "Escape" sai de qualquer modo (fecha primeiro a ajuda ou o tutorial)
- [x] Mensagens de erro todas em PT-PT e com solução (câmara, microfone, giroscópio sem https, som)
- [x] Publicar em **GitHub Pages** (HTTPS, necessário para a câmara noutros dispositivos) e pôr o link no README

### 5.5 Fecho
- [x] `README.md` final: descrição, link GitHub Pages, como correr localmente, gestos e comandos de voz, compatibilidade de browsers, estrutura, créditos das bibliotecas (a nota sobre uso de IA ficou para o relatório)
- [x] Checklist · [ ] `registo-ia.md` · [x] descrição do PR

## Critérios de aceitação
1. No telemóvel (Android Chrome), via GitHub Pages: olhar à volta com o giroscópio, tocar para selecionar, arrastar para o quiz.
2. Comandos de voz principais funcionam em Chrome desktop com ≥ 80 % de reconhecimento numa sala calma.
3. Um utilizador novo aprende os gestos (apontar, pinça, largar, zoom) pelo tutorial sem ajuda humana.
4. Nenhuma regressão nas Fases 1–4 (repetir os critérios de aceitação delas).

## Testes manuais
- [x] Android Chrome · [ ] iOS Safari (giroscópio com permissão) · [x] desktop sem webcam · [ ] Firefox (sem voz)
- [x] Tutorial do início ao fim com uma pessoa que nunca viu a app (T1 nos testes com utilizadores, 4 pessoas)

## Prompt sugerido para o agente
> Lê AGENTS.md, PLANO.md, docs/CONTRATOS.md e docs/fases/FASE-5-alternativas-ux.md. Vamos fazer a
> Fase 5 na branch `fase-5-alternativas`. O modo telemóvel e a voz têm de emitir exatamente os mesmos
> eventos que as mãos (ver CONTRATOS). Um commit por tarefa; pára no fim da 5.1 para eu testar no telemóvel.
