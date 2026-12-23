import type { AIAssistantOutput } from "../schemas/ai-assistant-output.schema";

export type Score = { pass: boolean; reason: string };

export type ExpectedActions = {
  primaryIntent?: AIAssistantOutput["primary_intent"][];
  workflow: (string | null)[];
  needsHuman: boolean;
};

const MAX_BLOCK_LINES = 2;
const MAX_FIELD_LINE_LENGTH = 80;
const LIST_MARKER = /^\s*([-•]|\* |\d+[.)])/;
const REQUESTED_FIELD = /nome|cidade|consumo|kwh|^\s*\*?(order number|item|reason)\b/i;

const toScore = (problems: string[]): Score => ({
  pass: problems.length === 0,
  reason: problems.join("; "),
});

export function scoreActions(
  output: AIAssistantOutput,
  expected: ExpectedActions,
): Score {
  const problems: string[] = [];
  if (
    expected.primaryIntent &&
    !expected.primaryIntent.includes(output.primary_intent)
  ) {
    problems.push(`primary_intent is ${output.primary_intent}`);
  }
  if (!expected.workflow.includes(output.workflow)) {
    problems.push(`workflow is ${output.workflow}`);
  }
  if (output.needs_human !== expected.needsHuman) {
    problems.push(`needs_human is ${output.needs_human}`);
  }
  return toScore(problems);
}

export function scoreData(
  output: AIAssistantOutput,
  expected: Record<string, string>,
): Score {
  const collected = new Map(
    output.collected_data.map(({ key, value }) => [key, value]),
  );
  const problems = Object.entries(expected).flatMap(([key, pattern]) => {
    const value = collected.get(key);
    if (value === undefined) return [`missing ${key}`];
    return new RegExp(pattern, "i").test(value)
      ? []
      : [`wrong ${key}: ${value}`];
  });
  for (const key of collected.keys()) {
    if (!(key in expected)) problems.push(`invented ${key}`);
  }
  return toScore(problems);
}

const isFieldLine = (line: string) =>
  line.length <= MAX_FIELD_LINE_LENGTH &&
  (LIST_MARKER.test(line) || REQUESTED_FIELD.test(line));

// The prompt asks for one requested field per line, which can break its own 2-line limit.
const isTooLong = (block: string) => {
  const rows = block.split("\n");
  return rows.length > MAX_BLOCK_LINES && !rows.slice(1).every(isFieldLine);
};

const hasUnpairedBold = (line: string) =>
  (line.replace(/^\s*\* /, "").split("*").length - 1) % 2 !== 0;

const boldLineOf = (label: string) =>
  new RegExp(`^\\s*([-•*] )?\\*${label}[^*]*\\*(?!.*\\*)`, "im");

type RequiredText = {
  requiredStart?: string;
  requiredReply?: string;
  boldFieldLines?: string[];
};

export function scoreFormat(
  reply: string,
  { requiredStart, requiredReply, boldFieldLines = [] }: RequiredText,
): Score {
  const problems = boldFieldLines
    .filter((label) => !boldLineOf(label).test(reply))
    .map((label) => `no bold line of its own for ${label}`);

  if (requiredReply && reply !== requiredReply)
    problems.push("not the required reply");
  if (requiredStart && !reply.startsWith(requiredStart))
    problems.push("missing the required start");
  if (reply.includes("**")) problems.push("double-asterisk bold");
  if (reply.split("\n").some(hasUnpairedBold))
    problems.push("unpaired asterisk");
  if (reply.includes("\\n")) problems.push("literal \\n in the text");
  if (/^#/m.test(reply)) problems.push("Markdown heading");
  if (
    reply
      .trim()
      .split(/\n\s*\n/)
      .some(isTooLong)
  )
    problems.push("block longer than 2 lines");
  return toScore(problems);
}
