import { Store } from "./store.js";
import { evaluateCategoryEligibility } from "./rules.js";
import { loadTournamentDatasetFromCsv } from "./csvLoader.js";

const store = new Store();

const NAV_ITEMS = [
  { id: "overview", label: "Ringkasan", roles: ["admin", "user"] },
  { id: "classes", label: "Kelas Pertandingan", roles: ["admin", "user"] },
  { id: "tournaments", label: "Pengaturan Turnamen", roles: ["admin"] }
];

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.getElementById("toast-container").appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function getActiveTournament(state) {
  return state.data.tournaments.find((t) => t.id === state.activeTournamentId) || state.data.tournaments[0];
}

function renderTopbar(state) {
  const trn = getActiveTournament(state);
  const options = state.data.tournaments
    .map((t) => `<option value="${t.id}" ${t.id === trn.id ? "selected" : ""}>${t.name}</option>`)
    .join("");

  document.getElementById("topbar").innerHTML = `
    <div class="topbar-left">
      <div class="brand">Karate EO <span class="badge badge-warn">MOCK UI</span></div>
      <select id="sel-tournament" aria-label="Pilih Kejuaraan">${options}</select>
      <span class="badge badge-open">${trn.status}</span>
    </div>
    <div class="topbar-right">
      <label class="badge" style="background:var(--surface-muted);border:1px solid var(--border)">
        Role:
        <select id="sel-role" style="margin-left:6px;padding:3px 6px">
          <option value="admin" ${state.role === "admin" ? "selected" : ""}>Admin (EO)</option>
          <option value="user" ${state.role === "user" ? "selected" : ""}>User (Kontingen)</option>
        </select>
      </label>
      <button class="btn btn-danger" id="btn-reset">Reset Dummy</button>
    </div>
  `;

  document.getElementById("sel-tournament").onchange = (e) => store.setTournament(e.target.value);
  document.getElementById("sel-role").onchange = (e) => {
    store.setRole(e.target.value);
    toast(`Mode aktif: ${e.target.value.toUpperCase()}`);
  };
  document.getElementById("btn-reset").onclick = () => {
    store.resetSeed();
    toast("Data dummy penuh direset ke awal.");
  };
}

function renderSidebar(state) {
  const items = NAV_ITEMS.filter((n) => n.roles.includes(state.role));
  document.getElementById("sidebar").innerHTML = items
    .map((n) => `<button class="nav-btn ${state.activeRoute === n.id ? "active" : ""}" data-route="${n.id}">${n.label}</button>`)
    .join("");

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.onclick = () => store.setRoute(btn.dataset.route);
  });
}

function renderMain(state) {
  const trn = getActiveTournament(state);
  const regs = state.data.registrations.filter((r) => r.tournamentId === trn.id);
  const countByCat = new Map();
  regs.forEach((r) => countByCat.set(r.categoryId, (countByCat.get(r.categoryId) || 0) + 1));

  const main = document.getElementById("main-content");

  if (state.activeRoute === "classes") {
    const { type, discipline, onlyUnderQuota } = state.filters;
    const rows = state.data.categories
      .filter((c) => type === "all" || c.type === type)
      .filter((c) => discipline === "all" || c.discipline === discipline)
      .map((c) => {
        const cnt = countByCat.get(c.id) || 0;
        const elig = evaluateCategoryEligibility(c, cnt, trn);
        return { c, cnt, elig };
      })
      .filter(({ elig }) => !onlyUnderQuota || !elig.eligible);

    main.innerHTML = `
      <div class="card">
        <div class="toolbar">
          <div>
            <h2 style="margin:0">Kelas Pertandingan</h2>
            <small style="color:var(--text-muted)">Open cek minimal ${trn.openMinAthletes} atlet • Festival cek genap/ganjil</small>
          </div>
          <div class="tab-bar" role="tablist">
            <button class="tab-btn ${type === "all" ? "active" : ""}" data-type="all">Semua</button>
            <button class="tab-btn ${type === "open" ? "active" : ""}" data-type="open">Open</button>
            <button class="tab-btn ${type === "festival" ? "active" : ""}" data-type="festival">Festival</button>
            <button class="tab-btn ${discipline === "Kata" ? "active" : ""}" data-disc="${discipline === "Kata" ? "all" : "Kata"}">Kata</button>
            <button class="tab-btn ${discipline === "Kumite" ? "active" : ""}" data-disc="${discipline === "Kumite" ? "all" : "Kumite"}">Kumite</button>
            <button class="tab-btn ${onlyUnderQuota ? "active" : ""}" id="tab-under">Belum Layak</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>ID</th><th>Tipe</th><th>Nama Kelas</th><th>Mode</th><th>Batas Kg</th><th>Peserta</th><th>Status Aturan</th></tr>
            </thead>
            <tbody>
              ${rows.map(({ c, cnt, elig }) => `
                <tr>
                  <td><strong>${c.id}</strong></td>
                  <td><span class="badge ${c.type === "open" ? "badge-open" : "badge-festival"}">${c.type.toUpperCase()}</span></td>
                  <td>${c.name}</td>
                  <td>${c.mode}</td>
                  <td>${c.weightLabel || "—"}</td>
                  <td>${cnt}</td>
                  <td><span class="badge ${elig.badgeClass}">${elig.label}</span></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.querySelectorAll("[data-type]").forEach((b) => {
      b.onclick = () => store.setFilter({ type: b.dataset.type });
    });
    document.querySelectorAll("[data-disc]").forEach((b) => {
      b.onclick = () => store.setFilter({ discipline: b.dataset.disc });
    });
    document.getElementById("tab-under").onclick = () => store.setFilter({ onlyUnderQuota: !onlyUnderQuota });
    return;
  }

  const openCount = state.data.categories.filter((c) => c.type === "open").length;
  const festCount = state.data.categories.filter((c) => c.type === "festival").length;
  const underOpen = state.data.categories
    .filter((c) => c.type === "open")
    .filter((c) => !evaluateCategoryEligibility(c, countByCat.get(c.id) || 0, trn).eligible).length;

  main.innerHTML = `
    <div class="kpi-grid">
      <div class="card"><div class="kpi-label">Kontingen Terdaftar</div><div class="kpi-value">${state.data.clubs.length}</div></div>
      <div class="card"><div class="kpi-label">Atlet Unik</div><div class="kpi-value">${state.data.athletes.length}</div></div>
      <div class="card"><div class="kpi-label">Pendaftaran Turnamen</div><div class="kpi-value">${regs.length}</div></div>
      <div class="card"><div class="kpi-label">Kelas (Open: ${openCount} / Festival: ${festCount})</div><div class="kpi-value">${state.data.categories.length}</div></div>
      <div class="card"><div class="kpi-label">Open di Bawah Ambang</div><div class="kpi-value">${underOpen}</div></div>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Aturan Aktif — ${trn.name}</h2>
      <p style="margin:6px 0">Mode Juara 3 Open: <strong>${trn.thirdPlaceMode}</strong> • Ambang Minimal Open: <strong>${trn.openMinAthletes}</strong> • Kuota Kontingen: <strong>${trn.clubQuota ?? "Tanpa batas"}</strong></p>
    </div>
  `;
}

function render(state) {
  renderTopbar(state);
  renderSidebar(state);
  renderMain(state);
}

store.subscribe(render);
render(store.state);

loadTournamentDatasetFromCsv(store.state.data, getActiveTournament(store.state))
  .then((fullData) => {
    store.setDataset(fullData);
    toast(`Dataset penuh dimuat: ${fullData.categories.length} kelas, ${fullData.registrations.length} peserta.`);
  })
  .catch(() => {
    // Tetap pakai seed bawaan bila dibuka tanpa server HTTP
  });