/**
 * Conteúdo da página /recursos. Cada seção do evento (SECTIONS, em components/hub/EventNav.tsx)
 * precisa de um item aqui, com imagem em public/images/recursos: tests/guide.test.ts confere.
 * Mudou uma tela? Troque a imagem e revise os passos.
 */
export type Audience = "organizacao" | "voluntarios" | "publico";
export const AUDIENCES: { id: Audience; label: string }[] = [
  { id: "organizacao", label: "Organização" },
  { id: "voluntarios", label: "Voluntários" },
  { id: "publico", label: "Público e equipes" },
];

export interface GuideImage {
  src: string;
  width: number;
  height: number;
  alt: string;
}
export interface Feature {
  /** Âncora em /recursos. */
  id: string;
  /** Seção do menu do evento, como em SECTIONS de EventNav.tsx. */
  section?: string;
  title: string;
  audience: Audience[];
  /** Onde fica, na ordem em que a pessoa clica. */
  where: string;
  text: string;
  steps: string[];
  tip?: string;
  images: GuideImage[];
}
export interface Moment {
  id: string;
  title: string;
  text: string;
  features: Feature[];
}

export const GUIDE: Moment[] = [
  {
    id: "criar",
    title: "Começar",
    text: "Do zero até o evento existir.",
    features: [
      {
        id: "primeiro-evento",
        title: "Primeiro evento com o Bit",
        audience: ["organizacao"],
        where: "Hub, Criar com o Bit",
        text: "Quatro perguntas, uma por vez, e uma conferência no fim. O Bit cuida das regras, das rodadas e das mesas.",
        steps: [
          "Diga que tipo de evento é. Se ainda não sabe, escolha Só quero experimentar.",
          "Dê um nome. Data e local podem ficar para depois.",
          "Cole as equipes, abra inscrições ou use as de exemplo.",
          "Confira e toque em Criar evento.",
        ],
        tip: "Recarregar a página não apaga as respostas.",
        images: [
          { src: "/images/recursos/criar.webp", width: 1500, height: 740, alt: "Assistente do primeiro evento na etapa de equipes, com o Bit à esquerda e um esboço do telão à direita" },
        ],
      },
      {
        id: "templates",
        title: "Templates",
        audience: ["organizacao"],
        where: "Hub, Templates",
        text: "Eventos inteiros como ponto de partida: os pré-prontos do ShowLive e os que você guardar. Rubricas e desafios também.",
        steps: [
          "Abra Templates e escolha um pré-pronto.",
          "Toque em Usar para criar um evento com ele.",
          "Gostou da configuração de um evento seu? Em Configurações, toque em Salvar como template.",
        ],
        tip: "Um template nunca guarda equipes, notas ou códigos. Mudar o template não mexe em evento já criado.",
        images: [
          { src: "/images/recursos/templates.webp", width: 1500, height: 798, alt: "Página de templates com os eventos pré-prontos do ShowLive" },
        ],
      },
      {
        id: "preparacao",
        title: "O que falta para ir ao vivo",
        audience: ["organizacao"],
        where: "Evento, Visão geral",
        text: "Na preparação, o painel separa o obrigatório do opcional e põe no topo a etapa da vez.",
        steps: [
          "Abra o evento e siga o botão da faixa vermelha.",
          "Resolva o que está em Obrigatório. O resto é se você quiser.",
          "Quando tudo estiver feito, toque em Ir ao vivo.",
        ],
        tip: "Na preparação dá para ensaiar com notas de teste e zerar tudo antes do dia.",
        images: [
          { src: "/images/recursos/preparacao.webp", width: 1500, height: 782, alt: "Painel do evento em preparação, com as etapas obrigatórias e opcionais" },
        ],
      },
    ],
  },
  {
    id: "preparar",
    title: "Preparar",
    text: "Antes do dia do torneio.",
    features: [
      {
        id: "desafio",
        section: "/desafio",
        title: "Desafio próprio",
        audience: ["organizacao"],
        where: "Evento, Desafio",
        text: "Crie a sua prova quando ela não é de uma liga pronta: missões, tempo, avaliação de juízes ou medição.",
        steps: [
          "Escolha o tipo de desafio e escreva o objetivo.",
          "Monte os itens da súmula e as penalidades.",
          "Em Testar súmula, preencha como se fosse a mesa.",
          "Em Regulamento, imprima ou mande para as equipes.",
        ],
        tip: "Em FTC e alianças, a mesma tela se chama Súmula e alianças.",
        images: [
          { src: "/images/recursos/desafio.webp", width: 1500, height: 862, alt: "Construtor de desafios com os quatro tipos: missões, contra o tempo, avaliação por juízes e medição" },
        ],
      },
      {
        id: "arenas",
        section: "/arenas",
        title: "Arenas da OBR",
        audience: ["organizacao"],
        where: "Evento, Arenas e extras",
        text: "Cada uma das três rodadas da OBR Resgate usa uma arena. Aqui você diz o que existe em cada uma.",
        steps: [
          "Escolha a arena no topo.",
          "Marque os elementos e as seções que ela tem.",
          "Salve. A mesa só vai mostrar o que existe ali.",
          "Se quiser, crie desafios extras, com ranking próprio.",
        ],
        images: [
          { src: "/images/recursos/arenas.webp", width: 1500, height: 942, alt: "Editor das três arenas da OBR Resgate" },
        ],
      },
      {
        id: "inscricoes",
        section: "/inscricoes",
        title: "Inscrições",
        audience: ["organizacao", "publico"],
        where: "Evento, Inscrições",
        text: "Uma página pública para a equipe se inscrever sem criar conta, com vagas, prazo e perguntas suas.",
        steps: [
          "Defina vagas e prazo e abra as inscrições.",
          "Copie o link e divulgue.",
          "Confira cada pedido: confirmar, deixar em espera ou recusar.",
          "Em Formulário, escolha o que perguntar.",
        ],
        tip: "O ShowLive não envia e-mail. A equipe acompanha o pedido pelo link que recebe ao se inscrever, então precisa guardá-lo.",
        images: [
          { src: "/images/recursos/inscricoes.webp", width: 1500, height: 1006, alt: "Pedidos de inscrição com botões para confirmar, pôr em espera ou recusar" },
        ],
      },
      {
        id: "equipes",
        section: "/equipes",
        title: "Equipes",
        audience: ["organizacao"],
        where: "Evento, Equipes",
        text: "A lista de quem compete. Dá para colar tudo de uma vez, com número e escola.",
        steps: [
          "Cole os nomes, um por linha.",
          "Toque em Adicionar. Nomes repetidos são ignorados.",
          "Use o lápis para corrigir nome, número ou escola.",
        ],
        images: [
          { src: "/images/recursos/equipes.webp", width: 1500, height: 942, alt: "Campo para colar a lista de equipes e a lista das já cadastradas" },
        ],
      },
      {
        id: "cronograma",
        section: "/cronograma",
        title: "Cronograma",
        audience: ["organizacao", "voluntarios", "publico"],
        where: "Evento, Cronograma",
        text: "Dias, atividades e pausas num lugar só. Partidas de alianças e avaliações aparecem sozinhas.",
        steps: [
          "Informe os dias e os horários de abertura e encerramento.",
          "Adicione atividades, pausas e blocos.",
          "Resolva os avisos: local ocupado, equipe em dois lugares.",
          "Em Publicação, gere o link para as equipes.",
        ],
        tip: "No dia, marque um atraso e as próximas atividades podem andar junto.",
        images: [
          { src: "/images/recursos/cronograma.webp", width: 1500, height: 1071, alt: "Cronograma na visão ao vivo, com as próximas atividades e os botões Iniciar, Suspender e Atraso" },
        ],
      },
      {
        id: "planta",
        section: "/planta",
        title: "Planta",
        audience: ["organizacao", "publico"],
        where: "Evento, Planta",
        text: "O mapa do lugar, visto de cima, com mesas, salas e a área de cada equipe.",
        steps: [
          "Toque em Montar com os locais do evento.",
          "Arraste as peças e desenhe paredes ou áreas.",
          "Salve e ligue Mostrar na página do evento.",
        ],
        tip: "O público só vê a planta com a página do evento no ar.",
        images: [
          { src: "/images/recursos/planta.webp", width: 1500, height: 1071, alt: "Planta de um ginásio com três mesas, salas, arquibancada e área das equipes" },
        ],
      },
      {
        id: "credenciamento",
        section: "/credenciamento",
        title: "Credenciamento",
        audience: ["organizacao", "voluntarios"],
        where: "Evento, Credenciamento",
        text: "Quem chegou, com quantas pessoas e o que falta entregar.",
        steps: [
          "Ajuste os itens de conferência da chegada.",
          "Toque em Criar link e mande para quem fica na recepção.",
          "Na chegada, marque Chegou e os itens entregues.",
          "Use Copiar quem falta para cobrar no grupo.",
        ],
        tip: "O voluntário abre o link no celular, sem conta. Funciona mesmo se a internet cair.",
        images: [
          { src: "/images/recursos/credenciamento.webp", width: 1500, height: 1006, alt: "Lista de credenciamento com 11 de 12 equipes presentes e os itens conferidos" },
        ],
      },
      {
        id: "conduta",
        section: "/conduta",
        title: "Conduta",
        audience: ["organizacao"],
        where: "Evento, Conduta",
        text: "O código de conduta do evento, com um modelo para adaptar, e o registro de ocorrências.",
        steps: [
          "Revise o texto com a sua organização.",
          "Ligue. As equipes passam a aceitar ao se inscrever.",
          "Registre ocorrências na mesma tela.",
        ],
        tip: "As ocorrências ficam só para admins. Não mudam nota e nunca vão ao telão.",
        images: [
          { src: "/images/recursos/conduta.webp", width: 1500, height: 1038, alt: "Código de conduta ligado, com o texto que as equipes aceitam" },
        ],
      },
      {
        id: "acessos",
        section: "/acessos",
        title: "Acessos",
        audience: ["organizacao"],
        where: "Evento, Acessos",
        text: "Os códigos do público e das mesas, e quem ajuda na organização.",
        steps: [
          "Crie uma mesa para cada arena, com um nome claro.",
          "Convide admins e apuradores pelo e-mail da conta RoboStage.",
          "Ao ficar ao vivo, entregue a cada mesa o código dela.",
          "Se um código vazar, troque ou desative na hora.",
        ],
        tip: "Os códigos só existem com o evento ao vivo. Se ele sair do ar e voltar, todos são novos.",
        images: [
          { src: "/images/recursos/acessos.webp", width: 1500, height: 1038, alt: "Código do evento e códigos das mesas de arbitragem" },
        ],
      },
    ],
  },
  {
    id: "conduzir",
    title: "No dia",
    text: "Com o evento ao vivo.",
    features: [
      {
        id: "visao-geral",
        section: "",
        title: "Painel ao vivo",
        audience: ["organizacao"],
        where: "Evento, Visão geral",
        text: "O que precisa de você agora: notas para aprovar, rodada em andamento e números do dia.",
        steps: [
          "Siga a faixa do topo: ela muda conforme o evento anda.",
          "Aprove ou recuse as notas em Esperando você.",
          "Mais abaixo, controle o cronômetro, a cena do telão e os avisos.",
        ],
        tip: "A aprovação de notas é opcional. Ligue em Configurações.",
        images: [
          { src: "/images/recursos/painel.webp", width: 1500, height: 1103, alt: "Painel ao vivo com duas notas esperando aprovação e o andamento das rodadas" },
        ],
      },
      {
        id: "mesa",
        title: "Mesa de arbitragem",
        audience: ["voluntarios"],
        where: "showlive.robostage.com.br/entrar",
        text: "A súmula no celular ou no tablet. O juiz marca as missões e o ShowLive calcula a nota.",
        steps: [
          "Entre com o código da mesa e o seu nome. Não precisa de conta.",
          "Escolha a equipe.",
          "Marque cada missão e confira o total embaixo.",
          "Toque em Enviar.",
        ],
        tip: "Se a internet cair, a nota fica guardada no aparelho e segue quando a conexão voltar.",
        images: [
          { src: "/images/recursos/mesa-equipe.webp", width: 780, height: 1520, alt: "Mesa no celular: escolha da equipe" },
          { src: "/images/recursos/mesa-sumula.webp", width: 780, height: 1520, alt: "Mesa no celular: súmula da equipe, com o total e o botão Enviar" },
        ],
      },
      {
        id: "central",
        section: "/central",
        title: "Central",
        audience: ["organizacao", "voluntarios"],
        where: "Evento, Central",
        text: "Uma tela para ficar aberta na coordenação: locais, atrasos, chamados e mesas conectadas.",
        steps: [
          "Deixe aberta num computador. Ela se atualiza sozinha.",
          "Comece por O que precisa de alguém.",
          "Use Mudar situação para avisar que um local parou.",
          "Se duas notas chegarem para a mesma equipe, decida aqui qual vale.",
        ],
        images: [
          { src: "/images/recursos/central.webp", width: 1500, height: 846, alt: "Central com os problemas que precisam de alguém agora" },
        ],
      },
      {
        id: "fila",
        section: "/fila",
        title: "Fila",
        audience: ["organizacao", "voluntarios"],
        where: "Evento, Fila",
        text: "Quem chamar, em ordem de horário, e quem está faltando.",
        steps: [
          "Escolha com quantos minutos de antecedência chamar.",
          "Toque em Chamar equipe. A chamada aparece na página do evento.",
          "Marque Chegou ou Ausente.",
          "Se uma equipe faltar, veja a troca sugerida.",
        ],
        images: [
          { src: "/images/recursos/fila.webp", width: 1500, height: 1071, alt: "Fila com três equipes para chamar e uma sugestão de troca de horário" },
        ],
      },
      {
        id: "assistente",
        section: "/assistente",
        title: "Assistente",
        audience: ["organizacao"],
        where: "Evento, Assistente",
        text: "Sugestões para recuperar atraso ou encaixar quem faltou, e um relatório do momento.",
        steps: [
          "Leia a sugestão e o motivo.",
          "Abra para ver o que muda antes de aplicar.",
          "Copie o relatório para o grupo da organização.",
        ],
        tip: "Ele segue regras fixas sobre os horários do evento. Nada muda sem alguém da organização aplicar.",
        images: [
          { src: "/images/recursos/assistente.webp", width: 1500, height: 1038, alt: "Assistente sugerindo a troca de dois horários, com o relatório do momento" },
        ],
      },
      {
        id: "pontuacoes",
        section: "/pontuacoes",
        title: "Pontuações",
        audience: ["organizacao"],
        where: "Evento, Pontuações",
        text: "Todas as notas, equipe por equipe e rodada por rodada.",
        steps: [
          "Toque numa nota para abrir a súmula.",
          "Corrija, ou apague para a mesa avaliar de novo.",
          "Baixe tudo em CSV.",
        ],
        tip: "Toda correção fica no histórico. Notas tracejadas esperam aprovação.",
        images: [
          { src: "/images/recursos/pontuacoes.webp", width: 1500, height: 942, alt: "Tabela de pontuações por rodada, com uma nota esperando aprovação" },
        ],
      },
      {
        id: "partidas",
        section: "/partidas",
        title: "Partidas de alianças",
        audience: ["organizacao"],
        where: "Evento, Partidas",
        text: "Em FTC, sumô e outros duelos, o cronograma de partidas e os resultados.",
        steps: [
          "Em Gerar cronograma, diga quantas partidas cada equipe joga.",
          "Ajuste ou crie uma partida avulsa.",
          "Lance o resultado aqui ou deixe para a mesa.",
        ],
        images: [
          { src: "/images/recursos/partidas.webp", width: 1500, height: 1215, alt: "Partidas entre alianças vermelha e azul, com resultados e próximas" },
        ],
      },
      {
        id: "avaliacao",
        section: "/avaliacao",
        title: "Avaliação por rubricas",
        audience: ["organizacao", "voluntarios"],
        where: "Evento, Avaliação",
        text: "Salas, horários e fichas para projeto, design e valores. Comece de um modelo pronto ou crie a sua rubrica.",
        steps: [
          "Em Rubricas, adicione as do evento.",
          "Em Salas, crie uma para cada banca.",
          "Em Cronograma, gere os horários.",
          "O avaliador entra com o código da sala e preenche a ficha.",
        ],
        tip: "Sem salas? Use Abrir para voluntários na rubrica e mande o link.",
        images: [
          { src: "/images/recursos/avaliacao.webp", width: 1500, height: 942, alt: "Ficha de avaliação com níveis de 1 a 4 para cada critério" },
        ],
      },
      {
        id: "chamados",
        section: "/chamados",
        title: "Chamados",
        audience: ["organizacao", "voluntarios"],
        where: "Evento, Chamados",
        text: "O botão Ajuda da mesa e da sala avisa a organização, sem ninguém sair do lugar.",
        steps: [
          "Na mesa, toque em Ajuda e diga o que precisa.",
          "No hub, o aviso aparece em qualquer tela do evento.",
          "Toque em Vou atender e, depois, em Resolvido.",
        ],
        tip: "Chamados nunca aparecem no telão.",
        images: [
          { src: "/images/recursos/chamados.webp", width: 1500, height: 253, alt: "Chamado de problema técnico com os botões Vou atender e Resolvido" },
        ],
      },
    ],
  },
  {
    id: "mostrar",
    title: "Mostrar",
    text: "O que o público vê.",
    features: [
      {
        id: "telao",
        title: "Telão",
        audience: ["publico"],
        where: "showlive.robostage.com.br/e/CÓDIGO",
        text: "A classificação ao vivo no projetor, na TV ou no celular de quem assiste.",
        steps: [
          "Com o evento ao vivo, toque em Telão no topo.",
          "Abra o endereço no computador do projetor e ponha em tela cheia.",
          "Divulgue o código do evento para o público.",
        ],
        tip: "Antes do dia, veja como fica em Prévia do telão.",
        images: [
          { src: "/images/recursos/telao.webp", width: 1500, height: 891, alt: "Telão com a classificação, as notas por rodada, o cronômetro e as últimas notas" },
        ],
      },
      {
        id: "creator",
        section: "/creator",
        title: "Creator",
        audience: ["organizacao"],
        where: "Evento, Creator",
        text: "Onde o telão e a versão de celular ganham a cara do evento: cores, fundo, cenas e transições.",
        steps: [
          "Em Visual, escolha um tema ou as suas cores.",
          "Em Cenas, monte telas e um rodízio entre elas.",
          "Acompanhe na prévia.",
          "Toque em Publicar para o público ver.",
        ],
        tip: "Até publicar, tudo é rascunho. A aba Exibição é a exceção: grava na hora.",
        images: [
          { src: "/images/recursos/creator.webp", width: 1500, height: 1103, alt: "Creator com a prévia do telão e as abas Visual, Cenas, Transições, Celular e Exibição" },
        ],
      },
      {
        id: "pagina",
        section: "/pagina",
        title: "Página do evento",
        audience: ["organizacao", "publico"],
        where: "Evento, Página do evento",
        text: "Um endereço só, do convite ao resultado: data, local, horários por equipe, avisos e dúvidas.",
        steps: [
          "Escreva a apresentação e as informações úteis.",
          "Toque em Publicar.",
          "Baixe o QR para cartaz.",
          "No dia, publique avisos na mesma tela.",
        ],
        tip: "O resultado começa desligado, para não entregar a premiação antes da hora.",
        images: [
          { src: "/images/recursos/pagina.webp", width: 780, height: 1520, alt: "Página pública do evento no celular" },
          { src: "/images/recursos/pagina-editor.webp", width: 1500, height: 942, alt: "Editor da página, com endereço, código QR e avisos do dia" },
        ],
      },
      {
        id: "premiacao",
        section: "/premiacao",
        title: "Premiação",
        audience: ["organizacao"],
        where: "Evento, Premiação",
        text: "Decida os prêmios e apresente a cerimônia no telão, com suspense.",
        steps: [
          "Em Prêmios, ajuste os critérios e decida cada um.",
          "Toque em Levar para a cerimônia.",
          "Em Cerimônia, escolha o modelo e ajuste os slides.",
          "Ensaie em Apresentar. Na hora, toque em Colocar no telão.",
        ],
        tip: "O nome da vencedora só sai do servidor no clique da revelação. A tela de quem apresenta mostra antes, então não a projete.",
        images: [
          { src: "/images/recursos/premiacao.webp", width: 1500, height: 992, alt: "Tela de quem apresenta a cerimônia, com o slide atual e os próximos" },
        ],
      },
      {
        id: "discursos",
        section: "/discursos",
        title: "Discursos",
        audience: ["organizacao", "voluntarios"],
        where: "Evento, Discursos",
        text: "Textos prontos para abertura, agradecimentos e prêmios, com o tempo de fala.",
        steps: [
          "Toque em Novo discurso e marque os modelos.",
          "Ajuste o texto. Nome do evento e número de equipes entram sozinhos.",
          "Imprima os cartões ou libere um link para quem vai ler.",
        ],
        images: [
          { src: "/images/recursos/discursos.webp", width: 1500, height: 1167, alt: "Editor de discursos com a lista, o tempo de fala e o texto da abertura" },
        ],
      },
    ],
  },
  {
    id: "fechar",
    title: "Fechar e ajustar",
    text: "Depois do evento, e as regras dele.",
    features: [
      {
        id: "resumo",
        section: "/resumo",
        title: "Resumo",
        audience: ["organizacao"],
        where: "Evento, Resumo",
        text: "O balanço do evento: o que foi bem, o que foi mal e o que melhorar no próximo.",
        steps: [
          "Encerre o evento no topo do painel.",
          "Leia os altos e baixos de cada quesito.",
          "Anote o que melhorar enquanto está fresco.",
          "Copie o texto ou imprima em PDF.",
        ],
        images: [
          { src: "/images/recursos/resumo.webp", width: 1500, height: 1071, alt: "Resumo do evento com pódio e pontos altos e baixos por quesito" },
        ],
      },
      {
        id: "configuracoes",
        section: "/configuracoes",
        title: "Configurações do evento",
        audience: ["organizacao"],
        where: "Evento, Configurações",
        text: "Critério do ranking, rodadas, mata-mata, aprovação de notas e o que os voluntários podem fazer.",
        steps: [
          "Confira data, local e temporada.",
          "Escolha o critério da classificação.",
          "Em Controle das notas, ligue a aprovação antes do telão.",
          "Em Regras das mesas, diga o que o voluntário pode fazer.",
        ],
        tip: "A temporada só pode mudar enquanto não houver notas.",
        images: [
          { src: "/images/recursos/configuracoes.webp", width: 1500, height: 1071, alt: "Configurações do evento, com informações e critério do ranking" },
        ],
      },
      {
        id: "configuracoes-gerais",
        title: "Configurações gerais",
        audience: ["organizacao"],
        where: "Hub, Configurações",
        text: "O que se repete em todo evento seu: quem organiza, contato, local e padrões.",
        steps: [
          "Preencha organização, contato e local de sempre.",
          "Escolha os padrões de evento novo, telão e mesas.",
          "Salve. Vale para os próximos eventos.",
        ],
        tip: "Eventos que já existem não mudam.",
        images: [
          { src: "/images/recursos/configuracoes-gerais.webp", width: 1500, height: 798, alt: "Configurações gerais da conta" },
        ],
      },
    ],
  },
];

export const FEATURES = GUIDE.flatMap((m) => m.features);

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Todas as palavras precisam aparecer, sem ligar para acento. */
export function matches(f: Feature, query: string, audience: Audience | null): boolean {
  if (audience && !f.audience.includes(audience)) return false;
  const text = fold([f.title, f.text, f.where, f.tip ?? "", ...f.steps].join(" "));
  return fold(query).split(/\s+/).every((w) => text.includes(w));
}
