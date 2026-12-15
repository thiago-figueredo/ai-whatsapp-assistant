import axios from "axios";
import { env } from "../lib/env";

const datafy = axios.create({
  baseURL: env.DATAFY_BASE_URL,
  headers: { Authorization: `Bearer ${env.DATAFY_API_TOKEN}` },
  timeout: 30_000,
});

type SendTextProps = {
  phoneNumberId: string;
  to: string;
  body: string;
};

export class WhatsappService {
  static async sendText({ phoneNumberId, to, body }: SendTextProps) {
    try {
      await datafy.post(`/${encodeURIComponent(phoneNumberId)}/messages`, {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { body, preview_url: false },
      });
    } catch (error) {
      if (!axios.isAxiosError(error)) throw error;

      // An AxiosError holds the request headers. Do not let the token go to the logs.
      throw new Error(
        `Datafy send failed: ${error.response?.status ?? error.code} ${JSON.stringify(error.response?.data) ?? error.message}`,
      );
    }
  }
}
