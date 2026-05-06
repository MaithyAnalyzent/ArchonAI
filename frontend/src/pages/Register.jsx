import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { ArrowLeft, Loader2 } from 'lucide-react';

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ email: '', password: '', full_name: '', company: '', role: 'CTO' });
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const upd = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setLoading(true);
    try {
      await register(form);
      nav('/app');
    } catch (e) {
      setErr(e.response?.data?.detail || 'Cannot reach the API server. Make sure the backend is running on port 8000.');
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 md:grid-cols-2">
      <div className="hidden md:flex flex-col justify-between p-12 bg-ink-900 text-white border-r border-line">
        <Link to="/" className="flex items-center gap-3">
          <div className="w-6 h-6 bg-klein" />
          <span className="font-heading font-black tracking-tightest text-sm">ENTERPRISE AI ADVISOR</span>
        </Link>
        <div>
          <h1 className="font-heading font-black text-5xl lg:text-7xl tracking-tightest leading-none">
            Claim your<br />workspace.
          </h1>
          <p className="mt-6 text-ink-300 max-w-md leading-relaxed">
            Project-scoped advisory. Persistent chat. Cost & architecture outputs ready in seconds.
          </p>
        </div>
        <div className="text-xs text-ink-400 font-mono uppercase tracking-widest">v1.0 · Claude Sonnet 4.5</div>
      </div>

      <div className="flex items-center justify-center p-8 md:p-16 bg-paper">
        <div className="w-full max-w-md">
          <Link to="/" className="md:hidden inline-flex items-center gap-2 text-sm mb-8 text-ink-500">
            <ArrowLeft size={14} /> back
          </Link>
          <div className="label">— Create account</div>
          <h2 className="font-heading font-black text-4xl tracking-tightest mt-2">Start your workspace.</h2>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <div>
              <label className="label block mb-2">Full name</label>
              <input required value={form.full_name} onChange={(e) => upd('full_name', e.target.value)} data-testid="register-name-input" className="input-field" placeholder="Ada Lovelace" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label block mb-2">Company</label>
                <input value={form.company} onChange={(e) => upd('company', e.target.value)} data-testid="register-company-input" className="input-field" placeholder="Acme AI" />
              </div>
              <div>
                <label className="label block mb-2">Role</label>
                <select value={form.role} onChange={(e) => upd('role', e.target.value)} data-testid="register-role-select" className="input-field">
                  <option>CTO</option><option>VP Engineering</option><option>Engineering Lead</option><option>Product Manager</option><option>Founder</option><option>Other</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label block mb-2">Email</label>
              <input type="email" required value={form.email} onChange={(e) => upd('email', e.target.value)} data-testid="register-email-input" className="input-field" placeholder="you@company.com" />
            </div>
            <div>
              <label className="label block mb-2">Password</label>
              <input type="password" required minLength={6} value={form.password} onChange={(e) => upd('password', e.target.value)} data-testid="register-password-input" className="input-field" placeholder="min 6 characters" />
            </div>

            {err && <div data-testid="register-error" className="text-sm text-red-600 bg-red-50 border border-red-200 p-3">{err}</div>}

            <button type="submit" disabled={loading} data-testid="register-submit-button" className="btn-primary w-full inline-flex items-center justify-center gap-2">
              {loading && <Loader2 size={16} className="animate-spin" />}
              {loading ? 'Creating workspace…' : 'Create workspace'}
            </button>
          </form>

          <div className="mt-6 text-sm text-ink-500">
            Already have access? <Link to="/login" data-testid="register-login-link" className="text-klein font-semibold hover:underline">Sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
