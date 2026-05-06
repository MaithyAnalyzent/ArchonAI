import React, { useCallback, useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';
import { ArrowLeft, DollarSign, Layers, Compass, FlaskConical, Cloud, RefreshCw, Loader2, MessageSquare, Cpu, CheckCircle2, AlertCircle, Download } from 'lucide-react';

const TABS = [
  { id: 'cost', label: 'Cost Advisor', icon: DollarSign },
  { id: 'cloud', label: 'Cloud Costs', icon: Cloud },
  { id: 'architecture', label: 'Architecture', icon: Layers },
  { id: 'roadmap', label: 'Roadmap', icon: Compass },
  { id: 'experimentation', label: 'Experiments', icon: FlaskConical },
];

export default function ProjectDetail() {
  const { pid } = useParams();
  const nav = useNavigate();
  const [project, setProject] = useState(null);
  const [recs, setRecs] = useState({});
  const [tab, setTab] = useState('cost');
  const [loading, setLoading] = useState(true);
  const [genLoading, setGenLoading] = useState('');

  const load = useCallback(async () => {
    try {
      const [p, r] = await Promise.all([
        api.get(`/projects/${pid}`),
        api.get(`/recommendations/${pid}`),
      ]);
      setProject(p.data);
      setRecs(r.data || {});
    } finally { setLoading(false); }
  }, [pid]);

  useEffect(() => { load(); }, [load]);

  const generate = async (which) => {
    setGenLoading(which);
    try {
      const r = await api.post('/recommendations/generate', { project_id: pid, tab: which });
      setRecs((prev) => ({ ...prev, [which]: r.data }));
    } catch (e) {
      alert(e.response?.data?.detail || 'Generation failed');
    } finally { setGenLoading(''); }
  };

  const startChat = async () => {
    const r = await api.post('/chat/sessions', { project_id: pid, title: `Advisory: ${project.name}` });
    nav(`/app/chat/${r.data.id}`);
  };

  const exportBrief = async () => {
    try {
      const r = await api.get(`/projects/${pid}/export`);
      const blob = new Blob([r.data.markdown], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.name.replace(/\s+/g, '-').toLowerCase()}-brief.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert('Export failed: ' + (e.response?.data?.detail || e.message));
    }
  };

  if (loading) return <div className="p-12 flex items-center gap-2 text-ink-400"><Loader2 size={16} className="animate-spin" /> Loading…</div>;
  if (!project) return <div className="p-12">Project not found.</div>;

  return (
    <div className="p-6 md:p-10 fade-in">
      <Link to="/app/projects" className="inline-flex items-center gap-2 text-sm text-ink-500 hover:text-klein mb-6">
        <ArrowLeft size={14} /> All projects
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 border-l border-t border-line bg-white">
        <div className="lg:col-span-8 p-8 border-r border-b border-line">
          <div className="label">— Project</div>
          <h1 className="font-heading font-black text-4xl md:text-5xl tracking-tightest mt-2" data-testid="project-detail-name">{project.name}</h1>
          <p className="text-ink-500 mt-3 leading-relaxed">{project.use_case}</p>
        </div>
        <div className="lg:col-span-4 grid grid-rows-3">
          <div className="p-5 border-b border-r border-line">
            <div className="label">— Budget</div>
            <div className="font-heading font-black text-3xl mt-1">${(project.budget_monthly_usd || 0).toLocaleString()}<span className="text-sm text-ink-400 font-normal font-body">/mo</span></div>
          </div>
          <div className="p-5 border-b border-r border-line">
            <div className="label">— Users</div>
            <div className="font-heading font-black text-3xl mt-1">{(project.expected_monthly_users || 0).toLocaleString()}</div>
          </div>
          <div className="p-5 border-r border-b border-line">
            <div className="label">— Latency SLO</div>
            <div className="font-heading font-black text-3xl mt-1">{project.latency_requirement_ms || 0}<span className="text-sm text-ink-400 font-normal font-body"> ms</span></div>
          </div>
        </div>
      </div>

      <div className="mt-8 flex gap-3 flex-wrap">
        <button onClick={startChat} data-testid="project-start-chat" className="btn-primary inline-flex items-center gap-2">
          <MessageSquare size={14} /> Start advisory chat
        </button>
        <button onClick={exportBrief} data-testid="project-export-brief" className="btn-ghost inline-flex items-center gap-2">
          <Download size={14} /> Export brief (.md)
        </button>
        <div className="text-xs text-ink-400 font-mono self-center">Compliance: {(project.compliance || []).join(', ') || 'None specified'}</div>
      </div>

      {/* Tabs */}
      <div className="mt-10 border-b border-line flex">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            data-testid={`tab-${t.id}`}
            className={`px-5 py-3 text-sm font-semibold inline-flex items-center gap-2 border-b-2 -mb-px transition-colors ${
              tab === t.id ? 'border-klein text-klein' : 'border-transparent text-ink-500 hover:text-ink-900'
            }`}
          >
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {tab === 'cost' && <CostTab data={recs.cost} onGenerate={() => generate('cost')} loading={genLoading === 'cost'} />}
        {tab === 'cloud' && <CloudTab data={recs.cloud} onGenerate={() => generate('cloud')} loading={genLoading === 'cloud'} />}
        {tab === 'architecture' && <ArchTab data={recs.architecture} onGenerate={() => generate('architecture')} loading={genLoading === 'architecture'} />}
        {tab === 'roadmap' && <RoadmapTab data={recs.roadmap} onGenerate={() => generate('roadmap')} loading={genLoading === 'roadmap'} />}
        {tab === 'experimentation' && <ExperimentTab data={recs.experimentation} onGenerate={() => generate('experimentation')} loading={genLoading === 'experimentation'} />}
      </div>
    </div>
  );
}

function EmptyTab({ kind, onGenerate, loading, testid }) {
  return (
    <div className="grid-cell p-16 text-center" data-testid={testid}>
      <Cpu size={32} className="text-klein mx-auto" />
      <h3 className="font-heading font-black text-2xl mt-4 tracking-tightest">No {kind} generated yet</h3>
      <p className="text-ink-500 mt-2 max-w-md mx-auto">Claude Sonnet 4.5 will analyze this project's context and return a structured, defensible output.</p>
      <button onClick={onGenerate} disabled={loading} data-testid={`generate-${kind.toLowerCase()}`} className="btn-primary inline-flex items-center gap-2 mt-6">
        {loading ? <><Loader2 size={14} className="animate-spin" /> Thinking…</> : <><Cpu size={14} /> Generate {kind}</>}
      </button>
    </div>
  );
}

function RegenBtn({ onClick, loading, testid }) {
  return (
    <button onClick={onClick} disabled={loading} data-testid={testid} className="btn-ghost inline-flex items-center gap-2 text-xs">
      {loading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Regenerate
    </button>
  );
}

/* -------------------- COST TAB -------------------- */
function CostTab({ data, onGenerate, loading }) {
  if (!data) return <EmptyTab kind="cost" onGenerate={onGenerate} loading={loading} testid="empty-cost" />;
  const d = data.data;
  return (
    <div className="space-y-6 fade-in" data-testid="cost-content">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 border-l border-t border-line bg-white">
        <div className="lg:col-span-1 p-8 border-r border-b border-line">
          <div className="label">— Monthly total</div>
          <div className="font-heading font-black text-6xl mt-3 tracking-tightest">${(d.monthly_total_usd || 0).toLocaleString()}</div>
          <div className="text-xs text-ink-400 mt-2">Calculated across all cost vectors</div>
          <div className="mt-6"><RegenBtn onClick={onGenerate} loading={loading} testid="cost-regen" /></div>
        </div>
        <div className="lg:col-span-2 p-6 border-b border-line">
          <div className="label mb-4">— 12-month forecast</div>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={d.forecast_months || []}>
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="0" vertical={false} />
              <XAxis dataKey="month" tick={{ fill: '#64748B', fontSize: 12 }} />
              <YAxis tick={{ fill: '#64748B', fontSize: 12 }} />
              <Tooltip contentStyle={{ border: '1px solid #E2E8F0', borderRadius: 0 }} />
              <Line type="monotone" dataKey="cost_usd" stroke="#002FA7" strokeWidth={2} dot={{ fill: '#002FA7', r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid-cell">
        <div className="p-5 border-b border-line">
          <div className="label">— Cost breakdown</div>
          <div className="font-heading font-bold text-lg mt-1">By category</div>
        </div>
        <div className="p-6">
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={d.breakdown || []}>
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="0" vertical={false} />
              <XAxis dataKey="category" tick={{ fill: '#64748B', fontSize: 11 }} />
              <YAxis tick={{ fill: '#64748B', fontSize: 12 }} />
              <Tooltip contentStyle={{ border: '1px solid #E2E8F0', borderRadius: 0 }} />
              <Bar dataKey="cost_usd" fill="#002FA7" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="border-t border-line divide-y divide-line">
          {(d.breakdown || []).map((b, i) => (
            <div key={i} className="p-4 flex items-start justify-between gap-6">
              <div>
                <div className="font-semibold text-sm">{b.category}</div>
                <div className="text-xs text-ink-500 mt-1">{b.notes}</div>
              </div>
              <div className="font-mono font-bold whitespace-nowrap">${(b.cost_usd || 0).toLocaleString()}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border-l border-t border-line">
        <div className="border-r border-b border-line bg-white p-6">
          <div className="label">— Scaling assumptions</div>
          <p className="mt-3 text-ink-700 leading-relaxed text-sm">{d.scaling_assumptions}</p>
        </div>
        <div className="border-b border-line bg-white p-6">
          <div className="label">— Optimization levers</div>
          <ul className="mt-3 space-y-2">
            {(d.optimization_levers || []).map((l, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <CheckCircle2 size={14} className="text-klein flex-shrink-0 mt-0.5" />
                <span>{l}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {d.alternatives?.length > 0 && (
        <div className="grid-cell">
          <div className="p-5 border-b border-line">
            <div className="label">— Alternatives</div>
          </div>
          <div className="divide-y divide-line">
            {d.alternatives.map((a, i) => (
              <div key={i} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold">{a.name}</div>
                  <div className="text-xs text-ink-500 mt-1">{a.tradeoff}</div>
                </div>
                <div className="font-mono font-bold whitespace-nowrap">${(a.monthly_usd || 0).toLocaleString()}/mo</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------- ARCHITECTURE TAB -------------------- */
function ArchTab({ data, onGenerate, loading }) {
  if (!data) return <EmptyTab kind="architecture" onGenerate={onGenerate} loading={loading} testid="empty-architecture" />;
  const d = data.data;
  return (
    <div className="space-y-6 fade-in" data-testid="architecture-content">
      <div className="flex justify-between items-center">
        <div className="label">— {d.stacks?.length || 0} ranked stacks</div>
        <RegenBtn onClick={onGenerate} loading={loading} testid="arch-regen" />
      </div>
      {(d.stacks || []).map((s, i) => (
        <div key={i} className="grid-cell">
          <div className="grid grid-cols-1 md:grid-cols-12 border-b border-line">
            <div className="md:col-span-2 p-6 bg-ink-900 text-white text-center border-r border-line flex flex-col items-center justify-center">
              <div className="label text-klein">— Rank {s.rank}</div>
              <div className="font-heading font-black text-6xl mt-2 tracking-tightest">{Math.round(s.score)}</div>
              <div className="text-xs text-ink-300 mt-1">/100</div>
            </div>
            <div className="md:col-span-10 p-6">
              <h3 className="font-heading font-black text-2xl tracking-tightest">{s.name}</h3>
              <p className="text-sm text-ink-500 mt-1">Best for: {s.best_for}</p>
              <div className="mt-3 font-mono text-sm">${(s.monthly_cost_usd || 0).toLocaleString()}/mo</div>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-0 border-t border-line">
            {Object.entries(s.components || {}).map(([k, v], j) => (
              <div key={j} className={`p-4 border-r border-b border-line`}>
                <div className="label">{k}</div>
                <div className="font-semibold text-sm mt-1">{v}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 border-t border-line">
            <div className="p-5 border-r border-line">
              <div className="label text-green-600">— Pros</div>
              <ul className="mt-2 space-y-1.5 text-sm">
                {(s.pros || []).map((p, k) => <li key={k} className="flex items-start gap-2"><CheckCircle2 size={14} className="text-green-600 flex-shrink-0 mt-0.5" /> {p}</li>)}
              </ul>
            </div>
            <div className="p-5">
              <div className="label text-red-500">— Cons</div>
              <ul className="mt-2 space-y-1.5 text-sm">
                {(s.cons || []).map((p, k) => <li key={k} className="flex items-start gap-2"><AlertCircle size={14} className="text-red-500 flex-shrink-0 mt-0.5" /> {p}</li>)}
              </ul>
            </div>
          </div>
          <div className="border-t border-line p-5">
            <div className="label mb-3">— Dimensions (0-10)</div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {Object.entries(s.dimensions || {}).map(([k, v]) => (
                <div key={k}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="uppercase tracking-widest text-ink-500">{k}</span>
                    <span className="font-mono font-bold">{v}</span>
                  </div>
                  <div className="h-2 bg-paper border border-line">
                    <div className="h-full bg-klein" style={{ width: `${(v / 10) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* -------------------- ROADMAP TAB -------------------- */
function RoadmapTab({ data, onGenerate, loading }) {
  if (!data) return <EmptyTab kind="roadmap" onGenerate={onGenerate} loading={loading} testid="empty-roadmap" />;
  const d = data.data;
  return (
    <div className="space-y-6 fade-in" data-testid="roadmap-content">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-0 border-l border-t border-line bg-white">
        <div className="p-6 border-r border-b border-line md:col-span-1">
          <div className="label">— Timeline</div>
          <div className="font-heading font-black text-5xl mt-2 tracking-tightest">{d.total_weeks}<span className="text-lg text-ink-400 font-normal font-body"> wks</span></div>
        </div>
        <div className="p-6 border-r border-b border-line md:col-span-1">
          <div className="label">— Team size</div>
          <div className="font-heading font-black text-5xl mt-2 tracking-tightest">{d.total_team_size}</div>
        </div>
        <div className="p-6 border-r border-b border-line md:col-span-2">
          <div className="flex justify-between">
            <div className="label">— Critical path</div>
            <RegenBtn onClick={onGenerate} loading={loading} testid="roadmap-regen" />
          </div>
          <p className="text-sm text-ink-700 mt-2 leading-relaxed">{d.critical_path}</p>
        </div>
      </div>

      <div className="space-y-4">
        {(d.phases || []).map((p, i) => (
          <div key={i} className="grid-cell">
            <div className="grid grid-cols-12 border-b border-line">
              <div className="col-span-2 p-5 bg-paper border-r border-line text-center">
                <div className="label">Phase {i + 1}</div>
                <div className="font-heading font-black text-3xl mt-1">{p.weeks}w</div>
                <div className="text-xs text-ink-400 mt-1">{p.team_size} people</div>
              </div>
              <div className="col-span-10 p-5">
                <h4 className="font-heading font-bold text-xl">{p.name}</h4>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 border-t border-line">
              <div className="p-5 border-r border-line">
                <div className="label">— Deliverables</div>
                <ul className="mt-2 space-y-1 text-sm">
                  {(p.deliverables || []).map((x, k) => <li key={k}>· {x}</li>)}
                </ul>
              </div>
              <div className="p-5 border-r border-line">
                <div className="label">— KPIs</div>
                <ul className="mt-2 space-y-1 text-sm">
                  {(p.kpis || []).map((x, k) => <li key={k}>· {x}</li>)}
                </ul>
              </div>
              <div className="p-5">
                <div className="label text-red-500">— Risks</div>
                <ul className="mt-2 space-y-1 text-sm">
                  {(p.risks || []).map((x, k) => <li key={k}>· {x}</li>)}
                </ul>
              </div>
            </div>
          </div>
        ))}
      </div>

      {d.recommended_milestones?.length > 0 && (
        <div className="grid-cell p-6">
          <div className="label">— Recommended milestones</div>
          <ul className="mt-3 space-y-2">
            {d.recommended_milestones.map((m, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <CheckCircle2 size={14} className="text-klein flex-shrink-0 mt-0.5" />{m}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* -------------------- EXPERIMENTS TAB -------------------- */
function ExperimentTab({ data, onGenerate, loading }) {
  if (!data) return <EmptyTab kind="experimentation" onGenerate={onGenerate} loading={loading} testid="empty-experimentation" />;
  const d = data.data;
  const chartData = (d.options || []).map((o) => ({ name: o.name, overall: o.overall_score }));
  return (
    <div className="space-y-6 fade-in" data-testid="experimentation-content">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 border-l border-t border-line bg-white">
        <div className="lg:col-span-2 p-6 border-r border-b border-line">
          <div className="flex justify-between mb-4">
            <div className="label">— Overall ranking</div>
            <RegenBtn onClick={onGenerate} loading={loading} testid="exp-regen" />
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData} layout="vertical">
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="0" horizontal={false} />
              <XAxis type="number" domain={[0, 10]} tick={{ fill: '#64748B', fontSize: 12 }} />
              <YAxis type="category" dataKey="name" width={140} tick={{ fill: '#334155', fontSize: 12 }} />
              <Tooltip contentStyle={{ border: '1px solid #E2E8F0', borderRadius: 0 }} />
              <Bar dataKey="overall" fill="#002FA7">
                {chartData.map((_, i) => <Cell key={i} fill={i === 0 ? '#002FA7' : '#64748B'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="p-6 border-b border-line">
          <div className="label">— Winner rationale</div>
          <p className="mt-3 text-sm text-ink-700 leading-relaxed">{d.winner_rationale}</p>
        </div>
      </div>

      <div className="space-y-4">
        {(d.options || []).map((o, i) => (
          <div key={i} className="grid-cell">
            <div className="grid grid-cols-12 border-b border-line">
              <div className={`col-span-2 p-5 text-center border-r border-line ${i === 0 ? 'bg-klein text-white' : 'bg-paper'}`}>
                <div className="label" style={{ color: i === 0 ? '#fff' : undefined }}>— Rank</div>
                <div className="font-heading font-black text-4xl mt-1">{o.rank}</div>
                <div className="text-xs mt-1">Score {o.overall_score}</div>
              </div>
              <div className="col-span-10 p-5">
                <h4 className="font-heading font-bold text-xl">{o.name}</h4>
                <p className="text-sm text-ink-500 mt-1">{o.summary}</p>
              </div>
            </div>
            <div className="grid grid-cols-3 md:grid-cols-6 border-t border-line">
              {Object.entries(o.scores || {}).map(([k, v]) => (
                <div key={k} className="p-3 border-r border-line text-center">
                  <div className="label text-[9px]">{k}</div>
                  <div className="font-heading font-bold text-xl mt-1">{v}</div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 border-t border-line">
              <div className="p-4 border-r border-line">
                <div className="label text-green-600">— Recommended when</div>
                <p className="text-sm mt-2">{o.recommended_when}</p>
              </div>
              <div className="p-4">
                <div className="label text-red-500">— Not recommended when</div>
                <p className="text-sm mt-2">{o.not_recommended_when}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}


/* -------------------- CLOUD TAB -------------------- */
function CloudTab({ data, onGenerate, loading }) {
  if (!data) return <EmptyTab kind="cloud" onGenerate={onGenerate} loading={loading} testid="empty-cloud" />;
  const d = data.data;
  const cmp = d.monthly_comparison || [];
  const recProvider = d.recommended_provider;

  return (
    <div className="space-y-6 fade-in" data-testid="cloud-content">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 border-l border-t border-line bg-white">
        <div className="lg:col-span-1 p-8 border-r border-b border-line">
          <div className="label">— Recommended cloud</div>
          <div className="font-heading font-black text-5xl mt-3 tracking-tightest">{recProvider || '—'}</div>
          <div className="text-xs text-ink-400 mt-2">Best fit for this workload</div>
          <div className="mt-6"><RegenBtn onClick={onGenerate} loading={loading} testid="cloud-regen" /></div>
        </div>
        <div className="lg:col-span-2 p-6 border-b border-line">
          <div className="label mb-4">— Monthly cost comparison</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={cmp}>
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="0" vertical={false} />
              <XAxis dataKey="provider" tick={{ fill: '#64748B', fontSize: 12 }} />
              <YAxis tick={{ fill: '#64748B', fontSize: 12 }} />
              <Tooltip contentStyle={{ border: '1px solid #E2E8F0', borderRadius: 0 }} />
              <Bar dataKey="monthly_usd" fill="#002FA7">
                {cmp.map((p, i) => <Cell key={i} fill={p.provider === recProvider ? '#002FA7' : '#94A3B8'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid-cell overflow-x-auto">
        <div className="p-5 border-b border-line">
          <div className="label">— Cost breakdown by provider</div>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-paper border-b border-line">
            <tr>
              <th className="text-left p-3 label">Provider</th>
              <th className="text-right p-3 label">Total / mo</th>
              <th className="text-right p-3 label">Compute</th>
              <th className="text-right p-3 label">Storage</th>
              <th className="text-right p-3 label">Network</th>
              <th className="text-right p-3 label">AI Services</th>
              <th className="text-right p-3 label">Other</th>
            </tr>
          </thead>
          <tbody>
            {cmp.map((p, i) => (
              <tr key={i} className={`border-b border-line ${p.provider === recProvider ? 'bg-paper' : ''}`} data-testid={`cloud-row-${p.provider}`}>
                <td className="p-3 font-bold">{p.provider} {p.provider === recProvider && <span className="text-klein text-xs ml-1">★ recommended</span>}</td>
                <td className="p-3 text-right font-mono font-bold">${(p.monthly_usd || 0).toLocaleString()}</td>
                <td className="p-3 text-right font-mono">${(p.compute_usd || 0).toLocaleString()}</td>
                <td className="p-3 text-right font-mono">${(p.storage_usd || 0).toLocaleString()}</td>
                <td className="p-3 text-right font-mono">${(p.network_usd || 0).toLocaleString()}</td>
                <td className="p-3 text-right font-mono">${(p.ai_services_usd || 0).toLocaleString()}</td>
                <td className="p-3 text-right font-mono">${(p.other_usd || 0).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border-l border-t border-line">
        {Object.entries(d.service_mapping || {}).map(([provider, services]) => (
          <div key={provider} className={`border-r border-b border-line p-5 ${provider === recProvider ? 'bg-white' : 'bg-paper'}`}>
            <div className="flex items-center justify-between">
              <div className="label">— {provider}</div>
              {provider === recProvider && <span className="text-xs text-klein font-bold">★</span>}
            </div>
            <div className="mt-3 space-y-2 text-sm">
              {Object.entries(services || {}).map(([k, v]) => (
                <div key={k}>
                  <div className="label text-[9px]">{k}</div>
                  <div className="font-semibold">{v}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border-l border-t border-line">
        <div className="border-r border-b border-line bg-white p-6">
          <div className="label">— Recommendation rationale</div>
          <p className="mt-3 text-sm text-ink-700 leading-relaxed">{d.recommendation_rationale}</p>
        </div>
        <div className="border-b border-line bg-white p-6">
          <div className="label">— Savings levers</div>
          <ul className="mt-3 space-y-2">
            {(d.savings_levers || []).map((l, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <CheckCircle2 size={14} className="text-klein flex-shrink-0 mt-0.5" />{l}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {d.egress_warnings && (
        <div className="grid-cell p-5 border-l-4 border-l-yellow-500">
          <div className="flex items-start gap-3">
            <AlertCircle size={16} className="text-yellow-500 flex-shrink-0 mt-0.5" />
            <div>
              <div className="label">— Egress warning</div>
              <p className="text-sm text-ink-700 mt-1">{d.egress_warnings}</p>
            </div>
          </div>
        </div>
      )}

      {d.compliance_notes && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border-l border-t border-line">
          {Object.entries(d.compliance_notes).map(([k, v]) => (
            <div key={k} className="border-r border-b border-line bg-white p-5">
              <div className="label text-klein">— {k}</div>
              <p className="text-sm mt-2">{v}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
