# Avaliação com as heurísticas de VR e AR (NN/g)

Até que ponto a aplicação cumpre as heurísticas dos dois artigos dados nas aulas, com a evidência dos
testes com utilizadores ([`sessoes.md`](sessoes.md)). Os números dos problemas (#1 a #10) são os da
tabela "Problemas encontrados" desse ficheiro.

- Kendrick, A. (2021). *10 Usability Heuristics Applied to Virtual Reality*. Nielsen Norman Group.
- Behnam, S., & Budiu, R. (2022). *The Usability of Augmented Reality*. Nielsen Norman Group.

**Avaliação:**
- **Cumpre**: a aplicação aplica a heurística e os testes não mostraram problemas de gravidade 2 ou mais.
- **Em parte**: aplica-a, mas os testes mostraram pelo menos um problema de gravidade 2 ou mais.
- **Não cumpre**: não há nada na aplicação para a heurística.

---

## 1. Heurísticas de VR

| # | Heurística | O que a aplicação faz | Evidência dos testes | Problemas | Avaliação |
|---|---|---|---|---|---|
| 1 | **Visibilidade do estado do sistema** (*Visibility of System Status*) | HUD com o modo, o estado da mão ("Mão detetada" / "Sem mão"), a pausa das órbitas e o microfone a ouvir. Pré-visualização da câmara com a mão desenhada. Planeta realçado quando o cursor está por cima. Sons ao apontar, agarrar, largar e acertar. Progresso e pontos no quiz. | T2 (agarrar Saturno) teve 100 % de sucesso. Mas P1, P3 e P4 falharam pinças sem perceber porquê: o estado da mão está no HUD, longe de onde a pessoa olha. | #1 (3) | Em parte |
| 2 | **Correspondência com o mundo real** (*Match Between System and the Real World*) | Dados reais dos planetas, tamanho comparado com a Terra e régua de distância ao Sol. A pinça imita o gesto de apanhar um objeto. Termos do dia a dia em português ("agarrar", "largar", "aproximar"). | Todos agarraram Saturno (T2) com a pinça. No quiz, P1 e P3 largaram o planeta "no Sol" e não contou, porque o alvo é o anel: o que é lógico para a pessoa não é o que o sistema aceita. | #5 (2) | Em parte |
| 3 | **Controlo e liberdade do utilizador** (*User Control and Freedom*) | Botão "Menu" sempre visível, Escape para sair, "Saltar tutorial", "Sair do quiz", pausa das órbitas (por voz, com o aviso "Em pausa" no HUD para retomar), botões separados para calar o som e o narrador, e um gesto para fechar a informação. | P1 e P3 não descobriram como fechar o painel ("E agora como é que tiro isto daqui?"), e P2 saiu do quiz sem querer e teve de recomeçar. | #4 (2), #6 (2) | Em parte |
| 4 | **Consistência e normas** (*Consistency and Standards*) | O mesmo gesto faz o mesmo em todos os modos: a pinça agarra a explorar e no quiz, e o toque longo é o equivalente no telemóvel. Todas as formas de interação escolhem os planetas da mesma maneira. O painel de informação é o mesmo para qualquer planeta. Os ícones do HUD seguem convenções conhecidas (? para ajuda, microfone, ecrã inteiro). Única diferença deliberada: com as mãos, a informação abre ao agarrar no computador e só ao largar no telemóvel, por falta de espaço no ecrã. | Nenhum participante referiu comportamentos diferentes para a mesma ação. P1 passou do computador para o telemóvel (T5) sem dificuldade. | — | Cumpre |
| 5 | **Prevenção de erros** (*Error Prevention*) | Histerese na pinça, para não largar com o tremor da mão. Folga à volta dos planetas e tamanho mínimo no ecrã para os mais pequenos. Para sair do quiz com as mãos é preciso segurá-las abertas 1,5 s, com o botão a encher. | P4 deixou de falhar pinças depois de acertar na distância à câmara. Mas o gesto de sair disparou sem querer quando P2 se espreguiçou, e P1 e P3 tocaram ou agarraram o planeta ao lado entre os planetas interiores. | #6 (2), #7 (2) | Em parte |
| 6 | **Reconhecer em vez de recordar** (*Recognition Rather than Recall*) | Ajuda (?) com todos os gestos do modo em uso, com ilustrações. Instrução do gesto no próprio painel da pergunta do quiz. Opção "Rever o tutorial". | O zoom com duas mãos foi esquecido depois do tutorial ou feito ao contrário (P1, P3, P4); P3: "são muitos gestos para decorar". P4 só encontrou o gesto de sair do quiz na ajuda. | #2 (3), #9 (1) | Em parte |
| 7 | **Flexibilidade e eficiência de uso** (*Flexibility and Efficiency of Use*) | Quatro formas de interagir (mãos, toque, rato e voz); a voz funciona em conjunto com qualquer uma das outras. Atalhos de voz para quem já conhece a app ("mostra Neptuno" leva direto ao planeta). Escape e roda do rato no computador. | P2, com experiência de jogos, fez tudo sem ajuda; os participantes sem experiência usaram o tutorial e a ajuda. A mesma tarefa no telemóvel (T5) teve 100 % de sucesso. | — | Cumpre |
| 8 | **Design estético e minimalista** (*Aesthetic and Minimalist Design*) | HUD numa só linha. O painel fecha sozinho ao fim de 15 s. Disposição própria para o ecrã grande, o telemóvel ao alto e o telemóvel deitado. | P4 gostou mais "do aspeto dos planetas e das cores". Mas no telemóvel ao alto o painel tapa quase toda a cena (P1), e o cartão do tutorial tapa parte do painel do planeta (P4). | #8 (2), #10 (1) | Em parte |
| 9 | **Ajudar a reconhecer, diagnosticar e recuperar de erros** (*Help Users Recognize, Diagnose, and Recover from Errors*) | Mensagens de erro em português que dizem o que fazer a seguir (câmara recusada, microfone, giroscópio sem https, som). Se a câmara falha, a app passa sozinha para o toque ou o rato. No quiz aparece uma dica depois de dois erros. | A dica do quiz foi notada e elogiada (P3). Mas quando a pinça falha ou o planeta cai fora do anel não há mensagem nenhuma: P3 perguntou "Larguei no Sol, porque é que não contou?". | #1 (3), #5 (2) | Em parte |
| 10 | **Ajuda e documentação** (*Help and Documentation*) | Tutorial curto em que cada passo só avança quando o gesto é feito, com versões para as mãos, o toque e o rato. Ajuda (?) sempre disponível, também pelo comando de voz «ajuda». | T1 (tutorial) chegou ao fim com todos, dois deles com ajuda. P4 encontrou na ajuda o gesto que não sabia. | #9 (1) | Cumpre |

**Resumo VR:** cumpre 3 (consistência, flexibilidade, ajuda), cumpre em parte 7 e não falha
nenhuma por completo. Os problemas mais graves (gravidade 3) estão na visibilidade do estado da mão
(#1) e em ter de recordar os gestos (#2).

---

## 2. Recomendações de AR

O artigo de AR estuda aplicações de telemóvel que juntam o mundo real e conteúdo virtual. A aplicação
usa a câmara para ler as mãos e o telemóvel como janela para a cena, por isso a maior parte das
recomendações aplica-se.

| # | Recomendação | O que a aplicação faz | Evidência dos testes | Problemas | Avaliação |
|---|---|---|---|---|---|
| 1 | **Garantir que as funções AR se descobrem e se encontram** (*Ensure Discoverability and Findability of AR Features in Ecommerce Apps*) | Não se aplica diretamente: é sobre lojas online. O equivalente aqui, escolher a forma de interagir, está no ecrã inicial ("Com as mãos" / "Toque ou rato") e o microfone tem botão próprio no HUD. | Não foi avaliado nos testes. | — | Não se aplica |
| 2 | **Considerar o contexto e as limitações do utilizador** (*Consider Users' Context and Limitations*) | Alternativas para quem não tem webcam ou está noutro sítio (telemóvel, rato). Voz e narração em vez de só texto. O ecrã inicial avisa que o modo das mãos usa a webcam, e a autorização só é pedida no "Começar". | A distância da mão à câmara foi a maior dificuldade de quem nunca usou gestos (P1, P3, P4). Três participantes sentiram cansaço nos braços e ombros nas tarefas mais longas (zoom e quiz). | #1 (3), #3 (3) | Em parte |
| 3 | **Instruções e sinalizadores claros** (*Use Clear Instructions and Signifiers*) | Tutorial passo a passo, com ilustrações dos gestos. Instrução do gesto escrita na pergunta do quiz. Realce do planeta e cursor em anel a mostrar onde a mão aponta. | O tutorial levou todos até ao fim (T1), dois deles com ajuda. Mas o gesto para fechar o painel não tem nenhum sinal no ecrã, o de sair do quiz só aparece em letra pequena no botão "Sair do quiz" (P4 só o encontrou na ajuda) e o zoom foi esquecido. | #2 (3), #4 (2), #9 (1) | Em parte |
| 4 | **Texto e controlos visíveis em qualquer fundo** (*Ensure that Text and Controls Are Visible Across Different Backgrounds*) | O HUD, o painel, o tutorial e o quiz têm fundo escuro sólido por trás do texto. Os nomes dos planetas, que ficam por cima do céu e das órbitas, têm contorno e sombra escuros. | Nenhum participante referiu dificuldade em ler o texto ou encontrar os botões. | — | Cumpre |
| 5 | **A experiência deve bastar a si própria** (*Make the AR Feature Self-Sufficient*) | Tudo acontece dentro da cena: a informação de cada planeta, a comparação com a Terra, o quiz e a ajuda. Nunca é preciso sair da aplicação. | Todas as tarefas foram feitas sem sair da cena. | — | Cumpre |
| 6 | **A interface não deve atrapalhar a cena** (*The UI Should Not Interfere with the AR Feature*) | O painel abre ao lado dos planetas no ecrã grande. No telemóvel, a informação só abre depois de largar o planeta agarrado e a pré-visualização da câmara afasta-se do painel. | No telemóvel ao alto o painel tapa quase toda a cena (P1), e num portátil mais pequeno o cartão do tutorial tapa parte do painel (P4). | #8 (2), #10 (1) | Em parte |
| 7 | **Usar narração áudio para aumentar a imersão** (*Consider Audio Narration to Increase Immersiveness*) | Narrador em português de Portugal que lê um facto de cada planeta e as perguntas do quiz, com o comando de voz «repete». Som próprio para cada planeta. | P1 gostou mais "da narração e dos sons"; T2 (agarrar Saturno e ouvir) teve 100 % de sucesso. | — | Cumpre |

**Resumo AR:** das 6 recomendações que se aplicam, cumpre 3 (texto visível, experiência completa,
narração) e cumpre em parte 3 (contexto e limitações, instruções, interface por cima da cena).

### Conclusões do artigo que os testes confirmam

- **A experiência de jogos transfere-se** (*Gaming Experience Transfers to AR*): P2, o único com
  experiência de jogos e de VR, fez tudo sozinho e deu a nota SUS mais alta (92,5). Os três
  participantes sem experiência deram entre 52,5 e 80.
- **As melhores experiências são imersivas, interativas e educativas** (*Best AR Experiences Are
  Immersive, Interactive, and Educational*): o que os participantes mais gostaram foi a narração e
  os sons, a informação dos planetas, o quiz, agarrar os planetas e o aspeto dos planetas.
- **A tecnologia não deve ser gratuita** (*AR Should Not Be Gratuitous*): os gestos servem a tarefa
  (agarrar um planeta e levá-lo ao Sol) e o telemóvel serve para olhar à volta, mas o zoom com duas
  mãos foi o gesto mais esquecido (#2) e uma das tarefas que mais cansaram (#3), o que sugere uma alternativa mais
  simples.

---

## 3. Conclusão

A aplicação cumpre bem a consistência, a flexibilidade (quatro formas de interagir), a ajuda, a
narração e a autonomia da experiência. As falhas concentram-se na **entrada por gestos**: saber se a
câmara está a ver a mão (#1), lembrar os gestos menos usados (#2), o cansaço dos braços (#3) e a
falta de mensagens quando um gesto não resulta (#1, #5). Estas são as prioridades da lista "Aspetos a
melhorar" em [`sessoes.md`](sessoes.md).
