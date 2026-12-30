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
        activeRoute: parsed.activeRoute === "print" ? "brackets" : (parsed.activeRoute || "overview"),
        filters: { ...base.filters, ...(parsed.filters || {}) },
        selectedCategoryId: parsed.selectedCategoryId ?? null,
        festivalByeOverrides: parsed.festivalByeOverrides || {},
        bracketSeeds: parsed.bracketSeeds || {},
        previewOpen: false,
        exportingPdf: false,
        exportProgress: "",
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
      festivalByeOverrides: {},
      bracketSeeds: {},
      previewOpen: false,
      exportingPdf: false,
      exportProgress: "",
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
      selectedCategoryId: this.state.selectedCategoryId,
      festivalByeOverrides: this.state.festivalByeOverrides,
      bracketSeeds: this.state.bracketSeeds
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
    this.state.activeRoute = route;
    this.state.previewOpen = false;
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

  setFestivalBye(categoryId, athleteId) {
    this.state.festivalByeOverrides = {
      ...this.state.festivalByeOverrides,
      [categoryId]: athleteId
    };
    this.emit();
  }

  setBracketSeed(categoryId, seed) {
    this.state.bracketSeeds = {
      ...this.state.bracketSeeds,
      [categoryId]: seed
    };
    this.emit();
  }

  resetBracketSeed(categoryId) {
    const next = { ...(this.state.bracketSeeds || {}) };
    delete next[categoryId];
    this.state.bracketSeeds = next;
    this.emit();
  }

  setPrintOptions(patch) {
    this.state = {
      ...this.state,
      ...patch
    };
    this.emit();
  }

  setPreviewOpen(open) {
    this.state.previewOpen = Boolean(open);
    this.emit();
  }

  setExportingPdf(exporting, progress = "") {
    this.state.exportingPdf = Boolean(exporting);
    this.state.exportProgress = exporting ? progress : "";
    this.listeners.forEach((fn) => fn(this.state));
  }

  resetSeed() {
    this.state = this.#defaultState();
    this.emit();
  }
}