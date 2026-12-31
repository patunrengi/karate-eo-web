function parseSemicolonCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  const cleanText = String(text).replace(/\u00a0/g, " ").replace(/^\uFEFF/, "");

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ";") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((v) => v !== "")) rows.push(row);
  }

  if (!rows.length) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (cols[idx] ?? "").trim();
    });
    return obj;
  });
}

async function fetchCsvRows(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gagal memuat ${url} (${res.status})`);
  const buf = await res.arrayBuffer();

  let text = "";
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    text = new TextDecoder("windows-1252").decode(buf);
  }
  return parseSemicolonCsv(text);
}

function slugClubId(name) {
  const slug = String(name || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `club-${slug || "unknown"}`;
}

function inferDiscipline(desc = "") {
  return /kumite/i.test(desc) ? "Kumite" : "Kata";
}

function inferWeightLabel(desc = "") {
  const m = String(desc).match(/([+-]?\d+\s*kg)/i);
  return m ? m[1].toUpperCase() : "";
}

export async function loadTournamentDatasetFromCsv(fallbackSeed, baseTournament) {
  const [kelasRows, pesertaRows] = await Promise.all([
    fetchCsvRows("./data/raw/kelas.csv"),
    fetchCsvRows("./data/raw/peserta.csv")
  ]);

  if (!kelasRows.length || !pesertaRows.length) {
    throw new Error("CSV kosong");
  }

  const categories = kelasRows
    .filter((r) => String(r.Id || "").trim() !== "")
    .map((r) => {
      const id = String(r.Id).trim();
      const name = String(r.Description || id).trim();
      return {
        id,
        type: "open",
        name,
        discipline: inferDiscipline(name),
        mode: /beregu/i.test(name) ? "Beregu" : "Perorangan",
        weightLabel: inferWeightLabel(name)
      };
    });

  const clubMap = new Map();
  const athleteMap = new Map();
  const registrations = [];

  pesertaRows.forEach((r, idx) => {
    const rawId = String(r.Id || idx + 1).trim();
    const name = String(r.Name || `Atlet ${rawId}`).trim();
    const clubName = String(r.Club || "Tanpa Kontingen").trim();
    const clubId = slugClubId(clubName);
    const categoryId = String(r["Category Id"] || "").trim();
    if (!categoryId) return;

    if (!clubMap.has(clubId)) {
      clubMap.set(clubId, { id: clubId, name: clubName });
    }

    const athleteId = `ath-${rawId}`;
    if (!athleteMap.has(athleteId)) {
      athleteMap.set(athleteId, { id: athleteId, name, clubId });
    }

    registrations.push({
      id: `reg-${idx + 1}`,
      tournamentId: baseTournament.id,
      categoryId,
      athleteId,
      clubId
    });
  });

  return {
    ...fallbackSeed,
    clubs: [...clubMap.values()],
    athletes: [...athleteMap.values()],
    categories,
    registrations
  };
}