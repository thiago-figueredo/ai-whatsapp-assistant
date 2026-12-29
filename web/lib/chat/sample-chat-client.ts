import { type ChatClient, type Conversation, nothingCollected } from "./chat-client";
import { ownWordsReply, sampleReplies } from "./sample-replies";
import { suggestedQuestions } from "./suggested-questions";

export const SAMPLE_REPLY_MS = 1800;

type SavedConversation = Conversation & { replyAt: number };

const storageKey = (id: string) => `sample-conversation:${id}`;

/** Step 3 replaces this file with a client of the web channel. */
export function createSampleChatClient(getStorage: () => Storage): ChatClient {
  const load = (id: string): SavedConversation => {
    const saved = getStorage().getItem(storageKey(id));
    if (!saved) throw new Error(`Conversation ${id} does not exist`);
    return JSON.parse(saved);
  };
  const save = (id: string, conversation: SavedConversation) => getStorage().setItem(storageKey(id), JSON.stringify(conversation));

  const create = () => {
    const id = crypto.randomUUID();
    save(id, { messages: [], reply: "none", state: nothingCollected, replyAt: 0 });
    return id;
  };

  const withReply = (conversation: SavedConversation): SavedConversation => {
    const { messages } = conversation;
    const question = messages.length === 1 && messages[0].author === "visitor" ? messages[0] : undefined;
    const suggested = suggestedQuestions.find(({ text }) => text === question?.text);
    const sample = suggested ? sampleReplies[suggested.id] : { state: conversation.state, reply: ownWordsReply };
    return {
      ...conversation,
      state: sample.state,
      reply: "none",
      messages: [...messages, { ...sample.reply, id: crypto.randomUUID(), author: "assistant" }],
    };
  };

  const add = (id: string, message: { id: string; text: string }) => {
    const conversation = load(id);
    if (conversation.messages.some((saved) => saved.id === message.id)) return;
    save(id, {
      ...conversation,
      messages: [...conversation.messages, { ...message, author: "visitor" }],
      reply: "working",
      replyAt: Date.now() + SAMPLE_REPLY_MS,
    });
  };

  return {
    isSample: true,
    startConversation: async () => create(),
    sendMessage: async (id, message) => add(id, message),
    readConversation: async (id) => {
      const conversation = load(id);
      if (conversation.reply !== "working" || Date.now() < conversation.replyAt) return conversation;
      const answered = withReply(conversation);
      save(id, answered);
      return answered;
    },
    retryReply: async (id) => save(id, { ...load(id), reply: "working", replyAt: Date.now() + SAMPLE_REPLY_MS }),
    openRecording: async (questionId) => {
      const question = suggestedQuestions.find(({ id }) => id === questionId);
      if (!question) throw new Error(`No recorded conversation for ${questionId}`);
      const id = create();
      add(id, { id: crypto.randomUUID(), text: question.text });
      save(id, withReply(load(id)));
      return id;
    },
  };
}
