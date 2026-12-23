// WhatsApp shows no bold when a space follows the first asterisk, as in "* Name:* Ana".
export const fixBold = (text: string) =>
  text
    .replace(/\*{2,}/g, "*")
    .replace(/^([ \t]*)\* ([^*\n]*[^*\s])\*([^*\n]*)$/gm, "$1*$2*$3");

export const fixLineBreaks = (text: string) => text.replace(/(\\+r)?\\+n|\r\n/g, "\n");

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const capitalize = (field: string) => field.charAt(0) + field.charAt(1).toUpperCase() + field.slice(2);

// The colon tells a field to fill in apart from a bold word inside a sentence.
export function fixFieldLines(text: string, labels: string[]) {
  if (labels.length === 0) return text;
  const names = labels.map(escapeRegExp).join("|");
  const field = `\\*(?:${names})(?::\\*|\\*:)`;
  return text
    .replace(new RegExp(`(?<=\\S)(?<!^[ \\t]*[-•*])[ \\t]+((?:[-•*] )?${field})`, "gim"), "\n$1")
    .replace(new RegExp(field, "gi"), capitalize);
}

export function appendMissingFields(text: string, labels: string[]) {
  const reply = text.trimEnd();
  const namesNone = labels.every((label) => !reply.toLowerCase().includes(label.toLowerCase()));
  const needsList = reply.endsWith(":") || (labels.length > 1 && namesNone);
  if (labels.length === 0 || !needsList) return text;
  return [reply, ...labels.map((label) => `*${label}:*`)].join("\n");
}
