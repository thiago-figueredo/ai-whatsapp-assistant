import { business, ruleNames, workflows } from "./business";
import { createDecisionJudge } from "./decision-judge";
import { evalEnv } from "./env";
import { createJev } from "./jev";
import { createLlmJudge } from "./llm-judge";

export function createEvalJudge() {
  return createDecisionJudge({
    jev: createJev({ apiKey: evalEnv.OPENCODE_API_KEY, model: evalEnv.JEV_MODEL }),
    jevModel: evalEnv.JEV_MODEL,
    llm: createLlmJudge(),
    knowledge: { business, workflows, ruleNames },
  });
}
