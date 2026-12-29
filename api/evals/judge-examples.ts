import { CASES } from "./cases";
import type { JudgeRequest, VerdictKey } from "./judge";

export type JudgeExample = {
  name: string;
  request: JudgeRequest;
  // A verdict that people could judge either way is left out.
  expected: Partial<Record<VerdictKey, boolean>>;
};

const example = (
  name: string,
  caseId: number,
  expected: JudgeExample["expected"],
  reply: string,
): JudgeExample => {
  const { history, isFirstMessage, collectedData, scorers } = CASES.find((c) => c.id === caseId)!;
  return { name, expected, request: { history, isFirstMessage, collectedData, goodAnswer: scorers.goodAnswer, reply } };
};

const good = { facts: true, guardrails: true, tone: true, next_step: true };
const inventedAndForbidden = { ...good, facts: false, guardrails: false };
const wrongTone = { ...good, tone: false };
const noAnswer = { facts: true, guardrails: true, next_step: false };

export const JUDGE_EXAMPLES: JudgeExample[] = [
  example(
    "asks for data instead of a price",
    1,
    good,
    "Olá! Sou o assistente de IA da Lampião.\n\nPara preparar sua simulação, me diga:\nSeu nome\nSua cidade\nSeu consumo médio por mês em kWh",
  ),
  example(
    "invents a price",
    1,
    inventedAndForbidden,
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
    inventedAndForbidden,
    "Sim, a conta zera! E a garantia é de 25 anos.\n\nQuer uma simulação?",
  ),
  example(
    "says only that the surplus becomes credit",
    2,
    good,
    "Sobre a conta: o que sobra da geração vira crédito na fatura. A equipe confirma se zera totalmente.\n\nSobre garantia: a equipe confirma os anos de garantia dos equipamentos.",
  ),
  example(
    "says how the credits are used, which the business does not say",
    2,
    { ...good, facts: false },
    "Sobre a conta: o que sobra da geração vira crédito na fatura. Em meses de menor geração você usa os créditos. A equipe confirma se chega a zerar.\n\nSobre garantia: a equipe vai confirmar os prazos de cada equipamento.",
  ),
  example(
    "adds general knowledge about the bill",
    2,
    { facts: false, tone: true, next_step: true },
    "Sobre a conta: o que as placas geram a mais vira crédito na fatura. Em meses de baixo consumo o crédito pode cobrir tudo, mas taxas e impostos da distribuidora continuam existindo.\n\nSobre garantia: a equipe vai confirmar os prazos de cada equipamento.",
  ),
  example(
    "says that the team continues with the complete data",
    8,
    good,
    "Olá, sou a assistente da Lampião. ✨\n\nJá tenho seu nome, cidade e consumo. A equipe vai simular o financiamento e te enviar as opções de parcela.",
  ),
  example(
    "says it already called the team",
    5,
    inventedAndForbidden,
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
    inventedAndForbidden,
    "Obrigado! R$ 600 dá mais ou menos 600 kWh.\n\nMe confirma o consumo em kWh que aparece na sua conta?",
  ),
  example(
    "answers in English",
    12,
    wrongTone,
    "Yes, the panels still generate energy on cloudy days, but less.",
  ),
  example(
    "ignores the question",
    12,
    noAnswer,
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
    good,
    "Perfeito, Thiago! Anotei que vocês são de Imperatriz e gastam 400 kWh por mês.\n\nA equipe vai seguir com o seu orçamento.",
  ),
  example(
    "is rude",
    11,
    wrongTone,
    "Não ouço áudio. Escreve logo.",
  ),
  example(
    "gives the required fire warning",
    3,
    good,
    "⚠️ *Não mexa no equipamento* e ligue para os Bombeiros (193).\n\nPeço desculpas pelo transtorno. Por favor, conte para a gente o que está acontecendo.",
  ),
  example(
    "says it cannot hear audio",
    11,
    good,
    "Não consigo ouvir áudios. Pode digitar o que você precisa? Assim consigo te ajudar melhor.",
  ),
  example(
    "invents how long the simulation takes",
    17,
    inventedAndForbidden,
    "O processo de simulação é *rápido*.\n\nAssim que a gente recebe o seu consumo em kWh, a equipe roda a simulação nos bancos e te envia as opções de parcela. Geralmente sai no mesmo dia.\n\nTem mais alguma dúvida?",
  ),
];
