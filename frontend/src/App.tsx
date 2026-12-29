import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { apiRequest, setCsrfToken } from './api/client';
import type { MealRole, MealUser } from './types';
import LoginPage from './pages/LoginPage';
import AcceptTokenPage from './pages/AcceptTokenPage';
import HomePendenciasPage from './pages/HomePendenciasPage';
import CalendarPage from './pages/CalendarPage';
import MinutesListPage from './pages/MinutesListPage';
import MinuteEditorPage from './pages/MinuteEditorPage';
import LeadershipAdminPage from './pages/LeadershipAdminPage';
import KbIndexPage from './pages/KbIndexPage';

const ROLE_LABELS: Record<MealRole, string> = {
  SECRETARIA: 'Secretaria',
  PRESBITERIO: 'Presbitério',
  MEMBRO_MEAL: 'Membro MEAL',
  TESOUREIRO: 'Tesouraria',
};

function NavIcon({ name, active }: { name: string; active: boolean }) {
  const cls = `w-5 h-5 ${active ? 'text-primary' : 'text-neutral-dark'}`;
  switch (name) {
    case 'pendencias':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.2 : 1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
        </svg>
      );
    case 'agenda':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.2 : 1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />
        </svg>
      );
    case 'atas':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.2 : 1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
        </svg>
      );
    case 'acervo':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.2 : 1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
        </svg>
      );
    default:
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.2 : 1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />
        </svg>
      );
  }
}

export default function App() {
  const [user, setUser] = useState<MealUser | null>(null);
  const [checking, setChecking] = useState(true);
  const location = useLocation();

  useEffect(() => {
    apiRequest<{ user: MealUser; csrf_token: string }>('/api/auth/me')
      .then((res) => {
        setCsrfToken(res.csrf_token);
        setUser(res.user);
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, []);

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setCsrfToken('');
    }
  }

  if (checking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-surface text-primary px-4">
        <div className="w-8 h-8 rounded-full border-2 border-accent border-t-primary animate-spin" />
        <p className="text-sm text-neutral-dark">Carregando Portal da Liderança...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage onSuccess={setUser} />} />
        <Route path="/definir-senha" element={<AcceptTokenPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const isAdmin = user.role === 'SECRETARIA' || user.role === 'PRESBITERIO';
  const nav = [
    { to: '/pendencias', label: 'Pendências', icon: 'pendencias' },
    { to: '/agenda', label: 'Agenda', icon: 'agenda' },
    { to: '/atas', label: 'Atas', icon: 'atas' },
    { to: '/acervo', label: 'Acervo', icon: 'acervo' },
    ...(isAdmin ? [{ to: '/lideranca', label: 'Liderança', icon: 'lideranca' }] : []),
  ];

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Cabeçalho institucional */}
      <header className="sticky top-0 z-30 bg-primary text-on-primary shadow-sm border-b border-primary-container">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <Link to="/pendencias" className="flex items-center gap-3 min-w-0">
            <img
              src="/brand/icenv-selo-circular-1912-branco.png"
              alt="ICENV 1912"
              className="w-9 h-9 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display font-bold tracking-tight text-xl leading-none truncate">
                ICENV MEAL
              </div>
              <div className="text-[13px] text-accent leading-tight truncate mt-0.5">
                {user.name}, {ROLE_LABELS[user.role]}
              </div>
            </div>
          </Link>

          {/* Navegação desktop */}
          <nav className="hidden md:flex items-center gap-1 text-sm whitespace-nowrap" aria-label="Navegação principal">
            {nav.map((item) => {
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3 py-2 rounded-lg transition-colors font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? 'bg-secondary text-white'
                      : 'text-accent-light hover:bg-primary-container hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <button
              onClick={handleLogout}
              className="ml-2 px-3 py-2 rounded-lg text-accent-light hover:bg-primary-container hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Sair
            </button>
          </nav>

          {/* Botão sair mobile */}
          <button
            onClick={handleLogout}
            aria-label="Sair da conta"
            className="md:hidden min-h-[40px] px-3 rounded-lg border border-secondary/50 bg-primary-container text-accent-light text-[13px] font-medium active:bg-secondary cursor-pointer shrink-0"
          >
            Sair
          </button>
        </div>
      </header>

      {/* Conteúdo principal */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-5 md:py-7 pb-24 md:pb-10">
        <Routes>
          <Route path="/pendencias" element={<HomePendenciasPage user={user} />} />
          <Route path="/agenda" element={<CalendarPage user={user} />} />
          <Route path="/atas" element={<MinutesListPage user={user} />} />
          <Route path="/atas/:id" element={<MinuteEditorPage user={user} />} />
          <Route path="/acervo" element={<KbIndexPage />} />
          {isAdmin && <Route path="/lideranca" element={<LeadershipAdminPage />} />}
          <Route path="*" element={<Navigate to="/pendencias" replace />} />
        </Routes>
      </main>

      {/* Barra de navegação inferior fixa (mobile) */}
      <nav
        aria-label="Navegação inferior"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-outline-variant safe-bottom"
      >
        <div
          className="grid h-16"
          style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
        >
          {nav.map((item) => {
            const active = location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[13px] font-medium transition-colors ${
                  active ? 'text-primary' : 'text-neutral-dark'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-primary" />
                )}
                <NavIcon name={item.icon} active={active} />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
