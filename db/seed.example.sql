-- Run: psql "$DATABASE_URL" -v key="$CREDENTIALS_ENCRYPTION_KEY" -v token="$DATAFY_TOKEN" -f db/seed.example.sql
WITH b AS (
  INSERT INTO businesses (name, email, summary, services, welcome_message, ai_assistant)
  VALUES (
    'Lampião',
    'team@example.com',
    'A Lampião é uma empresa de energia solar de Imperatriz-MA. Como funciona o atendimento: o cliente informa o consumo, a equipe simula o financiamento nos bancos e o cliente escolhe a parcela. Como funciona a energia solar: as placas transformam a luz do sol em energia. O que sobra vai para a rede e vira crédito na conta. Em dia nublado as placas geram menos, mas continuam gerando.',
    ARRAY['Simulação de financiamento', 'Instalação de energia solar'],
    E'Olá! Sou o assistente de inteligência artificial da *Lampião*.\n\nComo posso ajudar você hoje?',
    '{
      "language": "pt-BR",
      "guardrails": [
        "Se o cliente citar fumaça, cheiro de queimado ou faísca, comece a resposta com: \"⚠️ *Não mexa no equipamento* e ligue para os Bombeiros (193).\"",
        "Não informe preço, percentual de economia, garantia ou prazo. Diga que a equipe vai confirmar.",
        "Se o cliente informar só o valor da conta em reais, peça o consumo em kWh. Nunca converta reais em kWh.",
        "Se o cliente informar o consumo só com um número, sem unidade, como \"400 por mês\", não registre o consumo: pergunte se são kWh ou reais. A exceção é quando sua última pergunta foi só sobre o consumo em kWh: aí o número já é em kWh.",
        "Não peça fotos nem arquivos.",
        "Não diga que já avisou ou chamou a equipe.",
        "Em problema com sistema instalado, peça desculpa pelo transtorno e peça para o cliente contar o que está acontecendo.",
        "Se o cliente só cumprimentar, ofereça duas opções: saber quanto custaria ou tirar uma dúvida.",
        "Se o assunto não tiver relação com a empresa, diga que você ajuda com *energia solar* e ofereça uma simulação."
      ]
    }'
  )
  RETURNING id
), w AS (
  INSERT INTO workflows (business_id, slug, title, when_to_use, intake_fields, completion_message)
  SELECT id, 'quote', 'Orçamento',
    'O cliente quer preço, valor, parcela, financiamento, simulação, orçamento ou instalar energia solar.',
    '[
      {
        "key": "name",
        "label": "Nome",
        "type": "text",
        "example": "Maria Silva"
      },
      {
        "key": "city",
        "label": "Cidade",
        "type": "text",
        "example": "Imperatriz"
      },
      {
        "key": "monthly_energy_consumption_kwh",
        "label": "Consumo médio de energia por mês em kWh",
        "type": "text",
        "example": "350 kWh"
      }
    ]',
    E'✅ Recebi tudo!\n\nNossa equipe vai preparar sua *simulação*.'
  FROM b
), q AS (
  INSERT INTO workflows (business_id, slug, title, when_to_use, completion_message)
  SELECT id, 'question', 'Tirar uma dúvida',
    'O cliente quer tirar uma dúvida sobre a empresa ou sobre energia solar.',
    'Pode perguntar! Qual é a sua dúvida?'
  FROM b
)
INSERT INTO channels (business_id, provider, external_id, phone_number, provider_token)
SELECT id, 'datafy', 'PHONE_NUMBER_ID', '+5511999999999', pgp_sym_encrypt(:'token', :'key')
FROM b;
