import { describe, expect, it } from "vitest";
import {
  ackTourStep,
  currentTourStep,
  EMPTY_TOUR,
  exitTour,
  isTourActive,
  isTourReplay,
  isTourStepId,
  missingRequiredSteps,
  NO_TOUR_FACTS,
  parseTourState,
  replayTour,
  skipTourStep,
  TOUR_STEPS,
  type TourFacts,
  tourStatus,
} from "./tour";

const NOW = new Date("2026-11-06T12:00:00Z");
const ALL: TourFacts = {
  hasSize: true,
  hasCoverType: true,
  hasWire: true,
  hasCovers: true,
  hasProduct: true,
  hasDesign: true,
  hasAvatar: true,
  hasHomeScreen: true,
};

describe("ordem das etapas", () => {
  it("segue a ordem real: foto e banner → materiais → capas → produto → modelo pronto", () => {
    const ids = TOUR_STEPS.map((s) => s.id);
    expect(ids).toEqual([
      "welcome",
      "storePhoto",
      "size",
      "coverType",
      "wire",
      "covers",
      "product",
      "design",
      "viewStore",
      "homeScreen",
      "finish",
    ]);
  });

  it("materiais, capas, produto e modelo pronto são obrigatórios", () => {
    const required = TOUR_STEPS.filter((s) => s.required).map((s) => s.id);
    expect(required).toEqual(
      expect.arrayContaining([
        "size",
        "coverType",
        "covers",
        "product",
        "design",
      ]),
    );
    expect(required).not.toContain("wire");
    expect(required).not.toContain("storePhoto");
    expect(required).not.toContain("viewStore");
  });
});

describe("currentTourStep", () => {
  it("sem tutorial (null) ou concluído: nenhuma etapa", () => {
    expect(currentTourStep(null, NO_TOUR_FACTS)).toBeNull();
    expect(
      currentTourStep(
        { ...EMPTY_TOUR, completedAt: NOW.toISOString() },
        NO_TOUR_FACTS,
      ),
    ).toBeNull();
  });

  it("loja nova começa no boas-vindas", () => {
    expect(currentTourStep(EMPTY_TOUR, NO_TOUR_FACTS)?.id).toBe("welcome");
  });

  it("só avança quando o dado existe no banco, não pelo clique", () => {
    const state = {
      ...EMPTY_TOUR,
      acked: ["welcome", "size", "coverType"],
      skipped: ["storePhoto"],
    };
    expect(currentTourStep(state, NO_TOUR_FACTS)?.id).toBe("size");
    expect(
      currentTourStep(state, { ...NO_TOUR_FACTS, hasSize: true })?.id,
    ).toBe("coverType");
  });

  it("retoma de onde parou", () => {
    const state = {
      ...EMPTY_TOUR,
      acked: ["welcome"],
      skipped: ["storePhoto", "wire"],
    };
    const facts = { ...NO_TOUR_FACTS, hasSize: true, hasCoverType: true };
    expect(currentTourStep(state, facts)?.id).toBe("covers");
    expect(
      currentTourStep(state, { ...facts, hasCovers: true, hasProduct: true })
        ?.id,
    ).toBe("design");
  });

  it("pular não vale para etapa obrigatória (mesmo se gravado)", () => {
    const state = {
      ...EMPTY_TOUR,
      acked: ["welcome"],
      skipped: ["storePhoto", "size"],
    };
    expect(currentTourStep(state, NO_TOUR_FACTS)?.id).toBe("size");
  });

  it("com tudo feito, sobra só a conclusão", () => {
    const state = { ...EMPTY_TOUR, acked: ["welcome", "viewStore"] };
    expect(currentTourStep(state, ALL)?.id).toBe("finish");
  });
});

describe("ackTourStep", () => {
  it("confirma a etapa atual de clique", () => {
    const r = ackTourStep(EMPTY_TOUR, NO_TOUR_FACTS, "welcome", NOW);
    expect(r).toEqual({
      ok: true,
      state: { ...EMPTY_TOUR, acked: ["welcome"] },
    });
  });

  it("não deixa confirmar etapa validada pelo banco", () => {
    const state = { ...EMPTY_TOUR, acked: ["welcome"] };
    const r = ackTourStep(state, NO_TOUR_FACTS, "size", NOW);
    expect(r.ok).toBe(false);
  });

  it("não deixa adiantar etapa que não é a atual", () => {
    const r = ackTourStep(EMPTY_TOUR, NO_TOUR_FACTS, "viewStore", NOW);
    expect(r.ok).toBe(false);
    expect(ackTourStep(EMPTY_TOUR, ALL, "finish", NOW).ok).toBe(false);
  });

  it("concluir grava a data e encerra o tutorial", () => {
    const state = {
      ...EMPTY_TOUR,
      acked: ["welcome"],
      skipped: ["viewStore"],
    };
    const r = ackTourStep(state, ALL, "finish", NOW);
    expect(r.ok && r.state.completedAt).toBe(NOW.toISOString());
    expect(r.ok && isTourActive(r.state)).toBe(false);
  });

  it("concluído: confirmar de novo não muda nada", () => {
    const done = { ...EMPTY_TOUR, completedAt: NOW.toISOString() };
    expect(ackTourStep(done, NO_TOUR_FACTS, "welcome", NOW)).toEqual({
      ok: true,
      state: done,
    });
  });
});

describe("skipTourStep", () => {
  const atWire = { ...EMPTY_TOUR, acked: ["welcome"], skipped: ["storePhoto"] };
  const materials = { ...NO_TOUR_FACTS, hasSize: true, hasCoverType: true };

  it("pula etapa opcional atual", () => {
    const r = skipTourStep(atWire, materials, "wire");
    expect(r.ok && r.state.skipped).toEqual(["storePhoto", "wire"]);
    expect(r.ok && currentTourStep(r.state, materials)?.id).toBe("covers");
  });

  it("não pula etapa obrigatória", () => {
    const r = skipTourStep(atWire, NO_TOUR_FACTS, "size");
    expect(r).toEqual({ ok: false, error: "Esta etapa é obrigatória." });
  });

  it("não pula etapa que não é a atual", () => {
    expect(skipTourStep(atWire, NO_TOUR_FACTS, "viewStore").ok).toBe(false);
  });

  it("foto e banner logo depois do boas-vindas: dá para deixar para depois", () => {
    const afterWelcome = { ...EMPTY_TOUR, acked: ["welcome"] };
    expect(currentTourStep(afterWelcome, NO_TOUR_FACTS)?.id).toBe("storePhoto");
    const r = skipTourStep(afterWelcome, NO_TOUR_FACTS, "storePhoto");
    expect(r.ok && currentTourStep(r.state, NO_TOUR_FACTS)?.id).toBe("size");
    expect(
      currentTourStep(afterWelcome, { ...NO_TOUR_FACTS, hasAvatar: true })?.id,
    ).toBe("size");
  });
});

describe("missingRequiredSteps", () => {
  it("lista as obrigatórias pendentes, sem a conclusão", () => {
    expect(missingRequiredSteps(EMPTY_TOUR, NO_TOUR_FACTS)).toEqual([
      "welcome",
      "size",
      "coverType",
      "covers",
      "product",
      "design",
    ]);
    expect(
      missingRequiredSteps({ ...EMPTY_TOUR, acked: ["welcome"] }, ALL),
    ).toEqual([]);
  });
});

describe("parseTourState", () => {
  it("null e lixo viram null (sem tutorial)", () => {
    expect(parseTourState(null)).toBeNull();
    expect(parseTourState("x")).toBeNull();
  });

  it("descarta ids desconhecidos e completa campos", () => {
    expect(parseTourState({ acked: ["welcome", "nope", 3] })).toEqual({
      acked: ["welcome"],
      skipped: [],
      completedAt: null,
    });
  });
});

describe("tourStatus", () => {
  it("numera a etapa entre todas", () => {
    expect(tourStatus(EMPTY_TOUR, NO_TOUR_FACTS)).toEqual({
      step: "welcome",
      required: true,
      check: "ack",
      number: 1,
      total: TOUR_STEPS.length,
      replay: false,
    });
    const s = tourStatus({ ...EMPTY_TOUR, acked: ["welcome"] }, NO_TOUR_FACTS);
    expect(s?.step).toBe("storePhoto");
    expect(s?.number).toBe(2);
    expect(s?.check).toBe("fact");
  });

  it("isTourStepId", () => {
    expect(isTourStepId("covers")).toBe(true);
    expect(isTourStepId("x")).toBe(false);
  });
});

describe("rever tutorial (passeio opcional)", () => {
  it("recomeça do início mesmo com tudo feito, e cada etapa avança por clique", () => {
    let state = replayTour();
    expect(isTourActive(state)).toBe(true);
    expect(isTourReplay(state)).toBe(true);
    expect(tourStatus(state, ALL)).toMatchObject({
      step: "welcome",
      replay: true,
    });
    for (const step of TOUR_STEPS) {
      expect(tourStatus(state, ALL)?.check).toBe("ack");
      const r = ackTourStep(state, ALL, step.id, NOW);
      if (!r.ok) throw new Error(r.error);
      state = r.state;
    }
    expect(state.completedAt).toBe(NOW.toISOString());
    expect(state.replay).toBe(false);
  });

  it("dá para sair a qualquer momento; o tutorial do primeiro acesso não", () => {
    const out = exitTour(replayTour(), NOW);
    expect(out.ok && out.state.completedAt).toBe(NOW.toISOString());
    expect(out.ok && isTourActive(out.state)).toBe(false);
    expect(exitTour(EMPTY_TOUR, NOW).ok).toBe(false);
  });

  it("parseTourState guarda o modo", () => {
    expect(parseTourState(replayTour())?.replay).toBe(true);
    expect(parseTourState({ acked: [] })?.replay).toBeUndefined();
  });
});

describe("tela inicial", () => {
  const before = {
    ...EMPTY_TOUR,
    acked: ["welcome", "viewStore"],
  };
  const noHome = { ...ALL, hasHomeScreen: false };

  it("vem depois de ver a loja e antes da conclusão", () => {
    expect(currentTourStep(before, noHome)?.id).toBe("homeScreen");
  });

  it("termina quando o banco diz que o painel está na tela inicial", () => {
    expect(currentTourStep(before, ALL)?.id).toBe("finish");
  });

  it("é opcional: dá para deixar para depois e concluir", () => {
    const r = skipTourStep(before, noHome, "homeScreen");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(currentTourStep(r.state, noHome)?.id).toBe("finish");
    expect(ackTourStep(r.state, noHome, "finish", NOW).ok).toBe(true);
  });

  it("não se confirma por clique (só pelo banco)", () => {
    expect(ackTourStep(before, noHome, "homeScreen", NOW).ok).toBe(false);
  });
});
