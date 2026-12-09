(function () {
  const { html, Icon, LoadingSpinner, StatusBadge, SimulationBanner } = window.EVComponents;
  const { useState, useEffect } = React;

  function AdminDashboardPage({ addToast }) {
    const [tab, setTab] = useState('simulator');
    const [overview, setOverview] = useState(null);
    const [stations, setStations] = useState([]);
    const [users, setUsers] = useState([]);
    const [reservations, setReservations] = useState([]);
    const [waitingList, setWaitingList] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [lastSimLog, setLastSimLog] = useState(null);

    // Add Station Form
    const [showAddForm, setShowAddForm] = useState(false);
    const [newStation, setNewStation] = useState({
      name: '',
      location: '',
      city: 'Bengaluru',
      latitude: 12.965,
      longitude: 77.61,
      total_slots: 4,
      charging_speed_kw: 120,
      charging_speed_tier: 'Ultra-Fast',
      connector_types: 'CCS2, Type 2',
      cost_per_kwh: 18.0,
      operating_status: 'Operational',
    });

    // Announcement Form
    const [annTitle, setAnnTitle] = useState('');
    const [annMsg, setAnnMsg] = useState('');

    const loadAll = () => {
      setLoading(true);
      Promise.all([
        window.EVApi.adminOverview(),
        window.EVApi.getStations(),
        window.EVApi.adminUsers(),
        window.EVApi.adminReservations(),
        window.EVApi.adminWaitingList(),
        window.EVApi.adminSessions(),
      ])
        .then(([ov, sts, us, resv, wl, sess]) => {
          setOverview(ov);
          setStations(sts);
          setUsers(us);
          setReservations(resv);
          setWaitingList(wl);
          setSessions(sess);
        })
        .catch((err) => addToast(err.message, 'error'))
        .finally(() => setLoading(false));
    };

    useEffect(() => {
      loadAll();
    }, []);

    const handleSimulateStation = async (stationId, targetState) => {
      try {
        const res = await window.EVApi.adminSimulateStation(stationId, targetState);
        setLastSimLog(res);
        addToast(res.message, res.notified_users_count > 0 ? 'success' : 'info');
        loadAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    const handleSlotStatus = async (slotId, status) => {
      try {
        const res = await window.EVApi.adminUpdateSlotStatus(slotId, status);
        setLastSimLog(res);
        addToast(res.message, res.notified_users_count > 0 ? 'success' : 'info');
        loadAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    const handleStartSession = async (stationId, slotId) => {
      try {
        await window.EVApi.adminStartSession(stationId, slotId);
        addToast('Simulated charging session started.', 'info');
        loadAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    const handleCompleteSession = async (sessionId) => {
      try {
        const res = await window.EVApi.adminCompleteSession(sessionId);
        setLastSimLog(res);
        addToast(res.message, 'success');
        loadAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    const handleAddStation = async (e) => {
      e.preventDefault();
      try {
        await window.EVApi.adminAddStation({
          ...newStation,
          latitude: Number(newStation.latitude),
          longitude: Number(newStation.longitude),
          total_slots: Number(newStation.total_slots),
          charging_speed_kw: Number(newStation.charging_speed_kw),
          cost_per_kwh: Number(newStation.cost_per_kwh),
        });
        addToast(`Station '${newStation.name}' added with ${newStation.total_slots} slots.`, 'success');
        setShowAddForm(false);
        setNewStation({ ...newStation, name: '', location: '' });
        loadAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    const handleDeleteStation = async (id, name) => {
      try {
        await window.EVApi.adminDeleteStation(id);
        addToast(`Deleted station '${name}'.`, 'info');
        loadAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    const handleAnnouncement = async (e) => {
      e.preventDefault();
      try {
        const res = await window.EVApi.adminAnnouncement({ title: annTitle, message: annMsg });
        addToast(res.message, 'success');
        setAnnTitle('');
        setAnnMsg('');
      } catch (err) {
        addToast(err.message, 'error');
      }
    };

    if (loading && !overview) return html`<${LoadingSpinner} label="Loading Admin Control Console..." />`;

    return html`
      <div class="space-y-6 animate-fade-up">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span class="text-xs uppercase tracking-widest text-cyan-400 font-semibold">Administrator Operations</span>
            <h1 class="text-2xl sm:text-3xl font-bold text-white mt-0.5">Admin Dashboard & IoT Simulator</h1>
            <p class="text-xs sm:text-sm text-slate-400">
              Manage stations, simulate Occupied → Available slot transitions, trigger live alerts, and monitor users
            </p>
          </div>
          <button
            onClick=${loadAll}
            class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-2 self-start"
          >
            <${Icon} name="RefreshCw" className="w-4 h-4 text-emerald-400" />
            Refresh Telemetry
          </button>
        </div>

        <${SimulationBanner} text="Use the Simulator below to transition a station from Occupied → Available. All waiting users for that station will be automatically notified." />

        <!-- Overview KPIs -->
        ${overview &&
        html`
          <div class="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            <div class="glass-card rounded-xl p-3.5">
              <div class="text-[11px] text-slate-400">Users</div>
              <div class="text-xl font-bold text-white font-mono mt-1">${overview.total_users}</div>
            </div>
            <div class="glass-card rounded-xl p-3.5">
              <div class="text-[11px] text-slate-400">Stations</div>
              <div class="text-xl font-bold text-white font-mono mt-1">${overview.total_stations}</div>
            </div>
            <div class="glass-card rounded-xl p-3.5">
              <div class="text-[11px] text-slate-400">Available Bays</div>
              <div class="text-xl font-bold text-emerald-400 font-mono mt-1">${overview.available_slots}</div>
            </div>
            <div class="glass-card rounded-xl p-3.5">
              <div class="text-[11px] text-slate-400">Occupied Bays</div>
              <div class="text-xl font-bold text-rose-400 font-mono mt-1">${overview.occupied_slots}</div>
            </div>
            <div class="glass-card rounded-xl p-3.5">
              <div class="text-[11px] text-slate-400">Active Sessions</div>
              <div class="text-xl font-bold text-cyan-400 font-mono mt-1">${overview.active_sessions}</div>
            </div>
            <div class="glass-card rounded-xl p-3.5">
              <div class="text-[11px] text-slate-400">Reservations</div>
              <div class="text-xl font-bold text-white font-mono mt-1">${overview.active_reservations}</div>
            </div>
            <div class="glass-card rounded-xl p-3.5 border-amber-500/30">
              <div class="text-[11px] text-amber-300">Waiting Users</div>
              <div class="text-xl font-bold text-amber-400 font-mono mt-1">${overview.waiting_list_pending}</div>
            </div>
          </div>
        `}

        <!-- Live Simulator Dispatch Feedback -->
        ${lastSimLog &&
        html`
          <div class="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-100 text-sm space-y-2 animate-fade-up">
            <div class="flex items-center justify-between">
              <div class="font-bold flex items-center gap-2">
                <${Icon} name="Zap" className="w-4 h-4 text-emerald-400" />
                ${lastSimLog.message}
              </div>
              <button onClick=${() => setLastSimLog(null)} class="text-xs text-slate-400 hover:text-white">Dismiss</button>
            </div>
            ${lastSimLog.notified_users &&
            lastSimLog.notified_users.length > 0 &&
            html`
              <div class="text-xs bg-slate-950/70 rounded-xl p-3 border border-emerald-500/30">
                <div class="font-semibold text-emerald-300 mb-1">
                  Automatic Notifications Dispatched (${lastSimLog.notified_users.length}):
                </div>
                ${lastSimLog.notified_users.map(
                  (u) => html`
                    <div key=${u.user_id} class="text-slate-300">
                      • ${u.user_name} (${u.email}) — <span class="font-mono text-cyan-400">${u.delivery_status}</span>
                    </div>
                  `
                )}
              </div>
            `}
          </div>
        `}

        <!-- Tabs -->
        <div class="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          ${[
            ['simulator', 'Availability Simulator & Sessions'],
            ['stations', 'Manage Stations'],
            ['operations', 'Users, Reservations & Waitlist'],
            ['announcements', 'Broadcast Announcements'],
          ].map(
            ([id, label]) => html`
              <button
                key=${id}
                onClick=${() => setTab(id)}
                class="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${tab === id
                  ? 'btn-electric'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'}"
              >
                ${label}
              </button>
            `
          )}
        </div>

        <!-- TAB 1: SIMULATOR & SESSIONS -->
        ${tab === 'simulator' &&
        html`
          <div class="space-y-6">
            <div class="grid lg:grid-cols-2 gap-4">
              ${stations.map(
                (st) => html`
                  <div key=${st.id} class="glass-card rounded-2xl p-5 space-y-4">
                    <div class="flex items-start justify-between gap-2">
                      <div>
                        <h3 class="text-base font-bold text-white">${st.name}</h3>
                        <p class="text-xs text-slate-400">${st.location} • ${st.available_slots}/${st.total_slots} available</p>
                      </div>
                      <${StatusBadge} status=${st.availability_status} />
                    </div>

                    <!-- One-click Station Simulation Buttons -->
                    <div class="flex flex-wrap gap-2">
                      <button
                        onClick=${() => handleSimulateStation(st.id, 'make_one_available')}
                        class="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold"
                      >
                        Occupied → Available (Notify Waiting)
                      </button>
                      <button
                        onClick=${() => handleSimulateStation(st.id, 'all_occupied')}
                        class="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-semibold"
                      >
                        Occupy All
                      </button>
                      <button
                        onClick=${() => handleSimulateStation(st.id, 'all_available')}
                        class="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 text-xs font-semibold"
                      >
                        Free All
                      </button>
                      <button
                        onClick=${() => handleSimulateStation(st.id, 'offline')}
                        class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                      >
                        Set Offline
                      </button>
                    </div>

                    <!-- Individual Slots -->
                    <div class="grid sm:grid-cols-2 gap-2">
                      ${st.slots.map(
                        (sl) => html`
                          <div key=${sl.id} class="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2">
                            <div>
                              <div class="text-xs font-mono font-bold text-white">${sl.slot_code}</div>
                              <div class="text-[10px] text-slate-400">${sl.connector_type} • ${sl.power_kw} kW</div>
                            </div>
                            <div class="flex items-center gap-1.5">
                              <select
                                value=${sl.status}
                                onChange=${(e) => handleSlotStatus(sl.id, e.target.value)}
                                class="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white"
                              >
                                <option value="available">Available</option>
                                <option value="occupied">Occupied</option>
                                <option value="reserved">Reserved</option>
                                <option value="offline">Offline</option>
                              </select>
                              ${sl.status === 'available' &&
                              html`
                                <button
                                  onClick=${() => handleStartSession(st.id, sl.id)}
                                  title="Start Simulated Session"
                                  class="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold hover:bg-emerald-500/30"
                                >
                                  Start
                                </button>
                              `}
                            </div>
                          </div>
                        `
                      )}
                    </div>
                  </div>
                `
              )}
            </div>

            <!-- Simulated Charging Sessions -->
            <div class="glass-card rounded-2xl p-5">
              <h3 class="text-base font-bold text-white mb-4">Charging Sessions (Active & Recent Simulated)</h3>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs sm:text-sm">
                  <thead class="border-b border-slate-800 text-slate-400 text-xs uppercase">
                    <tr>
                      <th class="pb-3">ID</th>
                      <th class="pb-3">Station & Slot</th>
                      <th class="pb-3">Energy</th>
                      <th class="pb-3">Status</th>
                      <th class="pb-3 text-right">Simulator Control</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-800/70">
                    ${sessions.map(
                      (s) => html`
                        <tr key=${s.id}>
                          <td class="py-3 font-mono text-slate-400">#${s.id}</td>
                          <td class="py-3">
                            <span class="font-semibold text-white">${s.station_name}</span>
                            <span class="ml-2 font-mono text-xs text-cyan-400">${s.slot_code}</span>
                          </td>
                          <td class="py-3 font-mono text-emerald-400">${s.energy_kwh} kWh</td>
                          <td class="py-3"><${StatusBadge} status=${s.status} /></td>
                          <td class="py-3 text-right">
                            ${s.status === 'active'
                              ? html`
                                  <button
                                    onClick=${() => handleCompleteSession(s.id)}
                                    class="px-3 py-1.5 rounded-lg btn-electric text-xs"
                                  >
                                    Complete & Notify Waiting
                                  </button>
                                `
                              : html`<span class="text-xs text-slate-500">Completed</span>`}
                          </td>
                        </tr>
                      `
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        `}

        <!-- TAB 2: STATIONS CRUD -->
        ${tab === 'stations' &&
        html`
          <div class="space-y-6">
            <div class="flex justify-between items-center">
              <h3 class="text-lg font-bold text-white">Charging Stations (${stations.length})</h3>
              <button onClick=${() => setShowAddForm(!showAddForm)} class="btn-electric px-4 py-2 rounded-xl text-xs sm:text-sm">
                ${showAddForm ? 'Close Form' : '+ Add Charging Station'}
              </button>
            </div>

            ${showAddForm &&
            html`
              <form onSubmit=${handleAddStation} class="glass-card rounded-2xl p-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-up">
                <div>
                  <label class="block text-xs text-slate-300 mb-1">Station Name</label>
                  <input type="text" required value=${newStation.name} onInput=${(e) => setNewStation({ ...newStation, name: e.target.value })} class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
                </div>
                <div>
                  <label class="block text-xs text-slate-300 mb-1">Location Address</label>
                  <input type="text" required value=${newStation.location} onInput=${(e) => setNewStation({ ...newStation, location: e.target.value })} class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
                </div>
                <div>
                  <label class="block text-xs text-slate-300 mb-1">City</label>
                  <input type="text" required value=${newStation.city} onInput=${(e) => setNewStation({ ...newStation, city: e.target.value })} class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
                </div>
                <div>
                  <label class="block text-xs text-slate-300 mb-1">Latitude</label>
                  <input type="number" step="0.0001" required value=${newStation.latitude} onInput=${(e) => setNewStation({ ...newStation, latitude: e.target.value })} class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
                </div>
                <div>
                  <label class="block text-xs text-slate-300 mb-1">Longitude</label>
                  <input type="number" step="0.0001" required value=${newStation.longitude} onInput=${(e) => setNewStation({ ...newStation, longitude: e.target.value })} class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
                </div>
                <div>
                  <label class="block text-xs text-slate-300 mb-1">Total Slots</label>
                  <input type="number" min="1" max="30" required value=${newStation.total_slots} onInput=${(e) => setNewStation({ ...newStation, total_slots: e.target.value })} class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
                </div>
                <div>
                  <label class="block text-xs text-slate-300 mb-1">Charging Speed (kW)</label>
                  <input type="number" required value=${newStation.charging_speed_kw} onInput=${(e) => setNewStation({ ...newStation, charging_speed_kw: e.target.value })} class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
                </div>
                <div>
                  <label class="block text-xs text-slate-300 mb-1">Connectors</label>
                  <input type="text" required value=${newStation.connector_types} onInput=${(e) => setNewStation({ ...newStation, connector_types: e.target.value })} class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
                </div>
                <div>
                  <label class="block text-xs text-slate-300 mb-1">Cost (₹/kWh)</label>
                  <input type="number" step="0.5" required value=${newStation.cost_per_kwh} onInput=${(e) => setNewStation({ ...newStation, cost_per_kwh: e.target.value })} class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white" />
                </div>
                <div class="sm:col-span-2 lg:col-span-3">
                  <button type="submit" class="btn-electric px-6 py-2.5 rounded-xl text-sm">Create Station & Bays</button>
                </div>
              </form>
            `}

            <div class="glass-card rounded-2xl p-5 overflow-x-auto">
              <table class="w-full text-left text-xs sm:text-sm">
                <thead class="border-b border-slate-800 text-slate-400 text-xs uppercase">
                  <tr>
                    <th class="pb-3">Station</th>
                    <th class="pb-3">Capacity</th>
                    <th class="pb-3">Speed & Tariff</th>
                    <th class="pb-3">Status</th>
                    <th class="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  ${stations.map(
                    (st) => html`
                      <tr key=${st.id}>
                        <td class="py-3">
                          <div class="font-semibold text-white">${st.name}</div>
                          <div class="text-xs text-slate-400">${st.location}</div>
                        </td>
                        <td class="py-3 font-mono text-slate-200">${st.available_slots}/${st.total_slots} free</td>
                        <td class="py-3 text-xs text-slate-300">${st.charging_speed_kw} kW • ₹${st.cost_per_kwh}/kWh</td>
                        <td class="py-3"><${StatusBadge} status=${st.availability_status} /></td>
                        <td class="py-3 text-right">
                          <button
                            onClick=${() => handleDeleteStation(st.id, st.name)}
                            class="px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    `
                  )}
                </tbody>
              </table>
            </div>
          </div>
        `}

        <!-- TAB 3: USERS, RESERVATIONS & WAITLIST -->
        ${tab === 'operations' &&
        html`
          <div class="space-y-6">
            <div class="glass-card rounded-2xl p-5 overflow-x-auto">
              <h3 class="text-base font-bold text-white mb-3">Notification Waiting List (${waitingList.length})</h3>
              <table class="w-full text-left text-xs sm:text-sm">
                <thead class="border-b border-slate-800 text-slate-400 text-xs uppercase">
                  <tr>
                    <th class="pb-2">User</th>
                    <th class="pb-2">Station</th>
                    <th class="pb-2">Channels</th>
                    <th class="pb-2">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  ${waitingList.map(
                    (w) => html`
                      <tr key=${w.id}>
                        <td class="py-2.5 text-white">${w.user_name} <span class="text-slate-400 text-xs">(${w.user_email})</span></td>
                        <td class="py-2.5 text-slate-300">${w.station_name}</td>
                        <td class="py-2.5 text-xs text-cyan-400">${[w.notify_in_app && 'In-App', w.notify_email && 'Email', w.notify_sms && 'SMS'].filter(Boolean).join(', ')}</td>
                        <td class="py-2.5"><${StatusBadge} status=${w.status} /></td>
                      </tr>
                    `
                  )}
                </tbody>
              </table>
            </div>

            <div class="glass-card rounded-2xl p-5 overflow-x-auto">
              <h3 class="text-base font-bold text-white mb-3">Registered Users (${users.length})</h3>
              <table class="w-full text-left text-xs sm:text-sm">
                <thead class="border-b border-slate-800 text-slate-400 text-xs uppercase">
                  <tr>
                    <th class="pb-2">Name</th>
                    <th class="pb-2">Email</th>
                    <th class="pb-2">City & EV Model</th>
                    <th class="pb-2">Role</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  ${users.map(
                    (u) => html`
                      <tr key=${u.id}>
                        <td class="py-2.5 font-semibold text-white">${u.full_name}</td>
                        <td class="py-2.5 text-slate-300">${u.email}</td>
                        <td class="py-2.5 text-slate-400">${u.city} • ${u.ev_model}</td>
                        <td class="py-2.5 uppercase font-mono text-xs text-emerald-400">${u.role}</td>
                      </tr>
                    `
                  )}
                </tbody>
              </table>
            </div>

            <div class="glass-card rounded-2xl p-5 overflow-x-auto">
              <h3 class="text-base font-bold text-white mb-3">All Reservations (${reservations.length})</h3>
              <table class="w-full text-left text-xs sm:text-sm">
                <thead class="border-b border-slate-800 text-slate-400 text-xs uppercase">
                  <tr>
                    <th class="pb-2">User</th>
                    <th class="pb-2">Station & Bay</th>
                    <th class="pb-2">Date & Time</th>
                    <th class="pb-2">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  ${reservations.map(
                    (r) => html`
                      <tr key=${r.id}>
                        <td class="py-2.5 text-white">${r.user_name}</td>
                        <td class="py-2.5 text-slate-300">${r.station_name} (${r.slot_code})</td>
                        <td class="py-2.5 text-slate-400">${r.reservation_date} • ${r.time_slot}</td>
                        <td class="py-2.5"><${StatusBadge} status=${r.status} /></td>
                      </tr>
                    `
                  )}
                </tbody>
              </table>
            </div>
          </div>
        `}

        <!-- TAB 4: ANNOUNCEMENTS -->
        ${tab === 'announcements' &&
        html`
          <form onSubmit=${handleAnnouncement} class="glass-card rounded-2xl p-6 max-w-xl space-y-4">
            <h3 class="text-lg font-bold text-white">Broadcast Grid Announcement</h3>
            <p class="text-xs text-slate-400">Send an in-app alert to all registered EV drivers.</p>
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">Announcement Title</label>
              <input
                type="text"
                required
                value=${annTitle}
                onInput=${(e) => setAnnTitle(e.target.value)}
                placeholder="e.g. Off-Peak Tariff Discount Tonight"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-300 mb-1">Message</label>
              <textarea
                rows="4"
                required
                value=${annMsg}
                onInput=${(e) => setAnnMsg(e.target.value)}
                placeholder="Write your smart grid announcement..."
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              ></textarea>
            </div>
            <button type="submit" class="btn-electric px-6 py-2.5 rounded-xl text-sm">
              Broadcast to All EV Users
            </button>
          </form>
        `}
      </div>
    `;
  }

  window.EVAdminPages = {
    AdminDashboardPage,
  };
})();
