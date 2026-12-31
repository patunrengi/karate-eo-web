import { INITIAL_SEED } from "../data/seed.js";

const STORAGE_KEY = "karate_eo_open_v1";

export class Store {
  constructor() {
    this.state = this.#load();
    this.listeners = new Set();
  }

  #cloneSeed() {
    if (typeof structuredClone === "function") {
      return structuredClone(INITIAL_SEED);
    }
    return JSON.parse(JSON.stringify(INITIAL_SEED));
  }

  #defaultState() {
    const seed = this.#cloneSeed();
    const openCategories = (seed.categories || []).filter((c) => c.type === "open");
    return {
      role: "admin",
      activeClubId: seed.clubs[0]?.id ?? "club-01",
      activeTournamentId: seed.tournaments[0]?.id ?? "trn-2026-01",
      activeRoute: "overview",
      filters: { discipline: "all", onlyUnderQuota: false, clubId: "all", keyword: "" },
      paymentByClub: {},
      weighIns: {},
      resultsByCategory: {},
      data: {
        ...seed,
        categories: openCategories
      }
    };
  }

  #load() {
    const base = this.#defaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      return {
        ...base,
        role: parsed.role || base.role,
        activeClubId: parsed.activeClubId || base.activeClubId,
        activeTournamentId: parsed.activeTournamentId || base.activeTournamentId,
        activeRoute: parsed.activeRoute || "overview",
        filters: { ...base.filters, ...(parsed.filters || {}) },
        paymentByClub: parsed.paymentByClub || {},
        weighIns: parsed.weighIns || {},
        resultsByCategory: parsed.resultsByCategory || {},
        data: base.data
      };
    } catch {
      return base;
    }
  }

  #persist() {
    const lightweightState = {
      role: this.state.role,
      activeClubId: this.state.activeClubId,
      activeTournamentId: this.state.activeTournamentId,
      activeRoute: this.state.activeRoute,
      filters: this.state.filters,
      paymentByClub: this.state.paymentByClub,
      weighIns: this.state.weighIns,
      resultsByCategory: this.state.resultsByCategory
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lightweightState));
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.#persist();
    this.listeners.forEach((fn) => fn(this.state));
  }

  setDataset(dataset) {
    this.state.data = {
      ...dataset,
      categories: (dataset.categories || []).filter((c) => c.type !== "festival")
    };
    this.listeners.forEach((fn) => fn(this.state));
  }

  setRole(role) {
    this.state.role = role;
    if (role === "user" && !["overview", "athletes", "classes", "results"].includes(this.state.activeRoute)) {
      this.state.activeRoute = "overview";
    }
    this.emit();
  }

  setRoute(route) {
    this.state.activeRoute = route;
    this.emit();
  }

  setTournament(id) {
    this.state.activeTournamentId = id;
    this.emit();
  }

  setFilter(patch) {
    this.state.filters = { ...this.state.filters, ...patch };
    this.emit();
  }

  toggleClubPayment(clubId) {
    const current = this.state.paymentByClub[clubId] || "Unpaid";
    this.state.paymentByClub = {
      ...this.state.paymentByClub,
      [clubId]: current === "Paid" ? "Unpaid" : "Paid"
    };
    this.emit();
  }

  updateWeighIn(regId, kg, status) {
    this.state.weighIns = {
      ...this.state.weighIns,
      [regId]: { kg: kg === "" ? null : Number(kg), status }
    };
    this.emit();
  }

  saveCategoryResult(categoryId, result) {
    this.state.resultsByCategory = {
      ...this.state.resultsByCategory,
      [categoryId]: result
    };
    this.emit();
  }

  addAthleteWithRegistrations(athlete, categoryIds) {
    const data = this.state.data;
    const existsIdx = data.athletes.findIndex((a) => a.id === athlete.id);
    if (existsIdx >= 0) {
      data.athletes[existsIdx] = athlete;
    } else {
      data.athletes.unshift(athlete);
    }

    data.registrations = data.registrations.filter(
      (r) => !(r.tournamentId === this.state.activeTournamentId && r.athleteId === athlete.id)
    );

    categoryIds.forEach((catId, idx) => {
      data.registrations.push({
        id: `reg-${athlete.id}-${catId}-${Date.now()}-${idx}`,
        tournamentId: this.state.activeTournamentId,
        categoryId: catId,
        athleteId: athlete.id,
        clubId: athlete.clubId,
        weighInKg: athlete.weightKg,
        weighInStatus: "Belum"
      });
    });

    this.emit();
  }

  resetSeed() {
    localStorage.removeItem(STORAGE_KEY);
    this.state = this.#defaultState();
    this.emit();
  }
}