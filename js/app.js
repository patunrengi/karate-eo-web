import { Store } from "./store.js";
import { evaluateCategoryEligibility } from "./rules.js";
import {
  splitIntoBalancedPools,
  generateOpenBracket,
  renderOpenBracketHtml
} from "./bracketOpen.js";
import { buildFestivalPairing, renderFestivalPairingHtml } from "./bracketFestival.js";
import {
  buildPdfFileName,
  buildExportSheetHtml,
  buildFinalPoolSheetHtml,
  exportSheetToPdf
} from "./cetakBagan.js";
import { loadTournamentDatasetFromCsv } from "./csvLoader.js";

const store = new Store();

const NAV_ITEMS = [
  { id: "overview", label: "Ringkasan", roles: ["admin", "user"] },
  { id: "classes", label: "Kelas Pertandingan", roles: ["admin", "user"] },
  { id: "tournaments", label: "Pengaturan Turnamen", roles: ["admin"] },
  { id: "brackets", label: "Bagan Pertandingan", roles: ["admin"] }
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

function buildEntriesForCategory(state, tournamentId, categoryId) {
  const athleteMap = new Map(state.data.athletes.map((a) => [a.id, a]));
  const clubMap = new Map(state.data.clubs.map((c) => [c.id, c.name]));
  return state.data.registrations
    .filter((r) => r.tournamentId === tournamentId && r.categoryId === categoryId)
    .map((r, idx) => {
      const ath = athleteMap.get(r.athleteId);
      const startNo = String(r.athleteId || "").replace(/\D+/g, "") || String(idx + 1).padStart(3, "0");
      return {
        regId: r.id,
        athleteId: r.athleteId,
        clubId: r.clubId,
        clubName: clubMap.get(r.clubId) || "",
        startNo,
        name: ath ? ath.name : r.athleteId
      };
    });
}

function bindFestivalDragAndDrop(state, categoryId) {
  if (state.role !== "admin") return;
  const zone = document.getElementById("festival-bye-zone");
  if (!zone) return;

  let draggedAthleteId = null;
  document.querySelectorAll("[draggable='true'][data-athlete-id]").forEach((el) => {
    el.addEventListener("dragstart", (e) => {
      draggedAthleteId = el.dataset.athleteId;
      e.dataTransfer?.setData("text/plain", draggedAthleteId);
    });
  });

  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("drag-over");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("drag-over");
    const athleteId = e.dataTransfer?.getData("text/plain") || draggedAthleteId;
    if (!athleteId) return;
    store.setFestivalBye(categoryId, athleteId);
    toast("Slot BYE Festival diperbarui.");
  });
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
  const clubMap = new Map(state.data.clubs.map((c) => [c.id, c.name]));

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

  if (state.activeRoute === "brackets") {
    const bracketType = state.filters?.type || "all";
    const filteredCategories = state.data.categories.filter(
      (c) => bracketType === "all" || c.type === bracketType
    );

    const activeCat =
      filteredCategories.find((c) => c.id === state.selectedCategoryId) ||
      filteredCategories.find((c) => c.id === "P13") ||
      filteredCategories[0] ||
      null;

    const filterTabsHtml = `
      <div class="tab-bar" role="tablist" aria-label="Filter Tipe Bagan">
        <button class="tab-btn ${bracketType === "all" ? "active" : ""}" data-bracket-type="all">Semua</button>
        <button class="tab-btn ${bracketType === "open" ? "active" : ""}" data-bracket-type="open">Open</button>
        <button class="tab-btn ${bracketType === "festival" ? "active" : ""}" data-bracket-type="festival">Festival</button>
      </div>
    `;

    if (!activeCat) {
      main.innerHTML = `
        <div class="card">
          <div class="bracket-toolbar">
            <div class="bracket-toolbar-row">
              <div>
                <h2 style="margin:0">Bagan Pertandingan</h2>
                <small style="color:var(--text-muted)">Tidak ada kelas untuk filter terpilih.</small>
              </div>
              <div class="bracket-filter-group">${filterTabsHtml}</div>
            </div>
          </div>
        </div>
      `;
      document.querySelectorAll("[data-bracket-type]").forEach((b) => {
        b.onclick = () => store.setFilter({ type: b.dataset.bracketType });
      });
      return;
    }

    const activeSeed = Number(state.bracketSeeds?.[activeCat.id] || 0);
    const entries = buildEntriesForCategory(state, trn.id, activeCat.id);
    const elig = evaluateCategoryEligibility(activeCat, entries.length, trn);

    const pools = splitIntoBalancedPools(entries, 8, activeSeed);
    const sheetItems = pools.map((p) => ({
      key: `pool-${p.index}`,
      label: pools.length > 1 ? `Pool ${p.index}` : "Lembar 1",
      fileName: buildPdfFileName(activeCat.id, p.index, pools.length, false),
      html: buildExportSheetHtml({
        tournament: trn,
        category: activeCat,
        entries: p.entries,
        clubMap,
        poolLabel: p.label,
        totalPools: pools.length,
        poolIndex: p.index,
        seed: activeSeed
      })
    }));

    if (pools.length > 1) {
      sheetItems.push({
        key: "final",
        label: "Final Antar-Pool",
        fileName: buildPdfFileName(activeCat.id, 0, pools.length, true),
        html: buildFinalPoolSheetHtml({
          tournament: trn,
          category: activeCat,
          pools,
          clubMap
        })
      });
    }

    const previewSheetsHtml = sheetItems.map((s) => s.html).join("");

    const exportAllSheets = async () => {
      store.setExportingPdf(true, `1/${sheetItems.length}`);
      try {
        let usedFallback = false;
        for (let i = 0; i < sheetItems.length; i += 1) {
          const sheet = sheetItems[i];
          store.setExportingPdf(true, `${i + 1}/${sheetItems.length}`);
          toast(`Mengunduh ${i + 1}/${sheetItems.length}: ${sheet.fileName}`);
          const res = await exportSheetToPdf({ htmlContent: sheet.html, fileName: sheet.fileName });
          if (res.mode !== "pdf") usedFallback = true;
        }
        toast(
          usedFallback
            ? "Library PDF offline, memakai dialog cetak browser."
            : `${sheetItems.length} file PDF selesai diunduh.`
        );
      } catch {
        toast("Gagal mengekspor PDF.");
      } finally {
        store.setExportingPdf(false);
      }
    };

    const catOptions = filteredCategories
      .map((c) => {
        const cnt = countByCat.get(c.id) || 0;
        return `<option value="${c.id}" ${c.id === activeCat.id ? "selected" : ""}>${c.id} — ${c.name} (${cnt})</option>`;
      })
      .join("");

    let bodyHtml = "";
    if (activeCat.type === "open") {
      const bracket = generateOpenBracket(entries, trn, activeSeed);
      bodyHtml = renderOpenBracketHtml(bracket, clubMap);
    } else {
      const overrideBye = state.festivalByeOverrides?.[activeCat.id] || null;
      const pairing = buildFestivalPairing(entries, overrideBye);
      bodyHtml = renderFestivalPairingHtml(pairing, clubMap, state.role === "admin");
    }

    const exportLabel = state.exportingPdf
      ? `Mengunduh ${state.exportProgress || "..."}`
      : "Ekspor PDF";
    const isOpen = activeCat.type === "open";
    const modalHtml = state.previewOpen
      ? `
        <div class="preview-backdrop" id="preview-backdrop">
          <div class="preview-modal">
            <div class="preview-toolbar">
              <strong>Preview Ekspor PDF (${activeCat.id} • ${sheetItems.length} lembar)</strong>
              <div class="bracket-action-group">
                <button class="btn btn-primary" id="btn-modal-export" ${state.exportingPdf ? "disabled" : ""}>${exportLabel}</button>
                <button class="btn" id="btn-close-preview">Tutup</button>
              </div>
            </div>
            ${previewSheetsHtml}
          </div>
        </div>
      `
      : "";

    main.innerHTML = `
      <div class="card">
        <div class="bracket-toolbar">
          <div class="bracket-toolbar-row">
            <div>
              <h2 style="margin:0">Bagan Pertandingan — ${activeCat.id}</h2>
              <small style="color:var(--text-muted)">${activeCat.name} • Peserta: ${entries.length} • <span class="badge ${elig.badgeClass}">${elig.label}</span></small>
            </div>
            <div class="bracket-filter-group">
              ${filterTabsHtml}
              <select id="sel-bracket-cat">${catOptions}</select>
            </div>
          </div>
          <div class="bracket-toolbar-row">
            <div class="bracket-action-group">
              <button class="btn" id="btn-regenerate" ${isOpen ? "" : "disabled"}>Generate Ulang</button>
              <button class="btn" id="btn-reset-order" ${isOpen && activeSeed ? "" : "disabled"}>Reset Urutan</button>
            </div>
            <div class="bracket-action-group">
              <button class="btn" id="btn-preview">Preview</button>
              <button class="btn btn-primary" id="btn-export" ${state.exportingPdf ? "disabled" : ""}>${exportLabel}</button>
            </div>
          </div>
        </div>
        ${bodyHtml}
      </div>
      ${modalHtml}
    `;

    document.querySelectorAll("[data-bracket-type]").forEach((b) => {
      b.onclick = () => {
        const nextType = b.dataset.bracketType;
        const nextList = state.data.categories.filter(
          (c) => nextType === "all" || c.type === nextType
        );
        const keepCurrent = nextList.some((c) => c.id === state.selectedCategoryId);
        if (!keepCurrent && nextList[0]) {
          store.setSelectedCategory(nextList[0].id);
        }
        store.setFilter({ type: nextType });
      };
    });

    document.getElementById("sel-bracket-cat").onchange = (e) => store.setSelectedCategory(e.target.value);
    document.getElementById("btn-preview").onclick = () => store.setPreviewOpen(true);
    document.getElementById("btn-export").onclick = exportAllSheets;

    const btnRegen = document.getElementById("btn-regenerate");
    if (btnRegen && isOpen) {
      btnRegen.onclick = () => {
        const nextSeed = (activeSeed || 0) + 1 + Math.floor(Math.random() * 999);
        store.setBracketSeed(activeCat.id, nextSeed);
        toast("Bagan berhasil di-generate ulang.");
      };
    }

    const btnResetOrder = document.getElementById("btn-reset-order");
    if (btnResetOrder && isOpen && activeSeed) {
      btnResetOrder.onclick = () => {
        store.resetBracketSeed(activeCat.id);
        toast("Urutan dikembalikan ke pendaftaran awal.");
      };
    }

    if (state.previewOpen) {
      document.getElementById("btn-close-preview").onclick = () => store.setPreviewOpen(false);
      document.getElementById("btn-modal-export").onclick = exportAllSheets;
    }

    if (activeCat.type === "festival") {
      bindFestivalDragAndDrop(state, activeCat.id);
    }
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
      <p style="margin:6px 0;color:var(--text-muted)">Preview & Ekspor PDF tergabung di menu <strong>Bagan Pertandingan</strong>.</p>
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