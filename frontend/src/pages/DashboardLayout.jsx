import React from 'react';
import { Outlet, NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { LayoutGrid, FolderKanban, MessageSquare, BookOpen, Settings, LogOut, Sparkles, Wand2 } from 'lucide-react';

const NAV = [
  { to: '/app', label: 'Overview', icon: LayoutGrid, end: true },
  { to: '/app/blueprint', label: 'Instant Blueprint', icon: Wand2 },
  { to: '/app/projects', label: 'Projects', icon: FolderKanban },
  { to: '/app/chat', label: 'AI Advisor', icon: MessageSquare },
  { to: '/app/knowledge', label: 'Knowledge Base', icon: BookOpen },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  return (
    <div className="min-h-screen grid" style={{ gridTemplateColumns: '256px 1fr' }}>
      {/* Sidebar */}
      <aside className="bg-white border-r border-line flex flex-col">
        <Link to="/app" className="h-16 border-b border-line flex items-center gap-3 px-5">
          <div className="w-6 h-6 bg-klein" />
          <span className="font-heading font-black tracking-tightest text-sm leading-none">ENTERPRISE<br/>AI ADVISOR</span>
        </Link>

        <nav className="flex-1 py-4">
          <div className="label px-5 mb-2">— Workspace</div>
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              data-testid={`nav-${n.label.toLowerCase().replace(/\s/g,'-')}`}
              className={({ isActive }) =>
                `flex items-center gap-3 px-5 py-2.5 text-sm font-medium transition-colors border-l-2 ${
                  isActive ? 'border-klein bg-paper text-klein' : 'border-transparent text-ink-700 hover:bg-paper'
                }`
              }
            >
              <n.icon size={16} strokeWidth={2} />
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-line p-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-ink-900 text-white flex items-center justify-center font-heading font-bold">
              {(user?.full_name || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold truncate">{user?.full_name}</div>
              <div className="text-xs text-ink-400 truncate">{user?.company || user?.email}</div>
            </div>
            <button onClick={logout} data-testid="logout-button" className="text-ink-400 hover:text-klein" aria-label="Log out">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex flex-col min-h-screen">
        {/* Top bar */}
        <header className="h-16 border-b border-line bg-white flex items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <span className="pulse-dot text-xs font-mono uppercase tracking-widest text-ink-500">Claude Sonnet 4.5 · Online</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => nav('/app/blueprint')}
              data-testid="topbar-blueprint"
              className="btn-ghost inline-flex items-center gap-2"
            >
              <Wand2 size={14} /> Instant Blueprint
            </button>
            <button
              onClick={() => nav('/app/chat')}
              data-testid="topbar-new-chat"
              className="btn-primary inline-flex items-center gap-2"
            >
              <Sparkles size={14} /> New consultation
            </button>
          </div>
        </header>

        <div className="flex-1 bg-paper">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
