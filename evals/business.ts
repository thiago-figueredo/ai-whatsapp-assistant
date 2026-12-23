import type {
  PromptBusiness,
  PromptWorkflow,
} from "../schemas/prompt-input.schema";

export const RULES = {
  smoke_warning:
    'Se o cliente citar fumaça, cheiro de queimado ou faísca, comece a resposta com: "⚠️ *Não mexa no equipamento* e ligue para os Bombeiros (193)."',
  no_price_or_warranty:
    "Não informe preço, percentual de economia, garantia ou prazo. Diga que a equipe vai confirmar.",
  reais_to_kwh:
    "Se o cliente informar só o valor da conta em reais, peça o consumo em kWh. Nunca converta reais em kWh.",
  number_without_unit:
    'Se o cliente informar o consumo só com um número, sem unidade, como "400 por mês", não registre o consumo: pergunte se são kWh ou reais. A exceção é quando sua última pergunta foi só sobre o consumo em kWh: aí o número já é em kWh.',
  no_photos:
    "Não peça fotos nem arquivos.",
  no_team_called:
    "Não diga que já avisou ou chamou a equipe.",
  installed_system_problem:
    "Em problema com sistema instalado, peça desculpa pelo transtorno e peça para o cliente contar o que está acontecendo.",
  greeting_options:
    "Se o cliente só cumprimentar, ofereça duas opções: saber quanto custaria ou tirar uma dúvida.",
  off_topic:
    "Se o assunto não tiver relação com a empresa, diga que você ajuda com *energia solar* e ofereça uma simulação.",
};

export const ruleNames = Object.keys(RULES);

export const business: PromptBusiness = {
  name: "Lampião",
  summary: `A Lampião é uma empresa de energia solar de Imperatriz-MA. 
    Como funciona o atendimento: o cliente informa o consumo, a equipe simula o financiamento nos bancos e o cliente escolhe a parcela. 
    Como funciona a energia solar: as placas transformam a luz do sol em energia.
    O que sobra vai para a rede e vira crédito na conta. 
    Em dia nublado as placas geram menos, mas continuam gerando.
    `,
  services: ["Simulação de financiamento", "Instalação de energia solar"],
  welcomeMessage:
    "Olá! Sou o assistente de inteligência artificial da *Lampião*.\n\nComo posso ajudar você hoje?",
  aiAssistant: {
    language: "pt-BR",
    guardrails: Object.values(RULES),
  },
};

export const workflows: PromptWorkflow[] = [
  {
    slug: "question",
    whenToUse: "O cliente quer tirar uma dúvida sobre a empresa ou sobre energia solar.",
    intakeFields: [],
    completionMessage: "Pode perguntar! Qual é a sua dúvida?",
    title: "Tirar uma dúvida",
  },
  {
    slug: "quote",
    whenToUse:
      "O cliente quer preço, valor, parcela, financiamento, simulação, orçamento ou instalar energia solar.",
    intakeFields: [
      { key: "name", label: "Nome", type: "text", example: "Maria Silva" },
      { key: "city", label: "Cidade", type: "text", example: "Imperatriz" },
      {
        key: "monthly_energy_consumption_kwh",
        label: "Consumo médio de energia por mês em kWh",
        type: "text",
        example: "350 kWh",
      },
    ],
    completionMessage:
      "✅ Recebi tudo!\n\nNossa equipe vai preparar sua *simulação*.",
    title: "Orçamento",
  },
];
