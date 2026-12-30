import { generateOpenBracket, renderOpenBracketHtml } from "./bracketOpen.js";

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

export function buildPdfFileName(categoryId, poolIndex, totalPools, isFinalSheet = false) {
  const safeId = sanitizeFileName(categoryId);
  if (isFinalSheet) return `${safeId}-Final.pdf`;
  if (totalPools <= 1) return `${safeId}.pdf`;
  return `${safeId}-Pool-${poolIndex}.pdf`;
}

export function buildExportSheetHtml({
  tournament,
  category,
  entries,
  clubMap,
  poolLabel = "",
  totalPools = 1,
  poolIndex = 1,
  seed = 0
}) {
  const bracket = generateOpenBracket(entries, tournament, seed);
  const treeHtml = renderOpenBracketHtml(bracket, clubMap, { compact: true });
  const subLabel = totalPools > 1 ? ` • ${poolLabel} (${poolIndex}/${totalPools})` : "";

  return `
    <section class="lembar-cetak lembar-a4">
      <div class="kop-lembar">
        <div>
          <div style="font-size:11px;font-weight:700;letter-spacing:.04em">${escapeHtml(tournament.name)}</div>
          <h3 style="margin:2px 0">${escapeHtml(category.id)} — ${escapeHtml(category.name)}</h3>
          <small>Tipe: ${escapeHtml(category.type.toUpperCase())} • Disiplin: ${escapeHtml(category.discipline || "-")}${escapeHtml(subLabel)}</small>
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
              <th style="width:46px">No.</th>
              <th style="width:86px">No. Dada</th>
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

        <div class="lembar-bagan-wrap">
          <div class="lembar-section-title">Pohon Bagan Pertandingan${escapeHtml(subLabel)}</div>
          ${treeHtml}
        </div>
      </div>
    </section>
  `;
}

export function buildFinalPoolSheetHtml({ tournament, category, pools, clubMap }) {
  const finalists = pools.map((p) => ({
    athleteId: `JUARA-P${p.index}`,
    clubId: null,
    startNo: `P${p.index}`,
    name: `Juara ${p.label}`,
    clubName: "Antar-Pool"
  }));
  const bracket = generateOpenBracket(finalists, tournament);
  const treeHtml = renderOpenBracketHtml(bracket, clubMap, { compact: true });

  return `
    <section class="lembar-cetak lembar-a4">
      <div class="kop-lembar">
        <div>
          <div style="font-size:11px;font-weight:700;letter-spacing:.04em">${escapeHtml(tournament.name)}</div>
          <h3 style="margin:2px 0">${escapeHtml(category.id)} — ${escapeHtml(category.name)}</h3>
          <small>Babak Lanjutan / Final Antar-Pool (${pools.length} Pool)</small>
        </div>
        <div style="text-align:right;font-size:12px">
          <div><strong>FINAL KELAS</strong></div>
          <div>Juara Pool: <strong>${pools.length}</strong></div>
        </div>
      </div>
      <div class="tata-lembar">
        <div class="lembar-bagan-wrap">
          <div class="lembar-section-title">Pohon Bagan Final Antar-Pool</div>
          ${treeHtml}
        </div>
      </div>
    </section>
  `;
}

export async function exportSheetToPdf({ htmlContent, fileName }) {
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-99999px";
  host.style.top = "0";
  host.style.width = "794px"; // A4 portrait ~96dpi
  host.style.background = "#ffffff";
  host.innerHTML = htmlContent;
  document.body.appendChild(host);

  const target = host.firstElementChild || host;

  try {
    if (typeof window.html2pdf === "function") {
      await window
        .html2pdf()
        .set({
          margin: [6, 6, 6, 6],
          filename: fileName,
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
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