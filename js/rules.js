export function evaluateCategoryEligibility(category, participantCount, tournament) {
  if (category.type === "open") {
    const minNeeded = Number(tournament.openMinAthletes ?? 2);
    const eligible = participantCount >= minNeeded;
    return {
      ruleType: "open_quota",
      eligible,
      label: eligible ? `Layak (≥${minNeeded})` : `Kurang (<${minNeeded})`,
      badgeClass: eligible ? "badge-ok" : "badge-warn",
      needsByeDragDrop: false,
      parity: participantCount % 2 === 0 ? "genap" : "ganjil"
    };
  }

  const minAthletes = tournament?.openMinAthletes ?? 2;
  const eligible = participantCount >= minAthletes;
  return {
    ruleType: "open_min_athletes",
    eligible,
    label: eligible ? "Layak" : `Kurang (min ${minAthletes})`,
    badgeClass: eligible ? "badge-ok" : "badge-warn"
  };
}

export function evaluateWeightIndicator(category, weightKg) {
  if (category.discipline !== "Kumite" || weightKg == null) return "—";
  if (category.weightMaxKg != null && weightKg > category.weightMaxKg) return "Overweight";
  if (category.weightMinKg != null && weightKg < category.weightMinKg) return "Underweight";
  return "In-Range";
}

export function validateNikAssignment(registrations, tournamentId, nik, targetClubId, athletesById) {
  const conflict = registrations.find((reg) => {
    if (reg.tournamentId !== tournamentId) return false;
    const ath = athletesById.get(reg.athleteId);
    return ath && ath.nik === nik && reg.clubId !== targetClubId;
  });
  return conflict ? { ok: false, reason: "NIK sudah terdaftar di kontingen lain pada turnamen ini." } : { ok: true };
}