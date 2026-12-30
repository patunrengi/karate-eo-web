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

function buildSeededSlots(ordered, size) {
  const slots = Array(size).fill(null);
  const byeCount = Math.max(0, size - ordered.length);
  const byeIndices = new Set();

  for (let i = 0; i < byeCount; i += 1) {
    const matchSlot = (i * 2) % (size / 2);
    const candidate = matchSlot * 2 + 1;
    if (!byeIndices.has(candidate) && candidate < size) {
      byeIndices.add(candidate);
    } else {
      for (let idx = size - 1; idx >= 0; idx -= 1) {
        if (!byeIndices.has(idx)) {
          byeIndices.add(idx);
          break;
        }
      }
    }
  }

  let cursor = 0;
  for (let i = 0; i < size; i += 1) {
    if (byeIndices.has(i)) {
      slots[i] = { isBye: true, name: "BYE", clubId: null };
    } else {
      slots[i] = ordered[cursor] || { isBye: true, name: "BYE", clubId: null };
      cursor += 1;
    }
  }

  return slots;
}

export function generateOpenBracket(entries, tournament) {
  if (!entries.length) return { rounds: [], thirdPlaceMatch: null, size: 0 };

  const ordered = orderAntiClash(entries);
  const size = Math.max(2, nextPowerOfTwo(ordered.length));
  const slots = buildSeededSlots(ordered, size);

  const rounds = [];
  let currentSlots = slots;
  let roundIdx = 1;
  const totalRounds = Math.log2(size);

  while (currentSlots.length >= 2) {
    const matches = [];
    const nextSlots = [];

    for (let i = 0; i < currentSlots.length; i += 2) {
      const a = currentSlots[i];
      const b = currentSlots[i + 1];
      const sameClub = Boolean(
        a && b && !a.isBye && !b.isBye && !a.pending && !b.pending && a.clubId && a.clubId === b.clubId
      );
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
      label: roundIdx === totalRounds ? "Final" : roundIdx === totalRounds - 1 ? "Semifinal" : `Babak ${roundIdx}`,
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

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderOpenBracketHtml(bracket, clubMap) {
  if (!bracket.rounds.length) {
    return `<p style="color:var(--text-muted)">Belum ada peserta di kelas Open ini.</p>`;
  }

  const cardW = 248;
  const cardH = 84;
  const gapX = 56;
  const stepY = 104;
  const headerH = 34;

  const firstRoundCount = bracket.rounds[0].matches.length;
  const totalW = bracket.rounds.length * cardW + (bracket.rounds.length - 1) * gapX + 16;
  const totalH = headerH + firstRoundCount * stepY + 16;

  const positions = [];
  const cardsHtml = [];
  const titlesHtml = [];
  const paths = [];

  bracket.rounds.forEach((r, rIdx) => {
    const x = 8 + rIdx * (cardW + gapX);
    titlesHtml.push(`<div class="round-title-abs" style="left:${x}px">${escapeHtml(r.label)}</div>`);

    const roundPos = [];
    r.matches.forEach((m, mIdx) => {
      let centerY;
      if (rIdx === 0) {
        centerY = headerH + mIdx * stepY + cardH / 2;
      } else {
        const p1 = positions[rIdx - 1][mIdx * 2];
        const p2 = positions[rIdx - 1][mIdx * 2 + 1];
        centerY = p1 && p2 ? (p1.centerY + p2.centerY) / 2 : headerH + mIdx * stepY + cardH / 2;
      }

      const y = centerY - cardH / 2;
      roundPos.push({ x, y, centerY });

      const renderSlot = (s, idx) => {
        if (s.isBye) {
          return `<div class="slot-row bye"><span class="slot-idx">${idx}</span><span>BYE</span><small>—</small></div>`;
        }
        const club = clubMap.get(s.clubId) || "";
        const clashClass = m.sameClubClash && !s.pending ? "clash" : "";
        return `<div class="slot-row ${clashClass}" title="${escapeHtml(s.name)} — ${escapeHtml(club)}"><span class="slot-idx">${idx}</span><span>${escapeHtml(s.name)}</span><small>${escapeHtml(club)}</small></div>`;
      };

      cardsHtml.push(
        `<div class="match-card-abs" style="left:${x}px;top:${y}px;width:${cardW}px;height:${cardH}px">${renderSlot(m.slotA, 1)}${renderSlot(m.slotB, 2)}</div>`
      );
    });

    positions.push(roundPos);
  });

  for (let rIdx = 0; rIdx < positions.length - 1; rIdx += 1) {
    const curr = positions[rIdx];
    const next = positions[rIdx + 1];

    next.forEach((target, nIdx) => {
      const a = curr[nIdx * 2];
      const b = curr[nIdx * 2 + 1];
      const midX = a.x + cardW + gapX / 2;

      if (a && b) {
        paths.push(`<path d="M ${a.x + cardW} ${a.centerY} H ${midX} V ${b.centerY} H ${b.x}" fill="none" stroke="#64748b" stroke-width="2" />`);
        paths.push(`<path d="M ${midX} ${target.centerY} H ${target.x}" fill="none" stroke="#64748b" stroke-width="2" />`);
      } else if (a) {
        paths.push(`<path d="M ${a.x + cardW} ${a.centerY} H ${target.x}" fill="none" stroke="#64748b" stroke-width="2" />`);
      }
    });
  }

  const j3Html = bracket.thirdPlaceMatch
    ? `<div class="card" style="margin-top:12px"><strong>${escapeHtml(bracket.thirdPlaceMatch.label)}:</strong> ${escapeHtml(bracket.thirdPlaceMatch.slotA)} vs ${escapeHtml(bracket.thirdPlaceMatch.slotB)}</div>`
    : `<div class="card" style="margin-top:12px"><small style="color:var(--text-muted)">Juara 3: Bersama (sesuai pengaturan turnamen).</small></div>`;

  return `
    <div class="bracket-scroll">
      <div class="bracket-canvas" style="width:${totalW}px;height:${totalH}px">
        <svg class="bracket-svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" aria-hidden="true">
          ${paths.join("")}
        </svg>
        ${titlesHtml.join("")}
        ${cardsHtml.join("")}
      </div>
    </div>
    ${j3Html}
  `;
}