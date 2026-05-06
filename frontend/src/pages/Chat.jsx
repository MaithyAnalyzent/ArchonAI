import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../lib/api';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Send, Loader2, MessageSquare, Plus, Trash2, Sparkles, Cpu } from 'lucide-react';

const STARTER_PROMPTS = [
  "We're building an AI-powered customer support agent. 500k MAU, ~$20k/month budget. What's the best stack?",
  "Compare the cost of GPT-5.2 vs Claude Sonnet 4.5 vs Gemini 3 Pro for a real-time RAG application.",
  "We need to cut our LLM infra costs by 40% without sacrificing accuracy. Where do we start?",
  "What's a defensible roadmap for launching an AI content moderation product in 12 weeks?",
];

export default function Chat() {
  const { sid } = useParams();
  const nav = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [session, setSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const scrollRef = useRef(null);

  const loadSessions = async () => {
    const r = await api.get('/chat/sessions');
    setSessions(r.data);
    return r.data;
  };

  const loadMessages = async (id) => {
    setLoadingMsgs(true);
    try {
      const r = await api.get(`/chat/sessions/${id}/messages`);
      setSession(r.data.session);
      setMessages(r.data.messages);
    } finally { setLoadingMsgs(false); }
  };

  useEffect(() => { loadSessions(); }, []);

  useEffect(() => {
    if (sid) loadMessages(sid);
    else { setSession(null); setMessages([]); }
  }, [sid]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, sending]);

  const createSession = async (firstMsg) => {
    const r = await api.post('/chat/sessions', { title: firstMsg ? firstMsg.slice(0, 60) : 'New consultation' });
    await loadSessions();
    nav(`/app/chat/${r.data.id}`);
    return r.data.id;
  };

  const send = async (textOverride) => {
    const text = (textOverride ?? input).trim();
    if (!text) return;
    let activeSid = sid;
    if (!activeSid) {
      activeSid = await createSession(text);
      // wait for nav — but we'll send immediately via api
    }
    setInput('');
    setSending(true);
    // optimistic user message
    const optimistic = { id: 'temp-' + Date.now(), role: 'user', content: text, created_at: new Date().toISOString() };
    setMessages((m) => [...m, optimistic]);
    try {
      const r = await api.post(`/chat/sessions/${activeSid}/message`, { content: text });
      // Replace optimistic and append assistant
      setMessages((m) => {
        const without = m.filter((x) => x.id !== optimistic.id);
        return [...without, r.data.user_message, r.data.assistant_message];
      });
      loadSessions();
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== optimistic.id));
      alert(e.response?.data?.detail || 'Message failed');
    } finally { setSending(false); }
  };

  const del = async (id) => {
    if (!window.confirm('Delete this consultation?')) return;
    await api.delete(`/chat/sessions/${id}`);
    if (id === sid) nav('/app/chat');
    loadSessions();
  };

  const newChat = () => nav('/app/chat');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] h-[calc(100vh-4rem)]">
      {/* Session list */}
      <aside className="border-r border-line bg-white flex flex-col">
        <div className="p-4 border-b border-line">
          <button onClick={newChat} data-testid="new-chat-button" className="btn-primary w-full inline-flex items-center justify-center gap-2">
            <Plus size={14} /> New consultation
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {sessions.length === 0 && (
            <div className="p-6 text-sm text-ink-400">No consultations yet.</div>
          )}
          {sessions.map((s) => (
            <div key={s.id} className={`group flex items-center border-b border-line ${sid === s.id ? 'bg-paper' : 'hover:bg-paper'}`}>
              <Link to={`/app/chat/${s.id}`} className="flex-1 p-4 min-w-0" data-testid={`session-${s.id}`}>
                <div className="text-sm font-semibold truncate">{s.title}</div>
                <div className="text-xs text-ink-400 font-mono mt-1">{s.message_count || 0} msgs · {new Date(s.updated_at).toLocaleDateString()}</div>
              </Link>
              <button onClick={() => del(s.id)} className="p-2 text-ink-400 hover:text-red-500 opacity-0 group-hover:opacity-100" data-testid={`delete-session-${s.id}`}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </aside>

      {/* Chat panel */}
      <section className="flex flex-col min-h-0">
        {!sid ? (
          <EmptyChat onPick={(p) => send(p)} />
        ) : loadingMsgs ? (
          <div className="flex-1 flex items-center justify-center text-ink-400"><Loader2 className="animate-spin mr-2" size={16} /> Loading…</div>
        ) : (
          <>
            <div className="px-6 py-3 border-b border-line bg-white flex items-center justify-between">
              <div>
                <div className="label">— Consultation</div>
                <div className="font-heading font-bold text-lg tracking-tight truncate">{session?.title}</div>
              </div>
              <div className="text-xs font-mono text-ink-400 hidden md:block">Claude Sonnet 4.5</div>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-8 bg-paper">
              <div className="max-w-3xl mx-auto space-y-6">
                {messages.length === 0 && (
                  <div className="text-center text-ink-400 text-sm">Send your first question to begin.</div>
                )}
                {messages.map((m) => (
                  <Message key={m.id} msg={m} />
                ))}
                {sending && (
                  <div className="flex gap-3">
                    <div className="w-8 h-8 bg-klein text-white flex items-center justify-center flex-shrink-0"><Cpu size={14} /></div>
                    <div className="bg-white border border-line p-4 text-sm text-ink-500 inline-flex items-center gap-2">
                      <Loader2 size={14} className="animate-spin" /> Advisor thinking…
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-line bg-white p-4">
              <div className="max-w-3xl mx-auto flex gap-3">
                <textarea
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                  data-testid="chat-input"
                  placeholder="Ask the advisor anything…"
                  className="input-field resize-none font-mono text-sm"
                  style={{ minHeight: 44 }}
                />
                <button
                  onClick={() => send()}
                  disabled={sending || !input.trim()}
                  data-testid="chat-send-button"
                  className="btn-primary inline-flex items-center gap-2"
                >
                  {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  Send
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function Message({ msg }) {
  const isUser = msg.role === 'user';
  return (
    <div className={`flex gap-3 ${isUser ? 'justify-end' : ''}`} data-testid={`message-${msg.role}`}>
      {!isUser && <div className="w-8 h-8 bg-klein text-white flex items-center justify-center flex-shrink-0"><Cpu size={14} /></div>}
      <div className={`max-w-[85%] ${isUser ? 'bg-ink-900 text-white' : 'bg-white border border-line text-ink-900'} p-4`}>
        {isUser ? (
          <div className="text-sm whitespace-pre-wrap">{msg.content}</div>
        ) : (
          <div className="prose-compact text-sm">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
          </div>
        )}
      </div>
      {isUser && <div className="w-8 h-8 bg-ink-900 text-white flex items-center justify-center flex-shrink-0 font-heading font-bold text-sm">U</div>}
    </div>
  );
}

function EmptyChat({ onPick }) {
  return (
    <div className="flex-1 flex items-center justify-center p-8 bg-paper">
      <div className="max-w-2xl w-full">
        <div className="label">— AI Advisor</div>
        <h2 className="font-heading font-black text-4xl md:text-5xl tracking-tightest mt-2">Ask a hard question.</h2>
        <p className="text-ink-500 mt-3">Claude Sonnet 4.5, tuned for architecture, cost, and roadmap decisions. Multi-turn. Project-aware.</p>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-0 border-l border-t border-line bg-white">
          {STARTER_PROMPTS.map((p, i) => (
            <button
              key={i}
              onClick={() => onPick(p)}
              data-testid={`starter-${i}`}
              className="text-left border-r border-b border-line p-5 hover:bg-paper transition-colors group"
            >
              <Sparkles size={14} className="text-klein mb-2 group-hover:scale-110 transition-transform" />
              <div className="text-sm leading-relaxed">{p}</div>
            </button>
          ))}
        </div>

        <div className="mt-6 text-xs text-ink-400 font-mono flex items-center gap-2">
          <MessageSquare size={12} /> Or type your own below to start
        </div>
      </div>
    </div>
  );
}
