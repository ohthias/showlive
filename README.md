# ShowLive · RoboStage

Ranking ao vivo, mesa de arbitragem e telão para torneios FLL — agora como
aplicação **separada** em `showlive.robostage.com.br`, com banco próprio e a
mesma conta do RoboStage.

```
                  ┌──────────── Clerk (MESMA instância do RoboStage) ────────────┐
                  │                                                               │
 robostage.com.br │  conta / login                    showlive.robostage.com.br   │
 (app principal)  └──────────────► /hub  (organização: owner · admin · apurador) ─┘
                                    │
                                    ▼  Server Actions (Drizzle)
                           ┌──────────────────────┐
                           │  Neon · banco ShowLive│  ← separado do banco do RoboStage
                           │  events.revision ++   │  ← gatilhos em toda escrita ao vivo
                           └──────────┬───────────┘
                                      │ 1 SELECT revision/s por evento e por instância
                           ┌──────────▼───────────┐
                           │ live-hub (memória)    │  snapshot memoizado por revisão
                           └──────────┬───────────┘
                                      │ SSE  /api/live/:code/stream
              ┌───────────────────────┼────────────────────────┐
              ▼                       ▼                        ▼
        /e/CODIGO (telão)      /mesa/CODIGO (juízes)     /hub/:id (organização)
        código do evento       código da mesa (cookie)   conta RoboStage
```

## Ligas

| Liga | Como funciona |
|---|---|
| **FLL Challenge** | Missões oficiais da temporada (`data/missions.json`), maior nota com desempate pela 2ª e 3ª. |
| **Imagem da missão (FLL)** | Em Configurações → "Mesa: árbitro vê a imagem da missão" (FLL Challenge e Future Edition, ligada por padrão). Vale na hora para as mesas abertas. As imagens ficam em `public/images/missions/` (WebP, ~1,2 MB no total). |
| **FLL Future Edition** | Missões da BioGlow Future Edition (`data/future-edition.json`), penalidade por cartões (1: −10, 2: −30, 3: zera). Partida de 2:30. |
| **OBR Resgate** | O admin monta as **3 arenas** (`/hub/:id/arenas`): perigos que existem no trajeto, ladrilhos de cada seção entre checkpoints, ladrilho de saída e Desafio Surpresa (×1,5). Rodada 1 → 1ª arena, e assim por diante. Pontuação igual ao Pontuador OBR do RoboStage (`lib/obr/obr.ts`); a mesa só marca o que existe na arena. Classificação pela **soma das 2 maiores notas**, desempate pela **menor soma dos tempos** (manual oficial 2025). Rodada de 5 min. |
| **Desafios extras (OBR)** | Opcionais. Criados no construtor de desafios; cada um vira uma rodada "extra" com **ranking próprio** no telão, fora da classificação geral. |
| **Personalizado** | Construtor de desafios (abaixo). |

## Desafios personalizados

Além das regras oficiais da FLL, o organizador pode criar o próprio desafio
(`/hub/:id/desafio`) ou um template reutilizável (`/hub/templates`):

1. **Tipo** — Missões (pontos por tarefas), Contra o tempo (menor tempo
   vence), Avaliação por juízes (rubrica com pesos) ou Medição (cm, kg…).
2. **Nome e objetivo.**
3. **Funcionamento** — maior/menor vence, unidade, casas decimais, tempo por
   tentativa, nunca negativo.
4. **Regras de funcionamento** — texto livre, vira o regulamento.
5. **Itens da súmula** — Sim/Não, Quantidade, Opções, Nota (rubrica), Medida,
   Tempo (digitado ou cronometrado na mesa), com itens obrigatórios.
6. **Penalidades** — por ocorrência, com máximo.

O construtor gera o **regulamento** (aba para imprimir ou mandar às equipes) e
tem uma aba **Testar súmula**, que mostra exatamente o que a mesa verá. Há 4
modelos prontos (Seguidor de Linha, Resgate na Arena, Apresentação do
Projeto, Lançamento de Precisão). O cálculo fica em
`lib/competition/challenge.ts` e é
refeito no servidor; o ranking entende "menor vence" (tempo), inclusive no
desempate e nos playoffs.

## Códigos de acesso

- Evento criado em **Preparação** não tem código nenhum.
- Ao ficar **Ao vivo**, o código do telão e um código por mesa são gerados na hora.
- Ao voltar para Preparação ou Encerrar, todos deixam de funcionar: `/e/CODIGO`
  dá 404, a entrada recusa o código, a mesa não envia notas e o telão aberto
  recebe o estado final e desconecta.
- Ao reativar, todos os códigos são **novos** (o cookie da mesa guarda o
  código, então sessões antigas também caem).
- Fora do ar, a organização acompanha pelo hub e vê o telão em
  `/hub/:id/previa`.

## Templates

`/hub/templates`, em três abas. Tudo é da conta de quem criou, e cada evento
guarda a própria cópia: mudar ou apagar um template não mexe em evento.

- **Eventos** — a configuração inteira: formato, desafio ou arenas, rodadas,
  mesas, rubricas, salas, regras, visual do telão, local, formulário de
  inscrição, conduta, página, planta e prêmios. Nunca guarda equipes, pessoas,
  data, notas, partidas, inscrições recebidas nem códigos. Nasce em **Novo
  template**, no botão **Template** da lista de eventos ou em Configurações do
  evento, onde também dá para salvar por cima de um que já existe. Até 30.
- **Pré-prontos** — nove eventos do ShowLive (Regional FLL, Etapa OBR, Copa de
  seguidor de linha...), em `lib/events/ready-templates.ts`. Não ficam no
  banco: são montados na hora pelas regras de Novo evento, com o id
  `pronto:nome`. Da conta usam só temporada, local, organização e contato.
  Para mudar um, a pessoa guarda uma cópia. Modelo novo é um item em
  `READY_TEMPLATES`; o teste cria um evento com cada um.
- **Rubricas** — escala, critérios e pesos. Do zero, de um modelo pronto ou do
  marcador ao lado de uma rubrica do evento. Até 50.
- **Desafios** — os do construtor. Até 50.

Usar um template não publica nada: inscrições, página e planta começam fora do ar.
Criar, duplicar e usar template passam pela mesma configuração
(`lib/events/blueprint.ts`). Configuração nova de evento que deva ir junto
entra em `snapshotEvent` e em `createFromBlueprint`. Na API, o campo é
`eventTemplateId`, e o catálogo traz a lista em `eventTemplates`.

## Painel do evento

`/hub/:id` mostra, nesta ordem: a etapa da vez, as outras etapas, o que espera
por você, os números do dia e os blocos das funções ligadas. Na preparação e
no encerramento, `optional` em `lib/hub/thread.ts` separa "Obrigatório" de "Se
quiser". No celular, o botão **Todas** abre o menu inteiro.

## Novo evento

A janela segue a do painel do RoboStage. O kit dela
(`components/stage/core/FormDialog.tsx`) veio de `@robostage/stageui`: mudança
de visual começa lá.

## Primeiro evento com o Bit

`/hub/primeiro-evento`: quatro perguntas (tipo, nome, data e local, equipes) e
uma conferência. É a porta de entrada de quem ainda não tem evento; o hub vazio
leva para lá. As perguntas e o que cada resposta vira ficam em
`lib/onboarding/first-event.ts` (puro); o evento nasce de um pré-pronto, pela
mesma criação de Novo evento. Pré-pronto novo precisa entrar em `KINDS`. O
rascunho fica no `sessionStorage` até criar. O Bit com expressões é
`components/bit/Bit.tsx`.

## Página de recursos

`/recursos`, pública: cada tela com imagem, passo a passo, onde fica e quem usa.
O conteúdo está em `lib/guide/features.ts` e as imagens em
`public/images/recursos`, tiradas com dados inventados. O menu do evento abre a
explicação da tela em que a pessoa está. **Seção nova no menu exige um item no
guia**, com imagem: `tests/guide.test.ts` falha sem ele.

## Configurações gerais

`/hub/configuracoes` (antes, `/hub/preferencias`), da conta: quem organiza,
contato, local de sempre, template inicial e os padrões de evento novo, telão,
mesas e voluntários, além de "confirmar antes de enviar" e "manter tela
ligada" para quando a própria pessoa arbitra. Eventos que já existem não mudam.
Chave nova entra em `UserPrefs` e `DEFAULT_PREFS`; `cleanPrefs` cuida do resto.

## Configurações do evento

Em **Configurações → Voluntários e administração** (e **Creator → Exibição** para o telão):

**Administradores**
- **Aprovar notas antes do telão** — notas das mesas entram como pendentes, vão
  para a fila em Visão geral (aprovar uma/todas, recusar). O público não vê
  pendentes; o telão comemora só quando aprova. Desligar aprova as pendentes.
- **Pausar envios** — mesas por código ficam bloqueadas (aviso no letreiro e na mesa).
- **Aviso para as mesas** — faixa fixa no topo da mesa (até 200 caracteres, nunca vai ao telão).
- **Apuradores podem corrigir e aprovar** — libera Pontuações para o papel Apurador.
- Telão: **mostrar número/organização da equipe** e **QR code de acesso**.

**Voluntários (regras definidas pelo admin)**
- **Janela de correção** (0–60 min) — a mesa corrige ou apaga a própria nota;
  trava quando o prazo acaba ou a nota é aprovada.
- **Equipe confirma a súmula** — o envio exige marcar "a equipe conferiu".
- **Voluntários controlam o cronômetro** — se desligado, a mesa só vê o tempo.
- **Mesa vê a classificação**.
- **Rodadas por mesa** (em Acessos) — cada código avalia só as rodadas marcadas.

**Ajustes do aparelho** (ícone na mesa, salvos no próprio celular): tema escuro,
botões grandes, vibrar ao enviar, manter tela ligada.

## Creator

`/hub/:id/creator` (admins) reúne tudo o que o público vê. As abas mexem num
único **rascunho**, com desfazer/refazer; a prévia mostra o rascunho na página
real e o público só vê a mudança em **Publicar**. Se outra pessoa publicou a
mesma parte antes, o servidor recusa em vez de apagar o trabalho dela
(`app/actions/creator.ts`).

- **Visual:** tema do evento (lista abaixo).
- **Cenas:** até 12. Sete disposições; na **cena livre** a pessoa arrasta blocos
  (texto, imagem, classificação, cronômetro, hora, rodada, últimas notas, QR,
  câmera, faixa de cor). Cada cena pode ter cores, fundo e transição próprios.
  Textos aceitam `{evento}`, `{rodada}`, `{lider}` e `{codigo}`.
- **Rodízio:** o telão troca sozinho entre as cenas marcadas. A cena é calculada
  pelo relógio do servidor (`sceneAt`), então todos os telões trocam juntos.
- **Transições:** entre cenas (8), entre páginas da classificação e a
  comemoração de nota nova.
- **Celular:** o que o visitante vê em tela pequena: seções, ordem, abas,
  textos, links, patrocinadores e, se quiser, visual próprio
  (`lib/live/mobile.ts`, `components/live/MobileView.tsx`).
- **Exibição:** opções do telão e câmera; estas gravam na hora.

Não há migração: cenas, transições e rodízio ficam em `event_settings.scenes`;
o celular, em `events.theme.mobile`. O que falta recebe um padrão na leitura.

## Premiação

`/hub/:id/premiacao` (só admins) monta a cerimônia de entrega dos prêmios e a
conduz ao vivo. Segue o modelo do [Slidev](https://sli.dev): slides com layout,
cliques, transição e notas do apresentador. O Slidev em si é um app Vue
compilado por apresentação, então aqui o motor é próprio
(`components/awards/AwardsStage.tsx`) e a cerimônia pode ser **exportada** em
`.md` para abrir lá (`lib/awards/slidev.ts`).

- **Montar:** escolhe os prêmios (rubricas, desafios extras, partida,
  classificação geral), a ordem de entrega e um modelo de cerimônia. As
  vencedoras vêm dos resultados e podem ser trocadas; se o resultado mudar
  depois, o slide avisa.
- **Prêmios:** 5 layouts (Holofote, Pódio, Envelope, Painel, Cartaz), 4 tipos de
  suspense (tambores, contagem, sorteio de nomes, nenhum), finalistas, empates e
  prêmio individual com nome digitado. Revela do 3º ao 1º.
- **Slides de texto:** capa, abertura de bloco, frase, texto, duas colunas,
  imagem, citação, mural das equipes, contagem regressiva e encerramento.
- **Apresentar** (`/premiacao/apresentar`): próximo passo, vencedoras, notas e
  tempo. Teclado, passador de slides ou celular. **Ensaio** não mostra nada ao
  público; **Colocar no telão** assume todas as telas abertas em `/e/CODIGO`
  (exige evento ao vivo).
- **Janela de projeção** (`/premiacao/tela`): segunda tela do mesmo computador,
  por `BroadcastChannel`. Depois de aberta, segue os cliques mesmo sem internet.

**Sigilo:** a cerimônia fica em `event_awards`, fora de `event_settings`. O
telão só recebe o recorte do passo atual (`awardsView`); o nome da vencedora
sai do servidor no clique da revelação, nunca antes. Ao mexer nisso, mantenha
`tests/awards.test.ts` passando.

### Modelos das temporadas da FIRST

Na montagem, seis modelos trazem cenário, cores, frases e a lista de prêmios
oficiais do programa: **BIOGLOW**, **UNEARTHED** e **SUBMERGED** (FLL
Challenge), **BIOBUZZ** e **DECODE** (FTC) e **REBUILT** (FRC). O modelo da
temporada do evento já vem marcado. As cores e o cenário também ficam em
"Padrão da cerimônia → Cores e cenário", sem remontar os slides.

- Dados e textos: `lib/awards/seasons.ts`. Temporada nova = um item em
  `SEASON_LOOKS`, outro em `SEASON_MODELS`, o rótulo em `PALETTES`
  (`lib/awards/awards.ts`) e um desenho em `components/awards/Scenery.tsx`.
- Na FLL, Core Values, Projeto, Design, Desempenho e Champion's se preenchem
  com os resultados. Na FTC, o Think usa a rubrica de portfólio e o Inspire, a
  classificação geral, se existirem. Os demais são escolhidos à mão.
- Os cenários são desenhos próprios. Logos oficiais não são redesenhados: use o
  arquivo da FIRST num slide de imagem.

## Cronograma

`/hub/:id/cronograma` planeja, publica e acompanha a programação do evento. A
página pública fica em `/programacao/LINK` e funciona com o evento em
preparação.

- **Dias:** cada um com data, identificação, abertura, início das atividades e
  encerramento. Podem ser seguidos ou não. Trocar a data ou a ordem de um dia
  leva a programação, as partidas e as avaliações dele junto.
- **Atividades, pausas e blocos:** pausas (almoço, cerimônias, premiação,
  manutenção…) reservam o horário do evento todo ou só de alguns espaços e
  categorias, e podem se repetir em vários dias como série. Blocos agrupam
  (etapa, sessão, período) em até 3 níveis.
- **Sem cadastro repetido:** partidas de alianças e sessões de avaliação
  aparecem sozinhas e continuam nas próprias tabelas; arrastar aqui muda o
  horário lá. Mesas, arenas da OBR, campos e salas já vêm como locais.
- **Conferência:** local ocupado, equipe em dois lugares, atividade durante
  pausa e fora do funcionamento **impedem** salvar sem justificativa.
  Responsável duplicado, intervalo curto, fora do bloco e falta de horário só
  avisam. Exceções ficam registradas com motivo e autor.
- **Visualizações:** ao vivo, lista, linha do tempo (arrastar ou Alt + setas),
  calendário e agenda por local ou equipe.
- **Por equipe:** a lista agrupa por equipe (inclusive as sem compromisso), a
  linha do tempo troca a equipe ao arrastar entre faixas, a página pública tem
  "Por equipe" e a impressão gera uma folha para cada uma.
- **Andamento:** pelo relógio ou manual (Ajustes → Regras). O atraso pode
  empurrar as próximas do mesmo local ou o dia todo e avisar no telão.
- **Publicação:** link próprio, atualização a cada mudança ou só ao publicar,
  visibilidade por cronograma e por atividade, `.ics`, impressão/PDF e a faixa
  "agora / a seguir" no telão.

**Para quem mexe no código:** as regras são funções puras em `lib/schedule/`
(`ops.ts` edita, `conflicts.ts` confere, `public.ts` decide o que sai do hub).
`store.ts` grava tudo numa instrução SQL só, que confere `event_schedule.version`:
se alguém gravou antes, `mutate.ts` relê e aplica de novo. Horários são minutos
dentro de um dia (`day_id` + `start_min`), no fuso do evento. Ao mudar o que é
público, mantenha `tests/schedule.test.ts` passando.

Migração: `drizzle/0012_schedule.sql`.

## Discursos

`/hub/:id/discursos` (só admins) escreve os discursos do evento, gerais ou de
um prêmio, para imprimir em A5 ou abrir por link.

- **Modelos:** abertura, orientações, agradecimentos, encerramento e um texto
  por prêmio da FLL, da FTC, do pódio e das rubricas e desafios extras do
  evento, em tom animado ou formal (`lib/speeches/templates.ts`).
- **Texto:** variáveis (`{evento}`, `{equipes}`, `{premio}`, `{vencedora}`…),
  `**negrito**` e orientações de cena entre colchetes. Mostra o tempo de fala.
- **Impressão:** A5 com arte no verso (seis desenhos próprios nas cores do
  evento, ou uma imagem por link), uma por folha ou duas por A4 para cortar. O
  texto longo continua em outra folha.
- **Link** (`/discurso/LINK`): um por discurso e um com todos os liberados.
  Abre sem conta, com letra ajustável, tela acesa e rolagem no ritmo da fala.
  Desativar troca o endereço.

**Sigilo:** a vencedora só sai do hub com "Mostrar a vencedora" ligado. Sem
isso, `readySpeech` a troca por "leia o nome no envelope", mesmo se o nome foi
digitado no meio do texto. Ao mexer nisso, mantenha `tests/speeches.test.ts`
passando.

Migração: `drizzle/0013_speeches.sql`.

## Duplicar, credenciar e atender

- **Duplicar evento** (botão em cada evento de `/hub`, para dono e admins): cria
  outro em preparação com o mesmo formato, desafio ou arenas, rodadas, mesas,
  visual e configurações. Equipes, rubricas e salas, e acessos são opcionais.
  Resultados, partidas, horários e códigos nunca vão (`lib/events/duplicate.ts`).
- **Credenciamento** (`/hub/:id/credenciamento`): chegada das equipes, itens
  conferidos (editáveis), número de pessoas e observação. O link
  `/credenciamento/LINK` abre para voluntários sem conta; desativar troca o
  endereço.
- **Chamados** (`/hub/:id/chamados`): o botão **Ajuda** da mesa e da sala de
  avaliação abre um pedido; a organização vê o aviso em qualquer página do
  evento no hub, assume e resolve. Um pedido ativo por mesa ou sala. Só com o
  evento ao vivo, e nunca aparece no telão.

Migração: `drizzle/0014_event_tools.sql`.

## Rubricas para voluntários

Em **Avaliação › Rubricas**, cada rubrica tem o botão **Abrir para voluntários**:
o link `/rubrica/LINK` abre sem conta, lista as equipes que faltam e mostra a
ficha. Funciona em preparação e ao vivo; desativar troca o endereço.

- **Uma resposta por equipe em cada rubrica**, venha do link, da sala ou do hub.
  O índice `rubric_evaluations_one_answer` garante isso no banco.
- Ficha enviada fica fechada para todos. Um admin usa **Reabrir** (em Rubricas ›
  Respostas, na ficha ou no retorno da equipe) e ela volta como rascunho, com o
  que já estava preenchido.
- Equipe sem sessão ganha uma sem sala nem horário, que o **Gerar cronograma**
  aproveita (`lib/judging/sheets.ts`).

Migração: `drizzle/0015_rubric_links.sql`.

## Inscrição de equipes

`/inscricao/LINK` recebe inscrições sem conta, com o evento em preparação. Em
`/hub/:id/inscricoes` (admins) ficam o link, as vagas, o prazo, o texto da
página e os pedidos.

- Pedido: para conferir → confirmada, lista de espera ou recusada. Confirmar cria
  a equipe na mesma instrução SQL.
- A última vaga não é disputada: `showlive_register_team` (migração 0018) trava a
  linha do evento e decide em fila.
- A equipe acompanha em `/inscricao/LINK/TOKEN`. O ShowLive não envia e-mail.
- **Contatos** ficam em `team_registrations`, só para admins, e nunca entram no
  snapshot. O dono pode apagá-los.

**Formulário personalizado:** em Inscrições › Formulário, a organização liga,
desliga ou torna obrigatórios os campos comuns e cria até 20 perguntas (texto,
número, data, sim ou não, opções, declaração e lista de participantes). Tudo em
`lib/registration/form.ts`, puro, usado pela tela e pelo servidor. Cada resposta
guarda a pergunta junto, então mudar o formulário não muda o que já foi enviado.

## Conduta

`/hub/:id/conduta` (admins): código de conduta com modelo, aceite obrigatório na
inscrição e versão (mudar o texto sobe a versão). As ocorrências ficam só para
admins, não mexem em nota e nunca entram no snapshot.

## Página do evento

`/evento/LINK`, montada em `/hub/:id/pagina`. O mesmo endereço serve para o
convite, o dia e o resultado. `loadPublicEvent` (`lib/page/store.ts`) é a única
porta: só devolve o que está ligado. O resultado vem do snapshot **público**, só
com o evento encerrado, e começa desligado por causa da premiação.

Migração: `drizzle/0019_event_page.sql`.

Blocos em ordem escolhida pela organização: horários por equipe, resultado, sobre, bom saber, planta, fotos, dúvidas, equipes e conduta. Avisos e chamadas se atualizam sozinhos (`GET /api/evento/:slug`, a cada 20 s). O editor mostra a prévia do rascunho num iframe (`/pagina/previa`). Vencedoras e resultado só saem do servidor com o evento encerrado e a seção ligada.

## Operação ao vivo

Migração: `drizzle/0020_operations.sql`. Regras puras em `lib/ops/`, com testes em `tests/operations.test.ts`.

- **Central** (`/hub/ID/central`): locais, atrasos, mesas com a tela aberta, chamados e envios para decidir, relidos a cada 10 s (`GET /api/central/:id`, só membros). O atraso de um local é medido pelo primeiro horário vencido sem resultado, ou pelo último resultado que invadiu o horário seguinte. Vencidos há mais de 1h30 saem da conta e viram um aviso só.
- **Fila** (`/fila`): partidas, sessões e atividades com equipes. Sem agenda, usa quem falta na rodada atual. Aponta ausentes (só se o credenciamento estiver em uso), conflito de horário e quem chamar. Chamada vale para `team_calls`; o público vê as sem resposta por até 20 min na página do evento.
- **Assistente** (`/assistente`): regras em `lib/ops/insights.ts`, sem modelo de linguagem. Cada sugestão mostra a conta e o efeito antes; aplicar passa por `editSchedule`, com a mesma conferência de conflitos. Operações novas do cronograma: `swap` e `venue`.
- **Planta** (`/planta`): vista de cima em SVG, até 5 andares e 200 peças. Área livre por pontos, à mão livre ou puxando os vértices de qualquer peça (`points` relativos à caixa, passo de meia célula; geometria pura em `lib/venue/shape.ts`). Desenhos em `components/venue/art.tsx`, cores em `app/map.css`: nada estica, o espaço maior repete o módulo. Cada formato tem a própria arena (`ARENA_ART`). Pública só com a chave ligada **e** a página do evento no ar.
- **Presença**: mesas e salas avisam a cada 30 s (`POST /api/presenca/:id`). Fora do ar depois de 90 s.

### Sem internet

Funciona na mesa (as duas) e no credenciamento. O telão, o hub, a sala de avaliação e o cronômetro precisam de conexão.

- `public/sw.js` guarda a página da mesa e do credenciamento por link para abrir sem rede. Só em produção.
- Nota nova sem resposta em 12 s vai para o `localStorage` (`lib/offline/outbox.ts`) e sai por `POST /api/sincronizar/:id`. É rota, não Server Action, porque o aparelho pode estar com uma versão anterior do site.
- O servidor recalcula tudo e o id do envio evita repetição. Se outra nota chegou antes, o envio vira conflito em `offline_ops` e a organização escolhe na Central. Nada é sobrescrito nem descartado sozinho.
- Correção de nota já enviada precisa de conexão. Sair da mesa apaga a cópia guardada.

## Prêmios

`/hub/ID/premiacao/premios`, só admins. Cada prêmio tem quem classifica (rubrica, partida, geral ou júri), regras de elegibilidade, indicações e decisão. `lib/prizes/prizes.ts` pula as inelegíveis e nunca desempata. Decidir fora da regra exige justificativa; mudar a regra reabre a decisão. "Levar para a cerimônia" cria ou atualiza slides com `source: prize:<id>`, sem ir ao telão.

## Hub: fio, funções e criação

O Hub responde "o que precisa de mim agora?" com o modelo da Bancada do RoboStage.

- **O fio** (`lib/hub/thread.ts`, puro) muda com a fase: o que falta para ir ao
  vivo, o ciclo "Agora" e o fechamento. Só uma etapa fica na vez. O que impede
  ir ao vivo é uma regra só (`lib/hub/readiness.ts`), usada pelo fio e por
  `setEventStatus`.
- **Funções** (`lib/hub/functions.ts`): Conduzir, Apurar, Transmitir e Avaliar
  ligam e desligam blocos do painel. Ficam em `user_preferences.prefs`, por
  cargo, e **não mudam permissão**.
- **Blocos** (`components/hub/blocks/`): leem o mesmo snapshot ao vivo. Só
  Avaliação busca à parte, porque nunca entra no snapshot.
- **Criação** (`lib/events/create.ts`): formato, data, local, equipes, mesas,
  visual, rubricas, salas, aprovação e mata-mata. O Hub e a API usam a mesma
  função.
- **API** `GET` e `POST /api/v1/events`: chamada pelo servidor do RoboStage com o
  token do Clerk em `Authorization: Bearer`. Contrato em `lib/api/events.ts`.

Migração: `drizzle/0017_event_details.sql`.

## Resumo pós-evento

`/hub/:id/resumo` (admins) mostra um ponto alto e um baixo de cada quesito:
arena, ritmo, arbitragem, rubricas, cronograma, credenciamento e chamados. Abaixo
vêm os detalhes, o gráfico de resultados por meia hora e as anotações da
organização, com o que melhorar no próximo evento. Dá para copiar como texto ou
imprimir em PDF. Antes de encerrar, o resumo aparece como parcial.

- Tudo sai do que já está gravado (`lib/recap`). Quesito sem registro aparece
  como sem dados, nunca como ponto baixo.
- Cronograma, credenciamento e chamados são opcionais: sem as tabelas deles, o
  resumo segue com o resto.

Migração: `drizzle/0016_recap_notes.sql`.

## Estilo do telão

Em **Creator → Visual**, com prévia ao vivo do rascunho (a prévia muda
a cada clique; o telão só muda em **Publicar**). Tudo fica em `events.theme`
(jsonb), então não há migração: temas antigos recebem os padrões de
`resolveTvStyle` (`lib/live/themes.ts`).

- **Temas prontos:** RoboStage, RoboStage Azul, Arena Neon, Placar Esportivo,
  Claro, Unearthed, Submerged, Masterpiece, OBR Resgate, Cidade (vídeo).
- **Cores:** fundo, destaque, texto e secundária, com aviso de contraste.
- **Fundo:** liso, degradê, holofote, aurora (animada) ou malha, ou então
  imagem/vídeo próprios.
- **Padrão:** pontos, grade, diagonais, colmeia, circuito ou relevo, com
  ajuste de intensidade.
- **Tabela:**
  - tabela clássica;
  - cartões;
  - compacta (1,5× equipes por página);
  - duas colunas (2× equipes por página).
  - As páginas são distribuídas por igual.
- **Painéis:** vidro, sólido ou contorno.
- **Cantos:** RoboStage (chanfrado), arredondado ou reto.
- **Fontes** (servidas pelo próprio app via `@fontsource`):
  - títulos: Roboto, Space Grotesk, Sora, Oswald, Bebas Neue, Orbitron e Chakra Petch;
  - números: Roboto Mono, JetBrains Mono, Orbitron ou a mesma dos títulos.
- **Animações:** desligadas, suaves ou completas. As completas incluem:
  - fundo e padrão em movimento;
  - reordenação deslizante (FLIP);
  - contagem do placar;
  - brilho na líder;
  - raios e confete na comemoração;
  - barra de tempo do slide.
- **Medalhas** de ouro, prata e bronze no top 3, e **setas** ▲/▼ para quem
  mudou de posição (ficam 25 s na tela).
- `prefers-reduced-motion` é respeitado.

## Quem entra onde

| Tela | Rota | Acesso | O que faz |
|---|---|---|---|
| Landing | `/` | público | apresentação + campo de código |
| Entrada | `/entrar` | público | um campo para os dois tipos de código |
| **Hub** | `/hub`, `/hub/:id/*` | conta RoboStage + vínculo no evento | criar/configurar eventos, equipes, notas, telão, acessos |
| **Mesa** | `/mesa/:codigoEvento` | código da mesa (cookie assinado) **ou** membro do evento | súmula com as missões oficiais, cronômetro |
| **Telão** | `/e/:codigoEvento` | código do evento | ranking, comemoração, letreiro, playoffs, cronômetro |

Papéis no hub: **Dono** (tudo, inclusive apagar), **Admin** (configura tudo e
convida pessoas), **Apurador** (abre a mesa e acompanha). Convites são feitos
pelo e-mail da conta RoboStage; se a pessoa ainda não tem conta, o convite fica
pendente e vira acesso no primeiro login dela no ShowLive.

## O que veio da versão antiga e o que mudou

| | Antes (dentro do RoboStage) | Agora |
|---|---|---|
| Papéis | public / visitor / volunteer | telão (código do evento) / mesa (código da mesa) / hub com 3 papéis |
| Dados | `team.points` em JSON, `-1` = não avaliado | tabelas `teams`, `rounds`, `scores` com `unique(team, round)` |
| Atualização | polling a cada 10 s | SSE (~1 s), fallback para polling se a rede bloquear streaming |
| Nota | calculada no navegador | recalculada no servidor com o motor de `utils/scores.ts` do RoboStage (inclui `requires` e portões da BioGlow) |
| Duas mesas na mesma equipe | gravavam as duas | o banco recusa a segunda |
| `event_active` | liga/desliga | status `Preparação → Ao vivo → Encerrado` |
| Ocultar notas até o fim da rodada | no cliente | **no servidor** (a nota nem chega ao telão) |
| Novos | — | vários admins, códigos de mesa revogáveis, correção de nota com histórico, cronômetro compartilhado, avisos no letreiro, pódio final, CSV |

Regras mantidas: maior nota com desempate pela 2ª e 3ª (modo "soma" opcional);
playoffs semifinal (top 4 → top 2) ou final direta (top 2); "só rodada atual"
na mesa; GP fora do total e PT dentro.

## Rodando localmente (sem Neon)

```bash
npm install --legacy-peer-deps
cp .env.example .env.local
# Para testar sem Neon, use o Postgres embutido:
#   SHOWLIVE_DATABASE_URL=pglite://.pglite
npm run demo:seed     # DEMO26 (FLL, mesa MESA22), CORR26 (contra o tempo, mesa TEMP22), RESG26 (OBR, mesa ARENA2) e um evento em preparação
npm run dev           # http://localhost:3001
```

- Telão: <http://localhost:3001/e/DEMO26>
- Mesa: <http://localhost:3001/entrar> → `MESA22`
- Hub: precisa das chaves do Clerk (use as de desenvolvimento do RoboStage) e
  `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in` para logar localmente.

Testes: `npm test` (ranking/desempate/playoffs, motor de pontuação e as
migrações + gatilhos de revisão num Postgres embutido).

## Deploy (Vercel + Neon)

1. **Neon** — crie um projeto novo (ex.: `showlive`, região `sa-east-1`).
   Copie a connection string **pooled** (`-pooler`) para `SHOWLIVE_DATABASE_URL`
   e rode as migrações:
   ```bash
   SHOWLIVE_DATABASE_URL=... npx drizzle-kit migrate
   ```
   A `0001_realtime_triggers.sql` cria os gatilhos que incrementam
   `events.revision` (sem ela o telão não atualiza). A `0002` adiciona
   desafios, templates e preferências, e apaga os códigos de eventos fora do ar.
   A `0003` adiciona as ligas Future Edition e OBR (arenas, extras, desempate por tempo).
   A `0004` adiciona a opção de mostrar a imagem da missão ao árbitro.
   A `0005` adiciona as configurações de voluntários/administradores
   (aprovação de notas, pausa, janela de correção, rodadas por mesa, QR no telão).
   As migrações `0006` a `0008` adicionam julgamento, alianças e configurações
   do telão. A `0009` centraliza os códigos ativos de eventos, mesas e salas
   para garantir unicidade global durante eventos simultâneos.

2. **Vercel** — projeto novo apontando para este diretório, domínio
   `showlive.robostage.com.br`, região de função `gru1`. Fluid Compute ligado
   (padrão), porque o stream SSE fica aberto até 50 s por conexão
   (`maxDuration = 60`). Variáveis: todas do `.env.example`.
   `SHOWLIVE_SECRET`: `openssl rand -base64 32`.

3. **Clerk** — use as **mesmas** chaves de produção do RoboStage. Em
   produção o Clerk compartilha a sessão entre subdomínios do mesmo domínio,
   então quem já está logado no RoboStage entra direto no hub. O login
   acontece em `robostage.com.br/sign-in` e volta para cá.

## Ajustes no RoboStage principal (não incluídos aqui)

- `app/layout.tsx`: no `<ClerkProvider>`, adicionar
  `allowedRedirectOrigins={["https://showlive.robostage.com.br"]}` para o
  login poder voltar ao ShowLive.
- `app/(public)/showlive/page.tsx`: trocar o aviso de "fora do ar" pelos
  links `https://showlive.robostage.com.br` (hub) e `/entrar` (código).
- `next.config.ts`: redirecionar `/universe` → `https://showlive.robostage.com.br/entrar`
  e `/universe/:a/:b` → `https://showlive.robostage.com.br/e/:a`.
- `proxy.ts`: as rotas `/showlive(.*)` e `/universe(.*)` podem sair da lista
  pública quando os redirecionamentos estiverem ativos.
- Os dados antigos (Supabase) não são migrados automaticamente: os eventos
  antigos eram de temporadas passadas e o formato mudou.

## Estrutura

```
app/
  page.tsx, entrar/            landing e entrada por código
  e/[code]/                    telão
  mesa/[code]/                 mesa de arbitragem
  hub/                         hub de administração (layout + 6 seções)
  api/live/[code]/stream       SSE
  api/live/[code]/snapshot     JSON (fallback, OBS/overlays)
  actions/                     Server Actions (eventos, equipes, notas, acessos, telão)
db/schema.ts                   schema Drizzle (banco do ShowLive)
drizzle/                       migrações (+ gatilhos de realtime)
lib/
  auth/                        autenticação, papéis, convites e preferências
  codes/                       geração, resolução e ciclo de vida dos códigos
  competition/                desafios, alianças, partidas, pontuação e ranking
  judging/                    julgamento, rubricas e presets de avaliação
  live/                        snapshots, SSE, telão, temas e cronômetro
  obr/                         regras, tipos e pontuação da OBR
data/missions.json             cópia de public/data/missions.json do RoboStage
```

Os módulos de `lib/` são organizados por domínio para manter responsabilidades
relacionadas próximas e tornar os imports explícitos. As telas e Server Actions
consomem esses módulos pelos caminhos `@/lib/<domínio>/<módulo>`.

Ao atualizar as missões no RoboStage, copie `public/data/missions.json` (e
`public/data/fll/future-edition.json`) para `data/` aqui, e as imagens de
`public/images/missions/` para `public/images/missions/` — os JSON daqui
apontam para as versões `.webp`.
