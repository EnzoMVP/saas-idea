import type { Metadata } from "next";
import { ModelPage } from "../model-page";

export const metadata: Metadata = { title: "Criar novo modelo" };

export default async function NewModelPage({
  params,
}: PageProps<"/painel/produtos/[productId]/modelos/novo">) {
  const { productId } = await params;
  return <ModelPage productId={productId} designId={null} />;
}
