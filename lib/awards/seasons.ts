import type { EventTheme } from "@/db/schema";
import type { AwardLayout, AwardsDeck, AwardTransition, Suspense } from "./awards";
import type { AwardSource, BuilderItem } from "./suggest";

/**
 * Modelos das temporadas da FIRST. Cada um junta três coisas: o visual (cores
 * do guia da temporada + cenário original em components/awards/Scenery.tsx),
 * as frases e os prêmios oficiais do programa.
 *
 * Marcas: os nomes entram só como texto, em maiúsculas e com ™/℠ na capa, como
 * pedem os guias. Logos oficiais não são redesenhados: quem quiser usa o
 * arquivo original num slide de imagem ou no logo do evento.
 */

export type SeasonLook = "bioglow" | "biobuzz" | "unearthed" | "decode" | "rebuilt" | "submerged";
export type Program = "fll" | "ftc" | "frc";

/** Só o que muda de uma temporada para outra na tela. */
export const SEASON_LOOKS: Record<SeasonLook, { colors: EventTheme["colors"]; secondary: string; font: NonNullable<EventTheme["font"]>; numFont: NonNullable<EventTheme["numFont"]>; hold: string }> = {
  bioglow: { colors: ["#0b1f14", "#c6de94", "#f7fbe8"], secondary: "#22d8c2", font: "space-grotesk", numFont: "jetbrains", hold: "A mata acende para…" },
  biobuzz: { colors: ["#f7e326", "#000000", "#000000"], secondary: "#bba13e", font: "bebas", numFont: "display", hold: "A colmeia escolheu…" },
  unearthed: { colors: ["#1d140d", "#e5ae32", "#fbf1dc"], secondary: "#ea572e", font: "chakra", numFont: "roboto-mono", hold: "A escavação revela…" },
  decode: { colors: ["#0f2027", "#92dbac", "#eefaf2"], secondary: "#598290", font: "orbitron", numFont: "orbitron", hold: "Decifrando o nome…" },
  rebuilt: { colors: ["#f4ead8", "#ea572e", "#17110c"], secondary: "#598290", font: "oswald", numFont: "roboto-mono", hold: "Falta uma peça…" },
  submerged: { colors: ["#05303f", "#f5e565", "#f3fbfd"], secondary: "#0083ae", font: "sora", numFont: "jetbrains", hold: "Das profundezas, surge…" },
};

export const isSeasonLook = (v: string): v is SeasonLook => v in SEASON_LOOKS;

/* --------------------------------------------------- prêmios oficiais */

interface OfficialAward {
  key: string;
  title: string;
  /** Nome em inglês e o que reconhece. */
  description: string;
  /** Resultado do ShowLive que preenche este prêmio, se houver. */
  match?: "robot" | "overall" | RegExp;
  /** Opcional ou entregue só em alguns eventos: começa desmarcado. */
  optional?: boolean;
  notes?: string;
}

const upTo3 = "Até 3 equipes, sem colocação: deixe todas em 1º lugar e elas aparecem juntas.";
const person = "Prêmio individual: escolha “Outro nome” e digite a pessoa.";
const alliance = "Coloque todas as equipes da aliança em 1º lugar: elas aparecem juntas.";

/** Na ordem de entrega: do reconhecimento ao prêmio máximo de cada programa. */
export const PROGRAMS: Record<Program, { label: string; awards: OfficialAward[] }> = {
  fll: {
    label: "FIRST LEGO League Challenge",
    awards: [
      { key: "motivate", title: "Motivação", description: "Motivate Award · espírito de equipe e entusiasmo", optional: true, notes: upTo3 },
      { key: "rising", title: "Estrela em Ascensão", description: "Rising All-Star · de quem os juízes esperam grandes coisas", optional: true, notes: upTo3 },
      { key: "breakthrough", title: "Superação", description: "Breakthrough Award · progresso em confiança e capacidade", optional: true, notes: upTo3 },
      { key: "engineering", title: "Excelência em Engenharia", description: "Engineering Excellence · robô, projeto e valores em harmonia", optional: true, notes: upTo3 },
      { key: "coach", title: "Técnico/Mentor", description: "Coach/Mentor Award · liderança que inspira a equipe", notes: person },
      { key: "values", title: "Core Values", description: "Descoberta, inovação, impacto, inclusão, trabalho em equipe e diversão", match: /core values|valores/i },
      { key: "project", title: "Projeto de Inovação", description: "Innovation Project Award · uma solução para o desafio da temporada", match: /inova[cç]|innovation/i },
      { key: "design", title: "Design do Robô", description: "Robot Design Award · mecânica, estratégia e programação", match: /design/i },
      { key: "performance", title: "Desempenho do Robô", description: "Robot Performance Award · a maior pontuação na arena", match: "robot" },
      { key: "champion", title: "Champion’s Award", description: "Excelência em tudo: valores, projeto, design e arena", match: "overall" },
    ],
  },
  ftc: {
    label: "FIRST Tech Challenge",
    awards: [
      { key: "judges", title: "Prêmio dos Juízes", description: "Judges’ Choice Award · uma equipe única, que não cabe em outra categoria", optional: true },
      { key: "control", title: "Prêmio Controle", description: "Control Award · sensores e software para vencer o desafio" },
      { key: "design", title: "Prêmio Design", description: "Design Award · um robô elegante, eficiente e bem pensado" },
      { key: "innovate", title: "Prêmio Inovação", description: "Innovate Award sponsored by RTX · criatividade que funciona" },
      { key: "sustain", title: "Prêmio Sustentabilidade", description: "Sustain Award · uma equipe planejada para durar" },
      { key: "reach", title: "Prêmio Alcance", description: "Reach Award · quem traz gente nova para a FIRST" },
      { key: "connect", title: "Prêmio Conexão", description: "Connect Award · pontes com profissionais de STEM" },
      { key: "think", title: "Prêmio Think", description: "Think Award · o melhor portfólio de engenharia", match: /portf[oó]lio/i },
      { key: "compass", title: "Prêmio Bússola", description: "Compass Award · um mentor que mostra o caminho", optional: true, notes: person },
      { key: "leadership", title: "Prêmio de Liderança FIRST", description: "FIRST Leadership Award · estudantes que lideram", optional: true, notes: person },
      { key: "finalist", title: "Aliança Finalista", description: "Finalist Alliance Award", notes: alliance },
      { key: "winner", title: "Aliança Vencedora", description: "Winning Alliance Award", notes: alliance },
      { key: "inspire", title: "Prêmio Inspire", description: "Inspire Award · a equipe que é exemplo para todas", match: "overall" },
    ],
  },
  frc: {
    label: "FIRST Robotics Competition",
    awards: [
      { key: "volunteer", title: "Voluntário do Ano", description: "Volunteer of the Year", optional: true, notes: person },
      { key: "spirit", title: "Espírito de Equipe", description: "Team Spirit Award · entusiasmo e parceria" },
      { key: "imagery", title: "Imagem", description: "Imagery Award · identidade visual da equipe e do robô" },
      { key: "gp", title: "Gracious Professionalism®", description: "Valores, espírito esportivo e trabalho em equipe" },
      { key: "sustain", title: "Sustentabilidade da Equipe", description: "Team Sustainability Award · pessoas, prosperidade e planeta" },
      { key: "judges", title: "Prêmio dos Juízes", description: "Judges’ Award · um esforço que merece reconhecimento" },
      { key: "creativity", title: "Criatividade", description: "Creativity Award · um componente que muda a estratégia" },
      { key: "quality", title: "Qualidade", description: "Quality Award · robustez no projeto e na fabricação" },
      { key: "industrial", title: "Design Industrial", description: "Industrial Design Award · forma, função e estética" },
      { key: "autonomous", title: "Autônomo", description: "Autonomous Award · confiável sem piloto" },
      { key: "control", title: "Inovação em Controle", description: "Innovation in Control Award · funções únicas de controle" },
      { key: "excellence", title: "Excelência em Engenharia", description: "Excellence in Engineering Award · tudo funciona em conjunto" },
      { key: "rising", title: "Estrela em Ascensão", description: "Rising All-Star Award · persistência diante dos desafios" },
      { key: "rookie", title: "Estrela Estreante", description: "Rookie All-Star Award · uma equipe jovem com grande missão" },
      { key: "leadership", title: "Prêmio de Liderança FIRST", description: "FIRST Leadership Award · estudantes que lideram", optional: true, notes: person },
      { key: "woodie", title: "Woodie Flowers Finalist", description: "Um mentor que inspira pela comunicação", optional: true, notes: person },
      { key: "finalist", title: "Aliança Finalista", description: "Finalist", notes: alliance },
      { key: "winner", title: "Aliança Vencedora", description: "Winner", notes: alliance },
      { key: "inspiration", title: "Inspiração em Engenharia", description: "Engineering Inspiration Award · respeito pela engenharia na escola e na comunidade" },
      { key: "impact", title: "FIRST Impact Award", description: "O prêmio de maior prestígio: quem melhor representa a missão da FIRST" },
    ],
  },
};

/* ------------------------------------------------------------ modelos */

export interface SeasonTexts {
  countdown: string;
  cover: string;
  open: string;
  section: string;
  main: string;
  teams: string;
  end: string;
}

export interface SeasonModel {
  id: SeasonLook;
  label: string;
  year: string;
  program: Program;
  hint: string;
  layout: AwardLayout;
  suspense: Suspense;
  transition: AwardTransition;
  texts: SeasonTexts;
}

export const SEASON_MODELS: SeasonModel[] = [
  {
    id: "bioglow", label: "BIOGLOW", year: "2026/27", program: "fll", hint: "Mata à noite: cogumelos e vaga-lumes acendem na revelação",
    layout: "spotlight", suspense: "drum", transition: "fade",
    texts: { countdown: "A mata está acordando", cover: "FIRST® LEGO® League Challenge · BIOGLOW™", open: "Hoje, cada equipe brilha", section: "Próximo brilho", main: "Um ecossistema inteiro, uma campeã", teams: "Toda equipe faz parte deste ecossistema", end: "Continuem acesas" },
  },
  {
    id: "biobuzz", label: "BIOBUZZ", year: "2026/27", program: "ftc", hint: "Colmeia amarela: os favos se enchem na revelação",
    layout: "split", suspense: "countdown", transition: "wipe",
    texts: { countdown: "A colmeia está se reunindo", cover: "FIRST® Tech Challenge · BIOBUZZ™ presented by RTX", open: "Ninguém faz mel sozinho", section: "Próximo voo", main: "O prêmio que inspira a colmeia", teams: "Uma colmeia de equipes", end: "Bom voo até a próxima" },
  },
  {
    id: "unearthed", label: "UNEARTHED", year: "2025/26", program: "fll", hint: "Sítio arqueológico: os achados aparecem na revelação",
    layout: "envelope", suspense: "drum", transition: "slide",
    texts: { countdown: "Preparando a escavação", cover: "FIRST® LEGO® League Challenge · UNEARTHED™", open: "Toda descoberta começa com uma pergunta", section: "Próxima camada", main: "O maior achado da expedição", teams: "Quem escavou esta temporada", end: "A história continua com vocês" },
  },
  {
    id: "decode", label: "DECODE", year: "2025/26", program: "ftc", hint: "Parede de símbolos: o código embaralha e se resolve na revelação",
    layout: "split", suspense: "shuffle", transition: "zoom",
    texts: { countdown: "Carregando o código", cover: "FIRST® Tech Challenge · DECODE™ presented by RTX", open: "Todo mistério tem uma equipe por trás", section: "Próximo enigma", main: "O último símbolo", teams: "Quem decifrou esta temporada", end: "Código decifrado" },
  },
  {
    id: "rebuilt", label: "REBUILT", year: "2026", program: "frc", hint: "Colunas de pedra: as peças que faltam se encaixam na revelação",
    layout: "podium", suspense: "countdown", transition: "slide",
    texts: { countdown: "Assentando a primeira pedra", cover: "FIRST® Robotics Competition · REBUILT™ presented by Haas", open: "O passado reimaginado, peça por peça", section: "Próxima peça", main: "Quem ergueu mais que um robô", teams: "Quem construiu esta temporada", end: "Mãos à obra para a próxima" },
  },
  {
    id: "submerged", label: "SUBMERGED", year: "2024/25", program: "fll", hint: "Fundo do mar: a luz desce e as bolhas sobem na revelação",
    layout: "poster", suspense: "shuffle", transition: "fade",
    texts: { countdown: "Preparar para o mergulho", cover: "FIRST® LEGO® League Challenge · SUBMERGED℠", open: "Quem mergulha fundo volta com histórias", section: "Mais fundo", main: "O tesouro desta expedição", teams: "Todos a bordo", end: "Até o próximo mergulho" },
  },
];

/** Modelo que combina com a temporada do evento (id gravado em events.season). */
export const modelFor = (season: string) => SEASON_MODELS.find((m) => m.id === season) ?? null;

/** Prêmios oficiais, já com as vencedoras que o ShowLive sabe calcular. */
export function seasonItems(model: SeasonModel, sources: AwardSource[]): BuilderItem[] {
  const used = new Set<string>();
  return PROGRAMS[model.program].awards.map((a) => {
    const { match } = a;
    // Só rubricas casam por nome; cada uma preenche no máximo um prêmio.
    const found = sources.find((s) => !used.has(s.key) && (typeof match === "string" ? s.key === match : !!match && s.key.startsWith("rubric:") && match.test(s.title)));
    if (found) used.add(found.key);
    return { key: `first:${a.key}`, title: a.title, description: a.description, notes: a.notes ?? "", optional: !!a.optional, source: found?.key ?? null, winners: found?.winners ?? [] };
  });
}

/** Padrões da cerimônia no estilo da temporada. */
export const seasonDeck = (deck: AwardsDeck, m: SeasonModel): AwardsDeck => ({ ...deck, palette: m.id, layout: m.layout, suspense: m.suspense, transition: m.transition });
