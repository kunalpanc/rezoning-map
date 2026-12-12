// Plat: what the page does.
// Reads window.REZONING_DATA (made by scripts/fetch_data.py) and builds every
// section: the stats, the map and list, the hearing timeline and the charts.
// Rule: only show what the cities publish. Anything missing reads "not listed".
{
  const DATA = window.REZONING_DATA;
  const COLORS = { Raleigh: "#c2410c", Durham: "#1d4ed8" };
  const CITIES = ["Raleigh", "Durham"];
  const $ = (id) => document.getElementById(id);

  // ---------- Small helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const NOT_LISTED = '<span class="not-listed">not listed</span>';
  const show = (v) => (v === null || v === undefined || v === "" ? NOT_LISTED : esc(v));
  const fmtNum = (n) => (n === null || n === undefined ? null : Number(n).toLocaleString("en-US"));
  const dot = (city) => `<span class="dot" style="background:${COLORS[city] || "#666"}"></span>`;
  const parseISO = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
  const fmtDate = (iso, opts = { month: "short", day: "numeric", year: "numeric" }) => (iso ? parseISO(iso).toLocaleDateString("en-US", opts) : null);
  const fmtDateTime = (iso) => new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  const now = new Date();
  const TODAY = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const isPhone = () => window.matchMedia("(max-width: 980px)").matches;

  if (!DATA) {
    document.querySelector("main").innerHTML = '<p class="empty">No data yet. Run <span class="code">python3 scripts/fetch_data.py</span>.</p>';
    throw new Error("No data");
  }
  const records = DATA.records.filter((r) => r.is_open);
  const byId = new Map(records.map((r) => [r.id, r]));

  // Upcoming public hearings (only cities that publish dates; today Durham).
  const HEARING = /Commission|Council|Commissioners/;
  const hearingsOf = (r) => (r.milestones || []).filter((m) => HEARING.test(m.label) && m.date && m.date >= TODAY);
  const nextHearing = (r) => hearingsOf(r).sort((a, b) => a.date.localeCompare(b.date))[0] || null;

  // ---------- Hero: blueprint plat drawing ----------
  function drawPlat() {
    const widths = [62, 74, 58, 80, 66, 72, 60];
    let lots = "", labels = "", n = 101, x0 = 34;
    const rows = [[46, 120], [166, 110]];
    const marks = { "0-2": "r", "1-4": "d" };
    rows.forEach(([y, h], ri) => {
      let x = x0;
      widths.forEach((w, wi) => {
        const k = `${ri}-${wi}`;
        const fill = marks[k] === "r" ? "url(#hatchR)" : marks[k] === "d" ? "url(#hatchD)" : "none";
        lots += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
        labels += `<text x="${x + w / 2}" y="${y + h / 2 + 4}">${n++}</text>`;
        x += w;
      });
    });
    $("plat-drawing").innerHTML = `
      <defs>
        <pattern id="hatchR" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="rgba(255,138,76,.22)"/><line x1="0" y1="0" x2="0" y2="7" stroke="#ff8a4c" stroke-width="2"/></pattern>
        <pattern id="hatchD" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="7" height="7" fill="rgba(143,184,255,.2)"/><line x1="0" y1="0" x2="0" y2="7" stroke="#8fb8ff" stroke-width="2"/></pattern>
      </defs>
      <path d="M-20 352 C 130 318, 300 400, 540 318" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="52"/>
      <path d="M-20 352 C 130 318, 300 400, 540 318" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.2" stroke-dasharray="10 8"/>
      <g transform="rotate(-5 260 170)">
        <g fill="none" stroke="rgba(255,255,255,.62)" stroke-width="1.3">${lots}</g>
        <g style="font: 500 11px Inter, sans-serif; fill: rgba(255,255,255,.55); text-anchor: middle; stroke: none">${labels}</g>
        <line x1="24" y1="166" x2="${x0 + widths.reduce((a, b) => a + b, 0) + 10}" y2="166" stroke="rgba(255,255,255,.35)" stroke-dasharray="3 5"/>
        <g class="pin"><circle cx="${x0 + 62 + 74 + 29}" cy="106" r="16" fill="none" stroke="#ff8a4c" stroke-width="1.5" opacity=".6"><animate attributeName="r" values="10;22;10" dur="3.2s" repeatCount="indefinite"/><animate attributeName="opacity" values=".7;0;.7" dur="3.2s" repeatCount="indefinite"/></circle><circle cx="${x0 + 62 + 74 + 29}" cy="106" r="8" fill="#ff8a4c" stroke="#fff" stroke-width="3"/></g>
        <g class="pin"><circle cx="${x0 + 62 + 74 + 58 + 80 + 33}" cy="221" r="8" fill="#8fb8ff" stroke="#fff" stroke-width="3"/></g>
        <text x="${x0 + 62 + 74 + 29}" y="34" style="font: 600 12px Inter, sans-serif; fill: #ffb48c; text-anchor: middle">Raleigh</text>
        <text x="${x0 + 62 + 74 + 58 + 80 + 33}" y="294" style="font: 600 12px Inter, sans-serif; fill: #b9d4ff; text-anchor: middle">Durham</text>
      </g>
      <g transform="translate(478 40)" stroke="rgba(255,255,255,.7)" fill="none" stroke-width="1.4">
        <circle r="17"/><path d="M0 -12 L6 8 L0 4 L-6 8 Z" fill="rgba(255,255,255,.85)" stroke="none"/>
        <text y="-22" style="font: 600 11px Inter, sans-serif; fill: rgba(255,255,255,.8); text-anchor: middle; stroke: none">N</text>
      </g>`;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) $("plat-drawing").querySelectorAll("animate").forEach((a) => a.remove());
  }

  // ---------- Hero: live numbers ----------
  function renderStats() {
    const s = DATA.stats || {};
    const byCity = CITIES.filter((c) => s.open_by_city && s.open_by_city[c]).map((c) => `${s.open_by_city[c]} ${c}`).join(" · ");
    const upcoming = records.flatMap((r) => hearingsOf(r).map((m) => ({ r, m }))).sort((a, b) => a.m.date.localeCompare(b.m.date));
    const next = upcoming[0];
    const items = [
      [fmtNum(records.length), "Open rezoning requests", byCity],
      [s.units_listed ? fmtNum(s.units_listed) : "—", "Housing units proposed", s.cases_with_units ? `In the ${s.cases_with_units} requests that list a number` : "Not listed"],
      [s.acres_total ? fmtNum(s.acres_total) : "—", "Acres under request", "Durham acres measured from city maps"],
      [next ? fmtDate(next.m.date, { month: "short", day: "numeric" }) : "—", "Next public hearing", next ? `${next.m.label} · ${next.r.project_name || next.r.case_number}` : "None listed"],
    ];
    $("stats").innerHTML = items.map(([v, label, fine]) =>
      `<div><dd>${esc(v)}</dd><dt>${esc(label)}<span class="fine">${esc(fine)}</span></dt></div>`).join("");
  }

  // ---------- Explorer state ----------
  const state = { city: "All", type: "All", q: "", sort: "newest", selected: null };

  function filtered() {
    const q = state.q.trim().toLowerCase();
    let list = records.filter((r) =>
      (state.city === "All" || r.city === state.city) &&
      (state.type === "All" || (r.requested_zoning_type || "Not listed") === state.type) &&
      (!q || [r.case_number, r.project_name, r.address, r.description, r.requested_zoning, r.current_zoning]
        .some((v) => v && String(v).toLowerCase().includes(q))));
    const key = {
      newest: (r) => r.date_filed || String(r.case_year || ""),
      hearing: (r) => (nextHearing(r) || {}).date || "9999",
      acres: (r) => r.acres || 0,
      units: (r) => r.units || 0,
    }[state.sort];
    const asc = state.sort === "hearing";
    return list.sort((a, b) => {
      const ka = key(a), kb = key(b);
      return (ka < kb ? -1 : ka > kb ? 1 : 0) * (asc ? 1 : -1);
    });
  }

  // ---------- Map ----------
  const map = L.map("map", { zoomControl: false, scrollWheelZoom: false, renderer: L.canvas({ tolerance: 8 }) }).setView([35.87, -78.75], 10);
  L.control.zoom({ position: "topright" }).addTo(map);
  map.on("focus click", () => map.scrollWheelZoom.enable());
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  const markers = new Map();
  records.forEach((r) => {
    if (r.lat == null || r.lng == null) return;
    const m = L.circleMarker([r.lat, r.lng], { radius: 8, weight: 2, color: "#fff", fillColor: COLORS[r.city], fillOpacity: 0.95 });
    m.bindTooltip(esc(r.project_name || r.address || r.case_number), { direction: "top", offset: [0, -6] });
    m.on("click", () => openCase(r.id, { fromMap: true }));
    markers.set(r.id, m);
  });
  function refreshMarkers(list) {
    const vis = new Set(list.map((r) => r.id));
    markers.forEach((m, id) => {
      if (vis.has(id)) m.addTo(map); else m.remove();
      const sel = id === state.selected;
      m.setStyle({ radius: sel ? 12 : 8, weight: sel ? 3 : 2, color: sel ? "#12161d" : "#fff" });
      if (sel) m.bringToFront();
    });
  }
  function fit(list) {
    const pts = list.filter((r) => r.lat != null).map((r) => [r.lat, r.lng]);
    if (pts.length) map.fitBounds(pts, { padding: [36, 36], maxZoom: 14 });
  }

  // ---------- Toolbar ----------
  function renderToolbar() {
    $("city-chips").innerHTML = ["All", ...CITIES.filter((c) => DATA.cities[c])].map((c) => {
      const n = c === "All" ? records.length : records.filter((r) => r.city === c).length;
      return `<button class="chip" data-city="${esc(c)}" aria-pressed="${c === state.city}">${c === "All" ? "" : dot(c)}${esc(c)} <span class="count">${n}</span></button>`;
    }).join("");
    const types = [...new Set(records.map((r) => r.requested_zoning_type || "Not listed"))].sort((a, b) => (a === "Not listed") - (b === "Not listed") || a.localeCompare(b));
    $("type-filter").innerHTML = ["All", ...types].map((t) => `<option value="${esc(t)}"${t === state.type ? " selected" : ""}>${esc(t === "All" ? "All types" : t)}</option>`).join("");
  }
  $("city-chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    state.city = b.dataset.city; renderToolbar(); update(true);
  });
  $("type-filter").addEventListener("change", (e) => { state.type = e.target.value; update(true); });
  $("sort").addEventListener("change", (e) => { state.sort = e.target.value; update(false); });
  $("q").addEventListener("input", (e) => { state.q = e.target.value; update(false); });

  // ---------- List ----------
  function sizeLine(r) {
    const parts = [];
    if (r.requested_zoning_type) parts.push(r.requested_zoning_type);
    if (r.acres != null) parts.push(`${r.acres_note ? "≈" : ""}${r.acres} acres`);
    if (r.units_as_written && r.units_as_written.length) parts.push(r.units_as_written[0]);
    else if (r.square_feet_as_written && r.square_feet_as_written.length) parts.push(r.square_feet_as_written[0]);
    return parts.join(" · ");
  }
  function renderList(list) {
    $("list-pane").innerHTML = `
      <div class="list-meta"><span>${list.length} open request${list.length === 1 ? "" : "s"}</span><span>${state.city === "All" ? "Both cities" : esc(state.city)}</span></div>
      ${list.length ? "" : '<p class="empty">Nothing matches. Try a different search or filter.</p>'}
      <ul class="case-list">${list.map((r) => {
        const h = nextHearing(r);
        return `<li><button class="case-item${r.id === state.selected ? " active" : ""}" data-id="${esc(r.id)}">
          <div class="meta">${dot(r.city)}${esc(r.city)} · ${show(r.case_number)}</div>
          <div class="title">${esc(r.project_name || r.address || r.case_number)}</div>
          <div class="sub">${esc(sizeLine(r)) || "Requested: " + show(r.requested_zoning)}</div>
          ${h ? `<span class="pill">${esc(h.label)} · ${esc(fmtDate(h.date, { month: "short", day: "numeric" }))}</span>` : ""}
        </button></li>`;
      }).join("")}</ul>`;
  }
  $("list-pane").addEventListener("click", (e) => {
    if (e.target.closest("#back")) { closeCase(); return; }
    const b = e.target.closest(".case-item"); if (b) openCase(b.dataset.id, {});
  });

  function update(refit) {
    if (state.selected) { state.selected = null; history.replaceState(null, "", location.pathname + location.search); }
    const list = filtered();
    renderList(list);
    refreshMarkers(list);
    if (refit) fit(list);
  }

  // ---------- Case detail ----------
  const zone = (z) => (z.length <= 40 ? `<span class="code">${esc(z)}</span>` : `<strong>${esc(z)}</strong>`);
  function explainList(items) {
    if (!items || !items.length) return "";
    return `<ul class="explain"><li>What these codes mean:</li>${items.map((e) => `<li><span class="code">${esc(e.code)}</span> ${esc(e.meaning)}</li>`).join("")}</ul>`;
  }
  function quoted(num, phrases) {
    if (phrases && phrases.length) return `${phrases.map((p) => "“" + esc(p) + "”").join("; ")} <span class="note">(from the city's description)</span>`;
    return show(fmtNum(num));
  }
  function summary(r) {
    const parts = [];
    const size = r.acres != null ? ` (${r.acres_note ? "about " : ""}${esc(r.acres)} acres)` : "";
    if (r.description) {
      if (r.address) parts.push(`${esc(r.address)}${size}.`);
      parts.push(`The city describes the request as: “${esc(r.description)}”`);
    } else if (r.current_zoning && r.requested_zoning) {
      parts.push(`${r.address ? esc(r.address) : "This site"}${size} is zoned ${zone(r.current_zoning)}. The request is to change it to ${zone(r.requested_zoning)}.`);
    }
    return parts.join(" ");
  }
  function detailHTML(r) {
    const h = nextHearing(r);
    const links = (r.links || []).filter((l) => /^https?:\/\//.test(l.url));
    return `<article class="detail">
      <div class="meta">${dot(r.city)}${esc(r.city)} · Case ${show(r.case_number)}</div>
      <h3>${esc(r.project_name || r.address || r.case_number)}</h3>
      ${r.status ? `<span class="status">${esc(r.status)}</span>` : ""}
      <p class="summary">${summary(r)}</p>
      <div class="keyfacts">
        <div><span>Requested zoning type</span><strong>${show(r.requested_zoning_type)}</strong></div>
        <div><span>Site size</span><strong>${r.acres != null ? `${r.acres_note ? "≈ " : ""}${esc(r.acres)} acres` : NOT_LISTED}</strong></div>
        <div><span>Date filed</span><strong>${show(fmtDate(r.date_filed))}</strong></div>
        <div><span>Next hearing</span><strong>${h ? `${esc(fmtDate(h.date))}` : NOT_LISTED}</strong></div>
      </div>
      <div class="block"><h4>What's there now</h4>Zoning: ${r.current_zoning ? zone(r.current_zoning) : NOT_LISTED}${explainList(r.current_zoning_explained)}</div>
      <div class="block"><h4>What they want</h4>Requested zoning: ${r.requested_zoning ? zone(r.requested_zoning) : NOT_LISTED}${explainList(r.requested_zoning_explained)}</div>
      ${(r.milestones || []).length ? `<div class="block"><h4>Schedule, as listed by the city</h4><dl class="facts">${r.milestones.map((m) => `<dt>${esc(m.label)}</dt><dd>${esc(m.as_written)}</dd>`).join("")}</dl></div>` : ""}
      <div class="block"><h4>All details</h4><dl class="facts">
        <dt>Address</dt><dd>${show(r.address)}</dd>
        <dt>Acres</dt><dd>${r.acres != null ? `${esc(r.acres)}${r.acres_note ? ` <span class="note">(${esc(r.acres_note)})</span>` : ""}` : NOT_LISTED}</dd>
        <dt>Proposed use</dt><dd>${show(r.proposed_use)}</dd>
        <dt>Units</dt><dd>${quoted(r.units, r.units_as_written)}</dd>
        <dt>Square feet</dt><dd>${quoted(r.square_feet, r.square_feet_as_written)}</dd>
        <dt>Applicant</dt><dd>${show(r.applicant)}</dd>
        <dt>Date filed</dt><dd>${show(fmtDate(r.date_filed))}</dd>
        ${DATA.history ? `<dt>First seen by Plat</dt><dd>${r.first_seen ? esc(fmtDate(r.first_seen)) : `already listed when tracking started (${esc(fmtDate(DATA.history.tracking_started))})`}</dd>` : ""}
        <dt>Status</dt><dd>${show(r.status)}</dd>
        <dt>Decision date</dt><dd>${show(fmtDate(r.decision_date))}</dd>
        <dt>City staff contact</dt><dd>${show(r.staff_contact)}</dd>
        ${(r.related_case_numbers || []).length ? `<dt>Related cases</dt><dd>${esc(r.related_case_numbers.join(", "))}</dd>` : ""}
      </dl></div>
      <div class="block"><h4>Official city links</h4>${links.length ? `<ul class="links">${links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a></li>`).join("")}</ul>` : NOT_LISTED}</div>
      <button class="share" data-share="${esc(r.id)}">Copy link to this case</button>
      <p class="source">Source: ${esc(r.source)}. Data pulled ${esc(fmtDateTime(DATA.cities[r.city].pulled_at))}.</p>
    </article>`;
  }

  function openCase(id, { fromMap = false, fromHash = false } = {}) {
    const r = byId.get(id); if (!r) return;
    state.selected = id;
    history.replaceState(null, "", `#case-${id}`);
    if (isPhone()) {
      $("sheet-body").innerHTML = detailHTML(r);
      $("sheet").hidden = false;
      document.body.style.overflow = "hidden";
    } else {
      $("list-pane").innerHTML = `<button class="back" id="back">&larr; All open requests</button>${detailHTML(r)}`;
      $("list-pane").scrollTop = 0;
    }
    refreshMarkers(filtered());
    if (r.lat != null && (!fromMap || fromHash)) map.setView([r.lat, r.lng], Math.max(map.getZoom(), 14));
    if (fromHash) $("explore").scrollIntoView();
  }
  function closeCase() {
    state.selected = null;
    history.replaceState(null, "", location.pathname + location.search);
    $("sheet").hidden = true;
    document.body.style.overflow = "";
    const list = filtered();
    renderList(list);
    refreshMarkers(list);
  }
  $("sheet-close").addEventListener("click", closeCase);
  $("sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") closeCase(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && state.selected) closeCase(); });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-share]"); if (!b) return;
    const url = `${location.origin}${location.pathname}#case-${b.dataset.share}`;
    try { await navigator.clipboard.writeText(url); b.textContent = "Link copied"; }
    catch { b.textContent = url; }
  });

  // ---------- Coming up ----------
  function renderTimeline() {
    const items = records.flatMap((r) => hearingsOf(r).map((m) => ({ r, m }))).sort((a, b) => a.m.date.localeCompare(b.m.date));
    const hearingCities = CITIES.filter((c) => records.some((r) => r.city === c && (r.milestones || []).length));
    const without = CITIES.filter((c) => DATA.cities[c] && !hearingCities.includes(c));
    $("upcoming-note").innerHTML = `Planning Commission and City Council dates, taken from ${hearingCities.length === 1 ? esc(hearingCities[0]) + "'s" : "the cities'"} case data.` +
      (without.length ? ` ${esc(without.join(" and "))} doesn't include hearing dates in its data; see the <a href="https://raleighnc.gov/planning/services/rezoning-process/rezoning-cases" target="_blank" rel="noopener">city's rezoning cases page</a>.` : "");
    const LIMIT = 8;
    const draw = (all) => {
      const shown = all ? items : items.slice(0, LIMIT);
      $("timeline").innerHTML = (items.length ? "" : '<li class="empty">No upcoming hearings are listed right now.</li>') +
        shown.map(({ r, m }) => {
          const d = parseISO(m.date);
          return `<li data-id="${esc(r.id)}" tabindex="0">
            <div class="when"><span class="m">${d.toLocaleDateString("en-US", { month: "short" })}</span><span class="d">${d.getDate()}</span><span class="y">${d.toLocaleDateString("en-US", { weekday: "short" })} · ${d.getFullYear()}</span></div>
            <div class="what"><div class="body">${dot(r.city)} ${esc(m.label)}</div><div class="name">${esc(r.project_name || r.case_number)}</div><div class="desc">${esc(r.description || sizeLine(r))}</div></div>
          </li>`;
        }).join("") +
        (!all && items.length > LIMIT ? `<li class="more" style="display:block;text-align:center;font-weight:600;color:var(--durham)">Show all ${items.length} hearings</li>` : "");
    };
    draw(false);
    $("timeline").addEventListener("click", (e) => {
      if (e.target.closest(".more")) { draw(true); return; }
      const li = e.target.closest("li[data-id]"); if (!li) return;
      $("explore").scrollIntoView(); openCase(li.dataset.id, {});
    });
    $("timeline").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.click(); });
  }

  // ---------- What's new (Plat's own daily history) ----------
  function renderChanges() {
    const h = DATA.history;
    const note = $("changes-note"), feed = $("feed");
    if (!h) { note.textContent = "History isn't available yet."; return; }
    const started = fmtDate(h.tracking_started, { month: "long", day: "numeric", year: "numeric" });
    note.textContent = `Plat checks the cities' data every morning and records anything that changed. Tracking started ${started}.`;
    const events = h.events || [];
    if (!events.length) {
      feed.innerHTML = `<div class="feed-empty"><span class="pulse"></span><div><strong>No changes recorded yet.</strong>
        Plat started tracking on ${esc(started)}. New requests, status changes and newly scheduled hearings will appear here as the cities update their data.</div></div>`;
      return;
    }
    const TAG = { new: "New request", status: "Status change", hearing: "Hearing set", decision: "Decision", removed: "No longer listed", back: "Listed again" };
    const line = (e) => {
      if (e.kind === "new") return "first appeared in the city's data";
      if (e.kind === "status") return `${esc(e.from || "no status")} → <strong>${esc(e.to || "no status")}</strong>`;
      if (e.kind === "hearing") return `${esc(e.label)} on <strong>${esc(fmtDate(e.to))}</strong>`;
      if (e.kind === "decision") return `decision dated ${esc(fmtDate(e.to))}`;
      if (e.kind === "removed") return "no longer appears in the city's data";
      if (e.kind === "back") return "appears in the city's data again";
      return "";
    };
    const days = [];
    events.forEach((e) => { const last = days[days.length - 1]; if (last && last.date === e.date) last.items.push(e); else days.push({ date: e.date, items: [e] }); });
    const LIMIT = 40;
    let shown = 0;
    feed.innerHTML = days.map((d) => {
      if (shown >= LIMIT) return "";
      const items = d.items.slice(0, LIMIT - shown); shown += items.length;
      return `<div class="feed-day"><div class="feed-date">${esc(fmtDate(d.date, { month: "short", day: "numeric" }))}</div><ul class="feed-list">${items.map((e) =>
        `<li class="feed-item"${byId.has(e.id) ? ` data-id="${esc(e.id)}" tabindex="0"` : ""}><span class="tag ${esc(e.kind)}">${TAG[e.kind] || esc(e.kind)}</span>${dot(e.city)}<span class="name">${esc(e.name)}</span><span class="change">${line(e)}</span></li>`).join("")}</ul></div>`;
    }).join("") + (events.length > LIMIT ? `<p class="note">Showing the latest ${LIMIT} of ${events.length} changes from the last 90 days.</p>` : "");
    feed.addEventListener("click", (e) => { const li = e.target.closest(".feed-item[data-id]"); if (li) { $("explore").scrollIntoView(); openCase(li.dataset.id, {}); } });
    feed.addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.click(); });
  }

  // ---------- Charts ----------
  function chartDurham() {
    const pts = (DATA.stats && DATA.stats.durham_approval_days) || [];
    const el = $("chart-durham");
    if (pts.length < 5) { el.innerHTML = "<h3>Approval times</h3><p class='dek'>Not enough cases with both dates yet.</p>"; return; }
    const days = pts.map((p) => p.days).sort((a, b) => a - b);
    const mid = days.length % 2 ? days[(days.length - 1) / 2] : (days[days.length / 2 - 1] + days[days.length / 2]) / 2;
    const max = Math.ceil(days[days.length - 1] / 182.5) * 182.5;
    const years = pts.map((p) => p.approved.slice(0, 4)).sort();
    const levels = [];
    // Stack dots that would overlap: one "bin" is about a dot's width on this screen.
    const width = Math.max(el.clientWidth - 64, 200);
    const binDays = (16 / width) * max;
    const dots = pts.map((p) => {
      const bin = Math.round(p.days / binDays);
      levels[bin] = (levels[bin] || 0) + 1;
      return `<span class="pt" style="left:${(p.days / max) * 100}%;bottom:${4 + (levels[bin] - 1) * 15}px" title="${esc(p.name || p.case)} (${esc(p.case)}): ${p.days} days"></span>`;
    }).join("");
    const ticks = [];
    for (let t = 0; t <= max + 1; t += 182.5) ticks.push(`<span style="left:${(t / max) * 100}%">${t === 0 ? "0" : t % 365 === 0 ? `${t / 365} yr` : `${Math.round(t / 30.4)} mo`}</span>`);
    el.innerHTML = `
      <h3>Durham rezonings take about ${Math.round(mid / 30.4)} months from filing to approval</h3>
      <p class="dek">Each dot is one approved Durham rezoning (${pts.length} cases approved ${esc(years[0])}–${esc(years[years.length - 1])}) where the city lists both dates.</p>
      <div class="bigstat">${Math.round(mid)} days</div><div class="note">median · fastest ${days[0]}, slowest ${days[days.length - 1]}</div>
      <div class="strip" style="height:${Math.max(110, Math.max(...levels.filter(Boolean)) * 15 + 24)}px">${dots}<span class="median" style="left:${(mid / max) * 100}%"><span>Median</span></span></div>
      <div class="ticks">${ticks.join("")}</div>
      <figcaption>Raleigh doesn't publish filing dates. ${DATA.history ? `Since ${esc(fmtDate(DATA.history.tracking_started))}, Plat records the day each new Raleigh case first appears, so Raleigh approval times will show up here as those cases are decided.` : "Its approval times can't be measured yet."}</figcaption>`;
  }

  function chartTypes() {
    const t = (DATA.stats && DATA.stats.open_by_type) || {};
    const rows = Object.entries(t).map(([k, v]) => [k, v.Raleigh || 0, v.Durham || 0]).sort((a, b) => (a[0] === "Not listed") - (b[0] === "Not listed") || (b[1] + b[2]) - (a[1] + a[2]));
    const max = Math.max(...rows.map((r) => r[1] + r[2]), 1);
    $("chart-types").innerHTML = `
      <h3>Residential requests lead the pipeline</h3>
      <p class="dek">Open requests, grouped by the kind of zoning they ask for.</p>
      <div class="legend"><span><i style="background:${COLORS.Raleigh}"></i>Raleigh</span><span><i style="background:${COLORS.Durham}"></i>Durham</span></div>
      ${rows.map(([k, r, d]) => `<div class="hbar"><span>${esc(k)}</span><span class="track" style="width:${((r + d) / max) * 100}%">${r ? `<i style="flex:${r};background:${COLORS.Raleigh}"></i>` : ""}${d ? `<i style="flex:${d};background:${COLORS.Durham}"></i>` : ""}</span><span class="n">${r + d}</span></div>`).join("")}
      <figcaption>Grouped from each city's own zoning district names. This describes the zoning requested, not the final project.</figcaption>`;
    const top = rows[0];
    if (top && top[0] !== "Residential") $("chart-types").querySelector("h3").textContent = `${top[0]} requests lead the pipeline`;
  }

  function chartRaleigh() {
    const y = (DATA.stats && DATA.stats.raleigh_outcomes_by_year) || {};
    const years = Object.keys(y).sort();
    if (!years.length) return;
    const KINDS = [["Approved", "#c2410c"], ["Denied", "#5b1a06"], ["Withdrawn", "#fdba74"], ["In Process", "#d6dbe2"]];
    const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
    const max = Math.max(...years.map((k) => total(y[k])));
    let appr = 0, den = 0;
    years.forEach((k) => { appr += y[k].Approved || 0; den += y[k].Denied || 0; });
    const pct = Math.round((appr / Math.max(appr + den, 1)) * 100);
    const H = 200;
    $("chart-raleigh").innerHTML = `
      <h3>Raleigh approved ${pct}% of rezonings that reached a decision</h3>
      <p class="dek">${fmtNum(appr + den)} decided cases from ${esc(years[0])} to ${esc(years[years.length - 1])}, plus withdrawn and in-process cases, by case year.</p>
      <div class="legend">${KINDS.map(([k, c]) => `<span><i style="background:${c}"></i>${k === "In Process" ? "In process" : k}</span>`).join("")}</div>
      <div class="cols">${years.map((k) => {
        const o = y[k], t = total(o);
        return `<div class="col" style="height:${(t / max) * H}px" title="${esc(k)}: ${KINDS.map(([n]) => `${o[n] || 0} ${n.toLowerCase()}`).join(", ")}">
          ${KINDS.map(([n, c]) => (o[n] ? `<i style="height:${(o[n] / t) * 100}%;background:${c}"></i>` : "")).join("")}
          <span class="total">${t}</span></div>`;
      }).join("")}</div>
      <div class="col-labels">${years.map((k) => `<span>${esc(k.slice(2) === k ? k : "’" + k.slice(2))}</span>`).join("")}</div>
      <figcaption>Source: City of Raleigh, Rezoning Requests dataset. Case year comes from Raleigh's case numbers (for example Z-35-<strong>2026</strong>).</figcaption>`;
  }

  // ---------- About + footer ----------
  function renderAbout() {
    const src = [
      ["City of Raleigh, Rezoning Requests", DATA.cities.Raleigh && DATA.cities.Raleigh.source_url],
      ["Durham City-County Planning, Zoning Change Cases", DATA.cities.Durham && DATA.cities.Durham.source_url],
      ["Durham Development Cases (filing dates, map points)", "https://webgis2.durhamnc.gov/server/rest/services/PublicServices/Planning/MapServer/17"],
    ].filter(([, u]) => u);
    $("sources").innerHTML = src.map(([n, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)} ↗</a></li>`).join("") +
      `<li>Map background © OpenStreetMap contributors.</li>`;
    $("pulled").innerHTML = CITIES.filter((c) => DATA.cities[c]).map((c) => `${esc(c)} data pulled ${esc(fmtDateTime(DATA.cities[c].pulled_at))}`).join(" · ");
  }

  // ---------- Contact: the address is put together here so simple spam bots can't read it from the page ----------
  function wireEmail() {
    const addr = ["kunalpanchal1205", "gmail.com"].join("@");
    document.querySelectorAll(".js-email").forEach((a) => {
      a.href = "mailto:" + addr + "?subject=" + encodeURIComponent("Plat");
      a.title = addr;
    });
  }

  // ---------- Start ----------
  drawPlat();
  wireEmail();
  renderStats();
  renderToolbar();
  const first = filtered();
  renderList(first);
  refreshMarkers(first);
  fit(first);
  renderTimeline();
  renderChanges();
  chartDurham();
  let lastW = innerWidth;
  window.addEventListener("resize", () => { if (Math.abs(innerWidth - lastW) > 40) { lastW = innerWidth; chartDurham(); } });
  chartTypes();
  chartRaleigh();
  renderAbout();
  const fromHash = () => {
    const m = location.hash.match(/^#case-(.+)$/);
    if (m && byId.has(decodeURIComponent(m[1]))) openCase(decodeURIComponent(m[1]), { fromHash: true });
  };
  fromHash();
  window.addEventListener("hashchange", fromHash);
}
