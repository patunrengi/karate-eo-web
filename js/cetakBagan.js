export function splitIntoPools(entries, poolSize = 16) {
  if (entries.length <= poolSize) {
    return [{ poolIndex: 1, entries }];
  }
  const pools = [];
  for (let i = 0; i < entries.length; i += poolSize) {
    pools.push({
      poolIndex: pools.length + 1,
      entries: entries.slice(i, i + poolSize)
    });
  }
  return pools;
}

function buildBaganPoolRows(entries, thirdPlaceMode) {
  const rows = [];
  for (let i = 0; i < entries.length; i += 2) {
    const a = entries[i];
    const b = entries[i + 1];
    rows.push(`
      <div class="slot-row ${b ? "" : "bye"}">
        <span><span class="slot-idx">${i + 1}</span> ${a.startNo} • ${a.name}</span>
        <small>${a.clubName}</small>
      </div>
      ${
        b
          ? `<div class="slot-row">
              <span><span class="slot-idx">${i + 2}</span> ${b.startNo} • ${b.name}</span>
              <small>${b.clubName}</small>
            </div>`
          : `<div class="slot-row bye"><span>BYE (Lolos otomatis)</span><small>—</small></div>`
      }
    `);
  }
  const j3Label = thirdPlaceMode === "perebutan" ? "Perebutan Juara 3" : "Juara 3 Bersama";
  return `
    <div style="display:flex;flex-direction:column;gap:8px">
      <div class="round-title">Bagan Pertandingan</div>
      ${rows.join("") || `<div class="slot-row bye">Belum ada peserta</div>`}
      <div class="slot-row" style="margin-top:6px;background:#f8fafc">
        <strong>Final</strong>
        <small>${j3Label}</small>
      </div>
    </div>
  `;
}

export function buildPrintSheetsHtml({ tournament, category, pools, showScoreBox = true }) {
  return pools
    .map(
      (pool) => `
      <section class="print-sheet lembar-cetak" style="margin-bottom:14px">
        <div class="kop-lembar">
          <div>
            <div style="font-size:11px;font-weight:700;letter-spacing:.04em">${tournament.name}</div>
            <h3 style="margin:2px 0">${category.id} — ${category.name}</h3>
            <small>Pool ${pool.poolIndex} dari ${pools.length} • Tipe: ${category.type.toUpperCase()}</small>
          </div>
          <div style="text-align:right;font-size:12px">
            <div><strong>LEMBAR BAGAN</strong></div>
            <div>Peserta: <strong>${pool.entries.length}</strong></div>
          </div>
        </div>
        <div class="tata-lembar">
          <table class="tabel-peserta">
            <thead>
              <tr>
                <th style="width:44px">No.</th>
                <th style="width:74px">No. Dada</th>
                <th>Nama</th>
                <th>Kontingen</th>
                ${showScoreBox ? `<th style="width:68px">Ket.</th>` : ""}
              </tr>
            </thead>
            <tbody>
              ${pool.entries
                .map(
                  (e, idx) => `
                  <tr>
                    <td>${idx + 1}</td>
                    <td>${e.startNo}</td>
                    <td>${e.name}</td>
                    <td>${e.clubName}</td>
                    ${showScoreBox ? `<td></td>` : ""}
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
          ${buildBaganPoolRows(pool.entries, tournament.thirdPlaceMode)}
        </div>
      </section>
    `
    )
    .join("");
}