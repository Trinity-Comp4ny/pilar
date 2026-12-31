import {
  IconBriefcase,
  IconCrane,
  IconRuler2,
  IconSparkles,
  IconUsers,
  IconWallet,
  type Icon,
} from "@tabler/icons-react";

export type Agente = {
  id: string;
  nome: string;
  icone: Icon;
  /** Fundo do ícone: a cor do módulo de que ele cuida. */
  fundo: string;
  perguntas: string[];
};

/** O time do chat: os mesmos agentes que a edge function `ai-chat` escolhe. */
export const TIME: Agente[] = [
  {
    id: "financeiro",
    nome: "Financeiro",
    icone: IconWallet,
    fundo: "bg-modulo-gestao/60",
    perguntas: [
      "Quais recebimentos estão atrasados e de quem?",
      "Quanto entra e quanto sai esta semana?",
      "Lançar uma despesa",
    ],
  },
  {
    id: "projetos",
    nome: "Projetos",
    icone: IconRuler2,
    fundo: "bg-modulo-projetos",
    perguntas: [
      "Quais projetos estão atrasados ou perto do prazo?",
      "Quais disciplinas estão atrasadas e em quais projetos?",
      "Quantos projetos e m² concluímos este ano?",
    ],
  },
  {
    id: "comercial",
    nome: "Comercial",
    icone: IconBriefcase,
    fundo: "bg-modulo-comercial",
    perguntas: [
      "Quais leads passaram da previsão de fechamento?",
      "Quais propostas estão esperando resposta?",
      "Cadastrar um lead",
    ],
  },
  {
    id: "obras",
    nome: "Obras",
    icone: IconCrane,
    fundo: "bg-modulo-obra",
    perguntas: [
      "Quais tarefas das obras estão atrasadas?",
      "Que obra está sem diário esta semana?",
      "Quais impedimentos estão abertos?",
    ],
  },
  {
    id: "equipe",
    nome: "Equipe",
    icone: IconUsers,
    fundo: "bg-modulo-equipe",
    perguntas: ["Quem está com mais tarefas esta semana?", "Quem está em cada projeto?", "Cadastrar uma pessoa"],
  },
];

const GERAL: Agente = { id: "geral", nome: "Pilar", icone: IconSparkles, fundo: "bg-muted", perguntas: [] };

export const agenteDe = (id?: string): Agente => TIME.find((a) => a.id === id) ?? GERAL;
