// What the map page does. It reads window.REZONING_DATA (from data/rezonings.js),
// puts a pin on the map for each open request, and shows details when clicked.
// It only shows what the city's data says: anything missing reads "not listed".

(function () {
  const DATA = window.REZONING_DATA;
  const CITY_COLORS = { Raleigh: "#c2410c", Durham: "#1d4ed8" };
  const CITY_ORDER = ["Raleigh", "Durham"];

  const panel = document.getElementById("panel");
  const body = document.getElementById("panel-body");
  const foot = document.getElementById("panel-foot");
  const filtersEl = document.getElementById("filters");

  if (!DATA) {
    body.innerHTML = '<p class="empty">No data found. Run <span class="code">python3 scripts/fetch_data.py</span> first.</p>';
    return;
  }

  // ---------- Small helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const NOT_LISTED = '<span class="not-listed">not listed</span>';
  const show = (v) => (v === null || v === undefined || v === "" ? NOT_LISTED : esc(v));
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : null);

  function fmtDate(iso) {
    if (!iso) return null;
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  function fmtDateTime(iso) {
    return new Date(iso).toLocaleString("en-US", {
      timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric",
      hour: "numeric", minute: "2-digit", timeZoneName: "short",
    });
  }
  const fmtNum = (n) => (n === null || n === undefined ? null : Number(n).toLocaleString("en-US"));
  const dot = (city) => `<span class="dot" style="background:${CITY_COLORS[city] || "#666"}"></span>`;

  // ---------- Map ----------
  // "tolerance" makes each pin easier to tap with a finger.
  const map = L.map("map", { zoomControl: false, renderer: L.canvas({ tolerance: 8 }) }).setView([35.85, -78.75], 10);
  L.control.zoom({ position: "topleft" }).addTo(map);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  const records = DATA.records.filter((r) => r.is_open);
  const markers = new Map();
  let activeCity = "All";
  let selectedId = null;

  records.forEach((r) => {
    if (r.lat == null || r.lng == null) return; // no location from the city: no pin
    const m = L.circleMarker([r.lat, r.lng], {
      radius: 8, weight: 2, color: "#fff", fillColor: CITY_COLORS[r.city] || "#666", fillOpacity: 0.95,
    });
    m.bindTooltip(esc(r.case_number || r.address || "Rezoning request"), { direction: "top", offset: [0, -6] });
    m.on("click", () => selectCase(r.id, false));
    markers.set(r.id, m);
  });

  function visible() {
    return records.filter((r) => activeCity === "All" || r.city === activeCity);
  }

  function refreshMarkers() {
    const vis = new Set(visible().map((r) => r.id));
    markers.forEach((m, id) => {
      if (vis.has(id)) m.addTo(map); else m.remove();
      const sel = id === selectedId;
      m.setStyle({ radius: sel ? 12 : 8, weight: sel ? 3 : 2, color: sel ? "#1d2330" : "#fff" });
      if (sel) m.bringToFront();
    });
  }

  // On phones the list covers the bottom of the map, so leave room for it.
  const isPhone = () => window.matchMedia("(max-width: 760px)").matches;
  const sheetHeight = () => (isPhone() ? panel.offsetHeight : 0);

  function fitToVisible() {
    const pts = visible().filter((r) => r.lat != null).map((r) => [r.lat, r.lng]);
    if (pts.length) map.fitBounds(pts, {
      paddingTopLeft: [40, 40], paddingBottomRight: [40, 40 + sheetHeight()], maxZoom: 14,
    });
  }

  // Center a pin in the part of the map you can actually see.
  function centerOn(r) {
    const zoom = Math.max(map.getZoom(), 14);
    const pt = map.project([r.lat, r.lng], zoom).add([0, sheetHeight() / 2]);
    map.setView(map.unproject(pt, zoom), zoom);
  }

  // ---------- City filter ----------
  function renderFilters() {
    const cities = CITY_ORDER.filter((c) => DATA.cities[c]);
    const opts = ["All", ...cities];
    filtersEl.innerHTML = opts.map((c) => {
      const n = c === "All" ? records.length : records.filter((r) => r.city === c).length;
      return `<button class="chip" data-city="${esc(c)}" aria-pressed="${c === activeCity}">
        ${c === "All" ? "" : dot(c)}${esc(c === "All" ? "All" : c)} <span class="count">${n}</span></button>`;
    }).join("");
    filtersEl.querySelectorAll(".chip").forEach((b) =>
      b.addEventListener("click", () => {
        activeCity = b.dataset.city;
        selectedId = null;
        renderFilters();
        renderList();
        refreshMarkers();
        fitToVisible();
      })
    );
  }

  // ---------- Panel: list view ----------
  function renderList() {
    const list = visible();
    const notYet = CITY_ORDER.filter((c) => !DATA.cities[c]);
    body.innerHTML = `
      <div class="list-head"><h2>Open requests</h2><span>${list.length} shown</span></div>
      ${list.length ? "" : '<p class="empty">No open requests in this view.</p>'}
      <ul class="case-list">
        ${list.map((r) => `
          <li><button class="case-item" data-id="${esc(r.id)}">
            <div class="row1">${dot(r.city)}${esc(r.city)} · ${show(r.case_number)}</div>
            <div class="addr">${r.project_name ? esc(r.project_name) : show(r.address)}</div>
            <div class="req">Requested: ${show(r.requested_zoning)}</div>
          </button></li>`).join("")}
      </ul>
      ${notYet.length ? `<p class="source">${esc(notYet.join(" and "))} data has not been added yet.</p>` : ""}`;
    body.querySelectorAll(".case-item").forEach((b) =>
      b.addEventListener("click", () => selectCase(b.dataset.id, true))
    );
    body.scrollTop = 0;
  }

  // ---------- Panel: one case ----------
  // Short zoning codes (Raleigh) get the code style; long written-out text (Durham) stays plain.
  const zone = (z) => (z.length <= 40 ? `<span class="code">${esc(z)}</span>` : `<strong>${esc(z)}</strong>`);

  function explainList(items) {
    if (!items || !items.length) return "";
    return `<ul class="explain"><li class="explain-label">What these codes mean:</li>${items.map((e) => `<li><span class="code">${esc(e.code)}</span> ${esc(e.meaning)}</li>`).join("")}</ul>`;
  }

  // A plain-English summary built only from fields the city provided.
  function summary(r) {
    const parts = [];
    const where = r.address ? esc(r.address) : "This site";
    const size = r.acres != null ? ` (${r.acres_note ? "about " : ""}${esc(r.acres)} acres)` : "";
    if (r.description) {
      // The city's own description already explains the change, so quote it.
      if (r.address) parts.push(`${esc(r.address)}${size}.`);
      else if (r.acres != null) parts.push(`Site size: ${r.acres_note ? "about " : ""}${esc(r.acres)} acres.`);
      parts.push(`The city describes the request as: “${esc(r.description)}”`);
    } else if (r.current_zoning && r.requested_zoning) {
      parts.push(`${where}${size} is currently zoned ${zone(r.current_zoning)}. The request is to change it to ${zone(r.requested_zoning)}.`);
    } else if (r.requested_zoning) {
      parts.push(`${where}${size}: the request is to change the zoning to ${zone(r.requested_zoning)}.`);
    }
    if (r.status) parts.push(`The city lists its status as <strong>${esc(r.status)}</strong>${r.status_date ? ` as of ${esc(fmtDate(r.status_date))}` : ""}.`);
    const hearings = (r.milestones || []).filter((m) => /Commission|Council|Commissioners/.test(m.label));
    if (hearings.length) {
      parts.push("Hearing dates listed by the city: " + hearings.map((m) => `${esc(m.label)}, ${esc(m.as_written)}`).join("; ") + ".");
    }
    return parts.join(" ");
  }

  // Sizes copied word for word from the city's description, e.g. "up to 350 apartment units".
  function quoted(num, phrases) {
    if (phrases && phrases.length) {
      return `${phrases.map((p) => "“" + esc(p) + "”").join("; ")} <span class="note">(from the city's description)</span>`;
    }
    return show(fmtNum(num));
  }

  function milestonesSection(r) {
    const ms = r.milestones || [];
    if (!ms.length) return "";
    return `<div class="section"><h3>Schedule (as listed by the city)</h3><dl class="facts">
      ${ms.map((m) => `<dt>${esc(m.label)}</dt><dd>${esc(m.as_written)}</dd>`).join("")}
    </dl></div>`;
  }

  function renderDetail(r) {
    const links = (r.links || []).filter((l) => safeUrl(l.url));
    body.innerHTML = `
      <button class="back" id="back">&larr; All open requests</button>
      <article class="detail">
        <div class="eyebrow">${dot(r.city)}${esc(r.city)} · Case ${show(r.case_number)}</div>
        <h2>${r.project_name ? esc(r.project_name) : show(r.address)}</h2>
        ${r.status ? `<span class="badge">${esc(r.status)}</span>` : ""}
        <p class="summary">${summary(r)}</p>

        <div class="section">
          <h3>What's there now</h3>
          <div>Zoning: ${r.current_zoning ? zone(r.current_zoning) : NOT_LISTED}</div>
          ${explainList(r.current_zoning_explained)}
        </div>

        <div class="section">
          <h3>What they want</h3>
          <div>Requested zoning: ${r.requested_zoning ? zone(r.requested_zoning) : NOT_LISTED}</div>
          ${explainList(r.requested_zoning_explained)}
          <div style="margin-top:8px">Project description: ${show(r.description)}</div>
        </div>

        <div class="section">
          <h3>Details</h3>
          <dl class="facts">
            <dt>Address</dt><dd>${show(r.address)}</dd>
            <dt>Acres</dt><dd>${r.acres != null ? `${esc(r.acres)}${r.acres_note ? ` <span class="note">(${esc(r.acres_note)})</span>` : ""}` : NOT_LISTED}</dd>
            <dt>Proposed use</dt><dd>${show(r.proposed_use)}</dd>
            <dt>Units</dt><dd>${quoted(r.units, r.units_as_written)}</dd>
            <dt>Square feet</dt><dd>${quoted(r.square_feet, r.square_feet_as_written)}</dd>
            <dt>Applicant</dt><dd>${show(r.applicant)}</dd>
            <dt>Date filed</dt><dd>${show(fmtDate(r.date_filed))}</dd>
            <dt>Status</dt><dd>${show(r.status)}</dd>
            <dt>Status date</dt><dd>${show(fmtDate(r.status_date))}</dd>
            <dt>Decision date</dt><dd>${show(fmtDate(r.decision_date))}</dd>
            <dt>City staff contact</dt><dd>${show(r.staff_contact)}</dd>
            ${r.related_case_numbers && r.related_case_numbers.length ? `<dt>Related cases</dt><dd>${esc(r.related_case_numbers.join(", "))}</dd>` : ""}
          </dl>
        </div>
        ${milestonesSection(r)}

        <div class="section">
          <h3>Official city links</h3>
          ${links.length ? `<ul class="links">${links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a></li>`).join("")}</ul>` : NOT_LISTED}
        </div>

        <p class="source">Source: ${esc(r.source)}.${(r.requested_zoning_explained || []).length || (r.current_zoning_explained || []).length ? " Zoning code meanings come from the city's own zoning data." : ""}
        Data pulled ${esc(fmtDateTime(DATA.cities[r.city].pulled_at))}.</p>
      </article>`;
    document.getElementById("back").addEventListener("click", () => {
      selectedId = null;
      renderList();
      refreshMarkers();
    });
    body.scrollTop = 0;
  }

  function selectCase(id, fromList) {
    const r = records.find((x) => x.id === id);
    if (!r) return;
    selectedId = id;
    renderDetail(r);
    refreshMarkers();
    panel.classList.remove("collapsed");
    if (r.lat != null && (fromList || isPhone())) centerOn(r);
  }

  // ---------- Footer: when data was pulled ----------
  foot.innerHTML = CITY_ORDER.filter((c) => DATA.cities[c]).map((c) => {
    const info = DATA.cities[c];
    return `${dot(c)} <strong>${esc(c)}</strong> data pulled ${esc(fmtDateTime(info.pulled_at))}
      (<a href="${esc(info.source_url)}" target="_blank" rel="noopener">source</a>)`;
  }).join("<br>");

  // ---------- Phone bottom sheet: tap the handle to resize ----------
  document.getElementById("grabber").addEventListener("click", () => {
    if (panel.classList.contains("collapsed")) panel.classList.remove("collapsed");
    else if (panel.classList.contains("expanded")) { panel.classList.remove("expanded"); panel.classList.add("collapsed"); }
    else panel.classList.add("expanded");
    setTimeout(() => map.invalidateSize(), 250);
  });

  renderFilters();
  renderList();
  refreshMarkers();
  fitToVisible();
})();
