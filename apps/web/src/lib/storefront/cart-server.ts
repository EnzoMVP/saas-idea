// Revalida o carrinho salvo no navegador contra o catálogo atual: preços, nomes, opções e URLs de imagem.
// (O servidor de pedidos revalida de novo no envio; isto é só para a tela mostrar a verdade.)
import "server-only";
import { schema, withStore } from "@capaki/db";
import { isOptionalGroupKind, NO_OPTION, noOptionLabel } from "@capaki/domain";
import { and, eq, inArray } from "drizzle-orm";
import type { CartItem } from "@/lib/orders/contract";
import { isUuid, resolveImages } from "./catalog";
import type { CartEntryDisplay } from "./types";

const { products, productSizes, optionGroups, options, designs } = schema;

export function imageIdsOf(items: readonly Pick<CartItem, "design">[]): {
  artIds: string[];
  uploadIds: string[];
} {
  const artIds = new Set<string>();
  const uploadIds = new Set<string>();
  for (const { design } of items) {
    const bg = design.background;
    if (bg.kind === "art") artIds.add(bg.artId);
    if (bg.kind === "upload") uploadIds.add(bg.uploadId);
    if (design.backCover.kind === "art") artIds.add(design.backCover.artId);
  }
  return { artIds: [...artIds], uploadIds: [...uploadIds] };
}

/**
 * Para cada item, a exibição atual (ou `unavailable`). Imagens que não se resolvem (ex.: envio local
 * de desenvolvimento) ficam de fora e a tela mantém a URL que já tinha.
 */
export async function refreshCartDisplays(
  storeId: string,
  items: readonly CartItem[],
): Promise<(CartEntryDisplay | null)[]> {
  const productIds = [...new Set(items.map((i) => i.productId))].filter(isUuid);
  const sizeIds = [...new Set(items.map((i) => i.productSizeId))].filter(
    isUuid,
  );
  const designIds = [
    ...new Set(items.flatMap((i) => (i.designId ? [i.designId] : []))),
  ].filter(isUuid);
  if (productIds.length === 0) return items.map(() => null);

  const data = await withStore(storeId, async (tx) => {
    const prods = await tx
      .select()
      .from(products)
      .where(and(inArray(products.id, productIds), eq(products.active, true)));
    const sizes = sizeIds.length
      ? await tx
          .select()
          .from(productSizes)
          .where(
            and(
              inArray(productSizes.id, sizeIds),
              eq(productSizes.active, true),
            ),
          )
      : [];
    const groups = await tx
      .select()
      .from(optionGroups)
      .where(inArray(optionGroups.productId, productIds));
    const opts = groups.length
      ? await tx
          .select()
          .from(options)
          .where(
            and(
              inArray(
                options.groupId,
                groups.map((g) => g.id),
              ),
              eq(options.active, true),
            ),
          )
      : [];
    const ds = designIds.length
      ? await tx
          .select({ id: designs.id })
          .from(designs)
          .where(and(inArray(designs.id, designIds), eq(designs.active, true)))
      : [];
    return {
      prods,
      sizes,
      groups,
      opts,
      designIds: new Set(ds.map((d) => d.id)),
    };
  });
  const ids = imageIdsOf(items);
  const images = await resolveImages(storeId, ids.artIds, ids.uploadIds);

  return items.map((it) => {
    const product = data.prods.find((p) => p.id === it.productId);
    const size = data.sizes.find(
      (s) => s.id === it.productSizeId && s.productId === it.productId,
    );
    if (!product || !size) return null;
    const groups = data.groups
      .filter((g) => g.productId === product.id)
      .sort((a, b) => a.position - b.position);
    let optionsOk = true;
    const summary = groups.flatMap((g) => {
      const chosen = it.optionIds[g.id];
      const groupOpts = data.opts.filter((o) => o.groupId === g.id);
      if (groupOpts.length === 0) return [];
      if (chosen === NO_OPTION && isOptionalGroupKind(g.kind))
        return [{ groupName: g.name, optionName: noOptionLabel(g.kind) }];
      const o = groupOpts.find((x) => x.id === chosen);
      if (!o) {
        optionsOk = false;
        return [];
      }
      return [{ groupName: g.name, optionName: o.name, colorHex: o.colorHex }];
    });
    const designOk =
      it.mode === "diy" || (!!it.designId && data.designIds.has(it.designId));
    const own = imageIdsOf([it]);
    const itemImages = Object.fromEntries(
      [...own.artIds, ...own.uploadIds].flatMap((id) => {
        const ref = images[id];
        return ref ? [[id, ref]] : [];
      }),
    );
    return {
      productName: product.name,
      sizeLabel: size.label,
      unitPriceCents: size.priceCents,
      spec: size.printSpec,
      images: itemImages,
      options: summary,
      ...(optionsOk && designOk ? {} : { unavailable: true }),
    };
  });
}
