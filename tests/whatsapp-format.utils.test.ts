import { describe, expect, it } from "vitest";
import { appendMissingFields, fixBold, fixFieldLines, fixLineBreaks } from "../utils/whatsapp-format.utils";

describe("fixBold", () => {
  it.each([
    ["**Nome:**", "*Nome:*"],
    ["***Nome***", "*Nome*"],
    ["*Nome:* e **Cidade:**", "*Nome:* e *Cidade:*"],
    ["* **Nome:**", "* *Nome:*"],
    ["* Nome:* João", "*Nome:* João"],
    ["Dados:\n* Nome:* João\n* Cidade:* Imperatriz", "Dados:\n*Nome:* João\n*Cidade:* Imperatriz"],
    ["* *Nome:*", "* *Nome:*"],
    ["* item with *bold* word", "* item with *bold* word"],
    ["* plain item", "* plain item"],
  ])("leave one asterisk in %j", (text, fixed) => {
    expect(fixBold(text)).toBe(fixed);
  });
});

describe("fixLineBreaks", () => {
  it.each([
    [String.raw`Nome:\nCidade:`, "Nome:\nCidade:"],
    [String.raw`Nome:\r\nCidade:`, "Nome:\nCidade:"],
    [String.raw`Nome:\\nCidade:`, "Nome:\nCidade:"],
    ["Nome:\r\nCidade:", "Nome:\nCidade:"],
    ["Nome:\n\nCidade:", "Nome:\n\nCidade:"],
  ])("leave a real newline in %j", (text, fixed) => {
    expect(fixLineBreaks(text)).toBe(fixed);
  });
});

describe("fixFieldLines", () => {
  const labels = ["Nome", "Cidade", "Consumo (kWh)"];

  it.each([
    ["Me diga:  *Nome:*  *Cidade:*  *Consumo (kWh):*", "Me diga:\n*Nome:*\n*Cidade:*\n*Consumo (kWh):*"],
    ["Me diga: *nome*: *CIDADE*:", "Me diga:\n*Nome*:\n*CIDADE*:"],
    ["*nome:*\n- *cidade:*", "*Nome:*\n- *Cidade:*"],
    ["Me diga: - *Nome:* - *Cidade:*", "Me diga:\n- *Nome:*\n- *Cidade:*"],
    ["Me diga:\n\n*Nome:*\n*Cidade:*", "Me diga:\n\n*Nome:*\n*Cidade:*"],
    ["Qual é o seu *nome* e a sua *cidade*?", "Qual é o seu *nome* e a sua *cidade*?"],
    ["O valor: *Total:* a confirmar", "O valor: *Total:* a confirmar"],
  ])("put each field label of %j on its own line", (text, fixed) => {
    expect(fixFieldLines(text, labels)).toBe(fixed);
  });
});

describe("appendMissingFields", () => {
  it("add one bold line for each field when the reply ends before the list", () => {
    expect(appendMissingFields("I need: ", ["City", "Day"])).toBe("I need:\n*City:*\n*Day:*");
  });

  it("add the list when the reply names none of the missing fields", () => {
    expect(appendMissingFields("I need two details.", ["City", "Day"])).toBe(
      "I need two details.\n*City:*\n*Day:*",
    );
  });

  it.each([
    ["a reply that does not announce a list", "Thanks!", ["City"]],
    ["a question that names a missing field", "Which city do you live in?", ["City", "Day"]],
    ["a reply that has the list", "I need:\n*City:*", ["City"]],
    ["no missing field", "I need:", []],
  ])("keep %s", (_, text, labels) => {
    expect(appendMissingFields(text, labels)).toBe(text);
  });
});
