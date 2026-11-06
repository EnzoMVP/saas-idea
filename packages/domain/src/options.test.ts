import { describe, expect, it } from "vitest";
import {
  customerFileLabel,
  customerFileOptionId,
  customerFileUploadId,
  isCustomerFileGroupKind,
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

describe("arquivo da cliente nas opções", () => {
  const id = "0b3c2a8e-1f4d-4c5b-9a6e-7d8f9a0b1c2d";
  it("só miolo e envelope aceitam o arquivo da cliente", () => {
    expect(isCustomerFileGroupKind("interior")).toBe(true);
    expect(isCustomerFileGroupKind("envelope")).toBe(true);
    expect(isCustomerFileGroupKind("wire")).toBe(false);
    expect(isCustomerFileGroupKind("back_cover")).toBe(false);
  });
  it("marca e lê o id do upload na escolha", () => {
    expect(customerFileUploadId(customerFileOptionId(id))).toBe(id);
    expect(customerFileUploadId(id)).toBeNull();
    expect(customerFileUploadId("file:nao-e-uuid")).toBeNull();
    expect(customerFileUploadId(NO_OPTION)).toBeNull();
    expect(customerFileUploadId(undefined)).toBeNull();
  });
  it("rótulo legível com o nome do arquivo", () => {
    expect(customerFileLabel("interior", "miolo.pdf")).toBe(
      "Miolo da cliente: miolo.pdf",
    );
    expect(customerFileLabel("envelope", "env.png")).toBe(
      "Envelope da cliente: env.png",
    );
  });
});
