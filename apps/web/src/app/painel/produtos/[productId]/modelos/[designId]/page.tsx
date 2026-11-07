import type { Metadata } from "next";
import { ModelPage } from "../model-page";

export const metadata: Metadata = { title: "Editar modelo" };

export default async function EditModelPage({
  params,
}: PageProps<"/painel/produtos/[productId]/modelos/[designId]">) {
  const { productId, designId } = await params;
  return <ModelPage productId={productId} designId={designId} />;
}
