const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api";

export type Conversation = { id: number; title: string; updated_at: string };
export type Message = { id: number; role: "user" | "assistant"; content: string; created_at: string };
export type ConversationDetail = Conversation & { messages: Message[] };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try { const data = await response.json(); message = data.detail || message; } catch {}
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export const api = {
  conversations: () => request<Conversation[]>("/conversations"),
  createConversation: () => request<Conversation>("/conversations", { method: "POST" }),
  getConversation: (id: number) => request<ConversationDetail>(`/conversations/${id}`),
  deleteConversation: (id: number) => request<{ deleted: boolean }>(`/conversations/${id}`, { method: "DELETE" }),
  sendMessage: (id: number, message: string) => request<{ conversation_id: number; reply: string }>(`/conversations/${id}/chat`, { method: "POST", body: JSON.stringify({ message }) }),
  health: () => request<{ status: string; database: string }>("/health"),
};
