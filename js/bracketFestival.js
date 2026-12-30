export function buildFestivalPairing(entries, customByeAthleteId = null) {
  const list = [...entries];
  if (list.length === 0) return { pairs: [], byeAthlete: null, isOdd: false };

  const isOdd = list.length % 2 === 1;
  let byeAthlete = null;

  if (isOdd) {
    const idx = customByeAthleteId ? list.findIndex((x) => x.athleteId === customByeAthleteId) : list.length - 1;
    byeAthlete = list.splice(idx >= 0 ? idx : list.length - 1, 1)[0];
  }

  const pairs = [];
  for (let i = 0; i < list.length; i += 2) {
    const a = list[i];
    const b = list[i + 1] || null;
    pairs.push({
      courtOrder: i / 2 + 1,
      athleteA: a,
      athleteB: b,
      sameClub: Boolean(b && a.clubId && a.clubId === b.clubId)
    });
  }

  return { pairs, byeAthlete, isOdd };
}

export function renderFestivalPairingHtml(pairing, clubMap, canDragBye = false) {
  if (!pairing.pairs.length && !pairing.byeAthlete) {
    return `<p style="color:var(--text-muted)">Belum ada peserta di kelas Festival ini.</p>`;
  }

  const cards = pairing.pairs
    .map(
      (p) => `
      <div class="pair-card">
        <div style="display:flex;justify-content:space-between;font-size:12px">
          <strong>Partai #${p.courtOrder}</strong>
          ${p.sameClub ? `<span class="badge badge-warn">Satu Kontingen</span>` : `<span class="badge badge-ok">1v1</span>`}
        </div>
        <div class="slot-row" draggable="${canDragBye}" data-athlete-id="${p.athleteA.athleteId}">
          <span>${p.athleteA.name}</span><small>${clubMap.get(p.athleteA.clubId) || ""}</small>
        </div>
        ${
          p.athleteB
            ? `<div class="slot-row" draggable="${canDragBye}" data-athlete-id="${p.athleteB.athleteId}">
                <span>${p.athleteB.name}</span><small>${clubMap.get(p.athleteB.clubId) || ""}</small>
              </div>`
            : `<div class="slot-row bye"><span>Menunggu</span><span>—</span></div>`
        }
      </div>
    `
    )
    .join("");

  const byeHtml = pairing.isOdd
    ? `<div class="drop-zone" id="festival-bye-zone" data-drop-bye="true">
        <div>
          <strong>Slot BYE (Ganjil):</strong>
          ${pairing.byeAthlete ? `${pairing.byeAthlete.name} (${clubMap.get(pairing.byeAthlete.clubId) || ""})` : "Belum dipilih"}
        </div>
        ${canDragBye ? `<small>Tarik atlet ke sini untuk memindah BYE</small>` : `<small>Khusus Admin</small>`}
      </div>`
    : `<div class="badge badge-ok" style="margin-bottom:10px">Jumlah peserta genap — tanpa slot BYE</div>`;

  return `${byeHtml}<div class="festival-grid" style="margin-top:10px">${cards}</div>`;
}