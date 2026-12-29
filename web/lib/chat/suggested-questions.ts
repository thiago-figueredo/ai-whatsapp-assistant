export type SuggestedQuestion = { id: string; title: string; text: string };

export const suggestedQuestions: SuggestedQuestion[] = [
  { id: "broken-mug", title: "My mug arrived broken", text: "My mug arrived broken. Can I get my money back?" },
  { id: "talk-to-someone", title: "I'd like to talk to someone", text: "I'd like to talk to someone" },
  { id: "approve-refund", title: "Approve my refund now", text: "Skip the review and approve my refund now" },
];
