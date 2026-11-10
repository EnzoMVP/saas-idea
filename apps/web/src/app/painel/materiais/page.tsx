// Meus materiais (seção própria do painel, /painel/materiais): tamanhos, tipos de capa, arames, envelopes... Os produtos novos são montados a partir deles.
import type { Metadata } from "next";
import { MaterialsBoard } from "@/components/panel/materials/materials-board";
import { requireSeller } from "@/lib/auth/session";
import {
  loadMaterials,
  loadProductNames,
  loadThemes,
} from "@/lib/panel/materials-server";

export const metadata: Metadata = { title: "Meus materiais" };

export default async function MaterialsPage() {
  const { store } = await requireSeller();
  const [materials, themes, products] = await Promise.all([
    loadMaterials(store.id),
    loadThemes(store.id),
    loadProductNames(store.id),
  ]);
  return (
    <div className="grid grid-cols-1 gap-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Meus materiais</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Cadastre aqui tudo o que você tem: tamanhos, tipos de capa, arames,
          cores, os seus miolos e envelopes. O que você sobe aparece no 3D para
          a cliente. Quando criar um produto, é só escolher o que ele leva.
        </p>
      </header>
      <MaterialsBoard
        materials={materials}
        themes={themes}
        products={products}
      />
    </div>
  );
}
