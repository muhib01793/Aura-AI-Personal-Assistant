"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, AudioLines, Bot, ChevronDown, FileText, History, LayoutDashboard, Menu, Mic, MicOff, MoreHorizontal, Plus, Send, Settings2, Sparkles, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { api, Conversation, Message } from "@/lib/api";

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognition;
    webkitSpeechRecognition?: new () => SpeechRecognition;
  }
}
interface SpeechRecognition extends EventTarget {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void;
}
interface SpeechRecognitionEvent extends Event { results: SpeechRecognitionResultList }
interface SpeechRecognitionResultList { [index: number]: SpeechRecognitionResult; length: number }
interface SpeechRecognitionResult { [index: number]: { transcript: string }; isFinal: boolean }

export default function Home() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [error, setError] = useState("");
  const [apiStatus, setApiStatus] = useState("checking");
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  const refreshConversations = useCallback(async () => {
    try { setConversations(await api.conversations()); } catch (e) { setError(e instanceof Error ? e.message : "Could not load conversations"); }
  }, []);

  useEffect(() => {
    refreshConversations();
    api.health().then((h) => setApiStatus(h.database === "connected" ? "online" : "database issue")).catch(() => setApiStatus("offline"));
  }, [refreshConversations]);

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [messages, loading]);

  async function openConversation(id: number) {
    try {
      const data = await api.getConversation(id);
      setActiveId(id); setMessages(data.messages); setError(""); setSidebarOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not open conversation"); }
  }

  async function newConversation() {
    try {
      const item = await api.createConversation();
      await refreshConversations(); setActiveId(item.id); setMessages([]); setError(""); setSidebarOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create conversation"); }
  }

  async function sendMessage(value = input) {
    const content = value.trim();
    if (!content || loading) return;
    let id = activeId;
    setInput(""); setError("");
    if (!id) {
      try { const item = await api.createConversation(); id = item.id; setActiveId(id); }
      catch (e) { setError(e instanceof Error ? e.message : "Could not create conversation"); return; }
    }
    const optimistic: Message = { id: Date.now(), role: "user", content, created_at: new Date().toISOString() };
    setMessages((prev) => [...prev, optimistic]); setLoading(true);
    try {
      const result = await api.sendMessage(id, content);
      const detail = await api.getConversation(id);
      setMessages(detail.messages); await refreshConversations();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Message failed");
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
    } finally { setLoading(false); }
  }

  async function deleteConversation(id: number) {
    if (!window.confirm("Delete this conversation permanently?")) return;
    try {
      await api.deleteConversation(id); if (activeId === id) { setActiveId(null); setMessages([]); }
      await refreshConversations();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not delete conversation"); }
  }

  function toggleMic() {
    if (listening) { recognitionRef.current?.stop(); setListening(false); return; }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { setError("Speech recognition is not supported in this browser. Try Chrome or Edge."); return; }
    const recognition = new Recognition();
    recognition.lang = "en-US"; recognition.interimResults = true; recognition.continuous = false;
    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript;
      setInput(transcript);
    };
    recognition.onerror = () => { setListening(false); setError("Microphone access or speech recognition failed."); };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition; setListening(true); recognition.start();
  }

  function speakLast() {
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    if (!last || !("speechSynthesis" in window)) return;
    if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); return; }
    const utterance = new SpeechSynthesisUtterance(last.content);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true); window.speechSynthesis.speak(utterance);
  }

  const suggestions = ["Help me plan my day", "Explain a complex topic simply", "Write a professional email", "Brainstorm ideas for a project"];

  return (
    <main className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand"><div className="brand-mark"><Sparkles size={19}/></div><div><strong>aura</strong><span>PERSONAL INTELLIGENCE</span></div><button className="icon-button mobile-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={18}/></button></div>
        <button className="new-chat" onClick={newConversation}><Plus size={17}/> New conversation <span>⌘ K</span></button>
        <div className="nav-label">WORKSPACE</div>
        <button className="nav-item active"><LayoutDashboard size={17}/> Overview</button>
        <button className="nav-item" onClick={() => document.getElementById("composer")?.focus()}><Bot size={17}/> AI Assistant</button>
        <button className="nav-item" onClick={() => setSidebarOpen(false)}><FileText size={17}/> Documents <small>SOON</small></button>
        <button className="nav-item"><Settings2 size={17}/> Preferences</button>
        <div className="history-head"><span className="nav-label">RECENT HISTORY</span><History size={15}/></div>
        <div className="history-list">
          {conversations.map((c) => <div className={`history-row ${activeId === c.id ? "selected" : ""}`} key={c.id}>
            <button className="history-title" onClick={() => openConversation(c.id)}>{c.title}</button>
            <button className="delete-chat" onClick={() => deleteConversation(c.id)} aria-label="Delete conversation"><Trash2 size={14}/></button>
          </div>)}
          {conversations.length === 0 && <p className="empty-history">Your conversations will appear here.</p>}
        </div>
        <div className="sidebar-bottom"><div className="avatar">A</div><div className="profile"><strong>Personal workspace</strong><span>Local development</span></div><MoreHorizontal size={18}/></div>
      </aside>
      {sidebarOpen && <button className="scrim" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar"/>}
      <section className="main-panel">
        <header className="topbar"><div className="topbar-left"><button className="icon-button menu-button" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={20}/></button><div><span className="eyebrow">YOUR PERSONAL SPACE</span><h1>AI Workspace</h1></div></div><div className="topbar-right"><div className={`status-pill ${apiStatus === "online" ? "good" : ""}`}><span/> {apiStatus === "online" ? "System operational" : apiStatus === "checking" ? "Connecting…" : "API unavailable"}</div><button className="icon-button" aria-label="Settings"><Settings2 size={19}/></button></div></header>
        <div className="content" ref={scrollRef}>
          {messages.length === 0 ? <div className="welcome">
            <div className="orb-wrap"><div className="orb-halo"/><div className="orb"><div className="orb-core"/><div className="orb-shine"/></div><div className="orb-ring ring-one"/><div className="orb-ring ring-two"/></div>
            <div className="welcome-kicker"><Sparkles size={14}/> INTELLIGENCE, AT YOUR SIDE</div>
            <h2>What can I help you<br/><span>discover today?</span></h2>
            <p>Your ideas, questions, and ambitions — all in one intelligent workspace.</p>
            <div className="suggestions">{suggestions.map((s, i) => <button key={s} onClick={() => sendMessage(s)}><span>{["✦","◈","↗","◎"][i]}</span>{s}</button>)}</div>
          </div> : <div className="conversation-view">
            {messages.map((m) => <article className={`message ${m.role}`} key={m.id}><div className="message-avatar">{m.role === "assistant" ? <Sparkles size={16}/> : "Y"}</div><div className="message-body"><div className="message-meta">{m.role === "assistant" ? "AURA" : "YOU"} <span>{new Date(m.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</span></div><div className="message-text">{m.content}</div></div></article>)}
            {loading && <article className="message assistant"><div className="message-avatar"><Sparkles size={16}/></div><div className="message-body"><div className="message-meta">AURA</div><div className="typing"><i/><i/><i/></div></div></article>}
          </div>}
          {error && <div className="error-banner">{error}<button onClick={() => setError("")}>Dismiss</button></div>}
        </div>
        <div className="composer-area">
          <div className="composer-tools"><span><span className="live-dot"/> AURA ASSISTANT</span><span>GEMINI POWERED <Sparkles size={12}/></span></div>
          <div className="composer"><textarea id="composer" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} placeholder="Message Aura… ask anything, explore an idea, or get things done." rows={2}/><div className="composer-actions"><div><button className={`tool-button ${listening ? "recording" : ""}`} onClick={toggleMic} aria-label="Voice input">{listening ? <MicOff size={18}/> : <Mic size={18}/>}</button><button className="tool-button" onClick={speakLast} aria-label="Read last answer aloud">{speaking ? <VolumeX size={18}/> : <Volume2 size={18}/>}</button></div><button className="send-button" onClick={() => sendMessage()} disabled={!input.trim() || loading}>{loading ? "Thinking…" : "Send"} <Send size={15}/></button></div></div>
          <p className="disclaimer">Aura can make mistakes. Verify important information. <span>Press Enter to send · Shift + Enter for new line</span></p>
        </div>
      </section>
    </main>
  );
}
