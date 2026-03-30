/**
 * PredictivGuard — Dashboard Application Logic
 * Handles API communication, live data updates, charts, and UI interactions.
 */

// ===================== CONFIG =====================
// ⚠️ IMPORTANT: Replace the URL below with your deployed Render backend URL.
// Example: 'https://your-app-name.onrender.com'
// Do NOT include a trailing slash.
const API_BASE = 'https://your-backend-url.onrender.com';
const REFRESH_INTERVAL = 3000;  // 3 seconds

// ===================== STATE =====================
let trendChart = null;
let refreshTimer = null;
let countdown = 3;

// ===================== INIT =====================
document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initTime();
    initChart();
    fetchDashboardData();
    fetchHistoryData();
    initPredictForm();
    startAutoRefresh();
});

// ===================== NAVIGATION =====================
function initNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const sections = document.querySelectorAll('.content-section');
    const pageTitle = document.getElementById('pageTitle');
    const menuToggle = document.getElementById('menuToggle');
    const sidebar = document.getElementById('sidebar');
    const seeAllAlerts = document.getElementById('seeAllAlerts');

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const section = item.dataset.section;

            navItems.forEach(n => n.classList.remove('active'));
            item.classList.add('active');

            sections.forEach(s => s.classList.remove('active'));
            const target = document.getElementById(`section-${section}`);
            if (target) {
                target.classList.add('active');
            }

            const titles = {
                dashboard: 'Dashboard',
                predict: 'Failure Prediction',
                machines: 'Machine Fleet',
                alerts: 'Alert Center'
            };
            pageTitle.textContent = titles[section] || 'Dashboard';

            // Close sidebar on mobile
            sidebar.classList.remove('open');
        });
    });

    if (menuToggle) {
        menuToggle.addEventListener('click', () => {
            sidebar.classList.toggle('open');
        });
    }

    if (seeAllAlerts) {
        seeAllAlerts.addEventListener('click', () => {
            navItems.forEach(n => n.classList.remove('active'));
            document.querySelector('[data-section="alerts"]').classList.add('active');
            sections.forEach(s => s.classList.remove('active'));
            document.getElementById('section-alerts').classList.add('active');
            pageTitle.textContent = 'Alert Center';
        });
    }
}

// ===================== TIME =====================
function initTime() {
    updateTime();
    setInterval(updateTime, 1000);
}

function updateTime() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    });
    const dateStr = now.toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric'
    });
    document.getElementById('currentTime').textContent = `${dateStr}  ${timeStr}`;
}

// ===================== AUTO REFRESH =====================
function startAutoRefresh() {
    countdown = 3;
    const refreshInfo = document.getElementById('refreshInfo');

    setInterval(() => {
        countdown--;
        if (countdown <= 0) {
            countdown = 3;
            fetchDashboardData();
        }
        refreshInfo.textContent = `Refreshing in ${countdown}s`;
    }, 1000);
}

// ===================== DASHBOARD DATA =====================
async function fetchDashboardData() {
    try {
        const res = await fetch(`${API_BASE}/api/dashboard`);
        if (!res.ok) throw new Error('API error');
        const data = await res.json();
        updateStatusCards(data.status_summary);
        updateSensorCards(data.sensors);
        updatePredictionPanel(data.prediction);
        updateAlerts(data.alerts);
        updateMachines(data.machines);
        updateLiveChart(data);
    } catch (err) {
        console.error('Dashboard fetch error:', err);
    }
}

function updateLiveChart(data) {
    if (!trendChart) return;
    
    // Use current time for the x-axis label
    const timeStr = new Date(data.timestamp).toLocaleTimeString('en-US', { 
        hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' 
    });
    
    trendChart.data.labels.push(timeStr);
    
    // Add new sensor values and failure probability
    trendChart.data.datasets[0].data.push(data.sensors.temperature);
    trendChart.data.datasets[1].data.push(data.sensors.vibration);
    trendChart.data.datasets[2].data.push(data.sensors.pressure);
    
    const prob = data.prediction ? (data.prediction.failure_probability * 100).toFixed(1) : 0;
    trendChart.data.datasets[3].data.push(prob);
    
    // Sliding window: keep the last 30 data points (~90 seconds of live data)
    if (trendChart.data.labels.length > 30) {
        trendChart.data.labels.shift();
        trendChart.data.datasets.forEach(dataset => dataset.data.shift());
    }
    
    trendChart.update('none');
}

// ===================== STATUS CARDS =====================
function updateStatusCards(summary) {
    if (!summary) return;
    animateNumber('countRunning', summary.running || 0);
    animateNumber('countWarning', summary.warning || 0);
    animateNumber('countCritical', summary.critical || 0);
    animateNumber('countOffline', summary.offline || 0);
}

function animateNumber(elementId, target) {
    const el = document.getElementById(elementId);
    if (!el) return;
    const current = parseInt(el.textContent) || 0;
    if (current === target) return;

    const duration = 400;
    const startTime = performance.now();

    function step(now) {
        const progress = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(current + (target - current) * eased);
        if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}

// ===================== SENSOR CARDS =====================
function updateSensorCards(sensors) {
    if (!sensors) return;

    const sensorMap = {
        temperature: { id: 'valTemp', barId: 'barTemp', cardId: 'sensorTemp', min: 30, max: 130, safeMin: 60, safeMax: 85 },
        vibration:   { id: 'valVib',  barId: 'barVib',  cardId: 'sensorVib',  min: 0,  max: 15,  safeMin: 0.5, safeMax: 4.0 },
        pressure:    { id: 'valPres', barId: 'barPres', cardId: 'sensorPres', min: 5,  max: 60,  safeMin: 25,  safeMax: 35 },
        rpm:         { id: 'valRPM',  barId: 'barRPM',  cardId: 'sensorRPM',  min: 400, max: 3000, safeMin: 1200, safeMax: 1800 },
        humidity:    { id: 'valHumid', barId: 'barHumid', cardId: 'sensorHumid', min: 10, max: 95, safeMin: 30, safeMax: 60 },
        power_consumption: { id: 'valPower', barId: 'barPower', cardId: 'sensorPower', min: 5, max: 55, safeMin: 15, safeMax: 30 },
    };

    for (const [key, cfg] of Object.entries(sensorMap)) {
        const val = sensors[key];
        if (val === undefined) continue;

        // Update value text
        const valEl = document.getElementById(cfg.id);
        if (valEl) valEl.textContent = typeof val === 'number' ? val.toFixed(key === 'rpm' ? 0 : 1) : val;

        // Update bar width
        const barEl = document.getElementById(cfg.barId);
        if (barEl) {
            const pct = Math.min(100, Math.max(0, ((val - cfg.min) / (cfg.max - cfg.min)) * 100));
            barEl.style.width = `${pct}%`;
        }

        // Update card state class (safe/warn/danger)
        const cardEl = document.getElementById(cfg.cardId);
        if (cardEl) {
            cardEl.classList.remove('safe', 'warn', 'danger');
            if (val >= cfg.safeMin && val <= cfg.safeMax) {
                cardEl.classList.add('safe');
            } else if (val < cfg.safeMin * 0.8 || val > cfg.safeMax * 1.2) {
                cardEl.classList.add('danger');
            } else {
                cardEl.classList.add('warn');
            }
        }
    }
}

// ===================== PREDICTION PANEL =====================
function updatePredictionPanel(prediction) {
    const riskPercent = document.getElementById('riskPercent');
    const riskLabel = document.getElementById('riskLabel');
    const riskArc = document.getElementById('riskArc');
    const predBadge = document.getElementById('predBadge');

    if (!prediction) {
        riskPercent.textContent = 'N/A';
        riskLabel.textContent = 'Model Not Loaded';
        predBadge.textContent = 'No Model';
        predBadge.className = 'prediction-badge';
        return;
    }

    const prob = prediction.failure_probability;
    const percent = (prob * 100).toFixed(1);
    const risk = prediction.risk_level;

    riskPercent.textContent = `${percent}%`;
    riskLabel.textContent = `${risk.toUpperCase()} RISK`;

    // Update arc (total arc length ≈ 251)
    const arcLength = prob * 251;
    riskArc.setAttribute('stroke-dasharray', `${arcLength}, 251`);

    // Color the risk percent
    if (risk === 'low' || risk === 'medium') {
        riskPercent.style.color = risk === 'low' ? 'var(--accent-green)' : 'var(--accent-amber)';
    } else {
        riskPercent.style.color = 'var(--accent-red)';
    }

    // Update badge
    if (prediction.prediction === 0) {
        predBadge.textContent = 'Normal Operation';
        predBadge.className = 'prediction-badge normal';
    } else {
        predBadge.textContent = 'Failure Warning';
        predBadge.className = 'prediction-badge danger';
    }
}

// ===================== ALERTS =====================
function updateAlerts(alerts) {
    if (!alerts) return;

    const dashAlertsList = document.getElementById('alertsList');
    const fullAlertsList = document.getElementById('fullAlertsList');
    const alertBadge = document.getElementById('alertBadge');

    // Count critical/warning alerts
    const urgentCount = alerts.filter(a => a.type === 'critical' || a.type === 'warning').length;
    alertBadge.textContent = urgentCount;

    const renderAlerts = (container, items) => {
        container.innerHTML = items.map(alert => `
            <div class="alert-item">
                <div class="alert-dot ${alert.type}"></div>
                <div class="alert-content">
                    <div class="alert-message">${alert.message}</div>
                    <div class="alert-time">${alert.timestamp}</div>
                </div>
                <span class="alert-type-badge ${alert.type}">${alert.type}</span>
            </div>
        `).join('');
    };

    // Dashboard shows top 4, alerts page shows all
    renderAlerts(dashAlertsList, alerts.slice(0, 4));
    renderAlerts(fullAlertsList, alerts);
}

// ===================== MACHINES =====================
function updateMachines(machines) {
    if (!machines) return;

    const grid = document.getElementById('machinesGrid');
    grid.innerHTML = Object.entries(machines).map(([id, m]) => `
        <div class="machine-card ${m.status}">
            <div class="machine-card-header">
                <div>
                    <div class="machine-name">${m.name}</div>
                    <div class="machine-id">${id}</div>
                </div>
                <span class="machine-status-badge ${m.status}">${m.status}</span>
            </div>
            <div class="machine-details">
                <div class="machine-detail">
                    <span class="machine-detail-label">Type</span>
                    <span class="machine-detail-value">${m.type}</span>
                </div>
                <div class="machine-detail">
                    <span class="machine-detail-label">Uptime</span>
                    <span class="machine-detail-value">${m.uptime.toLocaleString()}h</span>
                </div>
            </div>
        </div>
    `).join('');
}

// ===================== CHART =====================
function initChart() {
    const ctx = document.getElementById('trendChart');
    if (!ctx) return;

    trendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Temperature (°C)',
                    data: [],
                    borderColor: '#ef476f',
                    backgroundColor: 'rgba(239, 71, 111, 0.1)',
                    tension: 0.4,
                    pointRadius: 2,
                    borderWidth: 2,
                    fill: false,
                },
                {
                    label: 'Vibration (mm/s)',
                    data: [],
                    borderColor: '#06d6a0',
                    backgroundColor: 'rgba(6, 214, 160, 0.1)',
                    tension: 0.4,
                    pointRadius: 2,
                    borderWidth: 2,
                    fill: false,
                },
                {
                    label: 'Pressure (PSI)',
                    data: [],
                    borderColor: '#00b4d8',
                    backgroundColor: 'rgba(0, 180, 216, 0.1)',
                    tension: 0.4,
                    pointRadius: 2,
                    borderWidth: 2,
                    fill: false,
                },
                {
                    label: 'Failure Prob (%)',
                    data: [],
                    borderColor: '#ffd166',
                    backgroundColor: 'rgba(255, 209, 102, 0.15)',
                    tension: 0.4,
                    pointRadius: 2,
                    borderWidth: 2,
                    fill: true,
                    borderDash: [5, 3],
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        color: '#94a3b8',
                        font: { family: 'Inter', size: 11 },
                        boxWidth: 12,
                        padding: 16,
                        usePointStyle: true,
                        pointStyle: 'circle',
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(10, 14, 26, 0.9)',
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    borderWidth: 1,
                    titleFont: { family: 'Inter', weight: '600' },
                    bodyFont: { family: 'JetBrains Mono', size: 12 },
                    padding: 12,
                    cornerRadius: 8,
                }
            },
            scales: {
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.04)' },
                    ticks: {
                        color: '#64748b',
                        font: { family: 'JetBrains Mono', size: 10 },
                        maxRotation: 0,
                    }
                },
                y: {
                    grid: { color: 'rgba(255, 255, 255, 0.04)' },
                    ticks: {
                        color: '#64748b',
                        font: { family: 'JetBrains Mono', size: 10 },
                    }
                }
            }
        }
    });
}

async function fetchHistoryData() {
    try {
        const res = await fetch(`${API_BASE}/api/history`);
        if (!res.ok) throw new Error('History API error');
        const data = await res.json();

        if (trendChart) {
            trendChart.data.labels = data.timestamps;
            trendChart.data.datasets[0].data = data.temperature;
            trendChart.data.datasets[1].data = data.vibration;
            trendChart.data.datasets[2].data = data.pressure;
            trendChart.data.datasets[3].data = data.failure_probability.map(p => (p * 100).toFixed(1));
            trendChart.update('none');
        }
    } catch (err) {
        console.error('History fetch error:', err);
    }
}

// ===================== PREDICT FORM =====================
function initPredictForm() {
    const form = document.getElementById('predictForm');
    const btn = document.getElementById('btnPredict');

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        btn.classList.add('loading');
        btn.innerHTML = `<svg class="spinner" width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" fill="none" stroke-dasharray="30 60" /></svg> Analyzing...`;

        const formData = new FormData(form);
        const payload = {};
        for (const [key, val] of formData.entries()) {
            payload[key] = parseFloat(val);
        }

        try {
            const res = await fetch(`${API_BASE}/api/predict`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || 'Prediction failed');
            }

            const result = await res.json();
            showPredictionResult(result);
        } catch (err) {
            alert('Prediction error: ' + err.message);
        } finally {
            btn.classList.remove('loading');
            btn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg> Run Prediction`;
        }
    });
}

function showPredictionResult(result) {
    const panel = document.getElementById('predictResult');
    panel.style.display = 'block';

    const badge = document.getElementById('resultBadge');
    badge.textContent = result.prediction_label;
    badge.className = `result-badge ${result.prediction === 1 ? 'failure' : 'normal'}`;

    document.getElementById('resultProb').textContent = `${(result.failure_probability * 100).toFixed(2)}%`;

    const riskEl = document.getElementById('resultRisk');
    riskEl.textContent = result.risk_level.toUpperCase();
    riskEl.style.color = {
        low: 'var(--accent-green)',
        medium: 'var(--accent-amber)',
        high: 'var(--accent-red)',
        critical: 'var(--accent-red)'
    }[result.risk_level] || 'var(--text-primary)';

    document.getElementById('resultTime').textContent = new Date(result.timestamp).toLocaleString();

    const recEl = document.getElementById('resultRec');
    recEl.innerHTML = `
        <h4>🔧 Maintenance Recommendation</h4>
        <p>${result.recommendation}</p>
    `;

    // Smooth scroll to result
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
