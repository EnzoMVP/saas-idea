import { describe, expect, it } from "vitest";
import {
  isNoOption,
  isOptionalGroupKind,
  NO_OPTION,
  noOptionLabel,
} from "./options";

describe("grupos opcionais", () => {
  it("só envelope, marca-página e elástico podem ficar sem", () => {
    expect(isOptionalGroupKind("envelope")).toBe(true);
    expect(isOptionalGroupKind("bookmark")).toBe(true);
    expect(isOptionalGroupKind("elastic")).toBe(true);
    for (const k of ["wire", "back_cover", "interior", "info"])
      expect(isOptionalGroupKind(k)).toBe(false);
  });

  it("isNoOption exige o valor 'sem' num grupo opcional", () => {
    expect(isNoOption("elastic", NO_OPTION)).toBe(true);
    expect(isNoOption("elastic", "abc")).toBe(false);
    expect(isNoOption("elastic", undefined)).toBe(false);
    expect(isNoOption("wire", NO_OPTION)).toBe(false);
    expect(isNoOption("interior", NO_OPTION)).toBe(false);
  });

  it("rótulo 'Sem ...' de cada acessório", () => {
    expect(noOptionLabel("elastic")).toBe("Sem elástico");
    expect(noOptionLabel("bookmark")).toBe("Sem marca-página");
    expect(noOptionLabel("envelope")).toBe("Sem envelope canguru");
  });
});
