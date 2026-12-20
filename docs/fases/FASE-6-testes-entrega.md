# Fase 6 — Testes com utilizadores, relatório, vídeo e entrega

| | |
|---|---|
| **Responsáveis** | Pessoa A + Pessoa B (líder dos testes e análise: **Pessoa B**; líder do vídeo e empacotamento: **Pessoa A**) |
| **Datas** | 2 – 12 jan 2027 · entrega **12 jan, 23:00** · apresentação **13 jan** |
| **Branch** | `fase-6-entrega` (só `docs/` e correções pequenas; correções de código vão para a branch do dono do ficheiro) |
| **Depende de** | Fases 1–5 em `main` (congelar funcionalidades a **4 jan**) |

## Objetivo
Validar a aplicação com utilizadores reais, analisar os resultados à luz das heurísticas de VR e AR da
NN/g, escrever o relatório (6–10 páginas, 7 tópicos), gravar o vídeo promocional (30–60 s) e entregar.

## Ficheiros
`docs/testes-utilizador.md`, `docs/resultados/` (dados anonimizados), `docs/relatorio/`,
`docs/apresentacao/`, `video/` (fora do Git se for grande — usar *release* ou entregar só no Moodle)

## 6.1 Preparar os testes (B, 2–3 jan)
- [x] `docs/testes-utilizador.md` com:
  - **Participantes:** 6–8 (colegas, família), variar experiência com VR; consentimento verbal; sem dados pessoais (P1…P8)
  - **Ambiente:** portátil com webcam, sala com luz normal, ecrã a ~1 m; um teste também no telemóvel
  - **Tarefas** (com critério de sucesso e tempo máximo):
    - T1 Completar o tutorial
    - T2 Agarrar Saturno e ouvir a narração
    - T3 Fazer zoom para ver melhor Júpiter
    - T4 Pausar as órbitas
    - T5 Completar uma ronda do quiz
    - T6 (telemóvel) Encontrar Marte e selecioná-lo
    - T7 (voz) Dizer "mostra Neptuno"
  - **Métricas:** taxa de sucesso, tempo por tarefa, nº de erros (pinças falhadas, planeta errado), pedidos de ajuda
  - **Protocolo:** *think-aloud*; o observador não ajuda salvo bloqueio > 60 s
  - **Questionário pós-teste:** SUS (10 itens, escala 1–5, em PT) + 3 perguntas abertas (o que mais gostou, o que foi mais difícil, sentiu desconforto/cansaço nos braços?)
  - **Grelha de observação** por participante

## 6.2 Executar (A + B, 3–6 jan)
- [ ] Teste-piloto com 1 pessoa → corrigir o guião
- [x] Sessões (~15 min cada); registar tudo na grelha; folha de cálculo com os dados (4 participantes)

## 6.3 Analisar (B, 6–8 jan)
- [x] Estatísticas por tarefa (sucesso %, tempo médio/mediana, erros) + pontuação SUS (média, comparação com 68)
- [x] **Grelha de heurísticas** — para cada uma das 10 heurísticas de *"10 Usability Heuristics Applied to Virtual Reality"* (NN/g): como a app a cumpre, evidência dos testes, problemas encontrados, gravidade (0–4)
- [x] O mesmo para as recomendações de *"The Usability of Augmented Reality"* (NN/g) que se aplicam (entrada por gestos, feedback, ergonomia/"gorilla arm", visibilidade do estado)
- [x] Lista de problemas priorizada → secção "aspetos a melhorar"
- [ ] Corrigir até 3 problemas críticos se houver tempo (dono do ficheiro)

## 6.4 Relatório (A + B, 7–11 jan) — PDF 6–10 páginas
Estrutura (os 7 tópicos do enunciado):
| Secção | Conteúdo | Quem |
|---|---|---|
| a. Objetivo e descrição | conceito, contexto museu, casos de uso, screenshots | A |
| b. Funcionalidades | por fase/módulo, hardware de interação, multimédia; **tabela "feito por humano / com IA"** a partir de `docs/registo-ia.md` | A (F1,3,5) + B (F2,4) |
| c. Testes com utilizadores | processo, participantes, tarefas, resultados, SUS, análise com heurísticas VR/AR | B |
| d. Aspetos a melhorar | problemas priorizados e porquê | B |
| e. Conclusões | | A |
| f. Referências | enunciado, NN/g (2 artigos), A-Frame, MediaPipe, tone.js, Web Speech API, NASA fact sheet, recursos do enunciado | A |
| g. URL do Git | `https://github.com/gbouteiro/sistema-solar-vr` + GitHub Pages | A |

## 6.5 Vídeo promocional (A, 8–10 jan) — .mp4, 30–60 s
- [ ] Guião: 0–5 s título · 5–20 s mão a agarrar Saturno (gravação de ecrã + câmara mostrando a mão real) · 20–35 s zoom e narração · 35–50 s quiz com acerto · 50–60 s telemóvel/voz + logótipo e URL
- [ ] Música: gerada com o próprio tone.js da app (gravar o áudio da app) — sem músicas com direitos
- [ ] Exportar 1080p, H.264, < 50 MB

## 6.6 Entrega (A, até 12 jan 23:00)
- [ ] Tag `v1.0` em `main`
- [ ] `.zip` com o projeto (sem `.git` pesado se o Moodle limitar tamanho)
- [ ] PDF do relatório · `.mp4` do vídeo · tudo no Moodle
- [ ] Ensaiar a apresentação de 13 jan (demo ao vivo + plano B: vídeo, caso a webcam/luz da sala falhe)

## Critérios de aceitação
- Todos os ficheiros entregues no Moodle antes das 23:00 de 12 jan.
- Relatório cobre os 7 tópicos e indica claramente o que foi feito com IA.
- Dados dos testes anonimizados e guardados em `docs/resultados/`.
