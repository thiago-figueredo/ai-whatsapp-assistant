import { z } from "zod";

const intent = z.enum([
  "cotacao",
  "como_funciona",
  "saudacao",
  "falar_com_humano",
  "suporte",
  "outro",
]);

export const IntentSchema = z.object({
  intencao_principal: intent,
  intencoes: z.array(intent),
  nome: z.string().nullable(),
  cidade: z.string().nullable(),
  consumo_kwh: z.number().nullable(),
  valor_conta_reais: z.number().nullable(),
  dados_completos: z.boolean(),
  chamar_equipe: z.boolean(),
  resposta: z.string().min(1),
  confianca: z.enum(["alta", "baixa"]),
});

export type Intent = z.infer<typeof IntentSchema>;
