# Fase 3 — Áudio, narração e painel de informação

| | |
|---|---|
| **Responsável** | Gonçalo (Pessoa A) |
| **Datas** | 19 – 27 dez 2026 |
| **Branch** | `fase-3-audio` |
| **Depende de** | Fase 1 completa (não precisa da F2: testar com rato de debug e eventos na consola) |
| **Desbloqueia** | Fase 4 (sons de acerto/erro, narração das perguntas), Fase 5 |

## Objetivo
Dar som e "voz" à exposição: ambiente sonoro espacial gerado em tempo real, um som característico por
planeta, sons de feedback para cada interação, narração de factos em PT-PT e um painel 3D com a
informação do planeta selecionado. Cumpre o requisito de **multimédia/áudio** (tone.js).

## Ficheiros (dono: Pessoa A)
`src/audio.js`, `src/narrator.js`, `src/info-panel.js`, `dev/audio.html`, secção `audio` de
`src/config.js`, zona `<!-- F3 -->` do `index.html`

## Tarefas (≈ 1 commit cada)

### 3.1 Motor de áudio (`audio.js`)
- [x] Carregar tone.js 15.1.22 (UMD, global `Tone`) na zona F3; `await Tone.start()` no `app-start` (política de autoplay)
- [x] Cadeia: `Tone.Volume` master → `Tone.Limiter` → destino; `audio-toggle` faz mute/unmute; estado refletido no botão do HUD
- [x] **Ambiente espacial**: *drone* com 2–3 osciladores desafinados + filtro passa-baixo com LFO lento + `Tone.Reverb` grande; volume baixo; nunca "corta" (fade in/out)

### 3.2 Som de cada planeta
- [x] A partir de `planet.som` (nota/timbre): Sol = pad grave; rochosos = sino curto (`Tone.FMSynth`/`MetalSynth`); gasosos = pad longo grave; gelados = som cristalino com eco
- [x] Tocar no `planet-grab`/`planet-selected`; enquanto agarrado, som contínuo suave que desaparece no `planet-release`
- [ ] (Opcional) som espacializado com `Tone.Panner3D` segundo a posição do planeta em relação à câmara

### 3.3 Sons de feedback (`sfx`)
- [x] `hover` (tick muito curto e baixo), `grab`, `release`, `click`, `zoom` (whoosh com ruído filtrado), `correct` (arpejo maior ascendente), `wrong` (dois tons descendentes, não agressivo), `quiz-end` (pequena fanfarra)
- [x] Limitar repetição (ex.: `hover` no máximo 1 por 150 ms) para não cansar

### 3.4 Narrador (`narrator.js`)
- [x] `speechSynthesis` com voz `pt-PT` (procurar em `getVoices()`, esperar `voiceschanged`; fallback `pt-BR`, depois a pré-definida, avisando no HUD)
- [x] Consome `narrate {text, priority}` (high → `cancel()` e fala já) e `planet-selected` no modo `explore` (diz nome + 1 facto aleatório, sem repetir o anterior)
- [x] Emite `narration-state`; baixa o volume do ambiente (ducking) enquanto fala
- [x] Comando "repetir" (`voice-command {command:'repeat'}`) repete a última frase

### 3.5 Painel de informação (`info-panel.js`)
- [x] Componente `info-panel`: painel 3D semitransparente ao lado do planeta selecionado (ou fixo à câmara, à direita), legível a 2 m
- [x] Conteúdo: nome, tipo, distância ao Sol, duração do ano e do dia, temperatura, nº de luas, facto em destaque (formatação PT: `1 234,5 km`)
- [x] Aparece com animação curta no `planet-selected`, desaparece ao fim de X s, ao selecionar outro ou ao mudar de modo
- [x] Esconder no modo `quiz` (não dar as respostas!)

### 3.6 Fecho
- [x] `dev/audio.html` com botões para testar cada som e o narrador
- [ ] Verificar que nada toca antes do "Começar" · [x] checklist · [ ] `registo-ia.md` · [x] PR

## Critérios de aceitação
1. Após "Começar" ouve-se o ambiente; o botão de som funciona; nada toca antes.
2. Selecionar cada planeta → som próprio distinguível + narração em português + painel com dados corretos.
3. Todos os `sfx` do contrato existem e soam distintos; nenhum é desagradável em repetição.
4. Narração com prioridade alta interrompe a anterior; o ambiente baixa enquanto há voz.
5. Sem erros na consola; fps não baixa de forma visível com áudio ligado.

## Testes manuais
- [x] Chrome (voz pt-PT disponível?) · [ ] Edge · [ ] Firefox (pode não ter pt-PT — fallback) · [ ] Android
- [x] Selecionar 10 planetas seguidos rapidamente — sem sobreposição caótica de vozes

## Notas técnicas
- `<script src="https://cdn.jsdelivr.net/npm/tone@15.1.22/build/Tone.js"></script>` antes dos módulos.
- `Tone.Reverb` gera o impulso de forma assíncrona: `await reverb.ready` (ou `generate()`) antes de ligar.
- Ducking: `ambient.volume.rampTo(-30, 0.3)` ao começar a falar, voltar no `onend`.

## Prompt sugerido para o agente
> Lê AGENTS.md, PLANO.md, docs/CONTRATOS.md e docs/fases/FASE-3-audio-narracao.md. Vamos fazer a
> Fase 3 na branch `fase-3-audio`. Testa com o rato de debug e com emit() na consola; não precisas
> da webcam. Um commit por tarefa; pára no fim da 3.2 para eu ouvir os sons.
