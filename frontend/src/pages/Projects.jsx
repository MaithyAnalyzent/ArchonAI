import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import { Plus, Trash2, FolderKanban, Loader2, X } from 'lucide-react';

function ProjectModal({ onClose, onCreated, initial }) {
  const editing = Boolean(initial);
  const [f, setF] = useState(initial || {
    name: '', use_case: '', budget_monthly_usd: 10000, expected_monthly_users: 100000,
    latency_requirement_ms: 500, compliance: [], notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const upd = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setSaving(true); setErr('');
    try {
      const body = {
        ...f,
        budget_monthly_usd: Number(f.budget_monthly_usd) || 0,
        expected_monthly_users: Number(f.expected_monthly_users) || 0,
        latency_requirement_ms: Number(f.latency_requirement_ms) || 0,
      };
      const r = editing
        ? await api.put(`/projects/${initial.id}`, body)
        : await api.post('/projects', body);
      onCreated(r.data);
      onClose();
    } catch (e) {
      setErr(e.response?.data?.detail || 'Failed to save project');
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 bg-ink-900/40 z-50 flex items-center justify-center p-6" onClick={onClose}>
      <div className="bg-white border border-line w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-line">
          <div>
            <div className="label">— {editing ? 'Edit' : 'New'} project</div>
            <h3 className="font-heading font-black text-2xl tracking-tightest mt-1">
              {editing ? 'Update project context' : 'Define a new AI initiative'}
            </h3>
          </div>
          <button onClick={onClose} data-testid="project-modal-close" className="text-ink-400 hover:text-ink-900"><X size={20} /></button>
        </div>
        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          <div>
            <label className="label block mb-2">Project name</label>
            <input className="input-field" value={f.name} onChange={(e) => upd('name', e.target.value)} data-testid="project-name-input" placeholder="AI Content Moderation Pilot" />
          </div>
          <div>
            <label className="label block mb-2">Use case</label>
            <textarea rows={3} className="input-field" value={f.use_case} onChange={(e) => upd('use_case', e.target.value)} data-testid="project-usecase-input" placeholder="E.g., Real-time classification of user-generated content for a marketplace at 1M MAU." />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="label block mb-2">Budget $/mo</label>
              <input type="number" min="0" className="input-field" value={f.budget_monthly_usd} onChange={(e) => upd('budget_monthly_usd', e.target.value)} data-testid="project-budget-input" />
            </div>
            <div>
              <label className="label block mb-2">Monthly users</label>
              <input type="number" min="0" className="input-field" value={f.expected_monthly_users} onChange={(e) => upd('expected_monthly_users', e.target.value)} data-testid="project-users-input" />
            </div>
            <div>
              <label className="label block mb-2">Latency SLO (ms)</label>
              <input type="number" min="0" className="input-field" value={f.latency_requirement_ms} onChange={(e) => upd('latency_requirement_ms', e.target.value)} data-testid="project-latency-input" />
            </div>
          </div>
          <div>
            <label className="label block mb-2">Compliance (comma-separated)</label>
            <input className="input-field" value={(f.compliance || []).join(', ')} onChange={(e) => upd('compliance', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} data-testid="project-compliance-input" placeholder="SOC2, HIPAA, GDPR" />
          </div>
          <div>
            <label className="label block mb-2">Notes</label>
            <textarea rows={3} className="input-field" value={f.notes || ''} onChange={(e) => upd('notes', e.target.value)} data-testid="project-notes-input" />
          </div>
          {err && <div className="text-sm text-red-600 bg-red-50 border border-red-200 p-3">{err}</div>}
        </div>
        <div className="p-5 border-t border-line flex justify-end gap-3">
          <button onClick={onClose} className="btn-ghost">Cancel</button>
          <button onClick={save} disabled={saving || !f.name || !f.use_case} data-testid="project-save-button" className="btn-primary inline-flex items-center gap-2">
            {saving && <Loader2 size={14} className="animate-spin" />}
            {editing ? 'Save changes' : 'Create project'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Projects() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await api.get('/projects');
      setList(r.data);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const del = async (id) => {
    if (!window.confirm('Delete this project and all its recommendations?')) return;
    await api.delete(`/projects/${id}`);
    load();
  };

  return (
    <div className="p-6 md:p-10 fade-in">
      <div className="flex items-end justify-between mb-10 flex-wrap gap-4">
        <div>
          <div className="label">— Projects</div>
          <h1 className="font-heading font-black text-4xl md:text-5xl tracking-tightest mt-2">AI initiatives.</h1>
          <p className="text-ink-500 mt-2">Every recommendation is scoped to a project's context.</p>
        </div>
        <button onClick={() => setShowModal(true)} data-testid="new-project-button" className="btn-primary inline-flex items-center gap-2">
          <Plus size={16} /> New project
        </button>
      </div>

      {loading ? (
        <div className="text-ink-400 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading…</div>
      ) : list.length === 0 ? (
        <div className="grid-cell p-16 text-center">
          <FolderKanban size={36} className="text-klein mx-auto" />
          <h3 className="font-heading font-black text-2xl tracking-tightest mt-4">No projects yet</h3>
          <p className="text-ink-500 mt-2">Create your first AI initiative to start receiving structured advisory outputs.</p>
          <button onClick={() => setShowModal(true)} data-testid="empty-create-project" className="btn-primary mt-6">Create project</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border-l border-t border-line">
          {list.map((p) => (
            <div key={p.id} className="border-r border-b border-line bg-white hover:bg-paper transition-colors group">
              <Link to={`/app/projects/${p.id}`} className="block p-6" data-testid={`project-card-${p.id}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="label text-klein">— Project</div>
                    <h3 className="font-heading font-bold text-xl mt-1 tracking-tight truncate">{p.name}</h3>
                  </div>
                  <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); del(p.id); }} className="text-ink-400 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100" data-testid={`delete-project-${p.id}`} aria-label="Delete">
                    <Trash2 size={16} />
                  </button>
                </div>
                <p className="text-sm text-ink-500 mt-3 leading-relaxed line-clamp-3">{p.use_case}</p>
                <div className="grid grid-cols-3 gap-3 mt-5 text-center">
                  <div className="border border-line p-2">
                    <div className="label">Budget</div>
                    <div className="font-heading font-bold text-lg mt-1">${(p.budget_monthly_usd ?? 0).toLocaleString()}</div>
                  </div>
                  <div className="border border-line p-2">
                    <div className="label">Users</div>
                    <div className="font-heading font-bold text-lg mt-1">{((p.expected_monthly_users ?? 0) / 1000).toFixed(0)}k</div>
                  </div>
                  <div className="border border-line p-2">
                    <div className="label">Latency</div>
                    <div className="font-heading font-bold text-lg mt-1">{p.latency_requirement_ms ?? 0}ms</div>
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>
      )}

      {showModal && <ProjectModal onClose={() => setShowModal(false)} onCreated={() => load()} />}
    </div>
  );
}
