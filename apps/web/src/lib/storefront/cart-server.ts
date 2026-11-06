// Revalida o carrinho salvo no navegador contra o catálogo atual: preços, nomes, opções e URLs de imagem.
// (O servidor de pedidos revalida de novo no envio; isto é só para a tela mostrar a verdade.)
import "server-only";
import { schema, withStore } from "@capaki/db";
import {
  customerFileLabel,
  customerFileUploadId,
  isCustomerFileGroupKind,
  isOptionalGroupKind,
  NO_OPTION,
  noOptionLabel,
} from "@capaki/domain";
import { and, eq, inArray } from "drizzle-orm";
import type { CartItem } from "@/lib/orders/contract";
import { isUuid, resolveImages } from "./catalog";
import type { CartEntryDisplay } from "./types";

const {
  products,
  productSizes,
  optionGroups,
  options,
  designs,
  customerUploads,
} = schema;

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
  const fileIds = [
    ...new Set(
      items.flatMap((i) =>
        Object.values(i.optionIds).flatMap((v) => {
          const id = customerFileUploadId(v);
          return id ? [id] : [];
        }),
      ),
    ),
  ];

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
    const files = fileIds.length
      ? await tx
          .select({
            id: customerUploads.id,
            kind: customerUploads.kind,
            fileName: customerUploads.fileName,
            status: customerUploads.status,
          })
          .from(customerUploads)
          .where(inArray(customerUploads.id, fileIds))
      : [];
    return {
      prods,
      sizes,
      groups,
      opts,
      files,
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
      // Miolo/envelope da própria cliente ("faça você mesmo").
      const fileId = customerFileUploadId(chosen);
      if (fileId) {
        const f = data.files.find((x) => x.id === fileId);
        const accepted =
          it.mode === "diy" &&
          isCustomerFileGroupKind(g.kind) &&
          (g.kind === "interior"
            ? product.acceptsCustomerInterior
            : product.acceptsCustomerEnvelope);
        if (
          !f ||
          !accepted ||
          !isCustomerFileGroupKind(g.kind) ||
          f.kind !== g.kind ||
          f.status !== "ready"
        ) {
          optionsOk = false;
          return [];
        }
        return [
          {
            groupName: g.name,
            optionName: customerFileLabel(g.kind, f.fileName ?? "arquivo"),
          },
        ];
      }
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
