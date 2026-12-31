import { Store } from "./store.js";
import {
  calculateAge,
  evaluateCategoryEligibility,
  evaluateWeightIndicator,
  validateNikAssignment,
  validateOpenMultiClass
} from "./rules.js";
import { loadTournamentDatasetFromCsv } from "./csvLoader.js";

const store = new Store();

const NAV_ITEMS = [
  { id: "overview", label: "Ringkasan", roles: ["admin", "user"] },
  { id: "athletes", label: "Pendaftaran Atlet", roles: ["admin", "user"] },
  { id: "classes", label: "Kelas Open", roles: ["admin", "user"] },
  { id: "weighin", label: "Timbang Badan (Kumite)", roles: ["admin"] },
  { id: "export", label: "Ekspor CSV N-Pro", roles: ["admin"] },
  { id: "results", label: "Hasil & Medali", roles: ["admin", "user"] }
];

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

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

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const lines = [headers.join(";")];
  rows.forEach((r) => lines.push(r.map(esc).join(";")));
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function renderTopbar(state) {
  const trn = getActiveTournament(state);
  const options = state.data.tournaments
    .map((t) => `<option value="${t.id}" ${t.id === trn.id ? "selected" : ""}>${escapeHtml(t.name)}</option>`)
    .join("");

  document.getElementById("topbar").innerHTML = `
    <div class="topbar-left">
      <div class="brand">Karate EO <span class="badge badge-open">OPEN</span></div>
      <select id="sel-tournament" aria-label="Pilih Kejuaraan">${options}</select>
      <span class="badge badge-warn">${escapeHtml(trn.status)}</span>
    </div>
    <div class="topbar-right">
      <label class="badge" style="background:var(--surface-muted);border:1px solid var(--border)">
        Role:
        <select id="sel-role" style="margin-left:6px;padding:3px 6px">
          <option value="admin" ${state.role === "admin" ? "selected" : ""}>Admin (EO)</option>
          <option value="user" ${state.role === "user" ? "selected" : ""}>User (Kontingen)</option>
        </select>
      </label>
      <button class="btn btn-danger" id="btn-reset">Reset Data</button>
    </div>
  `;

  document.getElementById("sel-tournament").onchange = (e) => store.setTournament(e.target.value);
  document.getElementById("sel-role").onchange = (e) => {
    store.setRole(e.target.value);
    toast(`Mode aktif: ${e.target.value.toUpperCase()}`);
  };
  document.getElementById("btn-reset").onclick = () => {
    store.resetSeed();
    toast("Data lokal direset.");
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

function renderOverview(state, main, trn, regs, countByCat) {
  const openCount = state.data.categories.length;
  const underOpen = state.data.categories
    .filter((c) => !evaluateCategoryEligibility(c, countByCat.get(c.id) || 0, trn).eligible).length;

  const clubMap = new Map(state.data.clubs.map((c) => [c.id, c]));
  const clubStats = new Map();
  regs.forEach((r) => {
    if (!clubStats.has(r.clubId)) clubStats.set(r.clubId, { athletes: new Set(), classes: 0 });
    const st = clubStats.get(r.clubId);
    st.athletes.add(r.athleteId);
    st.classes += 1;
  });

  main.innerHTML = `
    <div class="kpi-grid">
      <div class="card"><div class="kpi-label">Kontingen Terdaftar</div><div class="kpi-value">${state.data.clubs.length}</div></div>
      <div class="card"><div class="kpi-label">Atlet Unik</div><div class="kpi-value">${state.data.athletes.length}</div></div>
      <div class="card"><div class="kpi-label">Pendaftaran Kelas Open</div><div class="kpi-value">${regs.length}</div></div>
      <div class="card"><div class="kpi-label">Kelas Open</div><div class="kpi-value">${openCount}</div></div>
      <div class="card"><div class="kpi-label">Open di Bawah Ambang</div><div class="kpi-value">${underOpen}</div></div>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Aturan Aktif — ${escapeHtml(trn.name)}</h2>
      <p style="margin:6px 0">
        Mode Juara 3: <strong>${escapeHtml(trn.thirdPlaceMode || "bersama")}</strong> •
        Ambang Minimal Open: <strong>${trn.openMinAthletes ?? 2}</strong> •
        Rangkap Kelas Open: <strong>Maks. 1 Kata Perorangan, 1 Kumite Perorangan, 1 Kata Beregu</strong>
      </p>
    </div>
    <div class="card">
      <div class="toolbar"><h3 style="margin:0">Ringkasan Kontingen & Status Pembayaran</h3></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Kontingen</th><th>Atlet</th><th>Kelas Open</th><th>Pembayaran</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            ${[...clubMap.values()].map((c) => {
              const st = clubStats.get(c.id) || { athletes: new Set(), classes: 0 };
              const status = state.paymentByClub[c.id] || c.paymentStatus || "Unpaid";
              return `
                <tr>
                  <td><strong>${escapeHtml(c.name)}</strong></td>
                  <td>${st.athletes.size}</td>
                  <td>${st.classes}</td>
                  <td><span class="badge ${status === "Paid" ? "badge-ok" : "badge-danger"}">${status}</span></td>
                  <td>
                    ${state.role === "admin"
                      ? `<button class="btn" data-toggle-pay="${c.id}">Ubah ke ${status === "Paid" ? "Unpaid" : "Paid"}</button>`
                      : "—"}
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.querySelectorAll("[data-toggle-pay]").forEach((btn) => {
    btn.onclick = () => {
      store.toggleClubPayment(btn.dataset.togglePay);
      toast("Status pembayaran kontingen diperbarui.");
    };
  });
}

function renderAthletes(state, main, trn, regs) {
  const clubMap = new Map(state.data.clubs.map((c) => [c.id, c.name]));
  const catMap = new Map(state.data.categories.map((c) => [c.id, c]));
  const regsByAth = new Map();
  regs.forEach((r) => {
    if (!regsByAth.has(r.athleteId)) regsByAth.set(r.athleteId, []);
    const cat = catMap.get(r.categoryId);
    if (cat) regsByAth.get(r.athleteId).push(cat.name);
  });

  const keyword = String(state.filters.keyword || "").toLowerCase();
  const list = state.data.athletes.filter((a) => {
    if (!keyword) return true;
    return a.name.toLowerCase().includes(keyword) || String(a.nik || "").includes(keyword);
  });

  main.innerHTML = `
    <div class="card">
      <div class="toolbar">
        <div>
          <h2 style="margin:0">Pendaftaran Atlet Open</h2>
          <small style="color:var(--text-muted)">Validasi NIK 16 digit unik • Berat badan wajib untuk kelas Kumite</small>
        </div>
      </div>
      <form id="form-athlete">
        <div class="form-grid">
          <div class="field">
            <label>NIK (16 Digit)</label>
            <input name="nik" maxlength="16" required placeholder="7371xxxxxxxxxxxx" />
          </div>
          <div class="field">
            <label>Nama Lengkap</label>
            <input name="name" required placeholder="Sesuai Akta/KK" />
          </div>
          <div class="field">
            <label>Tanggal Lahir</label>
            <input name="birthDate" type="date" required />
          </div>
          <div class="field">
            <label>Gender</label>
            <select name="gender" required>
              <option value="Putra">Putra</option>
              <option value="Putri">Putri</option>
            </select>
          </div>
          <div class="field">
            <label>Berat Badan (kg)</label>
            <input name="weightKg" type="number" step="0.1" placeholder="45" />
          </div>
          <div class="field">
            <label>Kontingen</label>
            <select name="clubId" required>
              ${state.data.clubs.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>Dokumen Verifikasi (PDF/JPG/PNG)</label>
            <input name="doc" type="file" accept=".pdf,.jpg,.jpeg,.png" />
          </div>
        </div>
        <div class="field">
          <label>Pilih Kelas Open (Maks. 1 Kata Perorangan, 1 Kumite Perorangan, 1 Kata Beregu)</label>
          <div class="check-list">
            ${state.data.categories.map((c) => `
              <label class="check-item">
                <input type="checkbox" name="catIds" value="${c.id}" />
                <span>${escapeHtml(c.id)} — ${escapeHtml(c.name)}</span>
              </label>
            `).join("")}
          </div>
        </div>
        <div style="margin-top:12px">
          <button type="submit" class="btn btn-primary">Simpan Atlet & Kelas</button>
        </div>
      </form>
    </div>

    <div class="card">
      <div class="toolbar">
        <h3 style="margin:0">Daftar Atlet (${list.length})</h3>
        <input id="inp-search-ath" value="${escapeHtml(state.filters.keyword || "")}" placeholder="Cari nama / NIK..." />
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Nama</th><th>NIK</th><th>Gender / Usia / BB</th><th>Kontingen</th><th>Kelas Open Diikuti</th></tr>
          </thead>
          <tbody>
            ${list.slice(0, 100).map((a) => {
              const age = calculateAge(a.birthDate);
              const classes = regsByAth.get(a.id) || [];
              return `
                <tr>
                  <td><strong>${escapeHtml(a.name)}</strong></td>
                  <td>${escapeHtml(a.nik || "—")}</td>
                  <td>${escapeHtml(a.gender || "—")} / ${age ?? "—"} th / ${a.weightKg ? `${a.weightKg} kg` : "—"}</td>
                  <td>${escapeHtml(clubMap.get(a.clubId) || "—")}</td>
                  <td>${classes.length ? classes.map((n) => `<span class="badge badge-open" style="margin:2px">${escapeHtml(n)}</span>`).join("") : "—"}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("inp-search-ath").oninput = (e) => store.setFilter({ keyword: e.target.value });

  document.getElementById("form-athlete").onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const nik = String(fd.get("nik") || "").trim();
    const nikCheck = validateNikAssignment(state.data.athletes, nik);
    if (!nikCheck.ok) {
      toast(nikCheck.reason);
      return;
    }

    const catIds = fd.getAll("catIds").map(String);
    if (!catIds.length) {
      toast("Pilih minimal 1 kelas Open.");
      return;
    }

    const catMapLocal = new Map(state.data.categories.map((c) => [c.id, c]));
    const selectedCats = catIds.map((id) => catMapLocal.get(id)).filter(Boolean);
    const multiCheck = validateOpenMultiClass(selectedCats);
    if (!multiCheck.ok) {
      toast(multiCheck.reason);
      return;
    }

    const weightRaw = String(fd.get("weightKg") || "").trim();
    const weightKg = weightRaw ? Number(weightRaw) : null;
    if (selectedCats.some((c) => c.discipline === "Kumite") && (!weightKg || weightKg <= 0)) {
      toast("Berat badan wajib diisi untuk kelas Kumite.");
      return;
    }

    const docFile = fd.get("doc");
    store.addAthleteWithRegistrations(
      {
        id: `ath-${Date.now()}`,
        nik,
        name: String(fd.get("name") || "").trim(),
        birthDate: String(fd.get("birthDate") || "").trim(),
        gender: String(fd.get("gender") || "").trim(),
        weightKg,
        clubId: String(fd.get("clubId") || ""),
        docName: docFile && docFile.name ? docFile.name : ""
      },
      catIds
    );
    toast("Atlet dan kelas Open berhasil disimpan.");
  };
}

function renderClasses(state, main, trn, countByCat) {
  const { discipline, onlyUnderQuota } = state.filters;
  const rows = state.data.categories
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
          <h2 style="margin:0">Kelas Pertandingan Open</h2>
          <small style="color:var(--text-muted)">Cek minimal ${trn.openMinAthletes ?? 2} atlet</small>
        </div>
        <div class="tab-bar">
          <button class="tab-btn ${discipline === "all" ? "active" : ""}" data-disc="all">Semua</button>
          <button class="tab-btn ${discipline === "Kata" ? "active" : ""}" data-disc="Kata">Kata</button>
          <button class="tab-btn ${discipline === "Kumite" ? "active" : ""}" data-disc="Kumite">Kumite</button>
          <button class="tab-btn ${onlyUnderQuota ? "active" : ""}" id="tab-under">Belum Layak</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>ID</th><th>Nama Kelas</th><th>Disiplin</th><th>Mode</th><th>Batas Kg</th><th>Peserta</th><th>Status</th></tr>
          </thead>
          <tbody>
            ${rows.map(({ c, cnt, elig }) => `
              <tr>
                <td><strong>${escapeHtml(c.id)}</strong></td>
                <td>${escapeHtml(c.name)}</td>
                <td>${escapeHtml(c.discipline)}</td>
                <td>${escapeHtml(c.mode)}</td>
                <td>${escapeHtml(c.weightLabel || "—")}</td>
                <td>${cnt}</td>
                <td><span class="badge ${elig.badgeClass}">${escapeHtml(elig.label)}</span></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.querySelectorAll("[data-disc]").forEach((b) => {
    b.onclick = () => store.setFilter({ discipline: b.dataset.disc });
  });
  document.getElementById("tab-under").onclick = () => store.setFilter({ onlyUnderQuota: !onlyUnderQuota });
}

function renderWeighIn(state, main, regs) {
  const catMap = new Map(state.data.categories.map((c) => [c.id, c]));
  const athMap = new Map(state.data.athletes.map((a) => [a.id, a]));
  const clubMap = new Map(state.data.clubs.map((c) => [c.id, c.name]));

  const kumiteRegs = regs.filter((r) => catMap.get(r.categoryId)?.discipline === "Kumite");

  main.innerHTML = `
    <div class="card">
      <div class="toolbar">
        <div>
          <h2 style="margin:0">Lembar Penimbangan Badan (Kumite)</h2>
          <small style="color:var(--text-muted)">Input berat aktual dan cetak untuk panitia/operator</small>
        </div>
        <button class="btn btn-primary no-print" id="btn-print-weighin">Cetak Lembar Timbang</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Atlet</th><th>Kontingen</th><th>Kelas Kumite</th><th>Batas Kg</th><th>BB Timbang (kg)</th><th>Status</th></tr>
          </thead>
          <tbody>
            ${kumiteRegs.slice(0, 150).map((r) => {
              const ath = athMap.get(r.athleteId);
              const cat = catMap.get(r.categoryId);
              const saved = state.weighIns[r.id];
              const kg = saved ? saved.kg : (r.weighInKg ?? ath?.weightKg ?? "");
              const ind = evaluateWeightIndicator(cat, kg === "" ? null : kg);
              const badgeCls = ind === "In-Range" ? "badge-ok" : ind === "—" ? "badge-open" : "badge-danger";
              return `
                <tr>
                  <td><strong>${escapeHtml(ath?.name || r.athleteId)}</strong></td>
                  <td>${escapeHtml(clubMap.get(r.clubId) || "—")}</td>
                  <td>${escapeHtml(cat?.name || r.categoryId)}</td>
                  <td>${escapeHtml(cat?.weightLabel || "Bebas")}</td>
                  <td>
                    <input type="number" step="0.1" value="${kg ?? ""}" data-weigh-reg="${r.id}" style="width:90px" />
                  </td>
                  <td><span class="badge ${badgeCls}">${ind}</span></td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("btn-print-weighin").onclick = () => window.print();
  document.querySelectorAll("[data-weigh-reg]").forEach((inp) => {
    inp.onchange = (e) => {
      const regId = e.target.dataset.weighReg;
      const val = e.target.value;
      store.updateWeighIn(regId, val, val ? "Sudah" : "Belum");
      toast("Berat badan timbang diperbarui.");
    };
  });
}

function renderExportNPro(state, main, regs) {
  const catMap = new Map(state.data.categories.map((c) => [c.id, c]));
  const athMap = new Map(state.data.athletes.map((a) => [a.id, a]));
  const clubMap = new Map(state.data.clubs.map((c) => [c.id, c.name]));

  const rows = regs.map((r) => {
    const ath = athMap.get(r.athleteId);
    const cat = catMap.get(r.categoryId);
    const savedW = state.weighIns[r.id];
    const weightKg = savedW?.kg ?? r.weighInKg ?? ath?.weightKg ?? 0;
    const age = calculateAge(ath?.birthDate) ?? "";
    const genderCode = /^putri/i.test(ath?.gender || "") ? "F" : /^putra/i.test(ath?.gender || "") ? "M" : "";
    return {
      id_atlet: r.athleteId,
      nama: ath?.name || "",
      kontingen: clubMap.get(r.clubId) || "",
      berat_kg: weightKg,
      usia: age,
      gender: genderCode,
      id_kategori: r.categoryId,
      nama_kategori: cat?.name || r.categoryId
    };
  });

  main.innerHTML = `
    <div class="card">
      <div class="toolbar">
        <div>
          <h2 style="margin:0">Ekspor CSV untuk N-Pro</h2>
          <small style="color:var(--text-muted)">${rows.length} baris pendaftaran kelas Open siap diekspor (pemisah titik koma)</small>
        </div>
        <button class="btn btn-primary" id="btn-export-csv">Unduh CSV N-Pro</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>id_atlet</th><th>nama</th><th>kontingen</th><th>berat_kg</th><th>usia</th><th>gender</th><th>id_kategori</th><th>nama_kategori</th></tr>
          </thead>
          <tbody>
            ${rows.slice(0, 100).map((r) => `
              <tr>
                <td>${escapeHtml(r.id_atlet)}</td>
                <td>${escapeHtml(r.nama)}</td>
                <td>${escapeHtml(r.kontingen)}</td>
                <td>${escapeHtml(r.berat_kg)}</td>
                <td>${escapeHtml(r.usia)}</td>
                <td>${escapeHtml(r.gender)}</td>
                <td>${escapeHtml(r.id_kategori)}</td>
                <td>${escapeHtml(r.nama_kategori)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("btn-export-csv").onclick = () => {
    const headers = ["id_atlet", "nama", "kontingen", "berat_kg", "usia", "gender", "id_kategori", "nama_kategori"];
    downloadCsv(
      "export_npro_open.csv",
      headers,
      rows.map((r) => headers.map((h) => r[h]))
    );
    toast("File export_npro_open.csv berhasil diunduh.");
  };
}

function renderResults(state, main, regs) {
  const clubMap = new Map(state.data.clubs.map((c) => [c.id, c.name]));
  const medalTable = new Map();

  Object.values(state.resultsByCategory).forEach((res) => {
    const add = (clubId, type) => {
      if (!clubId) return;
      if (!medalTable.has(clubId)) medalTable.set(clubId, { clubId, gold: 0, silver: 0, bronze: 0 });
      medalTable.get(clubId)[type] += 1;
    };
    add(res.goldClubId, "gold");
    add(res.silverClubId, "silver");
    add(res.bronze1ClubId, "bronze");
    add(res.bronze2ClubId, "bronze");
  });

  const standings = [...medalTable.values()].sort(
    (a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze
  );

  main.innerHTML = `
    <div class="card">
      <h2 style="margin-top:0">Klasemen Medali Kontingen</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Peringkat</th><th>Kontingen</th><th>Emas</th><th>Perak</th><th>Perunggu</th><th>Total</th></tr>
          </thead>
          <tbody>
            ${standings.length
              ? standings.map((s, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td><strong>${escapeHtml(clubMap.get(s.clubId) || s.clubId)}</strong></td>
                  <td>${s.gold}</td>
                  <td>${s.silver}</td>
                  <td>${s.bronze}</td>
                  <td><strong>${s.gold + s.silver + s.bronze}</strong></td>
                </tr>
              `).join("")
              : `<tr><td colspan="6" style="color:var(--text-muted)">Belum ada hasil juara yang diinput.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>

    ${state.role === "admin" ? `
      <div class="card">
        <h3 style="margin-top:0">Input Hasil Kelas Open (Juara 1, 2, 3 Bersama)</h3>
        <form id="form-result">
          <div class="form-grid">
            <div class="field">
              <label>Kelas Open</label>
              <select name="categoryId" required>
                ${state.data.categories.map((c) => `<option value="${c.id}">${escapeHtml(c.id)} — ${escapeHtml(c.name)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Juara 1 (Emas) — Kontingen</label>
              <select name="goldClubId">
                <option value="">— Pilih —</option>
                ${state.data.clubs.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Juara 2 (Perak) — Kontingen</label>
              <select name="silverClubId">
                <option value="">— Pilih —</option>
                ${state.data.clubs.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Juara 3A (Perunggu) — Kontingen</label>
              <select name="bronze1ClubId">
                <option value="">— Pilih —</option>
                ${state.data.clubs.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Juara 3B (Perunggu) — Kontingen</label>
              <select name="bronze2ClubId">
                <option value="">— Pilih —</option>
                ${state.data.clubs.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("")}
              </select>
            </div>
          </div>
          <button type="submit" class="btn btn-ok">Simpan Hasil Kelas</button>
        </form>
      </div>
    ` : ""}
  `;

  const formRes = document.getElementById("form-result");
  if (formRes) {
    formRes.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(formRes);
      const catId = String(fd.get("categoryId"));
      store.saveCategoryResult(catId, {
        goldClubId: String(fd.get("goldClubId") || ""),
        silverClubId: String(fd.get("silverClubId") || ""),
        bronze1ClubId: String(fd.get("bronze1ClubId") || ""),
        bronze2ClubId: String(fd.get("bronze2ClubId") || "")
      });
      toast(`Hasil kelas ${catId} disimpan ke klasemen medali.`);
    };
  }
}

function renderMain(state) {
  const trn = getActiveTournament(state);
  const regs = state.data.registrations.filter((r) => r.tournamentId === trn.id);
  const countByCat = new Map();
  regs.forEach((r) => countByCat.set(r.categoryId, (countByCat.get(r.categoryId) || 0) + 1));

  const main = document.getElementById("main-content");
  if (state.activeRoute === "athletes") return renderAthletes(state, main, trn, regs);
  if (state.activeRoute === "classes") return renderClasses(state, main, trn, countByCat);
  if (state.activeRoute === "weighin") return renderWeighIn(state, main, regs);
  if (state.activeRoute === "export") return renderExportNPro(state, main, regs);
  if (state.activeRoute === "results") return renderResults(state, main, regs);
  return renderOverview(state, main, trn, regs, countByCat);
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
    toast(`Dataset Open dimuat: ${fullData.categories.length} kelas, ${fullData.registrations.length} pendaftaran.`);
  })
  .catch(() => {
    // Tetap gunakan seed bawaan jika dibuka tanpa HTTP server
  });