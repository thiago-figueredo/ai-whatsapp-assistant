import { SystemMessage } from "@langchain/core/messages";
import { ChatPromptTemplate, MessagesPlaceholder } from "@langchain/core/prompts";
import { Client } from "langsmith";
import { promptTemplate, promptVersion } from "../prompts/prompt-template";

const PROMPT_NAME = "whatsapp-ai-assistant";

if (!process.env.LANGSMITH_API_KEY) throw new Error("Set LANGSMITH_API_KEY");

const template = promptTemplate();
const version = promptVersion(template);
const prompt = ChatPromptTemplate.fromMessages([
  new SystemMessage(template),
  new MessagesPlaceholder("history"),
]);

try {
  const url = await new Client().pushPrompt(PROMPT_NAME, {
    object: prompt,
    description: "System prompt of the WhatsApp AI assistant. The source is the code of the repository.",
    commitDescription: `version ${version}`,
  });
  console.log(`Pushed version ${version}: ${url}`);
} catch (error) {
  if (!(error instanceof Error && error.name === "LangSmithConflictError")) throw error;
  console.log(`No new commit. LangSmith already has version ${version}.`);
}
