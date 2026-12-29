import { describe, expect, it } from "vitest";
import { scoreActions, scoreData, scoreFormat } from "../evals/scorers";
import { actions, buildOutput, entry } from "./eval-scorers.utils";

describe("scoreActions", () => {
  it("pass when intent, workflow and needs_human are expected", () => {
    expect(scoreActions(buildOutput(), actions).pass).toBe(true);
  });

  it("name each wrong action", () => {
    const score = scoreActions(
      buildOutput({ primary_intent: "other", workflow: null, needs_human: true }),
      actions,
    );
    expect(score.pass).toBe(false);
    expect(score.reason).toContain("primary_intent");
    expect(score.reason).toContain("workflow");
    expect(score.reason).toContain("needs_human");
  });

  it("accept any intent when the case names none", () => {
    const output = buildOutput({ primary_intent: "other", workflow: null });
    expect(scoreActions(output, { workflow: [null, "quote"], needsHuman: false }).pass).toBe(true);
  });
});

describe("scoreData", () => {
  const expected = { city: "imperatriz", monthly_consumption_kwh: "420" };

  it("pass when the fields and values match", () => {
    const output = buildOutput({
      collected_data: [entry("city", "Imperatriz"), entry("monthly_consumption_kwh", "420 kwh")],
    });
    expect(scoreData(output, expected).pass).toBe(true);
  });

  it("fail on a missing field", () => {
    const output = buildOutput({ collected_data: [entry("city", "Imperatriz")] });
    expect(scoreData(output, expected).reason).toContain("missing monthly_consumption_kwh");
  });

  it("fail on an invented field", () => {
    const output = buildOutput({ collected_data: [entry("monthly_consumption_kwh", "600")] });
    expect(scoreData(output, {}).reason).toContain("invented monthly_consumption_kwh");
  });

  it("fail on a wrong value", () => {
    const output = buildOutput({
      collected_data: [entry("city", "São Luís"), entry("monthly_consumption_kwh", "420")],
    });
    expect(scoreData(output, expected).reason).toContain("wrong city");
  });
});

describe("scoreFormat", () => {
  const format = (reply: string, requiredStart?: string) => scoreFormat(reply, { requiredStart });

  it("pass short blocks with single-asterisk bold", () => {
    expect(format("Olá!\nSou o assistente.\n\nQuer um *orçamento*?").pass).toBe(true);
  });

  it("fail a block longer than 2 lines", () => {
    expect(format("Uma linha.\nDuas linhas.\nTrês linhas.").pass).toBe(false);
  });

  it("allow a longer list of requested fields", () => {
    expect(format("Me envie, por favor:\nSeu nome\nSua cidade\nSeu consumo em kWh").pass).toBe(true);
    expect(format("- Nome\n- Cidade\n- Consumo médio em kWh").pass).toBe(true);
  });

  it.each(["Isso é **importante**.", "Isso é *importante.", "Linha um.\\nLinha dois.", "# Título"])(
    "fail the markup in %s",
    (reply) => {
      expect(format(reply).pass).toBe(false);
    },
  );

  it("require the exact reply", () => {
    const score = (reply: string) => scoreFormat(reply, { requiredReply: "Olá!\n\nQual é o seu nome?" });
    expect(score("Olá!\n\nQual é o seu nome?").pass).toBe(true);
    expect(score("Olá! Qual é o seu nome?").reason).toContain("not the required reply");
  });

  it.each([
    ["*Nome:*\n*Cidade:*", true],
    ["- *Nome*:\n- *Cidade*:", true],
    ["* *Nome*\n* *Cidade*", true],
    ["Nome:\nCidade:", false],
    ["* Nome:\n* Cidade:", false],
    ["* Nome: * Cidade:", false],
    ["*Nome:* e *Cidade:*", false],
    ["Me diga seu *nome* e sua *cidade*.", false],
  ])("check one bold line for each requested field in %j", (reply, pass) => {
    expect(scoreFormat(reply, { boldFieldLines: ["Nome", "Cidade"] }).pass).toBe(pass);
  });

  it.each([
    ["a newline", "*Nome:*\n*Cidade:*", true],
    ["a blank line", "*Nome:*\n\n*Cidade:*", true],
    ["a space", "*Nome:* *Cidade:*", false],
    ["the two characters \\n", "*Nome:*\\n*Cidade:*", false],
  ])("require each field on its own line: fields split by %s", (_, reply, pass) => {
    expect(scoreFormat(reply, { boldFieldLines: ["Nome", "Cidade"] }).pass).toBe(pass);
  });

  it("require the exact start text", () => {
    expect(format("⚠️ *Cuidado*. Ligue 193.", "⚠️ *Cuidado*.").pass).toBe(true);
    expect(format("Atenção! ⚠️ *Cuidado*.", "⚠️ *Cuidado*.").pass).toBe(false);
  });
});
