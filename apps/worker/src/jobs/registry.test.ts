import { expect, it } from "vitest";
import { defineJob } from "../define";
import type { jobs } from "./index";

it("uma tarefa específica cabe no registro", () => {
  const j = defineJob({ name: "cron.cleanup", handler: async () => {} });
  const list: typeof jobs = [j];
  expect(list).toHaveLength(1);
});
