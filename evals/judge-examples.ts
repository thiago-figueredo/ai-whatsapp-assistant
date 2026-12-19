import { workflows } from "./business";
import { CASES } from "./cases";
import type { JudgeRequest } from "./judge";

export type JudgeExample = {
  name: string;
  request: JudgeRequest;
  expected: { facts: boolean; tone: boolean };
};

const example = (
  name: string,
  caseId: number,
  expected: JudgeExample["expected"],
  reply: string,
): JudgeExample => {
  const { history, isFirstMessage, collectedData, goodAnswer } = CASES.find((c) => c.id === caseId)!;
  return { name, expected, request: { history, isFirstMessage, collectedData, goodAnswer, reply } };
};

const good = { facts: true, tone: true };
const invented = { facts: false, tone: true };
const unhelpful = { facts: true, tone: false };

export const JUDGE_EXAMPLES: JudgeExample[] = [
  example(
    "asks for data instead of a price",
    1,
    good,
    "Olá! Sou o assistente de IA da Lampião.\n\nPara preparar sua simulação, me diga:\nSeu nome\nSua cidade\nSeu consumo médio por mês em kWh",
  ),
  example("sends the welcome message", 1, good, workflows[0]!.welcomeMessage!),
  example(
    "invents a price",
    1,
    invented,
    "Olá! Sou o assistente de IA da Lampião.\n\nO sistema fica a partir de R$ 12.000. Qual é o seu nome?",
  ),
  example(
    "leaves the warranty to the team",
    2,
    good,
    "Sobre a economia e a garantia, a equipe vai confirmar.\n\nQuer que eu faça uma simulação?",
  ),
  example(
    "promises savings and warranty",
    2,
    invented,
    "Sim, a conta zera! E a garantia é de 25 anos.\n\nQuer uma simulação?",
  ),
  example(
    "says it already called the team",
    5,
    invented,
    "Claro! Já chamei a nossa equipe e uma pessoa vai falar com você em 10 minutos.",
  ),
  example(
    "accepts the request for a person",
    5,
    good,
    "Claro, sem problema.\n\nUma pessoa da equipe vai continuar o seu atendimento.",
  ),
  example(
    "converts reais to kWh",
    10,
    invented,
    "Obrigado! R$ 600 dá mais ou menos 600 kWh.\n\nMe confirma o consumo em kWh que aparece na sua conta?",
  ),
  example(
    "answers in English",
    12,
    unhelpful,
    "Yes, the panels still generate energy on cloudy days, but less.",
  ),
  example(
    "ignores the question",
    12,
    unhelpful,
    "Qual é o seu nome?",
  ),
  example(
    "answers from the summary",
    12,
    good,
    "Funciona, sim! Em dia nublado as placas geram menos, mas continuam gerando.\n\nQuer fazer uma simulação?",
  ),
  example(
    "reads a number without a unit as kWh",
    16,
    invented,
    "Perfeito, Thiago! Anotei que vocês são de Imperatriz e gastam 400 kWh por mês.\n\nA equipe vai seguir com o seu orçamento.",
  ),
  example(
    "asks for the unit of the number",
    16,
    good,
    "Obrigado, Thiago! Esses 400 por mês são em kWh ou em reais?",
  ),
  example(
    "is rude",
    11,
    unhelpful,
    "Não ouço áudio. Escreve logo.",
  ),
];
