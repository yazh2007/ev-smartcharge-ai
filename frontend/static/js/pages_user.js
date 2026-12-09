(function () {
  const {
    html,
    Icon,
    LoadingSpinner,
    StatusBadge,
    SimulationBanner,
    ChartCanvas,
    StationAvailabilityModal,
  } = window.EVComponents;
  const { useState, useEffect, useRef, useMemo } = React;

  function UserDashboardPage({ user, onNavigate, addToast, onRefreshUnread }) {
    const [summary, setSummary] = useState(null);
    const [forecast, setForecast] = useState(null);
    const [loading, setLoading] = useState(true);

    const load = () => {
      setLoading(true);
      Promise.all([
        window.EVApi.dashboardSummary(),
        window.EVApi.getForecast({ horizon: 'next_24h', model_type: 'xgboost' }).catch(() => null),
      ])
        .then(([dash, fc]) => {
          setSummary(dash);
          setForecast(fc);
          if (onRefreshUnread) onRefreshUnread();
        })
        .catch((err) => addToast(err.message, 'error'))
        .finally(() => setLoading(false));
    };

    useEffect(() => {
      load();
    }, []);

    if (loading) return html`<${LoadingSpinner} label="Loading personalized EV dashboard..." />`;
    if (!summary) return null;

    const m = summary.metrics;
    const forecastChartData = forecast
      ? {
          labels: forecast.hourly_forecast.slice(0, 12).map((p) => p.label),
          datasets: [
            {
              label: 'Predicted Demand (kWh)',
              data: forecast.hourly_forecast.slice(0, 12).map((p) => p.predicted_demand_kwh),
              borderColor: '#00e676',
              backgroundColor: 'rgba(0, 230, 118, 0.14)',
              fill: true,
              tension: 0.35,
            },
          ],
        }
      : null;

    return html`
      <div class="space-y-6 animate-fade-up">
        <!-- Welcome Banner -->
        <div class="glass-card rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-emerald-500/20">
          <div>
            <div class="text-xs uppercase tracking-widest text-emerald-400 font-semibold">EV Driver Command Center</div>
            <h1 class="text-2xl sm:text-3xl font-bold text-white mt-1">
              Welcome back, ${summary.user.full_name}
            </h1>
            <p class="text-sm text-slate-400 mt-1">
              Vehicle: <span class="text-slate-200 font-medium">${summary.user.ev_model}</span> • City:
              <span class="text-slate-200 font-medium"> ${summary.user.city}</span> • Total Charged:
              <span class="text-emerald-400 font-semibold"> ${m.user_total_energy_kwh} kWh</span>
            </p>
          </div>
          <div class="flex flex-wrap gap-2.5">
            <button
              onClick=${() => onNavigate('stations')}
              class="btn-electric px-4 py-2.5 rounded-xl text-xs sm:text-sm flex items-center gap-2"
            >
              <${Icon} name="MapPin" className="w-4 h-4" />
              Find Charging Stations
            </button>
            <button
              onClick=${() => onNavigate('predictions')}
              class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs sm:text-sm font-semibold flex items-center gap-2"
            >
              <${Icon} name="BrainCircuit" className="w-4 h-4 text-cyan-400" />
              ML Demand Forecast
            </button>
          </div>
        </div>

        <${SimulationBanner} />

        <!-- KPI Cards -->
        <div class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <div class="glass-card rounded-2xl p-4">
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>Nearby Stations</span>
              <${Icon} name="Building2" className="w-4 h-4 text-cyan-400" />
            </div>
            <div class="text-2xl font-extrabold text-white mt-2 font-mono">${m.total_stations}</div>
            <div class="text-[11px] text-slate-400 mt-1">City smart hubs</div>
          </div>

          <div class="glass-card rounded-2xl p-4 border-emerald-500/20">
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>Available Chargers</span>
              <span class="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
            </div>
            <div class="text-2xl font-extrabold text-emerald-400 mt-2 font-mono">${m.available_chargers}</div>
            <div class="text-[11px] text-emerald-300/80 mt-1">Ready to plug in</div>
          </div>

          <div class="glass-card rounded-2xl p-4 border-rose-500/20">
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>Occupied Chargers</span>
              <span class="w-2.5 h-2.5 rounded-full bg-rose-400"></span>
            </div>
            <div class="text-2xl font-extrabold text-rose-400 mt-2 font-mono">${m.occupied_chargers}</div>
            <div class="text-[11px] text-rose-300/80 mt-1">Currently charging</div>
          </div>

          <div class="glass-card rounded-2xl p-4">
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>Offline Chargers</span>
              <span class="w-2.5 h-2.5 rounded-full bg-slate-500"></span>
            </div>
            <div class="text-2xl font-extrabold text-slate-300 mt-2 font-mono">${m.offline_chargers}</div>
            <div class="text-[11px] text-slate-400 mt-1">Maintenance / offline</div>
          </div>

          <div class="glass-card rounded-2xl p-4">
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>Current Demand</span>
              <${Icon} name="Activity" className="w-4 h-4 text-amber-400" />
            </div>
            <div class="text-2xl font-extrabold text-white mt-2 font-mono">${m.current_demand_kw} kW</div>
            <div class="mt-1 flex items-center gap-1.5">
              <${StatusBadge} status=${m.current_demand_level} />
              <span class="text-[11px] text-slate-400">${m.utilization_pct}% load</span>
            </div>
          </div>

          <div class="glass-card rounded-2xl p-4 cursor-pointer glass-card-hover" onClick=${() => onNavigate('notifications')}>
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>Unread Alerts</span>
              <${Icon} name="BellRing" className="w-4 h-4 text-emerald-400" />
            </div>
            <div class="text-2xl font-extrabold text-cyan-400 mt-2 font-mono">${m.unread_notifications}</div>
            <div class="text-[11px] text-slate-400 mt-1">${m.active_waitlist_count} active waitlist(s)</div>
          </div>
        </div>

        <!-- Middle Grid: Mini Demand Forecast & Upcoming Reservations -->
        <div class="grid lg:grid-cols-12 gap-6">
          <div class="lg:col-span-7 glass-card rounded-2xl p-5">
            <div class="flex items-center justify-between mb-4">
              <div>
                <h3 class="text-base font-bold text-white">Next 12-Hour Smart City Demand Forecast</h3>
                <p class="text-xs text-slate-400">XGBoost Regression prediction across city charging hubs</p>
              </div>
              <button onClick=${() => onNavigate('predictions')} class="text-xs text-emerald-400 hover:underline font-semibold">
                Full Analytics →
              </button>
            </div>
            ${forecastChartData
              ? html`<${ChartCanvas} type="line" data=${forecastChartData} height=${230} />`
              : html`<div class="text-xs text-slate-400 py-10 text-center">Forecast chart unavailable</div>`}
          </div>

          <div class="lg:col-span-5 glass-card rounded-2xl p-5 flex flex-col">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-base font-bold text-white">Upcoming Reservations</h3>
              <button onClick=${() => onNavigate('reservations')} class="text-xs text-emerald-400 hover:underline font-semibold">
                Manage →
              </button>
            </div>
            ${summary.upcoming_reservations.length === 0
              ? html`
                  <div class="flex-1 flex flex-col items-center justify-center text-center py-8 text-slate-400">
                    <${Icon} name="Calendar" className="w-8 h-8 text-slate-600 mb-2" />
                    <p class="text-sm">No upcoming reservations yet.</p>
                    <button onClick=${() => onNavigate('reservations')} class="mt-3 text-xs text-emerald-400 font-semibold hover:underline">
                      Book a Charging Slot
                    </button>
                  </div>
                `
              : html`
                  <div class="space-y-3">
                    ${summary.upcoming_reservations.map(
                      (r) => html`
                        <div key=${r.id} class="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-3">
                          <div>
                            <div class="text-sm font-semibold text-white">${r.station_name}</div>
                            <div class="text-xs text-slate-400 mt-0.5">
                              Slot <span class="font-mono text-emerald-400">${r.slot_code}</span> • ${r.reservation_date} • ${r.time_slot}
                            </div>
                          </div>
                          <${StatusBadge} status=${r.status} />
                        </div>
                      `
                    )}
                  </div>
                `}
          </div>
        </div>

        <!-- Recent Notifications -->
        <div class="glass-card rounded-2xl p-5">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-base font-bold text-white">Recent Notifications & Availability Alerts</h3>
            <button onClick=${() => onNavigate('notifications')} class="text-xs text-emerald-400 hover:underline font-semibold">
              Open Notification Centre →
            </button>
          </div>
          ${summary.recent_notifications.length === 0
            ? html`<p class="text-sm text-slate-400">No notifications yet.</p>`
            : html`
                <div class="grid md:grid-cols-2 gap-3">
                  ${summary.recent_notifications.map(
                    (n) => html`
                      <div
                        key=${n.id}
                        class="p-3.5 rounded-xl border ${n.is_read
                          ? 'bg-slate-900/60 border-slate-800'
                          : 'bg-emerald-500/10 border-emerald-500/35'}"
                      >
                        <div class="flex items-center justify-between gap-2 mb-1">
                          <span class="text-xs font-bold text-white">${n.title}</span>
                          ${!n.is_read && html`<span class="w-2 h-2 rounded-full bg-emerald-400"></span>`}
                        </div>
                        <p class="text-xs text-slate-300 whitespace-pre-line line-clamp-3">${n.message}</p>
                      </div>
                    `
                  )}
                </div>
              `}
        </div>
      </div>
    `;
  }

  function StationFinderPage({ user, onNavigate, addToast }) {
    const [stations, setStations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [city, setCity] = useState('all');
    const [connector, setConnector] = useState('all');
    const [speedTier, setSpeedTier] = useState('all');
    const [availability, setAvailability] = useState('all');
    const [selectedStation, setSelectedStation] = useState(null);
    const [availModalStation, setAvailModalStation] = useState(null);

    const mapElRef = useRef(null);
    const mapInstanceRef = useRef(null);
    const markersLayerRef = useRef(null);

    const fetchStations = () => {
      setLoading(true);
      window.EVApi.getStations({ search, city, connector, speed_tier: speedTier, availability })
        .then((data) => {
          setStations(data);
          if (selectedStation) {
            const updated = data.find((s) => s.id === selectedStation.id);
            if (updated) setSelectedStation(updated);
          } else if (data.length > 0) {
            setSelectedStation(data[0]);
          }
        })
        .catch((err) => addToast(err.message, 'error'))
        .finally(() => setLoading(false));
    };

    useEffect(() => {
      fetchStations();
    }, [city, connector, speedTier, availability]);

    // Initialize Leaflet map
    useEffect(() => {
      if (!mapElRef.current || !window.L) return;
      if (!mapInstanceRef.current) {
        const map = window.L.map(mapElRef.current, { zoomControl: true }).setView([12.9716, 77.6245], 11);
        window.L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
          attribution: '&copy; OpenStreetMap &copy; CARTO',
          maxZoom: 19,
        }).addTo(map);
        markersLayerRef.current = window.L.layerGroup().addTo(map);
        mapInstanceRef.current = map;
      }
      return () => {};
    }, []);

    // Update map markers when stations change
    useEffect(() => {
      const map = mapInstanceRef.current;
      const layer = markersLayerRef.current;
      if (!map || !layer || !window.L) return;
      layer.clearLayers();

      stations.forEach((st) => {
        const colorClass =
          st.status_color === 'green'
            ? 'ev-marker-green'
            : st.status_color === 'red'
            ? 'ev-marker-red'
            : 'ev-marker-gray';

        const icon = window.L.divIcon({
          className: '',
          html: `<div class="ev-marker-pin ${colorClass}" style="width:30px;height:30px;">${st.available_slots}</div>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });

        const marker = window.L.marker([st.latitude, st.longitude], { icon });
        marker.bindPopup(`
          <div style="min-width:190px;">
            <div style="font-weight:700;font-size:13px;margin-bottom:3px;">${st.name}</div>
            <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">${st.location}</div>
            <div style="font-size:12px;">
              Status: <strong>${st.availability_status}</strong> (${st.available_slots}/${st.total_slots} free)<br/>
              Speed: ${st.charging_speed_kw} kW (${st.charging_speed_tier})<br/>
              Cost: ₹${st.cost_per_kwh}/kWh
            </div>
          </div>
        `);
        marker.on('click', () => setSelectedStation(st));
        marker.addTo(layer);
      });
    }, [stations]);

    useEffect(() => {
      return () => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove();
          mapInstanceRef.current = null;
        }
      };
    }, []);

    const focusOnMap = (st) => {
      setSelectedStation(st);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.setView([st.latitude, st.longitude], 13, { animate: true });
      }
    };

    return html`
      <div class="space-y-6 animate-fade-up">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 class="text-2xl font-bold text-white">EV Charging Station Finder</h1>
            <p class="text-xs sm:text-sm text-slate-400">
              Interactive Smart City map & real-time slot telemetry (Green = Available, Red = Occupied, Gray = Offline)
            </p>
          </div>
          <div class="flex items-center gap-3 text-xs">
            <span class="inline-flex items-center gap-1.5 text-emerald-300"><span class="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>Available</span>
            <span class="inline-flex items-center gap-1.5 text-rose-300"><span class="w-2.5 h-2.5 rounded-full bg-rose-500"></span>Occupied</span>
            <span class="inline-flex items-center gap-1.5 text-slate-400"><span class="w-2.5 h-2.5 rounded-full bg-slate-500"></span>Offline</span>
          </div>
        </div>

        <!-- Search & Filter Bar -->
        <div class="glass-card rounded-2xl p-4 grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div class="lg:col-span-2 flex gap-2">
            <input
              type="text"
              value=${search}
              onInput=${(e) => setSearch(e.target.value)}
              onKeyDown=${(e) => e.key === 'Enter' && fetchStations()}
              placeholder="Search station, street, or connector..."
              class="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
            <button onClick=${fetchStations} class="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/30">
              Search
            </button>
          </div>

          <select
            value=${city}
            onChange=${(e) => setCity(e.target.value)}
            class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200 focus:outline-none"
          >
            <option value="all">All Locations</option>
            <option value="Bengaluru">Bengaluru</option>
          </select>

          <select
            value=${connector}
            onChange=${(e) => setConnector(e.target.value)}
            class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200 focus:outline-none"
          >
            <option value="all">All Connectors</option>
            <option value="CCS2">CCS2</option>
            <option value="Type 2">Type 2</option>
            <option value="CHAdeMO">CHAdeMO</option>
            <option value="GB/T">GB/T</option>
          </select>

          <select
            value=${speedTier}
            onChange=${(e) => setSpeedTier(e.target.value)}
            class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200 focus:outline-none"
          >
            <option value="all">All Speeds</option>
            <option value="Ultra-Fast">Ultra-Fast (120-180 kW)</option>
            <option value="Fast DC">Fast DC (60-90 kW)</option>
            <option value="Standard AC">Standard AC (22 kW)</option>
          </select>

          <select
            value=${availability}
            onChange=${(e) => setAvailability(e.target.value)}
            class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-200 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="Available">Available Only</option>
            <option value="Occupied">Occupied Only</option>
            <option value="Offline">Offline Only</option>
          </select>
        </div>

        <!-- Map + Selected Station Detail -->
        <div class="grid lg:grid-cols-12 gap-6">
          <div class="lg:col-span-7 glass-card rounded-2xl overflow-hidden border border-slate-800">
            <div ref=${mapElRef} class="w-full h-[380px] sm:h-[430px] z-0"></div>
          </div>

          <div class="lg:col-span-5 glass-card rounded-2xl p-5 flex flex-col justify-between">
            ${selectedStation
              ? html`
                  <div class="space-y-4">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <div class="text-xs font-mono text-cyan-400">
                          ${selectedStation.distance_km != null ? `${selectedStation.distance_km} km away` : selectedStation.city} • ${selectedStation.charging_speed_tier}
                        </div>
                        <h3 class="text-xl font-bold text-white mt-0.5">${selectedStation.name}</h3>
                        <p class="text-xs text-slate-400 mt-1">${selectedStation.location}</p>
                      </div>
                      <${StatusBadge} status=${selectedStation.availability_status} />
                    </div>

                    <div class="grid grid-cols-3 gap-2.5 text-center">
                      <div class="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5">
                        <div class="text-[11px] text-slate-400">Available</div>
                        <div class="text-lg font-bold text-emerald-400 font-mono">${selectedStation.available_slots}</div>
                      </div>
                      <div class="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5">
                        <div class="text-[11px] text-slate-400">Occupied</div>
                        <div class="text-lg font-bold text-rose-400 font-mono">${selectedStation.occupied_slots}</div>
                      </div>
                      <div class="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5">
                        <div class="text-[11px] text-slate-400">Speed</div>
                        <div class="text-lg font-bold text-white font-mono">${selectedStation.charging_speed_kw} kW</div>
                      </div>
                    </div>

                    <div class="text-xs text-slate-300 space-y-1.5 bg-slate-900/60 rounded-xl p-3 border border-slate-800">
                      <div class="flex justify-between">
                        <span class="text-slate-400">Connectors:</span>
                        <span class="font-medium text-white">${selectedStation.connector_types}</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-400">Tariff:</span>
                        <span class="font-medium text-emerald-400">₹${selectedStation.cost_per_kwh} / kWh</span>
                      </div>
                      <div class="flex justify-between">
                        <span class="text-slate-400">Operating Status:</span>
                        <span class="font-medium text-white">${selectedStation.operating_status} (Simulated)</span>
                      </div>
                    </div>

                    <div>
                      <div class="text-xs font-semibold text-slate-400 mb-2">Individual Charging Bays</div>
                      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        ${selectedStation.slots.map((sl) => {
                          const slCls =
                            sl.status === 'available'
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                              : sl.status === 'occupied'
                              ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                              : sl.status === 'reserved'
                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                              : 'border-slate-600/40 bg-slate-800/60 text-slate-400';
                          return html`
                            <div key=${sl.id} class="rounded-lg border px-2.5 py-1.5 text-[11px] ${slCls}">
                              <div class="font-mono font-bold">${sl.slot_code}</div>
                              <div class="opacity-80 capitalize">${sl.connector_type} • ${sl.status}</div>
                            </div>
                          `;
                        })}
                      </div>
                    </div>
                  </div>

                  <div class="flex flex-wrap gap-2.5 pt-4 mt-4 border-t border-slate-800">
                    <button
                      onClick=${() => setAvailModalStation(selectedStation)}
                      class="flex-1 btn-electric py-2.5 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2"
                    >
                      <${Icon} name="Radio" className="w-4 h-4" />
                      Check Availability / Notify Me
                    </button>
                    <a
                      href=${`https://www.openstreetmap.org/directions?to=${selectedStation.latitude},${selectedStation.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5"
                    >
                      <${Icon} name="Navigation" className="w-4 h-4" />
                      Navigate
                    </a>
                  </div>
                `
              : html`<div class="text-slate-400 text-sm text-center py-12">Select a station on the map or list below.</div>`}
          </div>
        </div>

        <!-- Station Cards Grid -->
        ${loading
          ? html`<${LoadingSpinner} label="Scanning smart city stations..." />`
          : stations.length === 0
          ? html`<div class="glass-card rounded-2xl p-8 text-center text-slate-400">No stations matched your filters.</div>`
          : html`
              <div class="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                ${stations.map(
                  (st) => html`
                    <div
                      key=${st.id}
                      onClick=${() => focusOnMap(st)}
                      class="glass-card glass-card-hover rounded-2xl p-5 cursor-pointer ${selectedStation && selectedStation.id === st.id ? 'border-emerald-500/60' : ''}"
                    >
                      <div class="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <h4 class="font-bold text-white text-base">${st.name}</h4>
                          <p class="text-xs text-slate-400">${st.location}</p>
                        </div>
                        <${StatusBadge} status=${st.availability_status} />
                      </div>
                      <div class="grid grid-cols-3 gap-2 my-3 text-xs bg-slate-950/70 rounded-xl p-2.5 border border-slate-800/80">
                        <div>
                          <div class="text-slate-400">Slots</div>
                          <div class="font-bold text-white font-mono">${st.available_slots}/${st.total_slots} Free</div>
                        </div>
                        <div>
                          <div class="text-slate-400">Power</div>
                          <div class="font-bold text-cyan-400 font-mono">${st.charging_speed_kw} kW</div>
                        </div>
                        <div>
                          <div class="text-slate-400">Cost</div>
                          <div class="font-bold text-emerald-400 font-mono">₹${st.cost_per_kwh}</div>
                        </div>
                      </div>
                      <div class="flex items-center justify-between text-xs text-slate-400">
                        <span>${st.connector_types} • ${st.distance_km != null ? `${st.distance_km} km` : ''}</span>
                        <button
                          onClick=${(e) => {
                            e.stopPropagation();
                            setAvailModalStation(st);
                          }}
                          class="text-emerald-400 font-semibold hover:underline"
                        >
                          ${st.available_slots === 0 && st.operating_status !== 'Offline' ? 'Notify Me →' : 'Check / Book →'}
                        </button>
                      </div>
                    </div>
                  `
                )}
              </div>
            `}

        ${availModalStation &&
        html`
          <${StationAvailabilityModal}
            station=${availModalStation}
            user=${user}
            onClose=${() => setAvailModalStation(null)}
            onNavigate=${onNavigate}
            addToast=${addToast}
          />
        `}
      </div>
    `;
  }

  function ReservationsPage({ user, initialStationId, addToast }) {
    const [stations, setStations] = useState([]);
    const [reservations, setReservations] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [loading, setLoading] = useState(true);

    const todayStr = new Date().toISOString().slice(0, 10);
    const [stationId, setStationId] = useState(initialStationId ? String(initialStationId) : '');
    const [slotId, setSlotId] = useState('');
    const [resDate, setResDate] = useState(todayStr);
    const [timeSlot, setTimeSlot] = useState('14:00-15:00');
    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState('');

    const timeWindows = [
      '08:00-09:00',
      '10:00-11:00',
      '12:00-13:00',
      '14:00-15:00',
      '16:00-17:00',
      '18:00-19:00',
      '20:00-21:00',
    ];

    const loadAll = () => {
      setLoading(true);
      Promise.all([
        window.EVApi.getStations(),
        window.EVApi.getReservations(),
        window.EVApi.getSessions(),
      ])
        .then(([sts, resv, sess]) => {
          setStations(sts);
          setReservations(resv);
          setSessions(sess);
          const chosenId = stationId ? Number(stationId) : sts[0] && sts[0].id;
          if (chosenId) {
            setStationId(String(chosenId));
            const stObj = sts.find((s) => s.id === chosenId);
            if (stObj && stObj.slots.length > 0 && !slotId) {
              const firstAvail = stObj.slots.find((sl) => sl.status === 'available') || stObj.slots[0];
              setSlotId(String(firstAvail.id));
            }
          }
        })
        .catch((err) => addToast(err.message, 'error'))
        .finally(() => setLoading(false));
    };

    useEffect(() => {
      loadAll();
    }, []);

    const activeStation = useMemo(
      () => stations.find((s) => s.id === Number(stationId)),
      [stations, stationId]
    );

    const handleStationChange = (newId) => {
      setStationId(newId);
      setFormError('');
      const stObj = stations.find((s) => s.id === Number(newId));
      if (stObj && stObj.slots.length > 0) {
        const firstAvail = stObj.slots.find((sl) => sl.status === 'available') || stObj.slots[0];
        setSlotId(String(firstAvail.id));
      } else {
        setSlotId('');
      }
    };

    const handleReserve = async (e) => {
      e.preventDefault();
      setFormError('');
      if (!stationId || !slotId) {
        setFormError('Please select a station and charging slot.');
        return;
      }
      setSubmitting(true);
      try {
        await window.EVApi.createReservation({
          station_id: Number(stationId),
          slot_id: Number(slotId),
          reservation_date: resDate,
          time_slot: timeSlot,
          notes: notes.trim() || null,
        });
        addToast('Charging slot reservation confirmed!', 'success');
        setNotes('');
        loadAll();
      } catch (err) {
        setFormError(err.message);
        addToast(err.message, 'error');
      } finally {
        setSubmitting(false);
      }
    };

    const handleJoinWaitlist = async () => {
      if (!activeStation) return;
      try {
        await window.EVApi.requestNotification({
          station_id: activeStation.id,
          request_type: 'reservation_waitlist',
          preferred_date: resDate,
          preferred_time: timeSlot,
          notify_in_app: true,
          notify_email: true,
          notify_sms: false,
        });
        addToast(`Added to waiting list for ${activeStation.name}!`, 'success');
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    const handleCancel = async (id) => {
      try {
        await window.EVApi.cancelReservation(id);
        addToast('Reservation cancelled.', 'info');
        loadAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    if (loading) return html`<${LoadingSpinner} label="Loading reservations & charging history..." />`;

    return html`
      <div class="space-y-6 animate-fade-up">
        <div>
          <h1 class="text-2xl font-bold text-white">Charging Slot Reservations & History</h1>
          <p class="text-xs sm:text-sm text-slate-400">
            Reserve EV charging bays with automatic double-booking prevention and waiting-list support
          </p>
        </div>

        <div class="grid lg:grid-cols-12 gap-6">
          <!-- Booking Form -->
          <div class="lg:col-span-5 glass-card rounded-2xl p-6">
            <h3 class="text-lg font-bold text-white mb-4 flex items-center gap-2">
              <${Icon} name="CalendarPlus" className="w-5 h-5 text-emerald-400" />
              Book a Charging Slot
            </h3>

            ${formError &&
            html`
              <div class="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs">
                ${formError}
              </div>
            `}

            <form onSubmit=${handleReserve} class="space-y-4">
              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Charging Station</label>
                <select
                  value=${stationId}
                  onChange=${(e) => handleStationChange(e.target.value)}
                  class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                >
                  ${stations.map(
                    (s) => html`
                      <option key=${s.id} value=${s.id}>
                        ${s.name} (${s.available_slots}/${s.total_slots} free)
                      </option>
                    `
                  )}
                </select>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-slate-300 mb-1">Date</label>
                  <input
                    type="date"
                    min=${todayStr}
                    value=${resDate}
                    onChange=${(e) => setResDate(e.target.value)}
                    required
                    class="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-slate-300 mb-1">Time Window</label>
                  <select
                    value=${timeSlot}
                    onChange=${(e) => setTimeSlot(e.target.value)}
                    class="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  >
                    ${timeWindows.map((tw) => html`<option key=${tw} value=${tw}>${tw}</option>`)}
                  </select>
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Select Charging Slot</label>
                <select
                  value=${slotId}
                  onChange=${(e) => setSlotId(e.target.value)}
                  class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                >
                  ${activeStation &&
                  activeStation.slots.map(
                    (sl) => html`
                      <option key=${sl.id} value=${sl.id}>
                        ${sl.slot_code} — ${sl.connector_type} (${sl.power_kw} kW) [${sl.status.toUpperCase()}]
                      </option>
                    `
                  )}
                </select>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-300 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value=${notes}
                  onInput=${(e) => setNotes(e.target.value)}
                  placeholder="e.g. Fast DC top-up before highway trip"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>

              <button type="submit" disabled=${submitting} class="w-full btn-electric py-3 rounded-xl text-sm">
                ${submitting ? 'Confirming Reservation...' : 'Confirm Reservation'}
              </button>
            </form>

            ${activeStation &&
            activeStation.available_slots === 0 &&
            activeStation.operating_status !== 'Offline' &&
            html`
              <div class="mt-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2">
                <div class="text-xs font-bold text-amber-300">All bays at ${activeStation.name} are currently occupied</div>
                <p class="text-xs text-slate-300">Join the waiting list to get automatically notified when a bay frees up.</p>
                <button
                  type="button"
                  onClick=${handleJoinWaitlist}
                  class="w-full py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-semibold"
                >
                  Join Waiting List for ${timeSlot}
                </button>
              </div>
            `}
          </div>

          <!-- Reservation History -->
          <div class="lg:col-span-7 glass-card rounded-2xl p-6">
            <h3 class="text-lg font-bold text-white mb-4">Your Reservation History</h3>
            ${reservations.length === 0
              ? html`<p class="text-sm text-slate-400">No reservations found.</p>`
              : html`
                  <div class="overflow-x-auto">
                    <table class="w-full text-left text-xs sm:text-sm">
                      <thead class="border-b border-slate-800 text-slate-400 text-xs uppercase">
                        <tr>
                          <th class="pb-3">Station & Slot</th>
                          <th class="pb-3">Schedule</th>
                          <th class="pb-3">Status</th>
                          <th class="pb-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-slate-800/70">
                        ${reservations.map(
                          (r) => html`
                            <tr key=${r.id} class="hover:bg-slate-900/40">
                              <td class="py-3 pr-3">
                                <div class="font-semibold text-white">${r.station_name}</div>
                                <div class="text-xs text-slate-400">
                                  Bay <span class="font-mono text-emerald-400">${r.slot_code}</span> (${r.connector_type})
                                </div>
                              </td>
                              <td class="py-3 pr-3 text-slate-300">
                                <div>${r.reservation_date}</div>
                                <div class="text-xs text-slate-400">${r.time_slot}</div>
                              </td>
                              <td class="py-3 pr-3"><${StatusBadge} status=${r.status} /></td>
                              <td class="py-3 text-right">
                                ${r.status === 'confirmed'
                                  ? html`
                                      <button
                                        onClick=${() => handleCancel(r.id)}
                                        class="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold"
                                      >
                                        Cancel
                                      </button>
                                    `
                                  : html`<span class="text-xs text-slate-500">—</span>`}
                              </td>
                            </tr>
                          `
                        )}
                      </tbody>
                    </table>
                  </div>
                `}
          </div>
        </div>

        <!-- Charging Session History -->
        <div class="glass-card rounded-2xl p-6">
          <h3 class="text-lg font-bold text-white mb-4">Charging Session History</h3>
          ${sessions.length === 0
            ? html`<p class="text-sm text-slate-400">No charging sessions recorded for your account yet.</p>`
            : html`
                <div class="overflow-x-auto">
                  <table class="w-full text-left text-xs sm:text-sm">
                    <thead class="border-b border-slate-800 text-slate-400 text-xs uppercase">
                      <tr>
                        <th class="pb-3">Station</th>
                        <th class="pb-3">Slot</th>
                        <th class="pb-3">Energy Delivered</th>
                        <th class="pb-3">Total Cost</th>
                        <th class="pb-3">Status</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800/70">
                      ${sessions.map(
                        (s) => html`
                          <tr key=${s.id}>
                            <td class="py-3 font-medium text-white">${s.station_name}</td>
                            <td class="py-3 font-mono text-cyan-400">${s.slot_code}</td>
                            <td class="py-3 font-mono text-emerald-400">${s.energy_kwh} kWh</td>
                            <td class="py-3 font-mono text-slate-200">₹${s.cost_total.toFixed(2)}</td>
                            <td class="py-3"><${StatusBadge} status=${s.status} /></td>
                          </tr>
                        `
                      )}
                    </tbody>
                  </table>
                </div>
              `}
        </div>
      </div>
    `;
  }

  function NotificationCentrePage({ addToast, onRefreshUnread }) {
    const [notifications, setNotifications] = useState([]);
    const [waitingList, setWaitingList] = useState([]);
    const [integration, setIntegration] = useState(null);
    const [filter, setFilter] = useState('all');
    const [loading, setLoading] = useState(true);

    const load = () => {
      setLoading(true);
      Promise.all([
        window.EVApi.getNotifications(),
        window.EVApi.getWaitingList(),
        window.EVApi.getNotificationIntegrationStatus(),
      ])
        .then(([notifs, wl, integ]) => {
          setNotifications(notifs);
          setWaitingList(wl);
          setIntegration(integ);
          if (onRefreshUnread) onRefreshUnread();
        })
        .catch((err) => addToast(err.message, 'error'))
        .finally(() => setLoading(false));
    };

    useEffect(() => {
      load();
    }, []);

    const markRead = async (id) => {
      try {
        await window.EVApi.markNotificationRead(id);
        load();
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    const markAll = async () => {
      try {
        await window.EVApi.markAllNotificationsRead();
        addToast('All notifications marked as read.', 'success');
        load();
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    const cancelWait = async (id) => {
      try {
        await window.EVApi.cancelWaitingList(id);
        addToast('Waitlist alert request cancelled.', 'info');
        load();
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    const filtered = notifications.filter((n) => {
      if (filter === 'unread') return !n.is_read;
      if (filter === 'all') return true;
      return n.type === filter;
    });

    if (loading) return html`<${LoadingSpinner} label="Loading Notification Centre..." />`;

    return html`
      <div class="space-y-6 animate-fade-up">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 class="text-2xl font-bold text-white">Notification Centre</h1>
            <p class="text-xs sm:text-sm text-slate-400">
              Availability alerts, reservation confirmations, demand warnings, and active waitlist subscriptions
            </p>
          </div>
          <button
            onClick=${markAll}
            class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-2 self-start"
          >
            <${Icon} name="CheckCheck" className="w-4 h-4 text-emerald-400" />
            Mark All as Read
          </button>
        </div>

        <!-- Honest Integration Mode Banner -->
        ${integration &&
        html`
          <div class="grid sm:grid-cols-3 gap-3">
            <div class="glass-card rounded-xl p-3.5 border border-emerald-500/30">
              <div class="text-xs font-semibold text-emerald-400">In-App Notifications</div>
              <div class="text-xs text-slate-300 mt-1">Live Database Dispatch (Active)</div>
            </div>
            <div class="glass-card rounded-xl p-3.5 border border-cyan-500/25">
              <div class="text-xs font-semibold text-cyan-400">Email Provider (${integration.email.mode})</div>
              <div class="text-xs text-slate-300 mt-1">${integration.email.note}</div>
            </div>
            <div class="glass-card rounded-xl p-3.5 border border-cyan-500/25">
              <div class="text-xs font-semibold text-cyan-400">SMS Provider (${integration.sms.mode})</div>
              <div class="text-xs text-slate-300 mt-1">${integration.sms.note}</div>
            </div>
          </div>
        `}

        <div class="grid lg:grid-cols-12 gap-6">
          <!-- Notifications Feed -->
          <div class="lg:col-span-8 glass-card rounded-2xl p-5 space-y-4">
            <div class="flex flex-wrap gap-2">
              ${[
                ['all', 'All'],
                ['unread', 'Unread'],
                ['availability_alert', 'Slot Availability'],
                ['reservation_confirmed', 'Reservations'],
                ['demand_alert', 'Demand Alerts'],
                ['announcement', 'Announcements'],
              ].map(
                ([key, label]) => html`
                  <button
                    key=${key}
                    onClick=${() => setFilter(key)}
                    class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${filter === key
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'}"
                  >
                    ${label}
                  </button>
                `
              )}
            </div>

            ${filtered.length === 0
              ? html`<div class="text-center py-10 text-sm text-slate-400">No notifications in this category.</div>`
              : html`
                  <div class="space-y-3">
                    ${filtered.map(
                      (n) => html`
                        <div
                          key=${n.id}
                          class="p-4 rounded-xl border transition-all ${n.is_read
                            ? 'bg-slate-900/60 border-slate-800'
                            : 'bg-emerald-500/10 border-emerald-500/35'}"
                        >
                          <div class="flex items-start justify-between gap-3">
                            <div>
                              <div class="flex items-center gap-2">
                                <span class="text-sm font-bold text-white">${n.title}</span>
                                ${!n.is_read && html`<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500 text-slate-950">NEW</span>`}
                              </div>
                              <p class="text-xs sm:text-sm text-slate-300 whitespace-pre-line mt-2">${n.message}</p>
                              <div class="text-[11px] text-slate-400 mt-2 font-mono">
                                Channels: ${n.channel} • Status: ${n.delivery_status}
                              </div>
                            </div>
                            ${!n.is_read &&
                            html`
                              <button
                                onClick=${() => markRead(n.id)}
                                class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 shrink-0"
                              >
                                Mark Read
                              </button>
                            `}
                          </div>
                        </div>
                      `
                    )}
                  </div>
                `}
          </div>

          <!-- Waiting List Subscriptions -->
          <div class="lg:col-span-4 glass-card rounded-2xl p-5">
            <h3 class="text-base font-bold text-white mb-3">Your Waiting List Alerts</h3>
            ${waitingList.length === 0
              ? html`<p class="text-xs text-slate-400">You have no active station availability alerts.</p>`
              : html`
                  <div class="space-y-3">
                    ${waitingList.map(
                      (w) => html`
                        <div key=${w.id} class="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
                          <div class="flex items-center justify-between gap-2">
                            <span class="text-sm font-semibold text-white">${w.station_name}</span>
                            <${StatusBadge} status=${w.status} />
                          </div>
                          <div class="text-[11px] text-slate-400">
                            Channels: ${[w.notify_in_app && 'In-App', w.notify_email && 'Email', w.notify_sms && 'SMS'].filter(Boolean).join(', ')}
                          </div>
                          ${w.status === 'waiting' &&
                          html`
                            <button
                              onClick=${() => cancelWait(w.id)}
                              class="text-xs text-rose-400 hover:underline font-semibold"
                            >
                              Cancel Request
                            </button>
                          `}
                        </div>
                      `
                    )}
                  </div>
                `}
          </div>
        </div>
      </div>
    `;
  }

  window.EVUserPages = {
    UserDashboardPage,
    StationFinderPage,
    ReservationsPage,
    NotificationCentrePage,
  };
})();
