import { INITIAL_SEED } from "../data/seed.js";

const STORAGE_KEY = "karate_eo_mock_v2";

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
        activeRoute: parsed.activeRoute === "brackets" || parsed.activeRoute === "print"
          ? "overview"
          : (parsed.activeRoute || "overview"),
        filters: { ...base.filters, ...(parsed.filters || {}) },
        selectedCategoryId: parsed.selectedCategoryId ?? null,
        data: base.data
      };
    } catch {
      return base;
    }
  }

  #defaultState() {
    return {
      role: "admin",
      activeClubId: INITIAL_SEED.clubs[0]?.id ?? "club-01",
      activeTournamentId: INITIAL_SEED.tournaments[0].id,
      activeRoute: "overview",
      filters: { type: "all", discipline: "all", onlyUnderQuota: false },
      selectedCategoryId: null,
      data: this.#cloneSeed()
    };
  }

  #persist() {
    const lightweightState = {
      role: this.state.role,
      activeClubId: this.state.activeClubId,
      activeTournamentId: this.state.activeTournamentId,
      activeRoute: this.state.activeRoute,
      filters: this.state.filters,
      selectedCategoryId: this.state.selectedCategoryId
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
    this.state.data = dataset;
    this.listeners.forEach((fn) => fn(this.state));
  }

  setRole(role) {
    this.state.role = role;
    if (role === "user" && !["overview", "classes"].includes(this.state.activeRoute)) {
      this.state.activeRoute = "overview";
    }
    this.emit();
  }

  setRoute(route) {
    this.state.activeRoute = route === "brackets" || route === "print" ? "overview" : route;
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

  setSelectedCategory(categoryId) {
    this.state.selectedCategoryId = categoryId;
    this.emit();
  }

  resetSeed() {
    this.state = this.#defaultState();
    this.emit();
  }
}