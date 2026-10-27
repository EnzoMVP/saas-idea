import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSeller } from "@/lib/auth/session";
import { listFontsForStore } from "@/lib/fonts/server";
import { getOrderDetail } from "@/lib/orders/panel";
import { imageIdsOf } from "@/lib/storefront/cart-server";
import { resolveImages } from "@/lib/storefront/catalog";
import { ItemEditForm } from "../../../_components/item-edit-form";

export const metadata: Metadata = { title: "Editar item" };

export default async function EditItemPage(
  props: PageProps<"/painel/pedidos/[id]/itens/[itemId]">,
) {
  const { store } = await requireSeller();
  const { id, itemId } = await props.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const order = await getOrderDetail(store.id, store.name, id);
  const item = order?.items.find((i) => i.id === itemId);
  if (!order || !item) notFound();
  const ids = imageIdsOf([item]);
  const [fonts, images] = await Promise.all([
    listFontsForStore(
      store.id,
      item.design.textBoxes.map((t) => t.fontId),
    ),
    resolveImages(store.id, ids.artIds, ids.uploadIds),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-5 sm:py-8">
      <Link
        href={`/painel/pedidos/${order.id}`}
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Pedido #{order.number}
      </Link>
      <header>
        <h1 className="text-xl font-semibold tracking-tight">
          Editar item {item.position + 1}: {item.productName} {item.sizeLabel}
        </h1>
        <p className="text-sm text-muted-foreground">
          Versão atual: {item.version}
        </p>
      </header>
      <ItemEditForm
        orderId={order.id}
        itemId={item.id}
        spec={item.printSpec}
        design={item.design}
        fonts={fonts}
        images={images}
      />
    </main>
  );
}
