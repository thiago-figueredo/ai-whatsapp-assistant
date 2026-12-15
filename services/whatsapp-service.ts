import axios from "axios";
import { env } from "../lib/env";

const datafy = axios.create({
  baseURL: env.DATAFY_BASE_URL,
  timeout: 30_000,
});

type SendTextProps = {
  token: string;
  phoneNumberId: string;
  to: string;
  body: string;
};

export class WhatsappService {
  static async sendText({ token, phoneNumberId, to, body }: SendTextProps) {
    try {
      await datafy.post(
        `/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          type: "text",
          text: { body, preview_url: false },
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );
    } catch (error) {
      if (!axios.isAxiosError(error)) throw error;

      // An AxiosError holds the request headers. Do not let the token go to the logs.
      throw new Error(
        `Datafy send failed: ${error.response?.status ?? error.code} ${JSON.stringify(error.response?.data) ?? error.message}`,
      );
    }
  }
}
