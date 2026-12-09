(function () {
  const html = htm.bind(React.createElement);
  const { useEffect, useRef, useState } = React;

  function Icon({ name, className = 'w-4 h-4' }) {
    const ref = useRef(null);
    useEffect(() => {
      if (!ref.current || !window.lucide) return;
      const iconDef = window.lucide.icons && window.lucide.icons[name];
      if (!iconDef) return;
      ref.current.innerHTML = '';
      const svg = window.lucide.createElement(iconDef);
      svg.setAttribute('class', className);
      ref.current.appendChild(svg);
    }, [name, className]);
    return html`<span ref=${ref} class="inline-flex items-center justify-center shrink-0"></span>`;
  }

  function BrandLogo({ compact = false }) {
    return html`
      <div class="flex items-center gap-2.5 select-none">
        <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/25">
          <svg viewBox="0 0 24 24" class="w-5 h-5 text-slate-950" fill="currentColor">
            <path d="M13 2L4.5 13.5H11L10 22L19.5 10.5H13L13 2Z" />
          </svg>
        </div>
        ${!compact &&
        html`
          <div class="leading-tight">
            <div class="font-bold text-white tracking-tight text-base">
              EV <span class="text-emerald-400">SmartCharge</span> AI
            </div>
            <div class="text-[10px] uppercase tracking-widest text-slate-400">
              Predict • Locate • Charge
            </div>
          </div>
        `}
      </div>
    `;
  }

  function LoadingSpinner({ label = 'Loading data...' }) {
    return html`
      <div class="flex flex-col items-center justify-center py-14 gap-3 text-slate-400">
        <div class="w-9 h-9 rounded-full border-4 border-emerald-500/25 border-t-emerald-400 animate-spin"></div>
        <span class="text-xs uppercase tracking-wider font-medium">${label}</span>
      </div>
    `;
  }

  function StatusBadge({ status }) {
    const s = (status || '').toLowerCase();
    let cls = 'bg-slate-700/60 text-slate-300 border-slate-600/60';
    let dot = 'bg-slate-400';
    if (s === 'available' || s === 'confirmed' || s === 'operational' || s === 'completed' || s === 'notified') {
      cls = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
      dot = 'bg-emerald-400';
    } else if (s === 'occupied' || s === 'cancelled' || s === 'high') {
      cls = 'bg-rose-500/15 text-rose-300 border-rose-500/35';
      dot = 'bg-rose-400';
    } else if (s === 'reserved' || s === 'waiting' || s === 'moderate' || s === 'active') {
      cls = 'bg-amber-500/15 text-amber-300 border-amber-500/35';
      dot = 'bg-amber-400';
    } else if (s === 'offline') {
      cls = 'bg-slate-600/25 text-slate-400 border-slate-500/40';
      dot = 'bg-slate-500';
    }
    return html`
      <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}">
        <span class="w-1.5 h-1.5 rounded-full ${dot}"></span>
        <span class="capitalize">${status}</span>
      </span>
    `;
  }

  function SimulationBanner({ text }) {
    return html`
      <div class="flex items-start gap-2.5 px-4 py-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-cyan-200 text-xs">
        <${Icon} name="Cpu" className="w-4 h-4 text-cyan-400 mt-0.5" />
        <div>
          <span class="font-semibold text-cyan-300">Demonstration Mode Active: </span>
          <span>${text || 'Station telemetry & demand datasets are simulated for academic demonstration. Admin simulator controls live slot transitions.'}</span>
        </div>
      </div>
    `;
  }

  function ChartCanvas({ type, data, options, height = 260 }) {
    const canvasRef = useRef(null);
    const chartRef = useRef(null);

    useEffect(() => {
      if (!canvasRef.current || !window.Chart) return;
      if (chartRef.current) {
        chartRef.current.destroy();
      }
      const ctx = canvasRef.current.getContext('2d');
      chartRef.current = new window.Chart(ctx, {
        type,
        data,
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              labels: { color: '#cbd5e1', font: { size: 11 } },
            },
            tooltip: {
              backgroundColor: '#0f172a',
              titleColor: '#f8fafc',
              bodyColor: '#cbd5e1',
              borderColor: 'rgba(16, 185, 129, 0.4)',
              borderWidth: 1,
            },
          },
          scales:
            type === 'doughnut' || type === 'pie'
              ? {}
              : {
                  x: {
                    ticks: { color: '#94a3b8', maxRotation: 40, font: { size: 10 } },
                    grid: { color: 'rgba(148, 163, 184, 0.08)' },
                  },
                  y: {
                    ticks: { color: '#94a3b8', font: { size: 10 } },
                    grid: { color: 'rgba(148, 163, 184, 0.08)' },
                  },
                },
          ...(options || {}),
        },
      });
      return () => {
        if (chartRef.current) {
          chartRef.current.destroy();
          chartRef.current = null;
        }
      };
    }, [type, JSON.stringify(data), JSON.stringify(options)]);

    return html`
      <div style=${{ height: `${height}px`, position: 'relative' }}>
        <canvas ref=${canvasRef}></canvas>
      </div>
    `;
  }

  function ToastContainer({ toasts, onDismiss }) {
    if (!toasts.length) return null;
    return html`
      <div class="fixed bottom-5 right-5 z-[9999] flex flex-col gap-2.5 max-w-sm w-full px-4 sm:px-0">
        ${toasts.map((t) => {
          const border =
            t.type === 'error'
              ? 'border-rose-500/50 bg-rose-950/90 text-rose-100'
              : t.type === 'warning'
              ? 'border-amber-500/50 bg-amber-950/90 text-amber-100'
              : 'border-emerald-500/50 bg-slate-900/95 text-emerald-100';
          return html`
            <div key=${t.id} class="animate-fade-up rounded-xl border p-3.5 shadow-2xl backdrop-blur-md flex items-start gap-3 ${border}">
              <${Icon}
                name=${t.type === 'error' ? 'AlertTriangle' : t.type === 'warning' ? 'BellRing' : 'CheckCircle2'}
                className="w-5 h-5 shrink-0 mt-0.5"
              />
              <div class="flex-1 text-sm leading-snug">${t.message}</div>
              <button onClick=${() => onDismiss(t.id)} class="text-slate-400 hover:text-white">
                <${Icon} name="X" className="w-4 h-4" />
              </button>
            </div>
          `;
        })}
      </div>
    `;
  }

  function StationAvailabilityModal({ station, user, onClose, onNavigate, addToast, onSubscribed }) {
    const [loading, setLoading] = useState(true);
    const [checkData, setCheckData] = useState(null);
    const [notifyInApp, setNotifyInApp] = useState(true);
    const [notifyEmail, setNotifyEmail] = useState(true);
    const [notifySms, setNotifySms] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [done, setDone] = useState(false);

    useEffect(() => {
      if (!station) return;
      setLoading(true);
      window.EVApi.checkAvailability(station.id)
        .then((res) => {
          setCheckData(res);
          setDone(res.user_already_subscribed);
        })
        .catch((err) => addToast(err.message, 'error'))
        .finally(() => setLoading(false));
    }, [station && station.id]);

    if (!station) return null;

    const handleSubscribe = async () => {
      if (!user) {
        addToast('Please login or register to subscribe for availability alerts.', 'warning');
        onNavigate('login');
        onClose();
        return;
      }
      setSubmitting(true);
      try {
        await window.EVApi.requestNotification({
          station_id: station.id,
          request_type: 'availability_alert',
          notify_in_app: notifyInApp,
          notify_email: notifyEmail,
          notify_sms: notifySms,
        });
        setDone(true);
        addToast(`Alert saved! You will be notified as soon as a slot opens at ${station.name}.`, 'success');
        if (onSubscribed) onSubscribed();
      } catch (err) {
        addToast(err.message, 'error');
      } finally {
        setSubmitting(false);
      }
    };

    return html`
      <div class="fixed inset-0 z-[9000] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
        <div class="glass-card rounded-2xl max-w-lg w-full p-6 animate-fade-up border border-slate-700">
          <div class="flex items-start justify-between gap-4 mb-4">
            <div>
              <span class="text-xs uppercase tracking-widest text-emerald-400 font-semibold">Live Availability Check</span>
              <h3 class="text-xl font-bold text-white mt-0.5">${station.name}</h3>
              <p class="text-xs text-slate-400 mt-0.5">${station.location}</p>
            </div>
            <button onClick=${onClose} class="p-1.5 rounded-lg bg-slate-800/80 text-slate-400 hover:text-white">
              <${Icon} name="X" className="w-4 h-4" />
            </button>
          </div>

          ${loading
            ? html`<${LoadingSpinner} label="Checking real-time bay telemetry..." />`
            : checkData &&
              html`
                <div class="space-y-4">
                  <div class="grid grid-cols-3 gap-2.5 text-center">
                    <div class="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                      <div class="text-xs text-slate-400">Available</div>
                      <div class="text-xl font-bold text-emerald-400">${checkData.available_slots}</div>
                    </div>
                    <div class="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                      <div class="text-xs text-slate-400">Occupied</div>
                      <div class="text-xl font-bold text-rose-400">${checkData.occupied_slots}</div>
                    </div>
                    <div class="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
                      <div class="text-xs text-slate-400">Total Bays</div>
                      <div class="text-xl font-bold text-slate-100">${checkData.total_slots}</div>
                    </div>
                  </div>

                  ${checkData.has_available
                    ? html`
                        <div class="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-start gap-3">
                          <${Icon} name="CheckCircle2" className="w-6 h-6 text-emerald-400 shrink-0" />
                          <div>
                            <div class="font-bold text-emerald-300 text-base">${checkData.message}</div>
                            <p class="text-xs text-emerald-100/80 mt-1">
                              You can reserve a slot right now or navigate directly to this station.
                            </p>
                          </div>
                        </div>
                        <div class="flex gap-3 pt-1">
                          <button
                            onClick=${() => {
                              onClose();
                              onNavigate(user ? 'reservations' : 'login', { stationId: station.id });
                            }}
                            class="flex-1 btn-electric py-2.5 px-4 rounded-xl text-sm flex items-center justify-center gap-2"
                          >
                            <${Icon} name="CalendarCheck" className="w-4 h-4" />
                            Reserve Charging Slot
                          </button>
                          <a
                            href=${`https://www.openstreetmap.org/directions?to=${station.latitude},${station.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium flex items-center gap-2"
                          >
                            <${Icon} name="Navigation" className="w-4 h-4" />
                            Navigate
                          </a>
                        </div>
                      `
                    : html`
                        <div class="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-start gap-3">
                          <${Icon} name="AlertCircle" className="w-6 h-6 text-rose-400 shrink-0" />
                          <div>
                            <div class="font-bold text-rose-300 text-base">${checkData.message}</div>
                            <p class="text-xs text-rose-100/80 mt-1">
                              Subscribe below and EV SmartCharge AI will monitor this station and alert you automatically the moment a charger becomes free.
                            </p>
                          </div>
                        </div>

                        ${done
                          ? html`
                              <div class="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-sm flex items-center gap-2.5">
                                <${Icon} name="BellRing" className="w-5 h-5 text-emerald-400" />
                                <span>You are on the notification waiting list for this station!</span>
                              </div>
                            `
                          : html`
                              <div class="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                                <div class="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                  Alert Delivery Channels
                                </div>
                                <label class="flex items-center justify-between text-sm text-slate-200 cursor-pointer">
                                  <span>In-App Real-Time Alert (Live)</span>
                                  <input
                                    type="checkbox"
                                    checked=${notifyInApp}
                                    onChange=${(e) => setNotifyInApp(e.target.checked)}
                                    class="accent-emerald-500 w-4 h-4"
                                  />
                                </label>
                                <label class="flex items-center justify-between text-sm text-slate-200 cursor-pointer">
                                  <span>Email Notification <span class="text-xs text-cyan-400">(Demo / SMTP)</span></span>
                                  <input
                                    type="checkbox"
                                    checked=${notifyEmail}
                                    onChange=${(e) => setNotifyEmail(e.target.checked)}
                                    class="accent-emerald-500 w-4 h-4"
                                  />
                                </label>
                                <label class="flex items-center justify-between text-sm text-slate-200 cursor-pointer">
                                  <span>SMS Alert <span class="text-xs text-cyan-400">(Demo / Twilio)</span></span>
                                  <input
                                    type="checkbox"
                                    checked=${notifySms}
                                    onChange=${(e) => setNotifySms(e.target.checked)}
                                    class="accent-emerald-500 w-4 h-4"
                                  />
                                </label>
                                <button
                                  onClick=${handleSubscribe}
                                  disabled=${submitting}
                                  class="w-full btn-electric py-2.5 px-4 rounded-xl text-sm flex items-center justify-center gap-2 mt-2"
                                >
                                  <${Icon} name="BellPlus" className="w-4 h-4" />
                                  ${submitting ? 'Saving Request...' : 'Notify Me When Available'}
                                </button>
                              </div>
                            `}
                      `}
                </div>
              `}
        </div>
      </div>
    `;
  }

  window.EVComponents = {
    html,
    Icon,
    BrandLogo,
    LoadingSpinner,
    StatusBadge,
    SimulationBanner,
    ChartCanvas,
    ToastContainer,
    StationAvailabilityModal,
  };
})();
