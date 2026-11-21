// ORCA - Agentic AI Marine & Terrestrial Decision Support Platform
const BACKEND_URL = "http://127.0.0.1:5001/api/analyze";

let map, activeMarker, pfzCircle;

document.addEventListener("DOMContentLoaded", () => {
    initMap();
    setupEventListeners();
    // Default initial analysis on load
    runAnalysis("Indian Ocean");
});

function initMap() {
    map = L.map("map", {
        zoomControl: true,
        attributionControl: false
    }).setView([17.87, 79.08], 5);

    // OpenStreetMap standard tile layer (works reliably for land, cities, rivers & oceans)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18
    }).addTo(map);

    setTimeout(() => { map.invalidateSize(); }, 300);

    // Live coordinates badge following cursor
    const coordBadge = document.getElementById("coordDisplay");
    map.on("mousemove", (e) => {
        if (coordBadge) {
            coordBadge.textContent = `LAT: ${e.latlng.lat.toFixed(4)}° | LON: ${e.latlng.lng.toFixed(4)}°`;
        }
    });

    // CLICK MAP -> Updates location, telemetry, map view, and hazards
    map.on("click", (e) => {
        const queryText = `Coordinates ${e.latlng.lat.toFixed(2)}, ${e.latlng.lng.toFixed(2)}`;
        document.getElementById("queryInput").value = queryText;
        runAnalysis(queryText, e.latlng.lat, e.latlng.lng);
    });
}

function setupEventListeners() {
    const sendBtn = document.getElementById("sendBtn");
    const queryInput = document.getElementById("queryInput");
    const langSelect = document.getElementById("languageSelect");

    sendBtn.addEventListener("click", () => {
        const q = queryInput.value.trim();
        if (q) runAnalysis(q);
    });

    queryInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            const q = queryInput.value.trim();
            if (q) runAnalysis(q);
        }
    });

    // Preset query chips
    document.querySelectorAll(".chip-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            queryInput.value = btn.dataset.query;
            runAnalysis(btn.dataset.query);
        });
    });

    langSelect.addEventListener("change", () => {
        const q = queryInput.value.trim() || "Indian Ocean";
        runAnalysis(q);
    });
}

async function runAnalysis(queryText, lat = null, lon = null) {
    const runBtn = document.getElementById("sendBtn");
    const lang = document.getElementById("languageSelect").value;
    const reasoningBox = document.getElementById("reasoningFeed");

    runBtn.disabled = true;
    runBtn.textContent = "Synthesizing...";
    reasoningBox.innerHTML = `<div class="feed-loading">Orchestrating AI agents across ISRO Oceansat-3, IMD Telemetry & Geospatial Geofences...</div>`;

    try {
        const payload = {
            query: queryText,
            language: lang
        };
        if (lat !== null && lon !== null) {
            payload.lat = lat;
            payload.lon = lon;
        }

        const res = await fetch(BACKEND_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        if (!res.ok) throw new Error(`HTTP error ${res.status}`);
        const data = await res.json();

        updateDashboard(data);
        updateMap(data);
    } catch (err) {
        console.error("Agent error:", err);
        reasoningBox.innerHTML = `
            <div class="alert-box">
                <strong>Unable to reach ORCA Backend</strong><br>
                Please verify that <code>python app.py</code> is running in your terminal on <code>http://127.0.0.1:5001</code>.
            </div>`;
    } finally {
        runBtn.disabled = false;
        runBtn.textContent = "Run Marine Analysis";
    }
}

function updateDashboard(data) {
    // 1. Header Coordinates
    const coordBadge = document.getElementById("coordDisplay");
    if (coordBadge && data.location) {
        coordBadge.textContent = `SECTOR: ${data.location.name.toUpperCase()} (${data.location.lat.toFixed(2)}°N, ${data.location.lon.toFixed(2)}°E)`;
    }

    // 2. Venture Advisory Banner
    const verdictEl = document.getElementById("ventureVerdict");
    const badgeEl = document.getElementById("ventureBadge");
    const descEl = document.getElementById("ventureDesc");

    verdictEl.textContent = data.venture.verdict;
    verdictEl.className = `verdict-text ${data.venture.class}`;
    badgeEl.textContent = data.venture.badge;
    badgeEl.className = `verdict-badge ${data.venture.class}`;
    descEl.textContent = data.venture.desc;

    // 3. Primary Telemetry Strip
    document.getElementById("telemetrySST").textContent = data.venture.sst;
    document.getElementById("telemetryChl").textContent = data.venture.chl;
    document.getElementById("telemetryWave").textContent = data.venture.wave;
    document.getElementById("telemetryWind").textContent = data.venture.wind;

    // 4. Location Hazard Panel
    document.getElementById("selectedPlaceName").textContent = data.location.name;
    document.getElementById("hazardIce").textContent = data.hazards.ice_melting;
    document.getElementById("hazardFlood").textContent = data.hazards.flood_risk;
    document.getElementById("hazardQuake").textContent = data.hazards.earthquake_risk;
    document.getElementById("hazardSlide").textContent = data.hazards.landslide_risk;

    // 5. Left Rail: Autonomous Agents
    const agentRail = document.getElementById("agentRail");
    agentRail.innerHTML = data.agents.map(ag => `
        <div class="agent-card">
            <div class="agent-header">
                <span class="agent-name">${ag.name}</span>
                <span class="agent-status" style="color: ${ag.status_color}">${ag.status}</span>
            </div>
            <div class="agent-role">${ag.role}</div>
            <div class="agent-finding">${ag.finding}</div>
        </div>
    `).join("");

    // 6. Right Side: Multi-Agent Synthesis & Recommendations
    const reasoningBox = document.getElementById("reasoningFeed");
    const formattedSynthesis = data.synthesis.replace(/\n/g, "<br>").replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");

    reasoningBox.innerHTML = `
        <div class="synthesis-card">
            <div class="card-title">MULTI-AGENT EVIDENCE SYNTHESIS</div>
            <div class="synthesis-body">${formattedSynthesis}</div>
        </div>
        <div class="actions-card">
            <div class="card-title">OPERATIONAL ADVISORY & RECOMMENDATIONS</div>
            <ol class="action-list">
                ${data.actions.map(act => `<li>${act}</li>`).join("")}
            </ol>
        </div>
    `;
}

function updateMap(data) {
    const lat = data.location.lat;
    const lon = data.location.lon;
    const isLand = data.location.type === "inland";

    // Zoom appropriately (zoom 7 for inland state/city, zoom 5 for oceans)
    map.flyTo([lat, lon], isLand ? 7 : 5, { duration: 1.2 });
    setTimeout(() => { map.invalidateSize(); }, 300);

    // Clear old markers
    if (activeMarker) map.removeLayer(activeMarker);
    if (pfzCircle) map.removeLayer(pfzCircle);

    // Selected location marker
    activeMarker = L.circleMarker([lat, lon], {
        radius: 10,
        color: isLand ? "#f59e0b" : "#4fe3c1",
        fillColor: isLand ? "#f59e0b" : "#4fe3c1",
        fillOpacity: 0.95
    }).addTo(map).bindPopup(`<b>${data.location.name}</b><br>${isLand ? "Inland River & Disaster Sector" : "Inspected Marine Sector"}`).openPopup();

    // Only draw PFZ circle if it's a marine sector
    if (!isLand) {
        pfzCircle = L.circle([lat + 0.2, lon + 0.3], {
            radius: 25000,
            color: "#22c55e",
            weight: 2,
            fillColor: "#22c55e",
            fillOpacity: 0.25,
            dashArray: "4, 6"
        }).addTo(map).bindPopup(`<b>Potential Fishing Zone (PFZ)</b><br>High pelagic congregation zone`);
    }
}
