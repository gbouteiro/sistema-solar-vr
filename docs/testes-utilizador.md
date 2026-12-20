# Testes com utilizadores — guião

Aplicação testada: [gbouteiro.github.io/sistema-solar-vr](https://gbouteiro.github.io/sistema-solar-vr/)
(versão publicada a partir de `main`).

Formato curto: 4 participantes, sessões de 10 a 15 minutos, com os dois elementos do grupo (um orienta,
o outro observa e anota). Os resultados estão em [`resultados/sessoes.md`](resultados/sessoes.md) e os
números em [`resultados/testes-utilizador.xlsx`](resultados/testes-utilizador.xlsx).

## 1. Participantes

Identificados só por P1 a P4. Não se guarda nome, idade exata nem imagem.

| ID | Quem | Idade | Experiência com VR / jogos |
|---|---|---|---|
| P1 | Mãe (Gonçalo) | 50–59 | Nenhuma. Usa o telemóvel todos os dias, quase não joga. |
| P2 | Irmão | 12 | Muita. Joga no computador e já experimentou VR. |
| P3 | Pai | 50–59 | Nenhuma. Usa o computador só de vez em quando. |
| P4 | Mãe (Simão) | 40–49 | Nenhuma. Usa o telemóvel e o computador no dia a dia. |

## 2. Material e ambiente

- Portátil com webcam integrada, Chrome, sala com luz normal, a pessoa sentada a cerca de 1 m do ecrã.
- Telemóvel Android com o site aberto no Chrome (para a T5).
- Uma grelha de observação por pessoa (§5) e o questionário SUS em papel (§6).

## 3. Tarefas

Lidas da folha, uma de cada vez, sem explicar como se fazem.

| # | O que se lê à pessoa | Critério de sucesso |
|---|---|---|
| T1 | "Escolhe *Com as mãos*, carrega em *Começar* e faz o tutorial até ao fim." | Aparece "Pronto!" no fim do tutorial |
| T2 | "Agarra o planeta Saturno e ouve o que te dizem sobre ele." | Saturno agarrado, painel aberto e narração ouvida |
| T3 | "Aproxima a vista para veres Júpiter melhor." | Zoom de aproximação feito com Júpiter visível |
| T4 | "Joga uma ronda do quiz." | Chega ao ecrã de pontuação final (as respostas erradas não contam como falha) |
| T5 | No telemóvel: "Encontra Marte e abre a informação dele." | Painel de Marte aberto |

Conta como **com ajuda** se a pessoa ficou bloqueada e o orientador teve de dar uma pista. Conta como
**não** se a pessoa desistiu ou não chegou ao critério mesmo com ajuda.

Erros que se anotam: pinça que não agarra, planeta errado, largar sem querer, gesto que não deu
resultado, toque no sítio errado. No quiz, uma resposta errada por falta de conhecimento **não** é
erro de interação; anota-se à parte.

## 4. Protocolo de cada sessão

1. Explicar em cerca de 1 min: "Estamos a testar a aplicação, não a ti. Diz em voz alta o que estás a
   pensar." Pedir autorização oralmente e dizer que não se guardam dados pessoais nem imagem da
   câmara (a webcam só é lida no browser).
2. Dar as tarefas pela ordem T1 → T5.
3. Não ajudar, a não ser que a pessoa fique bloqueada.
4. O observador preenche a grelha durante a tarefa.
5. No fim: SUS e três perguntas abertas.
   - O que gostou mais?
   - O que foi mais difícil?
   - Sentiu cansaço nos braços ou algum desconforto?

## 5. Grelha de observação (uma por participante)

```
Participante: P__     Data: ____     Orientador: ____     Observador: ____
Experiência VR/jogos:  nenhuma / alguma / muita

| Tarefa | Conseguiu (S / A / N) | Nº erros | Que erros | O que disse |
|--------|-----------------------|----------|-----------|-------------|
| T1     |                       |          |           |             |
| T2     |                       |          |           |             |
| T3     |                       |          |           |             |
| T4     |                       |          |           |             |
|        | Pontuação no quiz: __/5                                   |
| T5     |                       |          |           |             |

S = sim · A = com ajuda · N = não

Notas gerais (postura, cansaço, luz):
```

## 6. Questionário SUS (português)

De 1 (discordo totalmente) a 5 (concordo totalmente).

| # | Frase | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| 1 | Acho que gostaria de usar esta aplicação com frequência. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 2 | Achei a aplicação desnecessariamente complexa. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 3 | Achei a aplicação fácil de usar. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 4 | Acho que precisaria da ajuda de uma pessoa com conhecimentos técnicos para conseguir usar esta aplicação. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 5 | Achei que as várias funções da aplicação estavam bem integradas. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 6 | Achei que a aplicação tinha demasiadas inconsistências. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 7 | Imagino que a maioria das pessoas aprenderia a usar esta aplicação muito rapidamente. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 8 | Achei a aplicação muito complicada de usar. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 9 | Senti-me muito confiante a usar a aplicação. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 10 | Precisei de aprender muitas coisas antes de conseguir usar esta aplicação. | ☐ | ☐ | ☐ | ☐ | ☐ |

**Cálculo (0–100):** frases ímpares valem resposta − 1; frases pares valem 5 − resposta; soma-se tudo
e multiplica-se por 2,5. A referência é 68: acima disso a usabilidade está acima da média, a partir de
80 é muito boa e abaixo de 50 há problemas sérios.
