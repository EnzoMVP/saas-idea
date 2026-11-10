// Tutorial guiado do painel (spec §6.2.1): leitura dos fatos no banco e gravação do progresso. Sempre via withStore (RLS).
import "server-only";
import { schema, withStore } from "@capaki/db";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import {
  ackTourStep,
  exitTour,
  isTourActive,
  parseTourState,
  replayTour,
  skipTourStep,
  type TourChange,
  type TourFacts,
  type TourStatus,
  type TourStepId,
  tourStatus,
} from "./tour";

type Tx = Parameters<Parameters<typeof withStore>[1]>[0];

export async function loadTourFacts(
  tx: Tx,
  storeId: string,
): Promise<TourFacts> {
  const kinds = await tx
    .selectDistinct({ kind: schema.materials.kind })
    .from(schema.materials)
    .where(eq(schema.materials.storeId, storeId));
  const [covers] = await tx
    .select({ n: count() })
    .from(schema.coverArts)
    .where(
      and(
        eq(schema.coverArts.storeId, storeId),
        eq(schema.coverArts.usage, "cover"),
        inArray(schema.coverArts.status, ["processing", "ready"]),
      ),
    );
  const [products] = await tx
    .select({ n: count() })
    .from(schema.products)
    .where(eq(schema.products.storeId, storeId));
  const [models] = await tx
    .select({ n: count() })
    .from(schema.designs)
    .where(
      and(eq(schema.designs.storeId, storeId), eq(schema.designs.active, true)),
    );
  const [store] = await tx
    .select({
      avatarKey: schema.stores.avatarKey,
      homeScreenAt: schema.stores.homeScreenAt,
    })
    .from(schema.stores)
    .where(eq(schema.stores.id, storeId));
  const has = (k: string) => kinds.some((r) => r.kind === k);
  return {
    hasSize: has("size"),
    hasCoverType: has("cover_type"),
    hasWire: has("wire"),
    hasCovers: (covers?.n ?? 0) > 0,
    hasProduct: (products?.n ?? 0) > 0,
    hasDesign: (models?.n ?? 0) > 0,
    hasAvatar: !!store?.avatarKey,
    hasHomeScreen: !!store?.homeScreenAt,
  };
}

async function loadState(tx: Tx, storeId: string) {
  const [row] = await tx
    .select({ tour: schema.stores.tour })
    .from(schema.stores)
    .where(eq(schema.stores.id, storeId));
  return parseTourState(row?.tour);
}

/** Etapa atual do tutorial, ou null quando a loja não tem tutorial ou já concluiu. */
export async function getTourStatus(
  storeId: string,
): Promise<TourStatus | null> {
  return withStore(storeId, async (tx) => {
    const state = await loadState(tx, storeId);
    if (!isTourActive(state)) return null;
    return tourStatus(state, await loadTourFacts(tx, storeId));
  });
}

/** "Rever tutorial" (§6.2.1): recomeça do início como passeio opcional. */
export async function restartTour(storeId: string): Promise<void> {
  await withStore(storeId, (tx) =>
    tx
      .update(schema.stores)
      .set({ tour: replayTour() })
      .where(eq(schema.stores.id, storeId)),
  );
}

/** Confirma (clique), pula a etapa atual ou sai do "Rever tutorial"; devolve a nova situação. */
export async function changeTour(
  storeId: string,
  action: "ack" | "skip" | "exit",
  step: TourStepId,
): Promise<
  { ok: true; status: TourStatus | null } | { ok: false; error: string }
> {
  return withStore(storeId, async (tx) => {
    // Trava a linha: dois cliques seguidos não podem gravar por cima um do outro.
    await tx.execute(
      sql`select 1 from stores where id = ${storeId} for update`,
    );
    const state = await loadState(tx, storeId);
    if (!state || !isTourActive(state)) return { ok: true, status: null };
    const facts = await loadTourFacts(tx, storeId);
    const change: TourChange =
      action === "exit"
        ? exitTour(state, new Date())
        : action === "ack"
          ? ackTourStep(state, facts, step, new Date())
          : skipTourStep(state, facts, step);
    if (!change.ok) return change;
    await tx
      .update(schema.stores)
      .set({ tour: change.state })
      .where(eq(schema.stores.id, storeId));
    return { ok: true, status: tourStatus(change.state, facts) };
  });
}
