export function calculateAge(birthDateStr) {
  if (!birthDateStr) return null;
  const dob = new Date(birthDateStr);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age -= 1;
  return age;
}

export function evaluateCategoryEligibility(category, participantCount, tournament) {
  const minNeeded = Number(tournament?.openMinAthletes ?? 2);
  const eligible = participantCount >= minNeeded;
  return {
    ruleType: "open_min_athletes",
    eligible,
    label: eligible ? `Layak (≥${minNeeded})` : `Kurang (<${minNeeded})`,
    badgeClass: eligible ? "badge-ok" : "badge-warn"
  };
}

export function evaluateWeightIndicator(category, weightKg) {
  if (category.discipline !== "Kumite" || weightKg == null || Number.isNaN(Number(weightKg))) return "—";
  const w = Number(weightKg);
  if (category.weightMaxKg != null && w > category.weightMaxKg) return "Overweight";
  if (category.weightMinKg != null && w < category.weightMinKg) return "Underweight";
  return "In-Range";
}

export function validateNikAssignment(athletes, nik, currentAthleteId = "") {
  const clean = String(nik || "").trim();
  if (!/^\d{16}$/.test(clean)) {
    return { ok: false, reason: "NIK harus tepat 16 digit angka." };
  }
  const conflict = athletes.find((a) => a.nik === clean && a.id !== currentAthleteId);
  return conflict
    ? { ok: false, reason: `NIK sudah terdaftar atas nama ${conflict.name}.` }
    : { ok: true };
}

export function validateOpenMultiClass(selectedCategories) {
  let kataPerorangan = 0;
  let kumitePerorangan = 0;
  let kataBeregu = 0;

  selectedCategories.forEach((cat) => {
    const isKumite = cat.discipline === "Kumite";
    const isBeregu = cat.mode === "Beregu";
    if (isKumite) kumitePerorangan += 1;
    else if (isBeregu) kataBeregu += 1;
    else kataPerorangan += 1;
  });

  if (kataPerorangan > 1 || kumitePerorangan > 1 || kataBeregu > 1) {
    return {
      ok: false,
      reason: "Maksimal Open per atlet: 1 Kata Perorangan, 1 Kumite Perorangan, dan 1 Kata Beregu."
    };
  }
  return { ok: true };
}