import { z } from "zod";

// Datafy sends the Meta Cloud API payload without changes.
// The schema checks only the fields that the API reads, because each event type
// and each message type has a different shape.
export const DATAFY_WHATSAPP_WEBHOOK_SCHEMA = z.object({
  object: z.string(),
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            metadata: z.object({ phone_number_id: z.string() }).optional(),
            messages: z
              .array(
                z.object({
                  from: z.string(),
                  id: z.string(),
                  type: z.string(),
                  text: z.object({ body: z.string() }).optional(),
                }),
              )
              .optional(),
          }),
        }),
      ),
    }),
  ),
});

export type DatafyWhatsappWebhook = z.infer<
  typeof DATAFY_WHATSAPP_WEBHOOK_SCHEMA
>;
