import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../lib/api';
import { Sparkles, Loader2, Cpu, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';

const EXAMPLES = [
  "We're a fintech startup building a real-time fraud detection system using LLMs to analyze transaction descriptions. Expecting 5M transactions/day, $20k/mo budget, latency under 200ms.",
  "Internal AI knowledge assistant for a 2,000-person enterprise. Should answer policy questions from internal docs. ~50k queries/month. SOC2 compliance required.",
  "AI-powered customer support agent for an e-commerce SaaS. 500k MAU, multi-lingual, must integrate with Zendesk. Budget $10-15k/mo.",
  "Document analysis platform for law firms. Upload contracts, extract clauses and obligations. ~10k docs/month. HIPAA + GDPR compliance.",
];

const STAGES = [
  { id: 'extract', label: 'Extracting context', description: 'Parsing your brief' },
  { id: 'cost', label: 'Cost analysis', description: 'Modeling infrastructure spend' },
  { id: 'cloud', label: 'Cloud comparison', description: 'AWS · Azure · GCP' },
  { id: 'architecture', label: 'Architecture stacks', description: 'Ranking 3 reference stacks' },
  { id: 'roadmap', label: 'Build roadmap', description: 'Phased execution plan' },
  { id: 'experimentation', label: 'Experimentation lab', description: 'Ranking solution options' },
];

export default function Blueprint() {
  const nav = useNavigate();
  const loc = useLocation();
  const [statement, setStatement] = useState(loc.state?.statement || '');
  const [extras, setExtras] = useState({
    budget_monthly_usd: '', expected_monthly_users: '', latency_requirement_ms: '',
    compliance: '', priority: 'balanced', team_size: '',
  });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | preview | generating | done
  const [brief, setBrief] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (loc.state?.statement) setStatement(loc.state.statement);
  }, [loc.state]);

  const updExt = (k, v) => setExtras((x) => ({ ...x, [k]: v }));

  const buildPayload = () => {
    const p = { problem_statement: statement };
    if (extras.budget_monthly_usd) p.budget_monthly_usd = Number(extras.budget_monthly_usd);
    if (extras.expected_monthly_users) p.expected_monthly_users = Number(extras.expected_monthly_users);
    if (extras.latency_requirement_ms) p.latency_requirement_ms = Number(extras.latency_requirement_ms);
    if (extras.team_size) p.team_size = Number(extras.team_size);
    if (extras.priority && extras.priority !== 'balanced') p.priority = extras.priority;
    if (extras.compliance) p.compliance = extras.compliance.split(',').map((s) => s.trim()).filter(Boolean);
    return p;
  };

  const preview = async () => {
    if (statement.trim().length < 20) { setErr('Please describe what you\'re building in at least 20 characters.'); return; }
    setErr(''); setPhase('previewing');
    try {
      const r = await api.post('/blueprint/extract', buildPayload());
      setBrief(r.data);
      setPhase('preview');
    } catch (e) {
      setErr(e.response?.data?.detail || 'Extraction failed');
      setPhase('idle');
    }
  };

  const [jobStatus, setJobStatus] = useState(null);

  const generate = async () => {
    setErr(''); setPhase('generating'); setJobStatus(null);
    try {
      // Kick off async job
      const r = await api.post('/blueprint/generate', buildPayload());
      const jobId = r.data.job_id;
      // Poll every 3s up to ~3 minutes
      const start = Date.now();
      while (Date.now() - start < 180000) {
        await new Promise((res) => setTimeout(res, 3000));
        try {
          const j = await api.get(`/blueprint/jobs/${jobId}`);
          const job = j.data;
          setJobStatus(job);
          if (job.status === 'done') {
            setPhase('done');
            nav(`/app/projects/${job.project_id}`);
            return;
          }
          if (job.status === 'failed') {
            setErr(job.error || 'Blueprint generation failed');
            setPhase('preview');
            return;
          }
        } catch (e) {
          // transient error — keep polling
        }
      }
      setErr('Blueprint is taking longer than expected. Check your projects list — it may have completed.');
      setPhase('preview');
    } catch (e) {
      setErr(e.response?.data?.detail || 'Blueprint generation failed');
      setPhase('preview');
    }
  };

  return (
    <div className="p-6 md:p-10 fade-in max-w-6xl">
      <div className="mb-10">
        <div className="label">— Instant Blueprint</div>
        <h1 className="font-heading font-black text-4xl md:text-6xl tracking-tightest mt-2 leading-none">
          Describe your build.<br /><span className="text-klein">Get the full plan.</span>
        </h1>
        <p className="text-ink-500 mt-4 max-w-2xl leading-relaxed">
          One prompt → cost model, cloud comparison, architecture rankings, build roadmap, and ranked experiments.
          Powered by Claude Sonnet 4.5.
        </p>
      </div>

      {phase === 'idle' || phase === 'previewing' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 border-l border-t border-line bg-white">
          <div className="lg:col-span-2 p-8 border-r border-b border-line">
            <label className="label block mb-3">— Your problem statement</label>
            <textarea
              rows={8}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              data-testid="blueprint-statement"
              placeholder="e.g., We're building a real-time AI moderation system for a marketplace at 1M MAU. Latency <200ms, ~$15k/mo budget, must comply with SOC2 and GDPR..."
              className="input-field font-mono text-sm leading-relaxed resize-none"
            />
            <div className="text-xs text-ink-400 mt-2 font-mono">{statement.length} chars</div>

            <button
              onClick={() => setShowAdvanced((v) => !v)}
              data-testid="blueprint-advanced-toggle"
              className="mt-6 text-xs label hover:text-klein cursor-pointer"
            >
              {showAdvanced ? '− Hide' : '+ Show'} optional parameters
            </button>

            {showAdvanced && (
              <div className="mt-4 grid grid-cols-2 gap-4 fade-in">
                <div>
                  <label className="label block mb-2">Budget $/mo</label>
                  <input type="number" min="0" className="input-field" value={extras.budget_monthly_usd} onChange={(e) => updExt('budget_monthly_usd', e.target.value)} data-testid="blueprint-budget" placeholder="auto-estimate" />
                </div>
                <div>
                  <label className="label block mb-2">Monthly users</label>
                  <input type="number" min="0" className="input-field" value={extras.expected_monthly_users} onChange={(e) => updExt('expected_monthly_users', e.target.value)} data-testid="blueprint-users" placeholder="auto-estimate" />
                </div>
                <div>
                  <label className="label block mb-2">Latency SLO (ms)</label>
                  <input type="number" min="0" className="input-field" value={extras.latency_requirement_ms} onChange={(e) => updExt('latency_requirement_ms', e.target.value)} data-testid="blueprint-latency" placeholder="auto-estimate" />
                </div>
                <div>
                  <label className="label block mb-2">Team size</label>
                  <input type="number" min="0" className="input-field" value={extras.team_size} onChange={(e) => updExt('team_size', e.target.value)} data-testid="blueprint-team" placeholder="auto-estimate" />
                </div>
                <div>
                  <label className="label block mb-2">Priority</label>
                  <select className="input-field" value={extras.priority} onChange={(e) => updExt('priority', e.target.value)} data-testid="blueprint-priority">
                    <option value="balanced">Balanced</option>
                    <option value="cost">Minimize cost</option>
                    <option value="speed">Time to market</option>
                    <option value="accuracy">Accuracy</option>
                    <option value="scale">Scale</option>
                  </select>
                </div>
                <div>
                  <label className="label block mb-2">Compliance</label>
                  <input className="input-field" value={extras.compliance} onChange={(e) => updExt('compliance', e.target.value)} data-testid="blueprint-compliance" placeholder="SOC2, HIPAA, GDPR" />
                </div>
              </div>
            )}

            {err && (
              <div className="mt-5 text-sm text-red-600 bg-red-50 border border-red-200 p-3" data-testid="blueprint-error">
                <AlertCircle size={14} className="inline mr-2" />{err}
              </div>
            )}

            <div className="mt-8 flex gap-3 flex-wrap">
              <button
                onClick={preview}
                disabled={phase === 'previewing' || !statement.trim()}
                data-testid="blueprint-preview-button"
                className="btn-primary inline-flex items-center gap-2"
              >
                {phase === 'previewing' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {phase === 'previewing' ? 'Reading your brief…' : 'Preview brief'}
              </button>
              <div className="text-xs text-ink-400 font-mono self-center">Step 1 of 2 — fast preview before full generation</div>
            </div>
          </div>

          <div className="bg-paper p-8 border-b border-line">
            <div className="label mb-4">— Or try one</div>
            <div className="space-y-3">
              {EXAMPLES.map((ex, i) => (
                <button
                  key={i}
                  onClick={() => setStatement(ex)}
                  data-testid={`blueprint-example-${i}`}
                  className="block w-full text-left text-sm p-3 bg-white border border-line hover:border-klein transition-colors"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : phase === 'preview' ? (
        <BriefPreview brief={brief} statement={statement} onConfirm={generate} onBack={() => setPhase('idle')} err={err} />
      ) : (
        <GeneratingScreen jobStatus={jobStatus} />
      )}
    </div>
  );
}

function BriefPreview({ brief, statement, onConfirm, onBack, err }) {
  if (!brief) return null;
  return (
    <div className="fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 border-l border-t border-line bg-white">
        <div className="lg:col-span-2 p-8 border-r border-b border-line">
          <div className="label">— Extracted brief</div>
          <h2 className="font-heading font-black text-3xl mt-2 tracking-tightest">{brief.name}</h2>
          <p className="text-ink-500 mt-3">{brief.use_case}</p>

          {brief.clarifying_questions?.length > 0 && (
            <div className="mt-6 border-l-2 border-klein pl-4">
              <div className="label">— Heads up</div>
              <p className="text-sm text-ink-700 mt-2">A few details would sharpen the recommendations:</p>
              <ul className="mt-2 space-y-1.5 text-sm text-ink-700">
                {brief.clarifying_questions.map((q, i) => <li key={i}>· {q}</li>)}
              </ul>
              <p className="text-xs text-ink-400 mt-3 italic">You can answer them via chat after generation, or include them in your statement and re-preview.</p>
            </div>
          )}
        </div>

        <div className="grid grid-rows-3">
          <div className="p-5 border-b border-r border-line">
            <div className="label">— Budget</div>
            <div className="font-heading font-black text-2xl mt-1 tracking-tightest">${(brief.budget_monthly_usd || 0).toLocaleString()}<span className="text-xs text-ink-400 font-normal font-body">/mo</span></div>
          </div>
          <div className="p-5 border-b border-r border-line">
            <div className="label">— Users</div>
            <div className="font-heading font-black text-2xl mt-1 tracking-tightest">{(brief.expected_monthly_users || 0).toLocaleString()}</div>
          </div>
          <div className="p-5 border-b border-r border-line">
            <div className="label">— Latency · Priority</div>
            <div className="font-heading font-black text-xl mt-1 tracking-tightest">{brief.latency_requirement_ms}ms · {brief.priority}</div>
            <div className="text-xs text-ink-400 mt-1">Team: {brief.team_size || '?'} · {(brief.compliance || []).join(', ') || 'No compliance'}</div>
          </div>
        </div>
      </div>

      {err && <div className="mt-4 text-sm text-red-600 bg-red-50 border border-red-200 p-3">{err}</div>}

      <div className="mt-8 flex gap-3 flex-wrap items-center">
        <button onClick={onConfirm} data-testid="blueprint-generate-button" className="btn-primary inline-flex items-center gap-2 text-base px-6">
          <Cpu size={16} /> Generate full blueprint <ArrowRight size={14} />
        </button>
        <button onClick={onBack} data-testid="blueprint-edit-button" className="btn-ghost">Edit brief</button>
        <div className="text-xs text-ink-400 font-mono">Generates 5 outputs in parallel — ~30-60 seconds</div>
      </div>
    </div>
  );
}

function GeneratingScreen({ jobStatus }) {
  const completedTabs = jobStatus?.recommendations ? Object.keys(jobStatus.recommendations).filter((k) => jobStatus.recommendations[k]) : [];
  const isExtracting = !jobStatus || jobStatus.stage === 'extracting';
  return (
    <div className="fade-in">
      <div className="grid-cell p-12 bg-white text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-klein text-white mx-auto">
          <Loader2 size={28} className="animate-spin" />
        </div>
        <h2 className="font-heading font-black text-3xl mt-6 tracking-tightest">Building your blueprint…</h2>
        <p className="text-ink-500 mt-2">{isExtracting ? 'Reading your brief…' : 'Generating 5 outputs in parallel.'}</p>

        <div className="mt-10 max-w-md mx-auto space-y-3 text-left">
          {STAGES.map((s, i) => {
            const done = s.id === 'extract' ? !isExtracting : completedTabs.includes(s.id);
            const active = s.id === 'extract' ? isExtracting : (!isExtracting && !done);
            return (
              <div key={s.id} className="flex items-center gap-3 text-sm" data-testid={`gen-stage-${s.id}`}>
                <div className={`w-6 h-6 border flex items-center justify-center flex-shrink-0 ${done ? 'bg-klein border-klein' : 'bg-paper border-line'}`}>
                  {done
                    ? <CheckCircle2 size={14} className="text-white" />
                    : active
                      ? <Loader2 size={12} className="animate-spin text-klein" />
                      : <span className="text-xs text-ink-300">·</span>}
                </div>
                <div className="flex-1">
                  <div className={`font-semibold ${done ? 'text-ink-900' : active ? 'text-klein' : 'text-ink-400'}`}>{s.label}</div>
                  <div className="text-xs text-ink-400">{s.description}</div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-10 text-xs text-ink-400 font-mono">~30-90 seconds · grounded on 50+ frontier models · {completedTabs.length}/5 tabs complete</div>
      </div>
    </div>
  );
}
