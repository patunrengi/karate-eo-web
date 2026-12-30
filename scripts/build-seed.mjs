// scripts/build-seed.mjs
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const RAW_KELAS = path.join(ROOT, "data/raw/kelas.csv");
const RAW_PESERTA = path.join(ROOT, "data/raw/peserta.csv");
const OUT_JSON = path.join(ROOT, "data/mock/seed_preview.json");
const OUT_SEED_JS = path.join(ROOT, "data/seed.js");

function decodeCp1252(buffer) {
  return new TextDecoder("windows-1252").decode(buffer);
}

function parseSemicolonCsv(text) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0);

  if (lines.length === 0) return [];
  const headers = lines[0].split(";").map((h) => h.trim());

  return lines.slice(1).map((line) => {
    const cols = line.split(";");
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = (cols[idx] ?? "").trim();
    });
    return row;
  });
}

function parseCategory(id, description) {
  const cleanId = id.trim();
  const type = cleanId.toUpperCase().startsWith("P") ? "open" : "festival";
  const match = description
    .trim()
    .match(/^(.*?)\s+(Kata|Kumite)\s+(Perorangan|Beregu)\s+(.*)$/);

  let ageGroup = "";
  let discipline = "Kata";
  let mode = "Perorangan";
  let gender = "Putra";
  let weightLabel = null;
  let weightMinKg = null;
  let weightMaxKg = null;

  if (match) {
    let rest;
    [, ageGroup, discipline, mode, rest] = match;
    const weightMatch = rest.match(/([+-]?\d+)\s*Kg/i);
    if (weightMatch) {
      const kg = Number.parseInt(weightMatch[1], 10);
      weightLabel = kg > 0 ? `+${kg} Kg` : `${kg} Kg`;
      if (kg < 0) weightMaxKg = Math.abs(kg);
      else weightMinKg = kg;
      rest = rest.replace(weightMatch[0], "").trim();
    }
    if (/Putri/i.test(rest)) gender = "Putri";
    else if (/Putra/i.test(rest)) gender = "Putra";
  }

  return {
    id: cleanId,
    type,
    name: description.trim(),
    ageGroup,
    discipline,
    mode,
    gender,
    weightLabel,
    weightMinKg,
    weightMaxKg,
    parentOpenCategoryId: null
  };
}

function main() {
  if (!fs.existsSync(RAW_KELAS) || !fs.existsSync(RAW_PESERTA)) {
    throw new Error("Pastikan data/raw/kelas.csv dan data/raw/peserta.csv sudah ada.");
  }

  const kelasRows = parseSemicolonCsv(decodeCp1252(fs.readFileSync(RAW_KELAS)));
  const pesertaRows = parseSemicolonCsv(decodeCp1252(fs.readFileSync(RAW_PESERTA)));

  const categories = kelasRows.map((r) => parseCategory(r.Id, r.Description));

  // Pemetaan referensi opsional Festival -> Open berdasarkan atribut (bukan nomor ID)
  const openLookup = new Map();
  for (const cat of categories) {
    if (cat.type === "open") {
      const key = [cat.ageGroup, cat.discipline, cat.mode, cat.gender, cat.weightLabel ?? ""].join("|");
      openLookup.set(key, cat.id);
    }
  }
  for (const cat of categories) {
    if (cat.type === "festival") {
      const key = [cat.ageGroup, cat.discipline, cat.mode, cat.gender, cat.weightLabel ?? ""].join("|");
      if (openLookup.has(key)) {
        cat.parentOpenCategoryId = openLookup.get(key);
      }
    }
  }

  // Tambah 1 kelas sampel Kata Beregu (khusus Open) untuk uji UI
  categories.push({
    id: "P90",
    type: "open",
    name: "Pra Pemula Kata Beregu Putra",
    ageGroup: "Pra Pemula",
    discipline: "Kata",
    mode: "Beregu",
    gender: "Putra",
    weightLabel: null,
    weightMinKg: null,
    weightMaxKg: null,
    parentOpenCategoryId: null
  });

  // Kontingen unik
  const clubNames = [...new Set(pesertaRows.map((r) => r.Club).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "id")
  );
  const clubs = clubNames.map((name, idx) => ({
    id: `club-${String(idx + 1).padStart(2, "0")}`,
    name,
    quotaOverride: null
  }));
  const clubIdByName = new Map(clubs.map((c) => [c.name, c.id]));

  // Atlet unik (NIK sintetis deterministik + status dokumen non-blocking)
  const athleteMap = new Map();
  const docStatuses = ["valid", "valid", "valid", "menunggu", "ditolak"];

  for (const row of pesertaRows) {
    const key = `${row.Name}|${row.Club}`;
    if (!athleteMap.has(key)) {
      const idx = athleteMap.size + 1;
      const age = row.Age !== "" ? Number.parseInt(row.Age, 10) : null;
      const rawWeight = row.Weight !== "" ? Number.parseFloat(row.Weight) : 0;
      const docStatus = docStatuses[(idx - 1) % docStatuses.length];

      athleteMap.set(key, {
        id: `ath-${String(idx).padStart(3, "0")}`,
        nik: `7371${String(idx).padStart(12, "0")}`,
        name: row.Name,
        clubId: clubIdByName.get(row.Club) ?? clubs[0]?.id ?? "club-01",
        age: Number.isNaN(age) ? null : age,
        gender: row.Gender?.toUpperCase() === "F" ? "Putri" : "Putra",
        weightKg: Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : null,
        docType: age !== null && age >= 17 ? "KTP" : "Akta Lahir",
        docStatus,
        docNote: docStatus === "ditolak" ? "Perlu cek ulang dokumen fisik" : ""
      });
    }
  }

  const athletes = [...athleteMap.values()];

  const registrations = pesertaRows.map((row, idx) => {
    const key = `${row.Name}|${row.Club}`;
    const athlete = athleteMap.get(key);
    return {
      id: `reg-${String(idx + 1).padStart(3, "0")}`,
      tournamentId: "trn-2026-01",
      categoryId: row["Category Id"],
      athleteId: athlete.id,
      clubId: athlete.clubId,
      movedFromCategoryId: null,
      moveReason: ""
    };
  });

  const seedData = {
    tournaments: [
      {
        id: "trn-2026-01",
        name: "Kejuaraan Karate Wali Kota Cup 2026",
        status: "buka pendaftaran",
        thirdPlaceMode: "bersama",
        clubQuota: 30,
        openMinAthletes: 2,
        festivalByeRule: "auto_medal_matchcard",
        lockDrawing: false
      },
      {
        id: "trn-2026-02",
        name: "Festival Karate Pelajar Daerah 2026",
        status: "draft",
        thirdPlaceMode: "perebutan",
        clubQuota: null,
        openMinAthletes: 3,
        festivalByeRule: "exhibition",
        lockDrawing: false
      }
    ],
    clubs,
    categories,
    athletes,
    registrations
  };

  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(seedData, null, 2), "utf8");

  const jsContent = `// Dihasilkan otomatis oleh scripts/build-seed.mjs dari data/raw/*.csv\nexport const INITIAL_SEED = ${JSON.stringify(seedData, null, 2)};\n`;
  fs.writeFileSync(OUT_SEED_JS, jsContent, "utf8");

  console.log(
    `OK -> ${clubs.length} kontingen, ${categories.length} kelas, ${athletes.length} atlet, ${registrations.length} pendaftaran.`
  );
}

main();