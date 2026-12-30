function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function sanitizeFileName(name = "") {
  return String(name)
    .trim()
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function buildBaganBawahHtml(entries, thirdPlaceMode) {
  if (!entries.length) {
    return `<div class="slot-row bye">Belum ada peserta terdaftar pada kelas ini.</div>`;
  }

  const pairs = [];
  for (let i = 0; i < entries.length; i += 2) {
    const a = entries[i];
    const b = entries[i + 1];
    pairs.push(`
      <div class="pair-card" style="background:#fff;border-color:#475569;padding:8px 10px">
        <div style="font-size:11px;font-weight:700;color:#334155">Partai #${i / 2 + 1}</div>
        <div class="slot-row" style="background:#f8fafc;color:#0f172a">
          <span class="slot-idx">${i + 1}</span>
          <span>${escapeHtml(a.startNo)} • ${escapeHtml(a.name)}</span>
          <small>${escapeHtml(a.clubName)}</small>
        </div>
        ${
          b
            ? `<div class="slot-row" style="background:#f8fafc;color:#0f172a">
                <span class="slot-idx">${i + 2}</span>
                <span>${escapeHtml(b.startNo)} • ${escapeHtml(b.name)}</span>
                <small>${escapeHtml(b.clubName)}</small>
              </div>`
            : `<div class="slot-row bye"><span>BYE (Lolos otomatis)</span><small>—</small></div>`
        }
      </div>
    `);
  }

  const j3Label = thirdPlaceMode === "perebutan" ? "Perebutan Juara 3" : "Juara 3 Bersama";
  return `
    <div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <strong style="font-size:12px;text-transform:uppercase">Bagan Pertandingan</strong>
        <span style="font-size:12px;color:#334155">Final • ${escapeHtml(j3Label)}</span>
      </div>
      <div class="bagan-bawah-grid">${pairs.join("")}</div>
    </div>
  `;
}

export function buildExportSheetHtml({ tournament, category, entries }) {
  return `
    <section class="lembar-cetak">
      <div class="kop-lembar">
        <div>
          <div style="font-size:11px;font-weight:700;letter-spacing:.04em">${escapeHtml(tournament.name)}</div>
          <h3 style="margin:2px 0">${escapeHtml(category.id)} — ${escapeHtml(category.name)}</h3>
          <small>Tipe: ${escapeHtml(category.type.toUpperCase())} • Disiplin: ${escapeHtml(category.discipline || "-")}</small>
        </div>
        <div style="text-align:right;font-size:12px">
          <div><strong>LEMBAR BAGAN</strong></div>
          <div>Peserta: <strong>${entries.length}</strong></div>
        </div>
      </div>
      <div class="tata-lembar">
        <table class="tabel-peserta">
          <thead>
            <tr>
              <th style="width:52px">No.</th>
              <th style="width:92px">No. Dada</th>
              <th>Nama</th>
              <th>Kontingen</th>
            </tr>
          </thead>
          <tbody>
            ${
              entries.length
                ? entries
                    .map(
                      (e, idx) => `
                      <tr>
                        <td>${idx + 1}</td>
                        <td>${escapeHtml(e.startNo)}</td>
                        <td>${escapeHtml(e.name)}</td>
                        <td>${escapeHtml(e.clubName)}</td>
                      </tr>
                    `
                    )
                    .join("")
                : `<tr><td colspan="4" style="text-align:center;color:#64748b">Belum ada peserta</td></tr>`
            }
          </tbody>
        </table>
        ${buildBaganBawahHtml(entries, tournament.thirdPlaceMode)}
      </div>
    </section>
  `;
}

export async function exportSheetToPdf({ htmlContent, tournament, category }) {
  const fileName = `Bagan-${sanitizeFileName(category.id)}-${sanitizeFileName(tournament.name)}.pdf`;

  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-99999px";
  host.style.top = "0";
  host.style.width = "1120px";
  host.style.background = "#ffffff";
  host.innerHTML = htmlContent;
  document.body.appendChild(host);

  const target = host.firstElementChild || host;

  try {
    if (typeof window.html2pdf === "function") {
      await window
        .html2pdf()
        .set({
          margin: [8, 8, 8, 8],
          filename: fileName,
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
          jsPDF: { unit: "mm", format: "a4", orientation: "landscape" }
        })
        .from(target)
        .save();
      return { ok: true, mode: "pdf", fileName };
    }

    const prevTitle = document.title;
    document.title = fileName.replace(/\.pdf$/i, "");
    window.print();
    document.title = prevTitle;
    return { ok: true, mode: "fallback-print", fileName };
  } finally {
    host.remove();
  }
}