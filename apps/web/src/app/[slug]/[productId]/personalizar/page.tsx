import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Customizer } from "@/components/storefront/customizer";
import { StoreHeader } from "@/components/storefront/store-header";
import { StoreUnavailable } from "@/components/storefront/store-unavailable";
import { getCustomizeData } from "@/lib/storefront/catalog";
import { firstParam, loadStorePage, queryString } from "@/lib/storefront/page";

export const metadata: Metadata = { robots: { index: false } };

export default async function CustomizePage({
  params,
  searchParams,
}: PageProps<"/[slug]/[productId]/personalizar">) {
  const { slug, productId } = await params;
  const sp = await searchParams;
  const page = await loadStorePage(
    slug,
    `/${productId}/personalizar${queryString(sp)}`,
  );
  if (page.kind === "suspended") return <StoreUnavailable name={page.name} />;
  const { store } = page;

  const designId = firstParam(sp.modelo);
  const diy = firstParam(sp.modo) === "diy";
  if (!designId && !diy) redirect(`/${store.slug}/${productId}`);

  const data = await getCustomizeData(
    store.id,
    productId,
    diy ? null : designId,
    diy ? firstParam(sp.tema) : null,
  );
  if (!data || (!diy && !data.design)) notFound();

  return (
    <>
      <StoreHeader store={store} backHref={`/${store.slug}/${productId}`} />
      <main className="flex-1">
        <Customizer
          key={`${data.design?.id ?? "diy"}:${firstParam(sp.item) ?? ""}`}
          data={data}
          editItemId={firstParam(sp.item)}
        />
      </main>
    </>
  );
}
