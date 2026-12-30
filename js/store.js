// js/store.js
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
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.#defaultState();
      const parsed = JSON.parse(raw);
      return {
        ...this.#defaultState(),
        ...parsed,
        activeRoute: parsed.activeRoute === "print" ? "brackets" : (parsed.activeRoute || "overview")
      };
    } catch {
      return this.#defaultState();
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
      data: this.#cloneSeed()
    };
  }

  #persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.#persist();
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

  setExportingPdf(exporting) {
    this.state.exportingPdf = Boolean(exporting);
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

  resetSeed() {
    this.state = this.#defaultState();
    this.emit();
  }
}