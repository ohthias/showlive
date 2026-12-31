import type { SpeechInput } from "./speech";

/**
 * Modelos de discurso. Textos próprios, para editar à vontade: o que cada
 * prêmio reconhece segue a descrição pública do programa, sem copiar o texto.
 */

export type Tone = "warm" | "formal";
export const TONES: Record<Tone, string> = { warm: "Animado", formal: "Formal" };

export interface SpeechTemplate {
  id: string;
  group: string;
  title: string;
  hint: string;
  make: (tone: Tone) => Pick<SpeechInput, "kind" | "title" | "award" | "tip" | "body">;
}

const pick = (tone: Tone, warm: string, formal: string) => (tone === "warm" ? warm : formal);
const text = (...p: string[]) => p.filter(Boolean).join("\n\n");

/* ------------------------------------------------------------- gerais */

const general = (id: string, title: string, hint: string, body: (t: Tone) => string, tip = ""): SpeechTemplate => ({
  id,
  group: "Gerais",
  title,
  hint,
  make: (t) => ({ kind: "general", title, award: "", tip, body: body(t) }),
});

export const GENERAL: SpeechTemplate[] = [
  general("opening", "Abertura do evento", "Boas-vindas às equipes e famílias", (t) =>
    text(
      pick(t, "Bom dia, **{evento}**!", "Bom dia a todas e a todos. Sejam bem-vindos ao **{evento}**."),
      "[aplausos]",
      pick(t, "Meu nome é {apresentador} e hoje eu tenho a melhor vista desta sala: a de {equipes} equipes prontas para mostrar o que construíram.", "Meu nome é {apresentador}. É uma honra receber {equipes} equipes nesta edição."),
      "Cada robô que vai para a arena hoje começou com uma pergunta, algumas tentativas que deram errado e alguém dizendo: “vamos tentar de novo”. É isso que celebramos aqui.",
      "[pausa]",
      "Às famílias, às escolas e aos técnicos: obrigado por cada fim de tarde emprestado para a robótica. Às pessoas voluntárias: nada disto acontece sem vocês.",
      pick(t, "Equipes, respeitem quem está do outro lado da mesa, ajudem quem precisar e divirtam-se. **Está aberto o {evento}!**", "Desejo a todas as equipes um dia de aprendizado, respeito e boas descobertas. **Declaro aberto o {evento}.**"),
      "[aplausos]",
    ), "Troque “bom dia” se a abertura for à tarde."),
  general("guidelines", "Orientações do dia", "Regras de convivência e avisos práticos", (t) =>
    text(
      pick(t, "Equipes, um minuto da atenção de vocês. Prometo que é rápido!", "Peço a atenção de todos para algumas orientações."),
      "Fiquem de olho na programação: os horários aparecem no telão e no celular. Cheguem à mesa ou à sala com **dez minutos de antecedência**.",
      "Na área das arenas ficam apenas as equipes chamadas e a arbitragem. Quem veio torcer acompanha da plateia, com muito barulho e nenhum flash.",
      "[pausa]",
      "Em caso de dúvida ou emergência, procure qualquer pessoa voluntária. Saídas e banheiros estão sinalizados.",
      pick(t, "É isso. Bom trabalho e boa diversão!", "Agradeço a colaboração. Um bom evento a todos."),
    ), "Confira com a organização onde ficam as saídas e o ponto de apoio."),
  general("volunteers", "Agradecimento aos voluntários", "Árbitros, avaliadores e apoio", (t) =>
    text(
      pick(t, "Agora eu quero que todo mundo olhe em volta e procure as pessoas que não pararam quietas o dia inteiro.", "Gostaria de registrar um agradecimento especial."),
      "[olhe para o público]",
      "Elas chegaram antes de todos e vão embora depois. Montaram arenas, conferiram súmulas, ouviram apresentações, resolveram o que ninguém viu dar errado.",
      "Voluntárias e voluntários do {evento}, por favor, **levantem-se**.",
      "[pausa]",
      pick(t, "Equipes, vocês sabem o que fazer: **o aplauso mais alto do dia é para eles!**", "Em nome da organização e de {equipes} equipes, **muito obrigado**."),
      "[aplausos]",
    )),
  general("sponsors", "Agradecimento aos apoiadores", "Patrocinadores e instituições", (t) =>
    text(
      pick(t, "Um evento como este precisa de gente que acredita antes de ver pronto.", "A realização do {evento} foi possível graças ao apoio de instituições comprometidas com a educação."),
      "Agradecemos a ____________________, que acreditou que jovens com um robô nas mãos mudam o lugar onde vivem.",
      "[pausa]",
      "O apoio de vocês está em cada arena montada e em cada equipe que conseguiu chegar até aqui.",
      pick(t, "**Obrigado por jogarem no nosso time!**", "**Recebam o nosso reconhecimento.**"),
      "[aplausos]",
    ), "Preencha os nomes na ordem combinada com a organização."),
  general("teams", "Antes da premiação", "Reconhece todas as equipes", (t) =>
    text(
      "Antes de abrir o primeiro envelope, uma coisa precisa ser dita.",
      "[pausa]",
      "Hoje vamos chamar algumas equipes ao palco. Mas todas as {equipes} fizeram o mais difícil: começaram, erraram, refizeram e vieram mostrar.",
      "Nenhum troféu mede a noite em que o robô finalmente andou em linha reta, nem a primeira vez que alguém tímido da equipe pegou o microfone.",
      pick(t, "Então, antes de qualquer prêmio, **uma salva de palmas de cada equipe para todas as outras!**", "Por isso, o primeiro reconhecimento desta cerimônia é para **todas as equipes presentes**."),
      "[aplausos]",
    )),
  general("closing", "Encerramento", "Despedida e próximos passos", (t) =>
    text(
      pick(t, "Chegamos ao fim. E que dia!", "Chegamos ao encerramento do {evento}."),
      "Vimos {equipes} equipes trocarem peças, ideias e abraços. Vimos gente que se conheceu hoje cedo torcer junto no fim da tarde.",
      "[pausa]",
      "Levem para casa o que aprenderam e, principalmente, com quem aprenderam. O robô do ano que vem começa na conversa da volta.",
      pick(t, "Obrigado por fazerem do {evento} um lugar tão bonito de se estar. **Até a próxima!**", "Em nome da organização, agradeço a presença de todos. **Está encerrado o {evento}.**"),
      "[aplausos]",
    )),
];

/* ------------------------------------------------------------- prêmios */

interface AwardText {
  id: string;
  title: string;
  hint: string;
  /** O que o prêmio reconhece, em prosa para ser lida. */
  what: string[];
  tip?: string;
  plural?: boolean;
}

const openers: Record<Tone, string[]> = {
  warm: ["Vamos ao próximo prêmio, e este é especial.", "Preparem as mãos, porque vem mais um troféu por aí.", "Quem está com o coração acelerado levanta a mão!"],
  formal: ["Passamos agora à entrega do próximo prêmio.", "Dando sequência à cerimônia, apresento o próximo reconhecimento.", "Tenho a satisfação de anunciar o próximo prêmio."],
};

const award = (group: string, a: AwardText, i: number): SpeechTemplate => ({
  id: a.id,
  group,
  title: a.title,
  hint: a.hint,
  make: (t) => ({
    kind: "award",
    title: a.title,
    award: a.title,
    tip: a.tip ?? "Só diga o nome depois da pausa. Espere a equipe chegar ao palco antes de seguir.",
    body: text(
      openers[t][i % 3],
      ...a.what,
      "[pausa]",
      a.plural ? pick(t, "E {premio} vai para…", "Recebem {premio}:") : pick(t, "E o prêmio **{premio}** vai para…", "O prêmio **{premio}** é concedido a:"),
      "[pausa]",
      pick(t, "**{vencedora}!**", "**{vencedora}**."),
      "[aplausos]",
      "[chame ao palco]",
    ),
  }),
});

const FLL: AwardText[] = [
  { id: "fll-motivate", title: "Motivação", hint: "Motivate Award", what: ["Existe um tipo de energia que não cabe na súmula: a da equipe que canta, veste a camisa e puxa os outros junto.", "Este prêmio reconhece o espírito de equipe e o entusiasmo de quem fez todo mundo aqui se sentir parte."] },
  { id: "fll-rising", title: "Estrela em Ascensão", hint: "Rising All-Star", what: ["Algumas equipes chegam e a gente já sabe: ainda vamos ouvir falar muito delas.", "Este prêmio vai para quem chamou a atenção dos juízes e de quem se esperam grandes coisas nas próximas temporadas."] },
  { id: "fll-breakthrough", title: "Superação", hint: "Breakthrough Award", what: ["Nem todo avanço aparece no placar. Às vezes ele está na distância entre a primeira tentativa e a última.", "Este prêmio reconhece a equipe que mais cresceu em confiança e capacidade, e que entendeu que o caminho vale tanto quanto a chegada."] },
  { id: "fll-engineering", title: "Excelência em Engenharia", hint: "Engineering Excellence", what: ["Robô, projeto e valores são três partes da mesma história.", "Este prêmio reconhece a equipe que fez as três conversarem: um robô bem projetado, um projeto útil e um jeito de trabalhar que dá gosto de ver."] },
  { id: "fll-coach", title: "Técnico ou Mentor", hint: "Coach/Mentor Award", what: ["Por trás de cada equipe há alguém que respondeu mensagem tarde da noite e, na hora certa, soube não responder para que a equipe descobrisse sozinha.", "Este prêmio reconhece uma liderança que ensina, escuta e inspira."], tip: "Prêmio individual: confira a pronúncia do nome antes de subir ao palco." },
  { id: "fll-values", title: "Core Values", hint: "Core Values Award", what: ["Descoberta, inovação, impacto, inclusão, trabalho em equipe e diversão. Fáceis de falar, difíceis de viver sob pressão.", "Este prêmio reconhece a equipe que mostrou esses valores o tempo todo, inclusive quando ninguém estava avaliando."] },
  { id: "fll-project", title: "Projeto de Inovação", hint: "Innovation Project Award", what: ["Encontrar um problema real, conversar com quem entende dele e criar uma solução que ajude alguém: é isso que o Projeto de Inovação pede.", "Este prêmio reconhece a equipe que pesquisou a fundo, criou com originalidade e soube contar por que isso importa."] },
  { id: "fll-design", title: "Design do Robô", hint: "Robot Design Award", what: ["Um bom robô não é o que tem mais peças. É aquele em que cada peça tem um motivo.", "Este prêmio reconhece a equipe que uniu mecânica, estratégia e programação, e soube explicar cada escolha."] },
  { id: "fll-performance", title: "Desempenho do Robô", hint: "Robot Performance Award", what: ["Dois minutos e meio. É o tempo que um robô tem para mostrar meses de trabalho.", "Este prêmio não depende de opinião: vai para a maior pontuação na arena."] },
  { id: "fll-champion", title: "Champion’s Award", hint: "O prêmio máximo da FLL", what: ["Chegamos ao último envelope.", "Este é o maior reconhecimento do evento. Ele vai para a equipe que foi excelente em tudo: nos valores, no projeto, no design e na arena.", "É uma equipe que as outras querem ter por perto."], tip: "Último prêmio: faça a pausa mais longa da cerimônia." },
];

const FTC: AwardText[] = [
  { id: "ftc-judges", title: "Prêmio dos Juízes", hint: "Judges’ Choice Award", what: ["De vez em quando aparece uma equipe tão única que não cabe em nenhuma outra categoria.", "Quando isso acontece, os juízes criam espaço para ela."] },
  { id: "ftc-control", title: "Prêmio Controle", hint: "Control Award", what: ["Há robôs que obedecem e robôs que percebem.", "Este prêmio reconhece o uso inteligente de sensores e software para vencer os desafios da arena."] },
  { id: "ftc-design", title: "Prêmio Design", hint: "Design Award", what: ["Elegância, em engenharia, é fazer bem sem complicar.", "Este prêmio reconhece um robô bonito de ver funcionar: eficiente, robusto e bem pensado."] },
  { id: "ftc-innovate", title: "Prêmio Inovação", hint: "Innovate Award", what: ["Ter uma ideia diferente é o começo. Fazê-la funcionar na arena é outra história.", "Este prêmio reconhece a criatividade que saiu do papel e resolveu um problema de um jeito que ninguém esperava."] },
  { id: "ftc-sustain", title: "Prêmio Sustentabilidade", hint: "Sustain Award", what: ["Uma equipe forte pensa em quem vem depois.", "Este prêmio reconhece quem planejou, buscou recursos e formou gente para que a equipe continue por muitos anos."] },
  { id: "ftc-reach", title: "Prêmio Alcance", hint: "Reach Award", what: ["Alguém nesta sala só está aqui porque, um dia, uma equipe convidou.", "Este prêmio reconhece quem levou a robótica a gente nova e abriu a porta para outras pessoas entrarem."] },
  { id: "ftc-connect", title: "Prêmio Conexão", hint: "Connect Award", what: ["Aprender com quem trabalha na área muda o que a gente acha possível.", "Este prêmio reconhece a equipe que construiu pontes com profissionais de ciência e engenharia e usou o que aprendeu."] },
  { id: "ftc-think", title: "Prêmio Think", hint: "Think Award · portfólio de engenharia", what: ["Quem lê um bom portfólio consegue acompanhar a equipe pensando.", "Este prêmio reconhece quem melhor documentou a jornada: as contas, os testes, os erros e as decisões."] },
  { id: "ftc-finalist", title: "Aliança Finalista", hint: "Finalist Alliance Award", plural: true, what: ["Chegar à final é resistir a um dia inteiro de partidas.", "Este prêmio reconhece a aliança que lutou até o último segundo da decisão."], tip: "Chame todas as equipes da aliança juntas. Escreva os nomes separados por vírgula." },
  { id: "ftc-winner", title: "Aliança Vencedora", hint: "Winning Alliance Award", plural: true, what: ["Equipes que ontem eram adversárias hoje dividem o mesmo troféu.", "Este prêmio vai para a aliança campeã da arena."], tip: "Chame todas as equipes da aliança juntas. Escreva os nomes separados por vírgula." },
  { id: "ftc-inspire", title: "Prêmio Inspire", hint: "O prêmio máximo da FTC", what: ["Este é o maior reconhecimento do evento.", "Ele vai para a equipe que é exemplo para todas: dentro da arena, no portfólio, na comunidade e no respeito com os outros."], tip: "Último prêmio: faça a pausa mais longa da cerimônia." },
];

const COMMON: AwardText[] = [
  { id: "third", title: "Terceiro lugar", hint: "Pódio da classificação geral", what: ["Chegou a hora do pódio.", "Subir aqui exige constância: rodada após rodada, esta equipe esteve entre as melhores."] },
  { id: "second", title: "Segundo lugar", hint: "Pódio da classificação geral", what: ["Faltou muito pouco.", "Esta equipe disputou o topo até o fim e mostrou um trabalho de altíssimo nível."] },
  { id: "first", title: "Primeiro lugar", hint: "Campeã da classificação geral", what: ["Resta um lugar no pódio.", "A campeã do {evento} juntou preparo, estratégia e sangue-frio nas rodadas que decidiram o dia."], tip: "Último prêmio: faça a pausa mais longa da cerimônia." },
  { id: "highlight", title: "Destaque do evento", hint: "Escolha da organização", what: ["Há equipes que marcam um evento por algo que não estava na lista de critérios.", "Este prêmio é da organização para quem fez o {evento} ser melhor."] },
  { id: "rookie", title: "Equipe estreante", hint: "Melhor participação de primeira vez", what: ["A primeira vez assusta: tudo é novo, tudo é rápido, tudo é alto.", "Este prêmio reconhece a equipe que estreou hoje e jogou como quem já conhecia o caminho."] },
  { id: "mentor", title: "Técnico destaque", hint: "Reconhecimento individual", what: ["Por trás de cada equipe há alguém que acreditou antes de o robô andar.", "Este prêmio reconhece quem ensinou, escutou e esteve presente."], tip: "Prêmio individual: confira a pronúncia do nome antes de subir ao palco." },
];

export const AWARD_GROUPS = { fll: "Prêmios da FLL", ftc: "Prêmios da FTC", common: "Classificação e destaques", event: "Avaliações deste evento" } as const;

/** Modelos para o evento: gerais, os prêmios do programa e um por rubrica ou desafio extra. */
export function templatesFor(format: string, own: string[]): SpeechTemplate[] {
  const fll = FLL.map((a, i) => award(AWARD_GROUPS.fll, a, i));
  const ftc = FTC.map((a, i) => award(AWARD_GROUPS.ftc, a, i));
  const common = COMMON.map((a, i) => award(AWARD_GROUPS.common, a, i));
  const program = format === "alliance" ? ftc : format === "fll" || format === "fll_fe" ? fll : [];
  const known = new Set(program.map((t) => t.title.toLowerCase()));
  const event = [...new Set(own)]
    .filter((n) => !known.has(n.toLowerCase()))
    .map((n, i) =>
      award(AWARD_GROUPS.event, { id: `own:${n}`, title: n.slice(0, 80), hint: "Avaliação ou desafio cadastrado no evento", what: ["Os avaliadores ouviram, perguntaram, compararam e conversaram muito.", "Este prêmio reconhece a equipe que mais se destacou em **{premio}**."] }, i),
    );
  return [...GENERAL, ...program, ...common, ...event];
}

/** Começar do zero, geral ou de prêmio. */
export const BLANK: Record<"general" | "award", Pick<SpeechInput, "kind" | "title" | "award" | "tip" | "body">> = {
  general: { kind: "general", title: "Novo discurso", award: "", tip: "", body: "" },
  award: { kind: "award", title: "Novo prêmio", award: "", tip: "", body: "O prêmio **{premio}** vai para…\n\n[pausa]\n\n**{vencedora}!**\n\n[aplausos]" },
};
