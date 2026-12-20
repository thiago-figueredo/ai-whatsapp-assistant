const MAX_BUTTONS = 3;
const MAX_BUTTON_TITLE = 20;
const MAX_BUTTON_BODY = 1024;
const MAX_ROWS = 10;
const MAX_ROW_TITLE = 24;
const MAX_TEXT = 4096;
const LIST_BUTTON_LABEL = "Ver opções";

export type MenuMessage = {
  kind: "text" | "buttons" | "list";
  reason: string;
  length: number;
  content: object;
};

const fits = (titles: string[], maxCount: number, maxLength: number) =>
  titles.length <= maxCount && titles.every((title) => title.length <= maxLength);

const optionId = (index: number) => `option-${index + 1}`;

const text = (body: string, reason: string): MenuMessage => ({
  kind: "text",
  reason,
  length: body.length,
  content: { type: "text", text: { body, preview_url: false } },
});

const interactive = (
  kind: "buttons" | "list",
  reason: string,
  value: { type: "button" | "list"; body: { text: string }; action: object },
): MenuMessage => ({
  kind,
  reason,
  length: value.body.text.length,
  content: { type: "interactive", interactive: value },
});

export function buildMenuMessage(body: string, options: string[] = []): MenuMessage {
  const titles = options.map((option) => option.trim()).filter(Boolean);
  if (titles.length === 0) return text(body, "the reply has no options");

  const unique = new Set(titles).size === titles.length;
  if (unique && body.length <= MAX_BUTTON_BODY && fits(titles, MAX_BUTTONS, MAX_BUTTON_TITLE)) {
    return interactive("buttons", "the options fit reply buttons", {
      type: "button",
      body: { text: body },
      action: {
        buttons: titles.map((title, i) => ({ type: "reply", reply: { id: optionId(i), title } })),
      },
    });
  }
  if (unique && body.length <= MAX_TEXT && fits(titles, MAX_ROWS, MAX_ROW_TITLE)) {
    return interactive("list", "the options do not fit reply buttons but fit a list", {
      type: "list",
      body: { text: body },
      action: {
        button: LIST_BUTTON_LABEL,
        sections: [{ rows: titles.map((title, i) => ({ id: optionId(i), title })) }],
      },
    });
  }
  const numbered = titles.map((title, i) => `${i + 1}. ${title}`).join("\n");
  return text(`${body}\n\n${numbered}`, "the options break the WhatsApp limits");
}
