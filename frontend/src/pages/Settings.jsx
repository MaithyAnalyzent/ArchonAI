import React from 'react';
import { useAuth } from '../lib/auth';
import { User, Building2, Briefcase, Mail, LogOut } from 'lucide-react';

export default function Settings() {
  const { user, logout } = useAuth();
  return (
    <div className="p-6 md:p-10 fade-in">
      <div className="mb-10">
        <div className="label">— Settings</div>
        <h1 className="font-heading font-black text-4xl md:text-5xl tracking-tightest mt-2">Your workspace.</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-0 border-l border-t border-line bg-white max-w-3xl">
        <div className="border-r border-b border-line p-6">
          <User size={16} className="text-klein" />
          <div className="label mt-3">— Name</div>
          <div className="font-heading font-bold text-xl mt-1">{user?.full_name || '—'}</div>
        </div>
        <div className="border-r border-b border-line p-6">
          <Mail size={16} className="text-klein" />
          <div className="label mt-3">— Email</div>
          <div className="font-heading font-bold text-sm mt-1 font-mono break-all">{user?.email}</div>
        </div>
        <div className="border-r border-b border-line p-6">
          <Building2 size={16} className="text-klein" />
          <div className="label mt-3">— Company</div>
          <div className="font-heading font-bold text-xl mt-1">{user?.company || '—'}</div>
        </div>
        <div className="border-r border-b border-line p-6">
          <Briefcase size={16} className="text-klein" />
          <div className="label mt-3">— Role</div>
          <div className="font-heading font-bold text-xl mt-1">{user?.role || '—'}</div>
        </div>
      </div>

      <div className="mt-10 max-w-3xl">
        <div className="label">— Session</div>
        <button onClick={logout} data-testid="settings-logout" className="btn-ghost inline-flex items-center gap-2 mt-3">
          <LogOut size={14} /> Sign out of workspace
        </button>
      </div>

      <div className="mt-12 max-w-3xl grid-cell p-6 bg-ink-900 text-white">
        <div className="label text-klein">— Platform</div>
        <div className="font-heading font-bold text-xl mt-2">Enterprise AI Advisor v1.0</div>
        <div className="text-sm text-ink-300 mt-2">Powered by Claude Sonnet 4.5 · MongoDB · FastAPI · React</div>
      </div>
    </div>
  );
}
