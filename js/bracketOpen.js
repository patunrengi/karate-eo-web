function nextPowerOfTwo(n) {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function createRng(seed) {
  let s = Number(seed) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffleWithSeed(items, seed) {
  const arr = [...items];
  if (!seed) return arr;
  const rng = createRng(seed);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Bagi peserta ke pool kelipatan 8 yang diseimbangkan.
 * Contoh: 10 -> [5, 5], 17 -> [6, 6, 5], <= 8 -> [N].
 */
export function splitIntoBalancedPools(entries, maxPerPool = 8, seed = 0) {
  if (!entries.length) return [];
  const poolCount = Math.max(1, Math.ceil(entries.length / maxPerPool));
  const pools = Array.from({ length: poolCount }, (_, idx) => ({
    index: idx + 1,
    label: poolCount > 1 ? `Pool ${idx + 1}` : "Bagan Utama",
    entries: []
  }));

  const byClub = new Map();
  entries.forEach((e) => {
    const key = e.clubId || `solo-${e.athleteId || Math.random()}`;
    if (!byClub.has(key)) byClub.set(key, []);
    byClub.get(key).push(e);
  });

  const sortedGroups = [...byClub.values()]
    .map((g) => shuffleWithSeed(g, seed))
    .sort((a, b) => b.length - a.length);

  const flat = sortedGroups.flat();
  flat.forEach((entry, i) => {
    pools[i % poolCount].entries.push(entry);
  });

  return pools;
}

/**
 * Urutkan atlet di dalam satu half dengan interleaving antar-kontingen
 * agar atlet dari kontingen yang sama tidak saling bertetangga di Babak 1.
 */
function interleaveByClub(list) {
  const byClub = new Map();
  list.forEach((e) => {
    const key = e.clubId || `solo-${e.athleteId}`;
    if (!byClub.has(key)) byClub.set(key, []);
    byClub.get(key).push(e);
  });

  const buckets = [...byClub.values()].sort((a, b) => b.length - a.length);
  const result = [];
  let added = true;

  while (added) {
    added = false;
    for (const bucket of buckets) {
      if (bucket.length > 0) {
        result.push(bucket.shift());
        added = true;
      }
    }
  }
  return result;
}

/**
 * Prioritas pisah half (upper half vs lower half) + BYE standar (tanpa super seeding).
 */
function placeWithHalfSeparation(entries, size, seed = 0) {
  const slots = Array(size).fill(null);
  const byeCount = Math.max(0, size - entries.length);
  const half = size / 2;

  const byeOrder = [];
  let lo = size - 1;
  let hi = 0;
  let loTop = half;
  let hiBot = half - 1;

  while (byeOrder.length < byeCount) {
    if (lo >= half && !byeOrder.includes(lo)) byeOrder.push(lo);
    if (byeOrder.length < byeCount && hi < half && !byeOrder.includes(hi)) byeOrder.push(hi);
    if (byeOrder.length < byeCount && loTop < size && !byeOrder.includes(loTop)) byeOrder.push(loTop);
    if (byeOrder.length < byeCount && hiBot >= 0 && !byeOrder.includes(hiBot)) byeOrder.push(hiBot);
    lo -= 1;
    hi += 1;
    loTop += 1;
    hiBot -= 1;
  }

  const byeSet = new Set(byeOrder);
  byeSet.forEach((idx) => {
    slots[idx] = { isBye: true, name: "BYE", clubId: null, startNo: "" };
  });

  const upperOpen = [];
  const lowerOpen = [];
  for (let i = 0; i < size; i += 1) {
    if (byeSet.has(i)) continue;
    if (i < half) upperOpen.push(i);
    else lowerOpen.push(i);
  }

  // Kelompokkan per kontingen dan distribusikan seimbang ke upper vs lower half
  const byClub = new Map();
  entries.forEach((e) => {
    const key = e.clubId || `solo-${e.athleteId}`;
    if (!byClub.has(key)) byClub.set(key, []);
    byClub.get(key).push(e);
  });

  const groups = [...byClub.values()]
    .map((g) => shuffleWithSeed(g, seed))
    .sort((a, b) => b.length - a.length);

  const upperList = [];
  const lowerList = [];

  groups.forEach((group) => {
    group.forEach((entry) => {
      const canUpper = upperList.length < upperOpen.length;
      const canLower = lowerList.length < lowerOpen.length;
      const clubInUpper = upperList.filter((x) => x.clubId && x.clubId === entry.clubId).length;
      const clubInLower = lowerList.filter((x) => x.clubId && x.clubId === entry.clubId).length;

      if (canUpper && canLower) {
        if (clubInUpper < clubInLower) upperList.push(entry);
        else if (clubInLower < clubInUpper) lowerList.push(entry);
        else if (upperList.length <= lowerList.length) upperList.push(entry);
        else lowerList.push(entry);
      } else if (canUpper) {
        upperList.push(entry);
      } else {
        lowerList.push(entry);
      }
    });
  });

  const orderedUpper = interleaveByClub(upperList);
  const orderedLower = interleaveByClub(lowerList);

  orderedUpper.forEach((entry, i) => {
    slots[upperOpen[i]] = entry;
  });
  orderedLower.forEach((entry, i) => {
    slots[lowerOpen[i]] = entry;
  });

  return slots;
}

export function generateOpenBracket(entries, tournament, seed = 0) {
  if (!entries.length) return { rounds: [], thirdPlaceMatch: null, size: 0 };

  const size = Math.max(2, nextPowerOfTwo(entries.length));
  const slots = placeWithHalfSeparation(entries, size, seed);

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
        a &&
          b &&
          !a.isBye &&
          !b.isBye &&
          !a.pending &&
          !b.pending &&
          a.clubId &&
          a.clubId === b.clubId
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
      else nextSlots.push({ isBye: false, name: `Pemenang ${match.id}`, clubId: null, startNo: "", pending: true });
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

export function renderOpenBracketHtml(bracket, clubMap, options = {}) {
  const { compact = false } = options;
  if (!bracket.rounds.length) {
    return `<p style="color:var(--text-muted)">Belum ada peserta di kelas Open ini.</p>`;
  }

  const cardW = compact ? 186 : 246;
  const cardH = compact ? 66 : 80;
  const gapX = compact ? 32 : 52;
  const stepY = compact ? 80 : 100;
  const headerH = compact ? 26 : 32;

  const firstRoundCount = bracket.rounds[0].matches.length;
  const totalW = bracket.rounds.length * cardW + (bracket.rounds.length - 1) * gapX + 12;
  const totalH = headerH + firstRoundCount * stepY + 12;

  const positions = [];
  const cardsHtml = [];
  const titlesHtml = [];
  const paths = [];

  bracket.rounds.forEach((r, rIdx) => {
    const x = 6 + rIdx * (cardW + gapX);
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

      const renderSlot = (s, cornerClass) => {
        if (s.isBye) {
          return `<div class="slot-row bye ${compact ? "slot-compact" : ""}"><span class="slot-idx neutral">—</span><span>BYE</span><small>—</small></div>`;
        }
        const club = clubMap.get(s.clubId) || "";
        const clashClass = m.sameClubClash && !s.pending ? "clash" : "";
        const badgeText = s.startNo || "—";
        const badgeClass = s.pending ? "neutral" : cornerClass;
        return `<div class="slot-row ${clashClass} ${compact ? "slot-compact" : ""}" title="${escapeHtml(s.name)} — ${escapeHtml(club)}"><span class="slot-idx ${badgeClass}">${escapeHtml(badgeText)}</span><span>${escapeHtml(s.name)}</span><small>${escapeHtml(club)}</small></div>`;
      };

      cardsHtml.push(
        `<div class="match-card-abs ${compact ? "card-compact" : ""}" style="left:${x}px;top:${y}px;width:${cardW}px;height:${cardH}px">${renderSlot(m.slotA, "aka")}${renderSlot(m.slotB, "ao")}</div>`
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
        paths.push(`<path d="M ${a.x + cardW} ${a.centerY} H ${midX} V ${b.centerY} H ${b.x}" fill="none" stroke="#475569" stroke-width="1.8" />`);
        paths.push(`<path d="M ${midX} ${target.centerY} H ${target.x}" fill="none" stroke="#475569" stroke-width="1.8" />`);
      } else if (a) {
        paths.push(`<path d="M ${a.x + cardW} ${a.centerY} H ${target.x}" fill="none" stroke="#475569" stroke-width="1.8" />`);
      }
    });
  }

  const j3Html = bracket.thirdPlaceMatch
    ? `<div class="j3-note"><strong>${escapeHtml(bracket.thirdPlaceMatch.label)}:</strong> ${escapeHtml(bracket.thirdPlaceMatch.slotA)} vs ${escapeHtml(bracket.thirdPlaceMatch.slotB)}</div>`
    : `<div class="j3-note"><small>Juara 3: Bersama (sesuai pengaturan turnamen).</small></div>`;

  return `
    <div class="bracket-scroll ${compact ? "compact-wrap" : ""}">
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