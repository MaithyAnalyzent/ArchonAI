import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { FolderKanban, MessageSquare, Cpu, ArrowUpRight, Loader2, Wand2 } from 'lucide-react';

const StatCard = ({ label, value, hint, testid }) => (
  <div className="grid-cell p-6" data-testid={testid}>
    <div className="label">— {label}</div>
    <div className="font-heading font-black text-5xl mt-3 tracking-tightest tabular-nums" style={{fontVariantNumeric: 'tabular-nums'}}>{Number(value).toLocaleString()}</div>
    {hint && <div className="text-xs text-ink-400 mt-2">{hint}</div>}
  </div>
);

export default function Overview() {
  const nav = useNavigate();
  const [stats, setStats] = useState(null);
  const [projects, setProjects] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [quickStmt, setQuickStmt] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [s, p, c] = await Promise.all([
          api.get('/stats/overview'),
          api.get('/projects'),
          api.get('/chat/sessions'),
        ]);
        setStats(s.data);
        setProjects(p.data);
        setSessions(c.data);
      } finally { setLoading(false); }
    })();
  }, []);

  if (loading) return <div className="p-12 flex items-center gap-2 text-ink-400"><Loader2 className="animate-spin" size={16} /> Loading workspace…</div>;

  return (
    <div className="p-6 md:p-10 fade-in">
      <div className="mb-10">
        <div className="label">— Overview</div>
        <h1 className="font-heading font-black text-4xl md:text-5xl tracking-tightest mt-2">Control room.</h1>
        <p className="text-ink-500 mt-2 max-w-2xl">Your workspace at a glance — projects, advisory sessions, and generated recommendations.</p>
      </div>

      {/* Instant Blueprint hero */}
      <div className="mb-10 grid grid-cols-1 lg:grid-cols-12 gap-0 border-l border-t border-line bg-ink-900 text-white">
        <div className="lg:col-span-7 p-8 border-r border-b border-line">
          <div className="label text-klein">— Instant Blueprint</div>
          <h2 className="font-heading font-black text-3xl md:text-4xl tracking-tightest mt-2 leading-none">
            Describe what you're building.<br />Get the entire plan.
          </h2>
          <p className="text-ink-300 mt-3 text-sm">One prompt → cost model, cloud comparison, architecture, roadmap, experiments. ~60s.</p>
          <div className="mt-6 flex gap-2">
            <input
              value={quickStmt}
              onChange={(e) => setQuickStmt(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && quickStmt.trim()) nav('/app/blueprint', { state: { statement: quickStmt } }); }}
              data-testid="overview-quick-statement"
              placeholder="e.g., AI-powered fraud detection at 5M transactions/day, $20k budget…"
              className="flex-1 input-field bg-white text-ink-900 font-mono text-sm"
            />
            <button
              onClick={() => nav('/app/blueprint', { state: { statement: quickStmt } })}
              disabled={quickStmt.trim().length < 10}
              data-testid="overview-quick-go"
              className="btn-primary inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Wand2 size={14} /> Generate
            </button>
          </div>
        </div>
        <div className="lg:col-span-5 grid grid-cols-2 gap-0">
          {[
            { label: 'Cost model', icon: '$' },
            { label: 'Cloud compare', icon: '☁' },
            { label: 'Architecture', icon: '◧' },
            { label: 'Roadmap', icon: '⟶' },
            { label: 'Experiments', icon: '⚗' },
            { label: '+1 project', icon: '+' },
          ].map((x, i) => (
            <div key={i} className="border-r border-b border-line p-5 hover:bg-ink-700 transition-colors">
              <div className="font-heading font-black text-3xl text-klein">{x.icon}</div>
              <div className="label text-ink-300 mt-2">{x.label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-0 border-l border-t border-line">
        <StatCard label="Projects" value={stats?.projects ?? 0} hint="Active AI initiatives" testid="stat-projects" />
        <StatCard label="Sessions" value={stats?.chat_sessions ?? 0} hint="Advisory consultations" testid="stat-sessions" />
        <StatCard label="Messages" value={stats?.messages ?? 0} hint="Exchanged with advisor" testid="stat-messages" />
        <StatCard label="Recs Generated" value={stats?.recommendations ?? 0} hint="Structured outputs" testid="stat-recs" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-10">
        <div className="grid-cell">
          <div className="flex items-center justify-between p-5 border-b border-line">
            <div className="flex items-center gap-2">
              <FolderKanban size={16} className="text-klein" />
              <span className="font-heading font-bold">Recent Projects</span>
            </div>
            <Link to="/app/projects" className="text-xs font-semibold text-klein hover:underline inline-flex items-center gap-1">
              All projects <ArrowUpRight size={12} />
            </Link>
          </div>
          <div className="divide-y divide-line">
            {projects.slice(0, 5).map((p) => (
              <Link key={p.id} to={`/app/projects/${p.id}`} className="block p-5 hover:bg-paper transition-colors" data-testid={`recent-project-${p.id}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{p.name}</div>
                    <div className="text-sm text-ink-500 truncate mt-1">{p.use_case}</div>
                  </div>
                  <div className="text-xs font-mono text-ink-400 whitespace-nowrap">${(p.budget_monthly_usd ?? 0).toLocaleString()}/mo</div>
                </div>
              </Link>
            ))}
            {projects.length === 0 && (
              <div className="p-8 text-center">
                <div className="text-sm text-ink-500">No projects yet.</div>
                <Link to="/app/projects" className="btn-primary inline-flex mt-4">Create first project</Link>
              </div>
            )}
          </div>
        </div>

        <div className="grid-cell">
          <div className="flex items-center justify-between p-5 border-b border-line">
            <div className="flex items-center gap-2">
              <MessageSquare size={16} className="text-klein" />
              <span className="font-heading font-bold">Recent Consultations</span>
            </div>
            <Link to="/app/chat" className="text-xs font-semibold text-klein hover:underline inline-flex items-center gap-1">
              Start new <ArrowUpRight size={12} />
            </Link>
          </div>
          <div className="divide-y divide-line">
            {sessions.slice(0, 5).map((s) => (
              <Link key={s.id} to={`/app/chat/${s.id}`} className="block p-5 hover:bg-paper transition-colors" data-testid={`recent-session-${s.id}`}>
                <div className="font-semibold truncate">{s.title}</div>
                <div className="text-xs text-ink-400 font-mono mt-1">
                  {s.message_count || 0} messages · {new Date(s.updated_at).toLocaleDateString()}
                </div>
              </Link>
            ))}
            {sessions.length === 0 && (
              <div className="p-8 text-center">
                <div className="text-sm text-ink-500">No consultations yet.</div>
                <Link to="/app/chat" className="btn-primary inline-flex mt-4">Start advisory</Link>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid-cell mt-10 p-6 bg-ink-900 text-white flex items-start gap-5">
        <Cpu size={32} className="text-klein flex-shrink-0" />
        <div className="flex-1">
          <div className="label text-klein">— Model</div>
          <div className="font-heading font-black text-2xl mt-1 tracking-tightest">{stats?.model || 'Claude Sonnet 4.5'}</div>
          <p className="text-sm text-ink-300 mt-2">Frontier reasoning model tuned for structured advisory output. All recommendations grounded against indexed LLM specs and architecture benchmarks.</p>
        </div>
      </div>
    </div>
  );
}
