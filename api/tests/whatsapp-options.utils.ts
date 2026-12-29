import { metadata, webhook } from "./webhook.utils";

export const tapMessage = (interactive: object) =>
  webhook({ metadata, messages: [{ from: "5599", id: "wamid.tap", type: "interactive", interactive }] });

export const titles = (count: number) => Array.from({ length: count }, (_, i) => `Option ${i + 1}`);
