(function () {
  const { html, Icon, BrandLogo, SimulationBanner } = window.EVComponents;
  const { useState, useEffect } = React;

  function PublicNavbar({ currentPage, onNavigate, user }) {
    const [mobileOpen, setMobileOpen] = useState(false);

    const navAction = (page, anchor) => {
      setMobileOpen(false);
      onNavigate(page);
      if (anchor) {
        setTimeout(() => {
          const el = document.getElementById(anchor);
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      }
    };

    return html`
      <header class="sticky top-0 z-50 border-b border-slate-800/80 bg-obsidian/85 backdrop-blur-xl">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <button onClick=${() => navAction('landing')} class="text-left focus:outline-none">
            <${BrandLogo} />
          </button>

          <nav class="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button onClick=${() => navAction('landing')} class="hover:text-emerald-400 transition-colors ${currentPage === 'landing' ? 'text-emerald-400' : ''}">
              Home
            </button>
            <button onClick=${() => navAction('landing', 'features-section')} class="hover:text-emerald-400 transition-colors">
              Features
            </button>
            <button onClick=${() => navAction('stations')} class="hover:text-emerald-400 transition-colors ${currentPage === 'stations' ? 'text-emerald-400' : ''}">
              Charging Stations
            </button>
            <button onClick=${() => navAction('predictions')} class="hover:text-emerald-400 transition-colors ${currentPage === 'predictions' ? 'text-emerald-400' : ''}">
              Demand Prediction
            </button>
            <button onClick=${() => navAction('landing', 'about-section')} class="hover:text-emerald-400 transition-colors">
              About Us
            </button>
          </nav>

          <div class="hidden lg:flex items-center gap-3">
            ${user
              ? html`
                  <button
                    onClick=${() => onNavigate(user.role === 'admin' ? 'admin' : 'dashboard')}
                    class="btn-electric px-4 py-2 rounded-xl text-sm flex items-center gap-2"
                  >
                    <${Icon} name="LayoutDashboard" className="w-4 h-4" />
                    Open Dashboard
                  </button>
                `
              : html`
                  <button
                    onClick=${() => navAction('login')}
                    class="px-4 py-2 rounded-xl text-sm font-semibold text-slate-200 hover:text-white hover:bg-slate-800/80 transition-colors"
                  >
                    Login
                  </button>
                  <button
                    onClick=${() => navAction('register')}
                    class="btn-electric px-4 py-2 rounded-xl text-sm"
                  >
                    Register
                  </button>
                `}
          </div>

          <button
            onClick=${() => setMobileOpen(!mobileOpen)}
            class="lg:hidden p-2 rounded-lg bg-slate-800/80 text-slate-200"
            aria-label="Toggle Menu"
          >
            <${Icon} name=${mobileOpen ? 'X' : 'Menu'} className="w-5 h-5" />
          </button>
        </div>

        ${mobileOpen &&
        html`
          <div class="lg:hidden border-t border-slate-800 bg-charcoal px-4 py-4 space-y-2 animate-fade-up">
            <button onClick=${() => navAction('landing')} class="block w-full text-left px-3 py-2 rounded-lg text-slate-200 hover:bg-slate-800">Home</button>
            <button onClick=${() => navAction('landing', 'features-section')} class="block w-full text-left px-3 py-2 rounded-lg text-slate-200 hover:bg-slate-800">Features</button>
            <button onClick=${() => navAction('stations')} class="block w-full text-left px-3 py-2 rounded-lg text-slate-200 hover:bg-slate-800">Charging Stations</button>
            <button onClick=${() => navAction('predictions')} class="block w-full text-left px-3 py-2 rounded-lg text-slate-200 hover:bg-slate-800">Demand Prediction</button>
            <button onClick=${() => navAction('landing', 'about-section')} class="block w-full text-left px-3 py-2 rounded-lg text-slate-200 hover:bg-slate-800">About Us</button>
            <div class="pt-2 border-t border-slate-800 flex gap-2">
              <button onClick=${() => navAction('login')} class="flex-1 py-2 rounded-xl bg-slate-800 text-slate-100 text-sm font-semibold">Login</button>
              <button onClick=${() => navAction('register')} class="flex-1 py-2 rounded-xl btn-electric text-sm">Register</button>
            </div>
          </div>
        `}
      </header>
    `;
  }

  function LandingPage({ onNavigate, user }) {
    const [liveStats, setLiveStats] = useState({ totalStations: 10, availableSlots: 17, r2: '0.977' });

    useEffect(() => {
      Promise.all([
        window.EVApi.getStations().catch(() => []),
        window.EVApi.getModelMetrics().catch(() => null),
      ]).then(([stations, metrics]) => {
        const avail = stations.reduce((acc, s) => acc + (s.available_slots || 0), 0);
        const bestR2 =
          metrics && metrics.models_comparison && metrics.models_comparison[0]
            ? Number(metrics.models_comparison[0].r2_score).toFixed(3)
            : '0.977';
        setLiveStats({
          totalStations: stations.length || 10,
          availableSlots: avail,
          r2: bestR2,
        });
      });
    }, []);

    const features = [
      {
        icon: 'BrainCircuit',
        title: 'AI Charging Demand Prediction',
        desc: 'XGBoost & Random Forest regression models forecast hourly, 6-hour, 24-hour, and 7-day urban EV grid load using weather, time, and historical patterns.',
      },
      {
        icon: 'MapPin',
        title: 'Interactive Smart City Map',
        desc: 'Real-time Leaflet map with Green, Red, and Gray telemetry markers, distance calculation, connector filtering, and one-click navigation.',
      },
      {
        icon: 'BellRing',
        title: 'Smart Slot Availability Alerts',
        desc: 'All bays occupied? Subscribe with one click and receive automatic In-App, Email, and SMS alerts the second an EV unplugs.',
      },
      {
        icon: 'CalendarCheck',
        title: 'Conflict-Free Slot Reservations',
        desc: 'Reserve charging bays by date and hour with backend double-booking protection and automated waiting list support.',
      },
      {
        icon: 'TrendingUp',
        title: 'Peak Hour Grid Optimization',
        desc: 'Compare weekday vs weekend demand surges and discover off-peak charging windows to save time and reduce grid strain.',
      },
      {
        icon: 'ShieldCheck',
        title: 'Admin IoT Simulator Console',
        desc: 'Full role-based administrator workbench to manage stations, trigger Occupied-to-Available transitions, and run live charging sessions.',
      },
    ];

    const steps = [
      {
        num: '01',
        title: 'Locate Nearby Hubs',
        desc: 'Filter stations by connector (CCS2, Type 2, CHAdeMO), speed tier, and live availability.',
      },
      {
        num: '02',
        title: 'Inspect ML Demand',
        desc: 'View XGBoost & Random Forest forecasts for peak congestion hours before you drive.',
      },
      {
        num: '03',
        title: 'Reserve or Get Notified',
        desc: 'Book open bays instantly or click "Notify Me When Available" on full stations.',
      },
      {
        num: '04',
        title: 'Charge & Track History',
        desc: 'Receive instant slot alerts, power up your EV, and monitor energy & session logs.',
      },
    ];

    return html`
      <div class="min-h-screen flex flex-col">
        <!-- Hero Section -->
        <section class="relative overflow-hidden ev-grid-bg pt-12 pb-20 lg:pt-20 lg:pb-24">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div class="grid lg:grid-cols-12 gap-12 items-center">
              <div class="lg:col-span-6 space-y-6 animate-fade-up">
                <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold tracking-wide">
                  <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  SMART CITY EV INFRASTRUCTURE • ML POWERED
                </div>
                <h1 class="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-[1.08]">
                  Smarter EV Charging for <span class="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400">Smarter Cities</span>
                </h1>
                <p class="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
                  Discover charging stations, predict charging demand and receive real-time availability alerts with intelligent EV analytics.
                </p>
                <div class="flex flex-wrap gap-4 pt-2">
                  <button
                    onClick=${() => onNavigate('stations')}
                    class="btn-electric px-7 py-3.5 rounded-xl text-sm sm:text-base flex items-center gap-2"
                  >
                    <${Icon} name="Compass" className="w-5 h-5" />
                    Explore Stations
                  </button>
                  <button
                    onClick=${() => onNavigate(user ? 'dashboard' : 'register')}
                    class="px-7 py-3.5 rounded-xl text-sm sm:text-base font-semibold bg-slate-900/90 hover:bg-slate-800 text-white border border-slate-700 hover:border-emerald-500/50 transition-all flex items-center gap-2"
                  >
                    <${Icon} name="Zap" className="w-5 h-5 text-emerald-400" />
                    ${user ? 'Go to Dashboard' : 'Get Started'}
                  </button>
                </div>
                <div class="pt-3 flex items-center gap-6 text-xs text-slate-400">
                  <div class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-emerald-400"></span> XGBoost & Random Forest</div>
                  <div class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-cyan-400"></span> Live Availability Alerts</div>
                  <div class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-amber-400"></span> Demo Mode Ready</div>
                </div>
              </div>

              <!-- Smart City EV Illustration + Live Telemetry Mockup -->
              <div class="lg:col-span-6 relative">
                <div class="glass-card rounded-3xl p-6 border border-emerald-500/20 relative overflow-hidden">
                  <div class="absolute -top-24 -right-24 w-64 h-64 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none"></div>
                  <div class="flex items-center justify-between mb-4">
                    <div class="flex items-center gap-2">
                      <span class="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
                      <span class="text-xs font-mono uppercase tracking-wider text-emerald-300">Smart Grid Neural Telemetry</span>
                    </div>
                    <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">Bengaluru Grid</span>
                  </div>

                  <!-- Custom Vector Smart City EV Charging Illustration -->
                  <div class="rounded-2xl bg-slate-950/80 border border-slate-800/90 p-5 mb-4">
                    <svg viewBox="0 0 520 220" class="w-full h-auto" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <defs>
                        <linearGradient id="evGlow" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stop-color="#00e676" stop-opacity="0.4" />
                          <stop offset="100%" stop-color="#06b6d4" stop-opacity="0.05" />
                        </linearGradient>
                      </defs>
                      <!-- City Skyline Silhouette -->
                      <rect x="20" y="65" width="38" height="115" rx="4" fill="#0f172a" stroke="#1e293b" />
                      <rect x="68" y="40" width="46" height="140" rx="4" fill="#111a2e" stroke="#1e293b" />
                      <rect x="124" y="80" width="36" height="100" rx="4" fill="#0f172a" stroke="#1e293b" />
                      <rect x="340" y="50" width="44" height="130" rx="4" fill="#111a2e" stroke="#1e293b" />
                      <rect x="394" y="75" width="42" height="105" rx="4" fill="#0f172a" stroke="#1e293b" />
                      <rect x="446" y="35" width="52" height="145" rx="4" fill="#111a2e" stroke="#1e293b" />
                      <!-- Demand Pulse Curve in Sky -->
                      <path d="M20 55 Q 110 18, 210 42 T 370 25 T 500 45" stroke="#06b6d4" stroke-width="2" stroke-dasharray="5 4" opacity="0.65" />
                      <circle cx="210" cy="42" r="4" fill="#00e676" />
                      <circle cx="370" cy="25" r="4" fill="#06b6d4" />
                      <!-- Road -->
                      <rect x="10" y="180" width="500" height="24" rx="6" fill="#090d16" stroke="#1e293b" />
                      <line x1="30" y1="192" x2="490" y2="192" stroke="#334155" stroke-width="2" stroke-dasharray="14 10" />
                      <!-- Charging Kiosk -->
                      <rect x="180" y="92" width="46" height="88" rx="8" fill="#111a2e" stroke="#10b981" stroke-width="2" />
                      <rect x="189" y="104" width="28" height="24" rx="4" fill="#052e1e" stroke="#00e676" />
                      <path d="M204 108 L198 117 H203 L201 124 L209 114 H204 Z" fill="#00e676" />
                      <!-- Cable -->
                      <path d="M226 134 C252 134, 245 156, 274 156" stroke="#00e676" stroke-width="3" stroke-linecap="round" />
                      <!-- Sleek EV Car -->
                      <path d="M268 166 L282 142 C290 132, 305 128, 338 128 L382 128 C402 128, 418 140, 428 152 L442 158 C448 160, 450 166, 448 172 L268 172 Z" fill="url(#evGlow)" stroke="#10b981" stroke-width="2" />
                      <circle cx="305" cy="174" r="14" fill="#05080f" stroke="#00e676" stroke-width="3" />
                      <circle cx="408" cy="174" r="14" fill="#05080f" stroke="#00e676" stroke-width="3" />
                      <circle cx="305" cy="174" r="5" fill="#06b6d4" />
                      <circle cx="408" cy="174" r="5" fill="#06b6d4" />
                    </svg>
                  </div>

                  <div class="grid grid-cols-3 gap-3">
                    <div class="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                      <div class="text-[11px] text-slate-400">ML Accuracy (R²)</div>
                      <div class="text-lg font-bold text-emerald-400 font-mono">${liveStats.r2}</div>
                    </div>
                    <div class="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                      <div class="text-[11px] text-slate-400">Active Hubs</div>
                      <div class="text-lg font-bold text-white font-mono">${liveStats.totalStations}</div>
                    </div>
                    <div class="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                      <div class="text-[11px] text-slate-400">Open Chargers</div>
                      <div class="text-lg font-bold text-cyan-400 font-mono">${liveStats.availableSlots}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Stats Strip -->
        <section class="border-y border-slate-800/80 bg-charcoal/70 py-8">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div class="glass-card rounded-2xl p-5">
              <div class="text-xs uppercase tracking-wider text-slate-400">Smart City Network</div>
              <div class="text-2xl font-extrabold text-white mt-1">${liveStats.totalStations} Stations</div>
              <div class="text-xs text-emerald-400 mt-1">22 kW AC to 180 kW Ultra-Fast</div>
            </div>
            <div class="glass-card rounded-2xl p-5">
              <div class="text-xs uppercase tracking-wider text-slate-400">Prediction Horizons</div>
              <div class="text-2xl font-extrabold text-emerald-400 mt-1">1h • 6h • 24h • 7d</div>
              <div class="text-xs text-slate-400 mt-1">XGBoost & Random Forest</div>
            </div>
            <div class="glass-card rounded-2xl p-5">
              <div class="text-xs uppercase tracking-wider text-slate-400">Smart Alert Engine</div>
              <div class="text-2xl font-extrabold text-cyan-400 mt-1">Auto Dispatch</div>
              <div class="text-xs text-slate-400 mt-1">In-App, Email & SMS channels</div>
            </div>
            <div class="glass-card rounded-2xl p-5">
              <div class="text-xs uppercase tracking-wider text-slate-400">Reservation Integrity</div>
              <div class="text-2xl font-extrabold text-white mt-1">Zero Overlap</div>
              <div class="text-xs text-emerald-400 mt-1">Conflict guard + waitlist</div>
            </div>
          </div>
        </section>

        <!-- Features Section -->
        <section id="features-section" class="py-20">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div class="text-center max-w-2xl mx-auto mb-14">
              <span class="text-xs font-bold uppercase tracking-widest text-emerald-400">Platform Capabilities</span>
              <h2 class="text-3xl sm:text-4xl font-bold text-white mt-2">Built Like a Next-Gen EV Mobility OS</h2>
              <p class="text-slate-400 mt-3 text-sm sm:text-base">
                Combining spatial station telemetry, conflict-free reservations, automatic availability notifications, and regression-based ML demand forecasting.
              </p>
            </div>
            <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              ${features.map(
                (f) => html`
                  <div key=${f.title} class="glass-card glass-card-hover rounded-2xl p-6">
                    <div class="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-4">
                      <${Icon} name=${f.icon} className="w-5 h-5" />
                    </div>
                    <h3 class="text-lg font-bold text-white mb-2">${f.title}</h3>
                    <p class="text-sm text-slate-400 leading-relaxed">${f.desc}</p>
                  </div>
                `
              )}
            </div>
          </div>
        </section>

        <!-- How It Works -->
        <section class="py-16 bg-charcoal/60 border-y border-slate-800/80">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div class="text-center max-w-xl mx-auto mb-12">
              <span class="text-xs font-bold uppercase tracking-widest text-cyan-400">Workflow</span>
              <h2 class="text-3xl font-bold text-white mt-2">How EV SmartCharge AI Works</h2>
            </div>
            <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              ${steps.map(
                (st) => html`
                  <div key=${st.num} class="glass-card rounded-2xl p-6 relative">
                    <div class="text-3xl font-black text-emerald-500/25 font-mono mb-3">${st.num}</div>
                    <h3 class="text-base font-bold text-white mb-2">${st.title}</h3>
                    <p class="text-sm text-slate-400">${st.desc}</p>
                  </div>
                `
              )}
            </div>
          </div>
        </section>

        <!-- About Us -->
        <section id="about-section" class="py-20">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div class="glass-card rounded-3xl p-8 lg:p-12 grid lg:grid-cols-2 gap-8 items-center">
              <div class="space-y-4">
                <span class="text-xs font-bold uppercase tracking-widest text-emerald-400">About the Project</span>
                <h2 class="text-3xl font-bold text-white">Predictive Analytics for EV Charging Demand in Smart Cities</h2>
                <p class="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Urban EV adoption is accelerating faster than charging infrastructure expansion, causing unpredictable station queues during evening commutes. EV SmartCharge AI solves this by pairing machine-learning demand forecasting (XGBoost & Random Forest) with live bay availability tracking and automated driver notifications.
                </p>
                <${SimulationBanner} text="Includes a full Admin IoT Simulator and a clearly labelled synthetic 120-day hourly dataset for reproducible academic evaluation." />
              </div>
              <div class="grid grid-cols-2 gap-4">
                <div class="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
                  <div class="text-xs text-slate-400">Backend & API</div>
                  <div class="text-base font-bold text-white mt-1">Python + FastAPI</div>
                  <div class="text-xs text-emerald-400 mt-1">JWT Auth & SQLAlchemy</div>
                </div>
                <div class="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
                  <div class="text-xs text-slate-400">ML Engine</div>
                  <div class="text-base font-bold text-white mt-1">Scikit-Learn + XGBoost</div>
                  <div class="text-xs text-cyan-400 mt-1">MAE, RMSE & R² Evaluated</div>
                </div>
                <div class="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
                  <div class="text-xs text-slate-400">Frontend UI</div>
                  <div class="text-base font-bold text-white mt-1">React + Tailwind CSS</div>
                  <div class="text-xs text-emerald-400 mt-1">Chart.js & Leaflet Maps</div>
                </div>
                <div class="rounded-2xl bg-slate-900/90 border border-slate-800 p-5">
                  <div class="text-xs text-slate-400">Database</div>
                  <div class="text-base font-bold text-white mt-1">Relational 8-Table Schema</div>
                  <div class="text-xs text-cyan-400 mt-1">SQLite / MySQL / PostgreSQL</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Footer -->
        <footer class="mt-auto border-t border-slate-800/80 bg-charcoal py-10">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <${BrandLogo} />
            <p class="text-xs text-slate-400 text-center">
              EV SmartCharge AI — Predict. Locate. Charge. Stay Ahead. | Academic Smart City EV Analytics Platform
            </p>
            <div class="flex gap-4 text-xs text-slate-400">
              <button onClick=${() => onNavigate('stations')} class="hover:text-emerald-400">Stations</button>
              <button onClick=${() => onNavigate('predictions')} class="hover:text-emerald-400">ML Forecast</button>
              <button onClick=${() => onNavigate('login')} class="hover:text-emerald-400">Login</button>
            </div>
          </div>
        </footer>
      </div>
    `;
  }

  function LoginPage({ onLoginSuccess, onNavigate, addToast }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const submit = async (e) => {
      e.preventDefault();
      setError('');
      if (!email.trim() || !password) {
        setError('Please enter both email address and password.');
        return;
      }
      setLoading(true);
      try {
        const res = await window.EVApi.login({ email: email.trim(), password });
        onLoginSuccess(res.access_token, res.user);
        addToast(`Welcome back, ${res.user.full_name}!`, 'success');
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    const quickFill = (demoEmail, demoPwd) => {
      setEmail(demoEmail);
      setPassword(demoPwd);
      setError('');
    };

    return html`
      <div class="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 ev-grid-bg">
        <div class="glass-card rounded-3xl max-w-md w-full p-7 sm:p-8 animate-fade-up">
          <div class="text-center mb-6">
            <div class="inline-flex justify-center mb-3"><${BrandLogo} compact=${true} /></div>
            <h2 class="text-2xl font-bold text-white">Sign In to EV SmartCharge AI</h2>
            <p class="text-xs text-slate-400 mt-1">Access real-time station alerts, bookings, and ML forecasts</p>
          </div>

          ${error &&
          html`
            <div class="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
              <${Icon} name="AlertTriangle" className="w-4 h-4 text-rose-400 shrink-0" />
              <span>${error}</span>
            </div>
          `}

          <form onSubmit=${submit} class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1.5">Email Address</label>
              <input
                type="email"
                value=${email}
                onInput=${(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
              <input
                type="password"
                value=${password}
                onInput=${(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white"
              />
            </div>
            <button type="submit" disabled=${loading} class="w-full btn-electric py-3 rounded-xl text-sm">
              ${loading ? 'Authenticating...' : 'Login to Dashboard'}
            </button>
          </form>

          <div class="mt-6 pt-5 border-t border-slate-800 space-y-2.5">
            <div class="text-[11px] uppercase tracking-wider text-slate-400 font-semibold text-center">
              Quick Demo Credentials
            </div>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick=${() => quickFill('aarav@evsmartcharge.ai', 'User@123')}
                class="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 text-left"
              >
                <div class="font-semibold text-emerald-400">EV Driver Demo</div>
                <div class="text-[10px] text-slate-400 truncate">aarav@evsmartcharge.ai</div>
              </button>
              <button
                type="button"
                onClick=${() => quickFill('admin@evsmartcharge.ai', 'Admin@123')}
                class="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 text-left"
              >
                <div class="font-semibold text-cyan-400">Admin Simulator</div>
                <div class="text-[10px] text-slate-400 truncate">admin@evsmartcharge.ai</div>
              </button>
            </div>
          </div>

          <p class="mt-5 text-center text-xs text-slate-400">
            New EV driver?
            <button onClick=${() => onNavigate('register')} class="text-emerald-400 font-semibold hover:underline ml-1">
              Create an account
            </button>
          </p>
        </div>
      </div>
    `;
  }

  function RegisterPage({ onLoginSuccess, onNavigate, addToast }) {
    const [form, setForm] = useState({
      full_name: '',
      email: '',
      mobile_number: '',
      password: '',
      confirm_password: '',
      city: 'Bengaluru',
      ev_model: 'Tata Nexon EV',
    });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const update = (field, val) => setForm((prev) => ({ ...prev, [field]: val }));

    const submit = async (e) => {
      e.preventDefault();
      setError('');
      if (form.password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (form.password !== form.confirm_password) {
        setError('Passwords do not match.');
        return;
      }
      setLoading(true);
      try {
        const res = await window.EVApi.register(form);
        onLoginSuccess(res.access_token, res.user);
        addToast('Account created! Welcome to EV SmartCharge AI.', 'success');
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    return html`
      <div class="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 py-10 ev-grid-bg">
        <div class="glass-card rounded-3xl max-w-lg w-full p-7 sm:p-8 animate-fade-up">
          <div class="text-center mb-6">
            <h2 class="text-2xl font-bold text-white">Create Your EV Driver Account</h2>
            <p class="text-xs text-slate-400 mt-1">Register to reserve bays, get availability alerts & view smart demand</p>
          </div>

          ${error &&
          html`
            <div class="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
              <${Icon} name="AlertTriangle" className="w-4 h-4 text-rose-400 shrink-0" />
              <span>${error}</span>
            </div>
          `}

          <form onSubmit=${submit} class="grid sm:grid-cols-2 gap-4">
            <div class="sm:col-span-2">
              <label class="block text-xs font-semibold text-slate-300 mb-1">Full Name</label>
              <input
                type="text"
                required
                value=${form.full_name}
                onInput=${(e) => update('full_name', e.target.value)}
                placeholder="e.g. Rohan Verma"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">Email Address</label>
              <input
                type="email"
                required
                value=${form.email}
                onInput=${(e) => update('email', e.target.value)}
                placeholder="rohan@example.com"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">Mobile Number</label>
              <input
                type="tel"
                required
                value=${form.mobile_number}
                onInput=${(e) => update('mobile_number', e.target.value)}
                placeholder="+919876543210"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">City</label>
              <input
                type="text"
                required
                value=${form.city}
                onInput=${(e) => update('city', e.target.value)}
                placeholder="Bengaluru"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">EV Model</label>
              <select
                value=${form.ev_model}
                onChange=${(e) => update('ev_model', e.target.value)}
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white"
              >
                <option value="Tata Nexon EV">Tata Nexon EV</option>
                <option value="MG ZS EV">MG ZS EV</option>
                <option value="Hyundai IONIQ 5">Hyundai IONIQ 5</option>
                <option value="BYD Atto 3">BYD Atto 3</option>
                <option value="Mahindra XUV400">Mahindra XUV400</option>
                <option value="Tesla Model 3">Tesla Model 3</option>
                <option value="Ola S1 Pro / Ather 450X">Ola S1 Pro / Ather 450X</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">Password</label>
              <input
                type="password"
                required
                minLength="6"
                value=${form.password}
                onInput=${(e) => update('password', e.target.value)}
                placeholder="Min 6 characters"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">Confirm Password</label>
              <input
                type="password"
                required
                value=${form.confirm_password}
                onInput=${(e) => update('confirm_password', e.target.value)}
                placeholder="Re-enter password"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white"
              />
            </div>

            <div class="sm:col-span-2 pt-2">
              <button type="submit" disabled=${loading} class="w-full btn-electric py-3 rounded-xl text-sm">
                ${loading ? 'Creating Account...' : 'Register & Start Charging'}
              </button>
            </div>
          </form>

          <p class="mt-5 text-center text-xs text-slate-400">
            Already registered?
            <button onClick=${() => onNavigate('login')} class="text-emerald-400 font-semibold hover:underline ml-1">
              Sign in here
            </button>
          </p>
        </div>
      </div>
    `;
  }

  window.EVPublicPages = {
    PublicNavbar,
    LandingPage,
    LoginPage,
    RegisterPage,
  };
})();
