/** `key` names a chat in the page from its first message, before the server gives it a conversation id. */
export type VisitChat = { key: string; title: string; conversationId: string | null; isRecorded: boolean };
export type Visit = { chats: VisitChat[]; currentKey: string | null };

export const emptyVisit: Visit = { chats: [], currentKey: null };

export function loadVisit(storageKey: string): Visit {
  try {
    const saved: Visit = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") ?? emptyVisit;
    const chats = saved.chats.filter((chat) => chat.conversationId);
    return { chats, currentKey: chats.some((chat) => chat.key === saved.currentKey) ? saved.currentKey : null };
  } catch {
    return emptyVisit;
  }
}

export function saveVisit(storageKey: string, visit: Visit) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(visit));
  } catch {
    // A browser can block storage. The chat still works until a reload.
  }
}
