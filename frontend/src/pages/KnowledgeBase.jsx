import React, { useEffect, useState, useMemo } from 'react';
import api from '../lib/api';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Search, Loader2, ExternalLink, CheckCircle2, AlertCircle } from 'lucide-react';

const TABS = [
  { id: 'models', label: 'LLM Models' },
  { id: 'gallery', label: 'Architecture Gallery' },
  { id: 'agents', label: 'Agent Projects' },
  { id: 'stacks', label: 'Architecture Stacks' },
  { id: 'frameworks', label: 'Frameworks' },
  { id: 'rag', label: 'RAG Patterns' },
];

export default function KnowledgeBase() {
  const [tab, setTab] = useState('models');
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [m, g, a, s, f, r] = await Promise.all([
          api.get('/knowledge/llm-models'),
          api.get('/knowledge/llm-gallery'),
          api.get('/knowledge/agent-projects'),
          api.get('/knowledge/architectures'),
          api.get('/knowledge/frameworks'),
          api.get('/knowledge/rag-patterns'),
        ]);
        setData({
          models: m.data?.models || [],
          gallery: g.data,
          agents: a.data,
          stacks: s.data?.stacks || [],
          frameworks: f.data,
          rag: r.data,
        });
      } finally { setLoading(false); }
    })();
  }, []);

  const filteredModels = useMemo(() => {
    if (!q) return data.models || [];
    const s = q.toLowerCase();
    return (data.models || []).filter((m) =>
      m.name?.toLowerCase().includes(s) ||
      m.best_for?.toLowerCase().includes(s) ||
      m.decoder_type?.toLowerCase().includes(s)
    );
  }, [data.models, q]);

  const frameworkGroups = data.frameworks?.comparisons || [];
  const ragItems = Array.isArray(data.rag) ? data.rag : [];

  return (
    <div className="p-6 md:p-10 fade-in">
      <div className="mb-10">
        <div className="label">— Knowledge base</div>
        <h1 className="font-heading font-black text-4xl md:text-5xl tracking-tightest mt-2">Ground truth.</h1>
        <p className="text-ink-500 mt-2 max-w-2xl">Curated intelligence on frontier LLMs, reference architectures, and framework tradeoffs. Every advisor recommendation is grounded against this index.</p>
      </div>

      <div className="flex flex-wrap gap-6 items-center mb-6 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            data-testid={`kb-tab-${t.id}`}
            className={`pb-3 text-sm font-semibold border-b-2 -mb-px transition-colors ${tab === t.id ? 'border-klein text-klein' : 'border-transparent text-ink-500 hover:text-ink-900'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-ink-400"><Loader2 size={14} className="animate-spin" /> Loading index…</div>
      ) : tab === 'models' ? (
        <>
          <div className="relative max-w-md mb-6">
            <Search size={16} className="absolute left-3 top-3 text-ink-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search 52+ frontier models…"
              data-testid="kb-search"
              className="input-field pl-10"
            />
          </div>
          <div className="grid-cell overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-paper border-b border-line">
                <tr>
                  <th className="text-left p-3 label">Model</th>
                  <th className="text-left p-3 label">Params</th>
                  <th className="text-left p-3 label">Context</th>
                  <th className="text-left p-3 label">Intel</th>
                  <th className="text-left p-3 label">Coding</th>
                  <th className="text-left p-3 label">Agents</th>
                  <th className="text-left p-3 label">$/Mtok</th>
                  <th className="text-left p-3 label">Best for</th>
                </tr>
              </thead>
              <tbody>
                {filteredModels.slice(0, 100).map((m, i) => (
                  <tr key={i} className="border-b border-line hover:bg-paper" data-testid={`model-row-${i}`}>
                    <td className="p-3 font-semibold">
                      {m.model_url ? <a href={m.model_url} target="_blank" rel="noreferrer" className="text-klein hover:underline inline-flex items-center gap-1">{m.name} <ExternalLink size={10} /></a> : m.name}
                    </td>
                    <td className="p-3 font-mono">{m.total_params ? (m.total_params / 1e9).toFixed(0) + 'B' : '—'}</td>
                    <td className="p-3 font-mono">{m.context_window ? (m.context_window / 1000).toFixed(0) + 'k' : '—'}</td>
                    <td className="p-3 font-mono">{m.intelligence_index ?? '—'}</td>
                    <td className="p-3 font-mono">{m.coding_score ?? '—'}</td>
                    <td className="p-3 font-mono">{m.agents_score ?? '—'}</td>
                    <td className="p-3 font-mono">{m.api_cost_per_mtok != null ? '$' + m.api_cost_per_mtok : '—'}</td>
                    <td className="p-3 text-ink-500 max-w-xs truncate">{m.best_for}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-xs text-ink-400 font-mono mt-3">Showing {Math.min(filteredModels.length, 100)} of {data.models?.length || 0} indexed models</div>
        </>
      ) : tab === 'gallery' ? (
        <LlmGallery data={data.gallery} />
      ) : tab === 'agents' ? (
        <AgentProjects data={data.agents} />
      ) : tab === 'stacks' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border-l border-t border-line">
          {(data.stacks || []).map((s, i) => (
            <div key={i} className="border-r border-b border-line p-6 bg-white" data-testid={`stack-card-${i}`}>
              <div className="label text-klein">— Stack</div>
              <h3 className="font-heading font-black text-2xl mt-1 tracking-tightest">{s.name}</h3>
              <p className="text-sm text-ink-500 mt-2">{s.description}</p>
              <div className="grid grid-cols-3 gap-2 mt-5">
                <div className="border border-line p-2 text-center">
                  <div className="label">Budget</div>
                  <div className="font-heading font-bold text-sm mt-1">${(s.budget_monthly || 0).toLocaleString()}</div>
                </div>
                <div className="border border-line p-2 text-center">
                  <div className="label">Timeline</div>
                  <div className="font-heading font-bold text-sm mt-1">{s.timeline_weeks}w</div>
                </div>
                <div className="border border-line p-2 text-center">
                  <div className="label">Team</div>
                  <div className="font-heading font-bold text-sm mt-1">{s.team_size}</div>
                </div>
              </div>
              <div className="mt-4 border-t border-line pt-4 space-y-1.5 text-sm">
                {Object.entries(s.components || {}).slice(0, 5).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <span className="text-ink-400 uppercase text-xs tracking-widest">{k}</span>
                    <span className="font-semibold text-right truncate">{typeof v === 'object' ? v.choice : v}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : tab === 'frameworks' ? (
        <FrameworkComparison groups={frameworkGroups} />
      ) : (
        <RagPatterns items={ragItems} />
      )}
    </div>
  );
}

function AgentProjects({ data }) {
  const projects = data?.projects || [];
  if (!projects.length) return <EmptyKnowledgeState label="No AI agent project data available." />;
  const frameworkCounts = projects.reduce((acc, p) => {
    acc[p.framework] = (acc[p.framework] || 0) + 1;
    return acc;
  }, {});
  const topFrameworks = Object.entries(frameworkCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);

  return (
    <div className="space-y-6" data-testid="agent-projects-content">
      <div className="grid-cell p-5 bg-white">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="label">— Agent patterns</div>
            <h2 className="font-heading font-black text-2xl mt-1 tracking-tightest">500 AI Agent Projects</h2>
            <p className="text-sm text-ink-500 mt-2 max-w-3xl">
              Use-case and implementation references for agent design, tool use, multi-agent orchestration, evaluation, and fine-tuning dataset ideas.
            </p>
          </div>
          <div className="text-right">
            <div className="font-heading font-black text-4xl tracking-tightest">{data?.count || projects.length}</div>
            <div className="label">Parsed rows</div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {topFrameworks.map(([name, count]) => (
            <span key={name} className="text-[10px] uppercase tracking-widest border border-line px-2 py-1 text-ink-500">
              {name}: {count}
            </span>
          ))}
        </div>
      </div>

      {data?.course?.summary_markdown && (
        <section className="grid-cell bg-white">
          <div className="p-5 border-b border-line">
            <div className="label">— Fine-tuning and tool integration reference</div>
            <h3 className="font-heading font-bold text-xl mt-1 tracking-tight">{data.course.title}</h3>
          </div>
          <div className="p-5 prose-compact text-sm max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{data.course.summary_markdown}</ReactMarkdown>
          </div>
        </section>
      )}

      <div className="grid-cell overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-paper border-b border-line">
            <tr>
              <th className="text-left p-3 label">Project</th>
              <th className="text-left p-3 label">Framework</th>
              <th className="text-left p-3 label">Industry</th>
              <th className="text-left p-3 label">Pattern</th>
              <th className="text-left p-3 label">Description</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((p, i) => (
              <tr key={`${p.name}-${i}`} className="border-b border-line hover:bg-paper" data-testid={`agent-project-${i}`}>
                <td className="p-3 font-semibold min-w-[220px]">
                  {p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="text-klein hover:underline">{p.name}</a> : p.name}
                </td>
                <td className="p-3 font-mono text-xs min-w-[130px]">{p.framework}</td>
                <td className="p-3 text-ink-500 min-w-[150px]">{p.industry}</td>
                <td className="p-3 text-ink-500 min-w-[160px]">{p.section}</td>
                <td className="p-3 text-ink-700 min-w-[360px]">{p.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LlmGallery({ data }) {
  const models = data?.models || [];
  if (!models.length) return <EmptyKnowledgeState label="No LLM architecture gallery data available." />;

  return (
    <div className="space-y-6" data-testid="llm-gallery-content">
      <div className="grid-cell p-5 bg-white">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="label">— Gallery source</div>
            <h2 className="font-heading font-black text-2xl mt-1 tracking-tightest">LLM Architecture Gallery</h2>
            <p className="text-sm text-ink-500 mt-2 max-w-3xl">
              Curated architecture metadata used by the advisor for model-fit decisions, context-window tradeoffs, decoder patterns, attention mechanisms, licensing, and technical-report references.
            </p>
          </div>
          <div className="text-right">
            <div className="font-heading font-black text-4xl tracking-tightest">{data?.count || models.length}</div>
            <div className="label">Models</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 border-l border-t border-line">
        {models.map((m, i) => (
          <article key={`${m.name}-${i}`} className="border-r border-b border-line bg-white p-5" data-testid={`gallery-model-${i}`}>
            <div className="flex gap-4">
              {m.image && (
                <img
                  src={m.image}
                  alt=""
                  className="hidden sm:block w-28 h-20 object-cover border border-line bg-paper flex-shrink-0"
                  loading="lazy"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-heading font-bold text-xl tracking-tight">{m.name}</h3>
                  <div className="text-xs font-mono text-ink-400 whitespace-nowrap">{m.date || '—'}</div>
                </div>
                <p className="text-sm text-ink-500 mt-2 leading-relaxed">{m.summary || m.highlight}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-0 border-l border-t border-line mt-5">
              <Fact label="Scale" value={m.scale} />
              <Fact label="Context" value={m.context_tokens ? `${m.context_tokens} tok` : '—'} />
              <Fact label="Decoder" value={m.decoder_type} />
              <Fact label="Attention" value={m.attention} />
            </div>

            {m.highlight && (
              <div className="mt-4 border-l-2 border-klein pl-3">
                <div className="label">— Highlight</div>
                <p className="text-sm text-ink-700 mt-1">{m.highlight}</p>
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {m.license_name && <span className="text-[10px] uppercase tracking-widest border border-line px-2 py-1 text-ink-500">{m.license_name}</span>}
              {m.aai_profile && <span className="text-[10px] uppercase tracking-widest border border-line px-2 py-1 text-klein">{m.aai_profile}</span>}
              {m.tech_report?.url && <a href={m.tech_report.url} target="_blank" rel="noreferrer" className="text-[10px] uppercase tracking-widest border border-line px-2 py-1 text-klein hover:bg-paper">Tech report</a>}
              {m.config?.url && <a href={m.config.url} target="_blank" rel="noreferrer" className="text-[10px] uppercase tracking-widest border border-line px-2 py-1 text-klein hover:bg-paper">Config</a>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function Fact({ label, value }) {
  return (
    <div className="border-r border-b border-line p-3 min-w-0">
      <div className="label text-[9px]">{label}</div>
      <div className="font-semibold text-sm mt-1 break-words">{value || '—'}</div>
    </div>
  );
}

function FrameworkComparison({ groups }) {
  if (!groups.length) return <EmptyKnowledgeState label="No framework data available." />;

  return (
    <div className="space-y-8">
      {groups.map((group, i) => (
        <section key={group.category || i} className="grid-cell" data-testid={`framework-group-${i}`}>
          <div className="p-5 border-b border-line flex items-center justify-between gap-4">
            <div>
              <div className="label">— Category</div>
              <h2 className="font-heading font-black text-2xl mt-1 tracking-tightest">{group.category}</h2>
            </div>
            <div className="text-xs font-mono text-ink-400">{group.options?.length || 0} options</div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 border-l border-line">
            {(group.options || []).map((option, j) => (
              <article key={option.name || j} className="border-r border-b border-line bg-white p-5" data-testid={`framework-option-${i}-${j}`}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-heading font-bold text-xl tracking-tight">{option.name}</h3>
                    <p className="text-sm text-ink-500 mt-2 leading-relaxed">{option.description}</p>
                  </div>
                  <div className="font-mono text-sm font-bold text-klein whitespace-nowrap">{option.score ?? '—'}/10</div>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <ListBlock title="Pros" items={option.pros} icon={CheckCircle2} tone="text-green-600" />
                  <ListBlock title="Cons" items={option.cons} icon={AlertCircle} tone="text-red-500" />
                </div>

                <div className="mt-4 border-t border-line pt-4 text-sm">
                  <div className="label">— Best for</div>
                  <p className="mt-1 text-ink-700">{option.best_for}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(option.team_experience || []).map((tag) => (
                      <span key={tag} className="text-[10px] uppercase tracking-widest border border-line px-2 py-1 text-ink-500">{tag}</span>
                    ))}
                    {option.maturity && <span className="text-[10px] uppercase tracking-widest border border-line px-2 py-1 text-klein">{option.maturity}</span>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function RagPatterns({ items }) {
  if (!items.length) return <EmptyKnowledgeState label="No RAG patterns available." />;

  return (
    <div className="space-y-4">
      {items.map((item, i) => (
        <article key={item.id || i} className="grid-cell bg-white" data-testid={`rag-item-${i}`}>
          <div className="p-5 border-b border-line flex items-center justify-between gap-4">
            <div>
              <div className="label">— {item.metadata?.category || 'RAG pattern'}</div>
              <h3 className="font-heading font-bold text-lg mt-1 tracking-tight">
                {item.metadata?.filename || 'Knowledge chunk'} #{(item.metadata?.chunk_index ?? i) + 1}
              </h3>
            </div>
            {item.metadata?.repo && <div className="text-xs font-mono text-ink-400 text-right">{item.metadata.repo}</div>}
          </div>
          <div className="p-5 prose-compact text-sm max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.content || ''}</ReactMarkdown>
          </div>
        </article>
      ))}
    </div>
  );
}

function ListBlock({ title, items = [], icon: Icon, tone }) {
  return (
    <div>
      <div className={`label ${tone}`}>— {title}</div>
      <ul className="mt-2 space-y-1.5">
        {items.slice(0, 5).map((item, i) => (
          <li key={i} className="flex items-start gap-2 text-sm">
            <Icon size={14} className={`${tone} flex-shrink-0 mt-0.5`} />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EmptyKnowledgeState({ label }) {
  return <div className="grid-cell p-12 text-center text-sm text-ink-400">{label}</div>;
}
