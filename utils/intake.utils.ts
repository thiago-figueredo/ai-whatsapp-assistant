import type { AIAssistantOutput } from "../schemas/ai-assistant-output.schema";
import type { IntakeField } from "../schemas/business-config.schema";

// A workflow without fields never completes: there is nothing to hand over to a human.
export function allIntakeFieldsFilled(
  fields: IntakeField[],
  collectedData: Record<string, string>,
): boolean {
  return fields.length > 0 && fields.every((f) => (collectedData[f.key] ?? "").trim() !== "");
}

export function collectedDataToRecord(
  entries: AIAssistantOutput["collected_data"],
): Record<string, string> {
  const record: Record<string, string> = {};
  for (const { key, value } of entries) {
    if (value.trim() !== "") record[key] = value.trim();
  }
  return record;
}

export function carryOverCollectedData(
  collectedData: Record<string, string>,
  newFields: IntakeField[],
): Record<string, string> {
  const keys = new Set(newFields.map((f) => f.key));
  return Object.fromEntries(Object.entries(collectedData).filter(([key]) => keys.has(key)));
}

export function deduplicateIntakeFields(fields: IntakeField[]): IntakeField[] {
  const seen = new Set<string>();
  return fields.filter(({ key }) => !seen.has(key) && seen.add(key));
}
