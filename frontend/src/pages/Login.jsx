import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { ArrowLeft, Loader2 } from 'lucide-react';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('demo@enterprise-ai.dev');
  const [password, setPassword] = useState('demo1234');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setLoading(true);
    try {
      await login(email, password);
      nav('/app');
    } catch (e) {
      setErr(e.response?.data?.detail || 'Cannot reach the API server. Make sure the backend is running on port 8000.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 md:grid-cols-2">
      {/* Left: brand panel */}
      <div className="hidden md:flex flex-col justify-between p-12 bg-ink-900 text-white border-r border-line">
        <Link to="/" data-testid="login-back-home" className="flex items-center gap-3 group">
          <div className="w-6 h-6 bg-klein" />
          <span className="font-heading font-black tracking-tightest text-sm">ENTERPRISE AI ADVISOR</span>
        </Link>
        <div>
          <h1 className="font-heading font-black text-5xl lg:text-7xl tracking-tightest leading-none">
            Make the call.<br />Defensibly.
          </h1>
          <p className="mt-6 text-ink-300 max-w-md leading-relaxed">
            Sign in to your workspace. Cost models, architecture rankings, and roadmaps are one prompt away.
          </p>
        </div>
        <div className="text-xs text-ink-400 font-mono uppercase tracking-widest">v1.0 · Claude Sonnet 4.5</div>
      </div>

      {/* Right: form */}
      <div className="flex items-center justify-center p-8 md:p-16 bg-paper">
        <div className="w-full max-w-md">
          <Link to="/" className="md:hidden inline-flex items-center gap-2 text-sm mb-8 text-ink-500">
            <ArrowLeft size={14} /> back
          </Link>
          <div className="label">— Sign in</div>
          <h2 className="font-heading font-black text-4xl tracking-tightest mt-2">Welcome back.</h2>
          <p className="text-ink-500 mt-3">Enter your credentials to resume.</p>

          <form onSubmit={submit} className="mt-10 space-y-5">
            <div>
              <label className="label block mb-2">Email</label>
              <input
                type="email" required value={email}
                onChange={(e) => setEmail(e.target.value)}
                data-testid="login-email-input"
                className="input-field"
                placeholder="you@company.com"
              />
            </div>
            <div>
              <label className="label block mb-2">Password</label>
              <input
                type="password" required value={password}
                onChange={(e) => setPassword(e.target.value)}
                data-testid="login-password-input"
                className="input-field"
                placeholder="••••••••"
              />
            </div>

            {err && <div data-testid="login-error" className="text-sm text-red-600 bg-red-50 border border-red-200 p-3">{err}</div>}

            <button type="submit" disabled={loading} data-testid="login-submit-button" className="btn-primary w-full inline-flex items-center justify-center gap-2">
              {loading && <Loader2 size={16} className="animate-spin" />}
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="mt-6 text-sm text-ink-500">
            No workspace yet? <Link to="/register" data-testid="login-register-link" className="text-klein font-semibold hover:underline">Create one</Link>
          </div>

          <div className="mt-12 border-t border-line pt-6 text-xs font-mono text-ink-400">
            Demo: demo@enterprise-ai.dev / demo1234
          </div>
        </div>
      </div>
    </div>
  );
}
