(function () {
  const { html, Icon, BrandLogo, ToastContainer } = window.EVComponents;
  const { PublicNavbar, LandingPage, LoginPage, RegisterPage } = window.EVPublicPages;
  const { UserDashboardPage, StationFinderPage, ReservationsPage, NotificationCentrePage } = window.EVUserPages;
  const { DemandPredictionPage, PeakHourAnalysisPage } = window.EVAnalyticsPages;
  const { AdminDashboardPage } = window.EVAdminPages;
  const { useState, useEffect, useCallback } = React;

  function App() {
    const [user, setUser] = useState(() => window.EVApi.getStoredUser());
    const [page, setPage] = useState(() => (window.EVApi.getToken() ? 'dashboard' : 'landing'));
    const [navContext, setNavContext] = useState({});
    const [toasts, setToasts] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [sidebarOpen, setSidebarOpen] = useState(false);

    const addToast = useCallback((message, type = 'info') => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    }, []);

    const dismissToast = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));

    const refreshUnread = useCallback(() => {
      if (!window.EVApi.getToken()) return;
      window.EVApi.getNotifications()
        .then((rows) => {
          setUnreadCount(rows.filter((n) => !n.is_read).length);
        })
        .catch(() => {});
    }, []);

    useEffect(() => {
      const token = window.EVApi.getToken();
      if (!token) return;
      window.EVApi.me()
        .then((freshUser) => {
          setUser(freshUser);
          window.EVApi.setSession(token, freshUser);
          refreshUnread();
        })
        .catch(() => {
          window.EVApi.clearSession();
          setUser(null);
          setPage('landing');
        });
    }, []);

    useEffect(() => {
      if (!user) return;
      refreshUnread();
      const timer = setInterval(refreshUnread, 15000);
      return () => clearInterval(timer);
    }, [user, refreshUnread]);

    const handleNavigate = (targetPage, ctx = {}) => {
      const protectedPages = ['dashboard', 'reservations', 'notifications', 'admin'];
      if (protectedPages.includes(targetPage) && !user) {
        addToast('Please sign in to access this page.', 'warning');
        setPage('login');
        return;
      }
      if (targetPage === 'admin' && user && user.role !== 'admin') {
        addToast('Administrator privileges required.', 'error');
        setPage('dashboard');
        return;
      }
      setNavContext(ctx || {});
      setPage(targetPage);
      setSidebarOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleLoginSuccess = (token, loggedInUser) => {
      window.EVApi.setSession(token, loggedInUser);
      setUser(loggedInUser);
      setPage(loggedInUser.role === 'admin' ? 'admin' : 'dashboard');
      refreshUnread();
    };

    const handleLogout = async () => {
      try {
        await window.EVApi.logout();
      } catch {
        // ignore
      }
      window.EVApi.clearSession();
      setUser(null);
      setUnreadCount(0);
      setPage('landing');
      addToast('You have been logged out securely.', 'info');
    };

    const publicPages = ['landing', 'login', 'register'];
    const usePublicShell = publicPages.includes(page) || !user;

    const sidebarItems = [
      { id: 'dashboard', label: 'Dashboard', icon: 'LayoutDashboard' },
      { id: 'stations', label: 'Find Stations', icon: 'MapPin' },
      { id: 'reservations', label: 'Reservations & History', icon: 'CalendarCheck' },
      { id: 'predictions', label: 'ML Demand Prediction', icon: 'BrainCircuit' },
      { id: 'peak-hours', label: 'Peak Hour Analysis', icon: 'TrendingUp' },
      { id: 'notifications', label: 'Notifications', icon: 'Bell', badge: unreadCount },
      ...(user && user.role === 'admin'
        ? [{ id: 'admin', label: 'Admin Simulator', icon: 'ShieldCheck' }]
        : []),
    ];

    const renderPage = () => {
      switch (page) {
        case 'landing':
          return html`<${LandingPage} onNavigate=${handleNavigate} user=${user} />`;
        case 'login':
          return html`<${LoginPage} onLoginSuccess=${handleLoginSuccess} onNavigate=${handleNavigate} addToast=${addToast} />`;
        case 'register':
          return html`<${RegisterPage} onLoginSuccess=${handleLoginSuccess} onNavigate=${handleNavigate} addToast=${addToast} />`;
        case 'dashboard':
          return html`<${UserDashboardPage} user=${user} onNavigate=${handleNavigate} addToast=${addToast} onRefreshUnread=${refreshUnread} />`;
        case 'stations':
          return html`<${StationFinderPage} user=${user} onNavigate=${handleNavigate} addToast=${addToast} />`;
        case 'reservations':
          return html`<${ReservationsPage} user=${user} initialStationId=${navContext.stationId} addToast=${addToast} />`;
        case 'predictions':
          return html`<${DemandPredictionPage} addToast=${addToast} />`;
        case 'peak-hours':
          return html`<${PeakHourAnalysisPage} addToast=${addToast} />`;
        case 'notifications':
          return html`<${NotificationCentrePage} addToast=${addToast} onRefreshUnread=${refreshUnread} />`;
        case 'admin':
          return html`<${AdminDashboardPage} addToast=${addToast} />`;
        default:
          return html`<${LandingPage} onNavigate=${handleNavigate} user=${user} />`;
      }
    };

    if (usePublicShell) {
      return html`
        <div class="min-h-screen bg-obsidian text-slate-100">
          <${PublicNavbar} currentPage=${page} onNavigate=${handleNavigate} user=${user} />
          <main class=${page === 'landing' || page === 'login' || page === 'register' ? '' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8'}>
            ${renderPage()}
          </main>
          <${ToastContainer} toasts=${toasts} onDismiss=${dismissToast} />
        </div>
      `;
    }

    return html`
      <div class="min-h-screen bg-obsidian text-slate-100 flex">
        <!-- Mobile Sidebar Backdrop -->
        ${sidebarOpen &&
        html`
          <div
            onClick=${() => setSidebarOpen(false)}
            class="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          ></div>
        `}

        <!-- Sidebar -->
        <aside
          class="fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-charcoal border-r border-slate-800/80 flex flex-col justify-between transition-transform duration-200 ${sidebarOpen
            ? 'translate-x-0'
            : '-translate-x-full lg:translate-x-0'}"
        >
          <div>
            <div class="h-16 px-5 flex items-center justify-between border-b border-slate-800/80">
              <button onClick=${() => handleNavigate('landing')} class="text-left">
                <${BrandLogo} />
              </button>
              <button onClick=${() => setSidebarOpen(false)} class="lg:hidden text-slate-400">
                <${Icon} name="X" className="w-5 h-5" />
              </button>
            </div>

            <nav class="p-3 space-y-1">
              ${sidebarItems.map(
                (item) => html`
                  <button
                    key=${item.id}
                    onClick=${() => handleNavigate(item.id)}
                    class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${page === item.id
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'}"
                  >
                    <span class="flex items-center gap-3">
                      <${Icon} name=${item.icon} className="w-4 h-4" />
                      ${item.label}
                    </span>
                    ${item.badge > 0 &&
                    html`
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500 text-slate-950">
                        ${item.badge}
                      </span>
                    `}
                  </button>
                `
              )}
            </nav>
          </div>

          <div class="p-4 border-t border-slate-800/80 space-y-3">
            <div class="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
              <div class="text-xs font-bold text-white truncate">${user.full_name}</div>
              <div class="text-[11px] text-slate-400 truncate">${user.ev_model}</div>
              <div class="text-[10px] uppercase tracking-wider text-emerald-400 font-semibold mt-1">${user.role}</div>
            </div>
            <button
              onClick=${handleLogout}
              class="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-rose-500/20 hover:text-rose-300 border border-slate-800 text-xs font-semibold text-slate-300 flex items-center justify-center gap-2 transition-colors"
            >
              <${Icon} name="LogOut" className="w-4 h-4" />
              Logout
            </button>
          </div>
        </aside>

        <!-- Main Content Area -->
        <div class="flex-1 flex flex-col min-w-0">
          <header class="sticky top-0 z-30 h-16 bg-obsidian/85 backdrop-blur-xl border-b border-slate-800/80 px-4 sm:px-6 flex items-center justify-between gap-4">
            <div class="flex items-center gap-3">
              <button
                onClick=${() => setSidebarOpen(true)}
                class="lg:hidden p-2 rounded-lg bg-slate-800 text-slate-200"
              >
                <${Icon} name="Menu" className="w-5 h-5" />
              </button>
              <span class="text-xs font-mono uppercase tracking-wider text-emerald-400 hidden sm:inline">
                Smart City EV Grid • Demo Mode
              </span>
            </div>

            <div class="flex items-center gap-3">
              <button
                onClick=${() => handleNavigate('landing')}
                class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300"
              >
                Home Page
              </button>
              <button
                onClick=${() => handleNavigate('notifications')}
                class="relative p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200"
                title="Notifications"
              >
                <${Icon} name="Bell" className="w-4 h-4" />
                ${unreadCount > 0 &&
                html`<span class="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-bold flex items-center justify-center">${unreadCount}</span>`}
              </button>
            </div>
          </header>

          <main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            ${renderPage()}
          </main>
        </div>

        <${ToastContainer} toasts=${toasts} onDismiss=${dismissToast} />
      </div>
    `;
  }

  const root = ReactDOM.createRoot(document.getElementById('root'));
  root.render(html`<${App} />`);
})();
