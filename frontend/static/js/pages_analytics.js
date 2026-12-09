(function () {
  const { html, Icon, LoadingSpinner, SimulationBanner, ChartCanvas } = window.EVComponents;
  const { useState, useEffect } = React;

  function DemandPredictionPage({ addToast }) {
    const [stations, setStations] = useState([]);
    const [horizon, setHorizon] = useState('next_24h');
    const [stationId, setStationId] = useState('');
    const [modelType, setModelType] = useState('xgboost');
    const [weather, setWeather] = useState('Clear');
    const [tempC, setTempC] = useState(29);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
      window.EVApi.getStations().then(setStations).catch(() => {});
    }, []);

    const loadForecast = (saveFlag = false) => {
      if (saveFlag) setSaving(true);
      else setLoading(true);
      window.EVApi.getForecast({
        horizon,
        station_id: stationId || undefined,
        model_type: modelType,
        weather_condition: weather,
        temperature_c: tempC,
        save: saveFlag,
      })
        .then((res) => {
          setData(res);
          if (saveFlag) addToast('Prediction snapshot saved to database!', 'success');
        })
        .catch((err) => addToast(err.message, 'error'))
        .finally(() => {
          setLoading(false);
          setSaving(false);
        });
    };

    useEffect(() => {
      loadForecast(false);
    }, [horizon, stationId, modelType, weather, tempC]);

    if (loading && !data) return html`<${LoadingSpinner} label="Running ML demand forecasting models..." />`;

    const summary = data ? data.summary : {};

    const forecastChart = data
      ? {
          labels: data.hourly_forecast.map((p) => p.label),
          datasets: [
            {
              label: 'Predicted Demand (kWh)',
              data: data.hourly_forecast.map((p) => p.predicted_demand_kwh),
              borderColor: '#00e676',
              backgroundColor: 'rgba(0, 230, 118, 0.14)',
              fill: true,
              tension: 0.35,
            },
            {
              label: 'Upper Confidence (90%)',
              data: data.hourly_forecast.map((p) => p.confidence_upper),
              borderColor: 'rgba(6, 182, 212, 0.5)',
              borderDash: [5, 5],
              fill: false,
              pointRadius: 0,
              tension: 0.35,
            },
          ],
        }
      : null;

    const actualVsPredChart = data
      ? {
          labels: data.actual_vs_predicted.map((p) => p.timestamp),
          datasets: [
            {
              label: 'Actual Demand (Test Set kWh)',
              data: data.actual_vs_predicted.map((p) => p.actual_kwh),
              borderColor: '#f8fafc',
              borderWidth: 2,
              tension: 0.25,
              pointRadius: 1.5,
            },
            {
              label: 'XGBoost Predicted (kWh)',
              data: data.actual_vs_predicted.map((p) => p.xgb_predicted_kwh),
              borderColor: '#00e676',
              borderWidth: 2,
              tension: 0.25,
              pointRadius: 1.5,
            },
            {
              label: 'Random Forest Predicted (kWh)',
              data: data.actual_vs_predicted.map((p) => p.rf_predicted_kwh),
              borderColor: '#06b6d4',
              borderDash: [4, 4],
              borderWidth: 2,
              tension: 0.25,
              pointRadius: 0,
            },
          ],
        }
      : null;

    const dailyChart = data
      ? {
          labels: data.daily_forecast.map((d) => d.date),
          datasets: [
            {
              label: 'Daily Demand (kWh)',
              data: data.daily_forecast.map((d) => d.predicted_demand_kwh),
              backgroundColor: 'rgba(16, 185, 129, 0.7)',
              borderRadius: 6,
            },
          ],
        }
      : null;

    const stationChart = data
      ? {
          labels: data.station_wise_demand.map((s) => s.station_name.split(' ').slice(0, 2).join(' ')),
          datasets: [
            {
              label: 'Expected Demand (kWh)',
              data: data.station_wise_demand.map((s) => s.predicted_demand_kwh),
              backgroundColor: 'rgba(6, 182, 212, 0.75)',
              borderRadius: 6,
            },
          ],
        }
      : null;

    const importanceChart = data
      ? {
          labels: data.feature_importances.slice(0, 7).map((f) => f.feature),
          datasets: [
            {
              label: 'XGBoost Feature Importance',
              data: data.feature_importances.slice(0, 7).map((f) => f.importance),
              backgroundColor: 'rgba(0, 230, 118, 0.65)',
              borderRadius: 6,
            },
          ],
        }
      : null;

    return html`
      <div class="space-y-6 animate-fade-up">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span class="text-xs uppercase tracking-widest text-emerald-400 font-semibold">Machine Learning Analytics</span>
            <h1 class="text-2xl sm:text-3xl font-bold text-white mt-0.5">EV Charging Demand Prediction</h1>
            <p class="text-xs sm:text-sm text-slate-400">
              Interactive XGBoost & Random Forest regression forecasts across smart city hubs
            </p>
          </div>
          <button
            onClick=${() => loadForecast(true)}
            disabled=${saving}
            class="btn-electric px-4 py-2.5 rounded-xl text-xs sm:text-sm flex items-center gap-2 self-start"
          >
            <${Icon} name="Database" className="w-4 h-4" />
            ${saving ? 'Saving...' : 'Save Forecast Snapshot'}
          </button>
        </div>

        <${SimulationBanner} text=${data ? data.simulation_notice : ''} />

        <!-- Controls -->
        <div class="glass-card rounded-2xl p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label class="block text-[11px] text-slate-400 mb-1">Forecast Horizon</label>
            <select
              value=${horizon}
              onChange=${(e) => setHorizon(e.target.value)}
              class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
            >
              <option value="next_1h">Next 1 Hour</option>
              <option value="next_6h">Next 6 Hours</option>
              <option value="next_24h">Next 24 Hours</option>
              <option value="next_7d">Next 7 Days (Weekly)</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] text-slate-400 mb-1">ML Algorithm</label>
            <select
              value=${modelType}
              onChange=${(e) => setModelType(e.target.value)}
              class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
            >
              <option value="xgboost">XGBoost Regressor</option>
              <option value="random_forest">Random Forest Regressor</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] text-slate-400 mb-1">Target Station</label>
            <select
              value=${stationId}
              onChange=${(e) => setStationId(e.target.value)}
              class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
            >
              <option value="">All City Stations (Aggregate)</option>
              ${stations.map((s) => html`<option key=${s.id} value=${s.id}>${s.name}</option>`)}
            </select>
          </div>

          <div>
            <label class="block text-[11px] text-slate-400 mb-1">Weather Condition</label>
            <select
              value=${weather}
              onChange=${(e) => setWeather(e.target.value)}
              class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
            >
              <option value="Clear">Clear</option>
              <option value="Cloudy">Cloudy</option>
              <option value="Rain">Rain (+HVAC load)</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] text-slate-400 mb-1">Ambient Temp: ${tempC}°C</label>
            <input
              type="range"
              min="10"
              max="44"
              value=${tempC}
              onInput=${(e) => setTempC(Number(e.target.value))}
              class="w-full accent-emerald-500 mt-2"
            />
          </div>
        </div>

        <!-- Summary KPI Cards -->
        <div class="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div class="glass-card rounded-2xl p-4">
            <div class="text-xs text-slate-400">Expected Total Demand</div>
            <div class="text-2xl font-extrabold text-emerald-400 font-mono mt-1">${summary.total_expected_demand_kwh} kWh</div>
            <div class="text-[11px] text-slate-400 mt-1">Avg ${summary.avg_hourly_demand_kwh} kWh/hr</div>
          </div>
          <div class="glass-card rounded-2xl p-4">
            <div class="text-xs text-slate-400">Expected Sessions</div>
            <div class="text-2xl font-extrabold text-white font-mono mt-1">${summary.expected_charging_sessions}</div>
            <div class="text-[11px] text-cyan-400 mt-1">${data ? data.model_used : ''}</div>
          </div>
          <div class="glass-card rounded-2xl p-4 border-rose-500/20">
            <div class="text-xs text-slate-400">Peak Charging Window</div>
            <div class="text-lg font-extrabold text-rose-400 font-mono mt-1">${summary.peak_demand_kwh} kWh</div>
            <div class="text-[11px] text-slate-300 mt-1">${summary.peak_timestamp}</div>
          </div>
          <div class="glass-card rounded-2xl p-4 border-emerald-500/20">
            <div class="text-xs text-slate-400">Low-Demand Window</div>
            <div class="text-lg font-extrabold text-emerald-300 font-mono mt-1">${summary.low_demand_kwh} kWh</div>
            <div class="text-[11px] text-slate-300 mt-1">${summary.low_timestamp}</div>
          </div>
          <div class="glass-card rounded-2xl p-4">
            <div class="text-xs text-slate-400">Future Capacity Needed</div>
            <div class="text-2xl font-extrabold text-cyan-400 font-mono mt-1">${summary.recommended_chargers_needed} Bays</div>
            <div class="text-[11px] text-slate-400 mt-1">Recommended active chargers</div>
          </div>
        </div>

        <!-- Primary Charts -->
        <div class="grid lg:grid-cols-2 gap-6">
          <div class="glass-card rounded-2xl p-5">
            <h3 class="text-base font-bold text-white mb-1">Predicted Charging Demand (${horizon.replace('_', ' ').toUpperCase()})</h3>
            <p class="text-xs text-slate-400 mb-4">Hourly expected kWh demand with 90% upper confidence bound</p>
            ${forecastChart && html`<${ChartCanvas} type="line" data=${forecastChart} height=${270} />`}
          </div>

          <div class="glass-card rounded-2xl p-5">
            <h3 class="text-base font-bold text-white mb-1">Actual vs Predicted Demand (Test Split Validation)</h3>
            <p class="text-xs text-slate-400 mb-4">Held-out 20% chronological test comparison across 48 hours</p>
            ${actualVsPredChart && html`<${ChartCanvas} type="line" data=${actualVsPredChart} height=${270} />`}
          </div>

          <div class="glass-card rounded-2xl p-5">
            <h3 class="text-base font-bold text-white mb-1">Station-Wise Demand Distribution</h3>
            <p class="text-xs text-slate-400 mb-4">Predicted load across Smart City EV hubs</p>
            ${stationChart && html`<${ChartCanvas} type="bar" data=${stationChart} height=${260} />`}
          </div>

          <div class="glass-card rounded-2xl p-5">
            <h3 class="text-base font-bold text-white mb-1">
              ${horizon === 'next_7d' ? 'Weekly / Daily Demand Forecast' : 'Top ML Feature Importances'}
            </h3>
            <p class="text-xs text-slate-400 mb-4">
              ${horizon === 'next_7d' ? 'Aggregated daily kWh forecast over 7 days' : 'Key drivers learned by XGBoost Regressor'}
            </p>
            ${horizon === 'next_7d'
              ? dailyChart && html`<${ChartCanvas} type="bar" data=${dailyChart} height=${260} />`
              : importanceChart && html`<${ChartCanvas} type="bar" data=${importanceChart} height=${260} />`}
          </div>
        </div>

        <!-- Model Evaluation Metrics Table -->
        <div class="glass-card rounded-2xl p-6">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 class="text-lg font-bold text-white">Model Evaluation Metrics (Real Held-Out Test Scores)</h3>
              <p class="text-xs text-slate-400">Evaluated on 20% chronological test split of the 28,800-row synthetic demonstration dataset</p>
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs sm:text-sm">
              <thead class="border-b border-slate-800 text-slate-400 text-xs uppercase">
                <tr>
                  <th class="pb-3">Algorithm</th>
                  <th class="pb-3">MAE (kWh)</th>
                  <th class="pb-3">RMSE (kWh)</th>
                  <th class="pb-3">R² Score</th>
                  <th class="pb-3">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                ${data &&
                data.model_metrics.map(
                  (m, idx) => html`
                    <tr key=${m.model}>
                      <td class="py-3 font-semibold text-white">${m.model}</td>
                      <td class="py-3 font-mono text-slate-200">${m.mae}</td>
                      <td class="py-3 font-mono text-slate-200">${m.rmse}</td>
                      <td class="py-3 font-mono text-emerald-400 font-bold">${m.r2_score}</td>
                      <td class="py-3">
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold ${idx === 0 ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35' : 'bg-slate-800 text-slate-300'}">
                          ${idx === 0 ? 'Best Performing' : 'Evaluated'}
                        </span>
                      </td>
                    </tr>
                  `
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function PeakHourAnalysisPage({ addToast }) {
    const [peakData, setPeakData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
      window.EVApi.getPeakHours()
        .then(setPeakData)
        .catch((err) => addToast(err.message, 'error'))
        .finally(() => setLoading(false));
    }, []);

    if (loading) return html`<${LoadingSpinner} label="Analyzing peak & off-peak demand curves..." />`;
    if (!peakData) return null;

    const comparisonChart = {
      labels: peakData.hours_labels,
      datasets: [
        {
          label: 'Weekday Avg Demand (kWh)',
          data: peakData.weekday_avg_kwh,
          borderColor: '#00e676',
          backgroundColor: 'rgba(0, 230, 118, 0.1)',
          fill: true,
          tension: 0.35,
        },
        {
          label: 'Weekend Avg Demand (kWh)',
          data: peakData.weekend_avg_kwh,
          borderColor: '#06b6d4',
          backgroundColor: 'rgba(6, 182, 212, 0.08)',
          fill: true,
          tension: 0.35,
        },
      ],
    };

    return html`
      <div class="space-y-6 animate-fade-up">
        <div>
          <span class="text-xs uppercase tracking-widest text-cyan-400 font-semibold">Temporal Load Intelligence</span>
          <h1 class="text-2xl sm:text-3xl font-bold text-white mt-0.5">Peak Hour & Demand Trend Analysis</h1>
          <p class="text-xs sm:text-sm text-slate-400">
            Identify busiest vs least busy charging windows and compare weekday vs weekend load profiles
          </p>
        </div>

        <${SimulationBanner} text=${peakData.dataset_note} />

        <!-- Recommendations -->
        <div class="grid md:grid-cols-2 gap-4">
          ${peakData.recommendations.map(
            (rec, idx) => html`
              <div
                key=${idx}
                class="glass-card rounded-2xl p-4 flex items-start gap-3 border ${idx === 0
                  ? 'border-rose-500/35 bg-rose-500/5'
                  : idx === 1
                  ? 'border-emerald-500/35 bg-emerald-500/5'
                  : 'border-slate-800'}"
              >
                <${Icon}
                  name=${idx === 0 ? 'Flame' : idx === 1 ? 'Sparkles' : 'Info'}
                  className=${`w-5 h-5 shrink-0 mt-0.5 ${idx === 0 ? 'text-rose-400' : idx === 1 ? 'text-emerald-400' : 'text-cyan-400'}`}
                />
                <p class="text-sm text-slate-200 font-medium">${rec}</p>
              </div>
            `
          )}
        </div>

        <!-- Weekday vs Weekend Chart -->
        <div class="glass-card rounded-2xl p-6">
          <h3 class="text-lg font-bold text-white mb-1">Weekday vs Weekend Hourly Charging Demand</h3>
          <p class="text-xs text-slate-400 mb-4">Average kWh per station across 24 hours</p>
          <${ChartCanvas} type="line" data=${comparisonChart} height=${300} />
        </div>

        <!-- Busiest, Least Busy, Future Peak Predictions -->
        <div class="grid lg:grid-cols-3 gap-6">
          <div class="glass-card rounded-2xl p-5">
            <h3 class="text-base font-bold text-rose-300 mb-3 flex items-center gap-2">
              <${Icon} name="ArrowUpRight" className="w-4 h-4" />
              Busiest Charging Hours
            </h3>
            <div class="space-y-2.5">
              ${peakData.busiest_hours.map(
                (h, i) => html`
                  <div key=${h.hour} class="flex items-center justify-between p-3 rounded-xl bg-slate-900/90 border border-slate-800">
                    <span class="text-sm font-mono font-semibold text-white">#${i + 1} • ${h.label}</span>
                    <span class="text-sm font-mono font-bold text-rose-400">${h.avg_kwh} kWh/stn</span>
                  </div>
                `
              )}
            </div>
          </div>

          <div class="glass-card rounded-2xl p-5">
            <h3 class="text-base font-bold text-emerald-300 mb-3 flex items-center gap-2">
              <${Icon} name="ArrowDownRight" className="w-4 h-4" />
              Least Busy Hours (Best Value)
            </h3>
            <div class="space-y-2.5">
              ${peakData.least_busy_hours.map(
                (h, i) => html`
                  <div key=${h.hour} class="flex items-center justify-between p-3 rounded-xl bg-slate-900/90 border border-slate-800">
                    <span class="text-sm font-mono font-semibold text-white">#${i + 1} • ${h.label}</span>
                    <span class="text-sm font-mono font-bold text-emerald-400">${h.avg_kwh} kWh/stn</span>
                  </div>
                `
              )}
            </div>
          </div>

          <div class="glass-card rounded-2xl p-5">
            <h3 class="text-base font-bold text-cyan-300 mb-3 flex items-center gap-2">
              <${Icon} name="Clock" className="w-4 h-4" />
              Next 24h Predicted Peak Windows
            </h3>
            <div class="space-y-2.5">
              ${peakData.future_peak_predictions.map(
                (fp) => html`
                  <div key=${fp.timestamp} class="flex items-center justify-between p-3 rounded-xl bg-slate-900/90 border border-slate-800">
                    <div>
                      <div class="text-xs font-mono text-white">${fp.timestamp}</div>
                      <div class="text-[11px] text-slate-400">${fp.predicted_sessions} est. sessions</div>
                    </div>
                    <span class="text-sm font-mono font-bold text-amber-400">${fp.predicted_demand_kwh} kWh</span>
                  </div>
                `
              )}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  window.EVAnalyticsPages = {
    DemandPredictionPage,
    PeakHourAnalysisPage,
  };
})();
