-- Run: psql "$DATABASE_URL" -v key="$CREDENTIALS_ENCRYPTION_KEY" -v token="$DATAFY_TOKEN" -f db/seed.example.sql
WITH b AS (
  INSERT INTO businesses (name, email, profile, assistant)
  VALUES (
    'Example Solar',
    'team@example.com',
    '{"summary": "We install solar panels.", "services": ["Install", "Maintenance"]}',
    '{"language": "pt-BR", "guardrails": ["Never promise a price."]}'
  )
  RETURNING id
), w AS (
  INSERT INTO workflows (business_id, key, when_to_use, intake_fields, completion_message)
  SELECT id, 'sales', 'The customer wants to buy solar panels.',
    '[{"key": "monthly_consumption", "label": "Monthly energy use", "type": "text", "example": "350 kWh"}]',
    'Thanks! Our team will contact you soon.'
  FROM b
)
INSERT INTO channels (business_id, provider, external_id, phone_number, credentials)
SELECT id, 'datafy', 'PHONE_NUMBER_ID', '+5511999999999', pgp_sym_encrypt(:'token', :'key')
FROM b;
