import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { apiRequest, setCsrfToken } from './api/client';
import type { MealRole, MealUser } from './types';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const AcceptTokenPage = lazy(() => import('./pages/AcceptTokenPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const HomePendenciasPage = lazy(() => import('./pages/HomePendenciasPage'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const MinuteEditorPage = lazy(() => import('./pages/MinuteEditorPage'));
const KbIndexPage = lazy(() => import('./pages/KbIndexPage'));
const SitePublicAdminPage = lazy(() => import('./pages/SitePublicAdminPage'));
const LeadershipAdminPage = lazy(() => import('./pages/LeadershipAdminPage'));

const ROLE_LABELS: Record<MealRole, string> = {
  ADMIN: 'Administrador',
  SECRETARIA: 'Secretaria',
  PRESBITERIO: 'Presbitério',
  MEMBRO_MEAL: 'Membro MEAL',
  TESOUREIRO: 'Tesouraria',
};

function isNavActive(to: string, pathname: string): boolean {
  if (to === '/') {
    return pathname === '/' || pathname === '/inicio';
  }
  return pathname === to || pathname.startsWith(`${to}/`);
}

function PageFallback() {
  return (
    <div className="py-16 flex flex-col items-center justify-center gap-3 text-primary">
      <div className="w-7 h-7 rounded-full border-2 border-accent border-t-primary animate-spin" />
      <p className="type-meta text-neutral-dark">Carregando seção...</p>
    </div>
  );
}

function NavIcon({ name, active }: { name: string; active: boolean }) {
  const cls = `w-5 h-5 ${active ? 'text-primary' : 'text-neutral-dark'}`;
  switch (name) {
    case 'inicio':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.2 : 1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 12 8.954-8.955a1.126 1.126 0 0 1 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
        </svg>
      );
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
    case 'gestao':
      return (
        <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.2 : 1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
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
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setAdminMenuOpen(false);
  }, [location.pathname]);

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
        <p className="type-body text-neutral-dark">Carregando Portal da Liderança...</p>
      </div>
    );
  }

  // Permite abrir /definir-senha?token=... mesmo quando já houver sessão ativa no navegador
  if (location.pathname === '/definir-senha') {
    return (
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/definir-senha" element={<AcceptTokenPage />} />
        </Routes>
      </Suspense>
    );
  }

  if (!user) {
    return (
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/login" element={<LoginPage onSuccess={setUser} />} />
          <Route path="/definir-senha" element={<AcceptTokenPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    );
  }

  const isAdmin =
    user.role === 'ADMIN' || user.role === 'SECRETARIA' || user.role === 'PRESBITERIO';

  const desktopNav = [
    { to: '/', label: 'Início' },
    { to: '/pendencias', label: 'MEAL' },
    { to: '/agenda', label: 'Agenda' },
    { to: '/acervo', label: 'Acervo' },
    ...(isAdmin
      ? [
          { to: '/site', label: 'Site Público' },
          { to: '/lideranca', label: 'Liderança' },
        ]
      : []),
  ];

  const mobileNav = [
    { to: '/', shortLabel: 'Início', icon: 'inicio' },
    { to: '/pendencias', shortLabel: 'MEAL', icon: 'pendencias' },
    { to: '/agenda', shortLabel: 'Agenda', icon: 'agenda' },
    { to: '/acervo', shortLabel: 'Acervo', icon: 'acervo' },
  ];

  const isGestaoActive =
    adminMenuOpen ||
    isNavActive('/site', location.pathname) ||
    isNavActive('/lideranca', location.pathname);

  const mobileColCount = mobileNav.length + (isAdmin ? 1 : 0);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md shadow-xs border-b border-outline-variant/50 py-2 sm:py-2.5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3">
            <Link to="/" className="flex items-center gap-3 min-w-0 shrink-0 group">
              <div className="flex items-center select-none h-11 sm:h-12 md:h-14">
                <img
                  src="/brand/icenv-logo-horizontal-colorido.png"
                  alt="Igreja Cristã Evangélica Nova Vida"
                  className="h-full w-auto max-h-full object-contain drop-shadow-xs transition-transform duration-200 group-hover:scale-[1.02]"
                />
              </div>
              <span
                className="hidden xl:inline-block h-7 w-[1px] bg-outline-variant/70"
                aria-hidden="true"
              />
              <div className="hidden xl:block min-w-0">
                <div className="font-display font-bold text-xl tracking-[-0.02em] leading-none text-primary truncate">
                  Portal MEAL
                </div>
                <div className="type-meta text-neutral-dark truncate mt-0.5">
                  {user.name}, {ROLE_LABELS[user.role]}
                </div>
              </div>
            </Link>

            <nav
              className="hidden lg:flex items-center gap-0.5 xl:gap-1 whitespace-nowrap"
              aria-label="Navegação principal"
            >
              {desktopNav.map((item) => {
                const active = isNavActive(item.to, location.pathname);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`px-2.5 xl:px-3 py-2 rounded-md type-meta transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50 ${
                      active
                        ? 'bg-secondary/15 text-primary font-bold'
                        : 'text-neutral-dark font-medium hover:text-secondary hover:bg-surface'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}

              <div
                className="h-5 w-[1px] bg-outline-variant/70 mx-1.5 xl:mx-2 self-center"
                aria-hidden="true"
              />

              <button
                type="button"
                onClick={handleLogout}
                className="px-2.5 xl:px-3 py-2 rounded-md type-meta font-medium text-neutral-dark hover:text-primary hover:bg-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50"
              >
                Sair
              </button>
            </nav>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sair da conta"
              className="lg:hidden min-h-[40px] px-3.5 rounded-lg border border-outline-variant bg-surface text-primary type-meta font-medium active:bg-accent-light cursor-pointer shrink-0"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 pb-24 lg:pb-12">
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<HomePage user={user} />} />
            <Route path="/inicio" element={<Navigate to="/" replace />} />
            <Route path="/pendencias" element={<HomePendenciasPage user={user} />} />
            <Route path="/meal" element={<Navigate to="/pendencias" replace />} />
            <Route path="/atas-reuniao" element={<Navigate to="/pendencias" replace />} />
            <Route path="/agenda" element={<CalendarPage user={user} />} />
            <Route path="/atas" element={<Navigate to="/acervo" replace />} />
            <Route path="/documentos" element={<Navigate to="/acervo" replace />} />
            <Route path="/atas/:id" element={<MinuteEditorPage user={user} />} />
            <Route path="/acervo" element={<KbIndexPage user={user} />} />
            {isAdmin && <Route path="/site" element={<SitePublicAdminPage />} />}
            {isAdmin && <Route path="/lideranca" element={<LeadershipAdminPage />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>

      {isAdmin && adminMenuOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 z-30 bg-primary/20"
            aria-hidden="true"
            onClick={() => setAdminMenuOpen(false)}
          />
          <div
            role="menu"
            aria-label="Áreas de gestão"
            className="lg:hidden fixed inset-x-3 bottom-[4.5rem] z-40 sheet-surface divide-y divide-surface-container-high overflow-hidden"
          >
            <Link
              to="/site"
              role="menuitem"
              onClick={() => setAdminMenuOpen(false)}
              className={`min-h-[48px] px-4 flex items-center justify-between type-body font-medium transition-colors ${
                isNavActive('/site', location.pathname)
                  ? 'bg-secondary/10 text-primary font-semibold'
                  : 'text-primary hover:bg-surface-container-low'
              }`}
            >
              <span>Site Público</span>
              <span className="type-meta text-neutral-dark">icenvsp.com.br</span>
            </Link>
            <Link
              to="/lideranca"
              role="menuitem"
              onClick={() => setAdminMenuOpen(false)}
              className={`min-h-[48px] px-4 flex items-center justify-between type-body font-medium transition-colors ${
                isNavActive('/lideranca', location.pathname)
                  ? 'bg-secondary/10 text-primary font-semibold'
                  : 'text-primary hover:bg-surface-container-low'
              }`}
            >
              <span>Gestão da Liderança</span>
              <span className="type-meta text-neutral-dark">Mandatos e acesso</span>
            </Link>
          </div>
        </>
      )}

      <nav
        aria-label="Navegação inferior"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-outline-variant safe-bottom"
      >
        <div
          className="grid h-16"
          style={{ gridTemplateColumns: `repeat(${mobileColCount}, minmax(0, 1fr))` }}
        >
          {mobileNav.map((item) => {
            const active = isNavActive(item.to, location.pathname) && !adminMenuOpen;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setAdminMenuOpen(false)}
                className={`relative flex flex-col items-center justify-center gap-0.5 type-meta font-medium transition-colors ${
                  active ? 'text-primary font-semibold' : 'text-neutral-dark'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-2.5 h-0.5 rounded-full bg-primary" />
                )}
                <NavIcon name={item.icon} active={active} />
                <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
              </Link>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              aria-expanded={adminMenuOpen}
              aria-haspopup="menu"
              onClick={() => setAdminMenuOpen((prev) => !prev)}
              className={`relative flex flex-col items-center justify-center gap-0.5 type-meta font-medium transition-colors cursor-pointer ${
                isGestaoActive ? 'text-primary font-semibold' : 'text-neutral-dark'
              }`}
            >
              {isGestaoActive && (
                <span className="absolute top-0 inset-x-2.5 h-0.5 rounded-full bg-primary" />
              )}
              <NavIcon name="gestao" active={isGestaoActive} />
              <span className="truncate max-w-full px-0.5">Gestão</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}
