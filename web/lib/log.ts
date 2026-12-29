/** Never pass the text of a message: a browser log can end in a screenshot. */
export function logStep(step: string, details: Record<string, unknown> = {}) {
  console.info(`[chat] ${step}`, details);
}
