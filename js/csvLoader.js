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

function inferWeightBounds(desc = "") {
  const text = String(desc).replace(",", ".");
  const under = text.match(/-\s*(\d+(?:\.\d+)?)\s*kg/i);
  if (under) return { label: `-${under[1]} kg`, min: 0, max: Number(under[1]) };
  const over = text.match(/\+\s*(\d+(?:\.\d+)?)\s*kg/i);
  if (over) return { label: `+${over[1]} kg`, min: Number(over[1]), max: 999 };
  const range = text.match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*kg/i);
  if (range) return { label: `${range[1]}-${range[2]} kg`, min: Number(range[1]), max: Number(range[2]) };
  return { label: "", min: null, max: null };
}

function inferGender(desc = "") {
  if (/putri|female|\bpi\b/i.test(desc)) return "Putri";
  if (/putra|male|\bpa\b/i.test(desc)) return "Putra";
  return "";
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
      const w = inferWeightBounds(name);
      return {
        id,
        type: "open",
        name,
        discipline: inferDiscipline(name),
        mode: /beregu/i.test(name) ? "Beregu" : "Perorangan",
        gender: inferGender(name),
        weightLabel: w.label,
        weightMinKg: w.min,
        weightMaxKg: w.max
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
      clubMap.set(clubId, { id: clubId, name: clubName, paymentStatus: "Unpaid" });
    }

    const athleteId = `ath-${rawId}`;
    if (!athleteMap.has(athleteId)) {
      athleteMap.set(athleteId, {
        id: athleteId,
        nik: String(r.NIK || "").trim(),
        name,
        birthDate: String(r.BirthDate || "").trim(),
        gender: String(r.Gender || "").trim(),
        weightKg: r.Weight ? Number(r.Weight) : null,
        clubId,
        docName: ""
      });
    }

    registrations.push({
      id: `reg-${idx + 1}`,
      tournamentId: baseTournament.id,
      categoryId,
      athleteId,
      clubId,
      weighInKg: r.Weight ? Number(r.Weight) : null,
      weighInStatus: "Belum"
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