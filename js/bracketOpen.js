function nextPowerOfTwo(n) {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function orderAntiClash(entries) {
  const byClub = new Map();
  entries.forEach((e) => {
    const key = e.clubId || "unknown";
    if (!byClub.has(key)) byClub.set(key, []);
    byClub.get(key).push(e);
  });

  const buckets = [...byClub.values()].sort((a, b) => b.length - a.length);
  const ordered = [];
  let added = true;
  while (added) {
    added = false;
    for (const bucket of buckets) {
      if (bucket.length > 0) {
        ordered.push(bucket.shift());
        added = true;
      }
    }
  }
  return ordered;
}

export function generateOpenBracket(entries, tournament) {
  if (entries.length === 0) return { rounds: [], thirdPlaceMatch: null, size: 0 };

  const ordered = orderAntiClash(entries);
  const size = Math.max(2, nextPowerOfTwo(ordered.length));
  const slots = Array.from({ length: size }, (_, i) => ordered[i] || { isBye: true, name: "BYE", clubId: null });

  const rounds = [];
  let currentSlots = slots;
  let roundIdx = 1;

  while (currentSlots.length >= 2) {
    const matches = [];
    const nextSlots = [];

    for (let i = 0; i < currentSlots.length; i += 2) {
      const a = currentSlots[i];
      const b = currentSlots[i + 1];
      const sameClub = Boolean(a && b && !a.isBye && !b.isBye && a.clubId && a.clubId === b.clubId);
      const match = {
        id: `R${roundIdx}-M${i / 2 + 1}`,
        round: roundIdx,
        slotA: a,
        slotB: b,
        sameClubClash: sameClub
      };
      matches.push(match);

      if (a.isBye && !b.isBye) nextSlots.push(b);
      else if (b.isBye && !a.isBye) nextSlots.push(a);
      else nextSlots.push({ isBye: false, name: `Pemenang ${match.id}`, clubId: null, pending: true });
    }

    rounds.push({
      round: roundIdx,
      label: roundIdx === Math.log2(size) ? "Final" : roundIdx === Math.log2(size) - 1 ? "Semifinal" : `Babak ${roundIdx}`,
      matches
    });
    currentSlots = nextSlots;
    roundIdx += 1;
  }

  const thirdPlaceMatch =
    tournament?.thirdPlaceMode === "perebutan" && rounds.length >= 2
      ? { id: "J3-PLAYOFF", label: "Perebutan Juara 3", slotA: "Kalah SF-1", slotB: "Kalah SF-2" }
      : null;

  return { rounds, thirdPlaceMatch, size };
}

export function renderOpenBracketHtml(bracket, clubMap) {
  if (!bracket.rounds.length) {
    return `<p style="color:var(--text-muted)">Belum ada peserta di kelas Open ini.</p>`;
  }

  const cols = bracket.rounds
    .map(
      (r) => `
      <div class="round-col">
        <div class="round-title">${r.label}</div>
        ${r.matches
          .map((m) => {
            const renderSlot = (s) => {
              if (s.isBye) return `<div class="slot-row bye"><span>BYE</span><span>—</span></div>`;
              const club = clubMap.get(s.clubId) || "";
              const clashClass = m.sameClubClash && !s.pending ? "clash" : "";
              return `<div class="slot-row ${clashClass}"><span>${s.name}</span><small>${club}</small></div>`;
            };
            return `<div class="match-card">${renderSlot(m.slotA)}${renderSlot(m.slotB)}</div>`;
          })
          .join("")}
      </div>
    `
    )
    .join("");

  const j3Html = bracket.thirdPlaceMatch
    ? `<div class="card" style="margin-top:12px"><strong>${bracket.thirdPlaceMatch.label}:</strong> ${bracket.thirdPlaceMatch.slotA} vs ${bracket.thirdPlaceMatch.slotB}</div>`
    : `<div class="card" style="margin-top:12px"><small style="color:var(--text-muted)">Juara 3: Bersama (sesuai pengaturan turnamen).</small></div>`;

  return `<div class="bracket-tree">${cols}</div>${j3Html}`;
}