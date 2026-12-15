// Returns undefined for text that is not JSON, so that schema validation rejects it.
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
