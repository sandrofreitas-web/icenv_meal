import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { apiRequest, setCsrfToken } from './api/client';
import type { MealUser } from './types';
import LoginPage from './pages/LoginPage';
import AcceptTokenPage from './pages/AcceptTokenPage';
import HomePendenciasPage from './pages/HomePendenciasPage';
import CalendarPage from './pages/CalendarPage';
import MinutesListPage from './pages/MinutesListPage';
import MinuteEditorPage from './pages/MinuteEditorPage';
import LeadershipAdminPage from './pages/LeadershipAdminPage';
import KbIndexPage from './pages/KbIndexPage';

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
      <div className="min-h-screen flex items-center justify-center text-stone-600 text-sm">
        Carregando Portal da Liderança...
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
    { to: '/pendencias', label: 'Pendências' },
    { to: '/agenda', label: 'Agenda' },
    { to: '/atas', label: 'Atas' },
    { to: '/acervo', label: 'Acervo' },
    ...(isAdmin ? [{ to: '/lideranca', label: 'Liderança' }] : []),
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-stone-900 text-stone-50">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold tracking-tight">ICENV — Secretaria & Liderança</div>
            <div className="text-xs text-stone-400">
              {user.name} · {user.role}
            </div>
          </div>
          <nav className="flex items-center gap-2 text-sm">
            {nav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`px-3 py-1.5 rounded ${
                  location.pathname.startsWith(item.to)
                    ? 'bg-stone-700 text-white'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                {item.label}
              </Link>
            ))}
            <button
              onClick={handleLogout}
              className="px-3 py-1.5 rounded text-stone-300 hover:bg-stone-800 cursor-pointer"
            >
              Sair
            </button>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6">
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
    </div>
  );
}
