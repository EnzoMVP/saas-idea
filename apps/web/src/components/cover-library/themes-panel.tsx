"use client";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  type ActionResult,
  createTheme,
  deleteTheme,
  renameTheme,
  reorderThemes,
} from "@/app/painel/capas/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LibraryTheme } from "@/lib/catalog/library";

export function ThemesPanel({ themes }: { themes: LibraryTheme[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [order, setOrder] = useState(themes);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(
    null,
  );

  // Lista nova do servidor (após criar/apagar) substitui a local.
  const [lastThemes, setLastThemes] = useState(themes);
  if (themes !== lastThemes) {
    setLastThemes(themes);
    setOrder(themes);
  }

  const act = (fn: () => Promise<ActionResult>, ok?: string) =>
    startTransition(async () => {
      const r = await fn();
      if (r.ok) {
        if (ok) toast.success(ok);
        router.refresh();
      } else toast.error(r.message);
    });

  const move = (i: number, d: -1 | 1) => {
    const next = [...order];
    const [item] = next.splice(i, 1);
    if (!item) return;
    next.splice(i + d, 0, item);
    setOrder(next);
    act(() => reorderThemes({ themeIds: next.map((t) => t.id) }));
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <p className="text-sm text-muted-foreground">
        Temas agrupam as capas na loja (ex.: Ursinhos, Flores, Escritório). A
        ordem aqui é a ordem que a cliente vê.
      </p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n) return;
          setName("");
          act(() => createTheme({ name: n }), `Tema “${n}” criado`);
        }}
      >
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome do tema"
          maxLength={40}
          className="h-11"
          aria-label="Nome do novo tema"
        />
        <Button
          type="submit"
          className="h-11"
          disabled={!name.trim() || pending}
        >
          <PlusIcon /> Criar
        </Button>
      </form>

      {order.length === 0 ? (
        <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">
          Nenhum tema ainda. Crie o primeiro acima — depois selecione as capas
          na aba “Capas” e toque em “Temas”.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {order.map((t, i) => (
            <li
              key={t.id}
              className="flex min-h-14 items-center gap-2 px-3 py-2"
            >
              {editing?.id === t.id ? (
                <form
                  className="flex flex-1 gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = editing.name.trim();
                    if (!n) return;
                    setEditing(null);
                    act(
                      () => renameTheme({ themeId: t.id, name: n }),
                      "Tema renomeado",
                    );
                  }}
                >
                  <Input
                    autoFocus
                    value={editing.name}
                    maxLength={40}
                    onChange={(e) =>
                      setEditing({ id: t.id, name: e.target.value })
                    }
                    className="h-10"
                    aria-label="Novo nome do tema"
                  />
                  <Button type="submit" size="icon-lg" aria-label="Salvar nome">
                    <CheckIcon />
                  </Button>
                  <Button
                    type="button"
                    size="icon-lg"
                    variant="ghost"
                    aria-label="Cancelar"
                    onClick={() => setEditing(null)}
                  >
                    <XIcon />
                  </Button>
                </form>
              ) : (
                <>
                  <span className="flex-1 truncate font-medium">
                    {t.name}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {t.count} {t.count === 1 ? "capa" : "capas"}
                    </span>
                  </span>
                  <Button
                    size="icon-lg"
                    variant="ghost"
                    aria-label={`Subir ${t.name}`}
                    disabled={i === 0 || pending}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUpIcon />
                  </Button>
                  <Button
                    size="icon-lg"
                    variant="ghost"
                    aria-label={`Descer ${t.name}`}
                    disabled={i === order.length - 1 || pending}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDownIcon />
                  </Button>
                  <Button
                    size="icon-lg"
                    variant="ghost"
                    aria-label={`Renomear ${t.name}`}
                    onClick={() => setEditing({ id: t.id, name: t.name })}
                  >
                    <PencilIcon />
                  </Button>
                  <Button
                    size="icon-lg"
                    variant="ghost"
                    aria-label={`Apagar ${t.name}`}
                    disabled={pending}
                    onClick={() => {
                      if (
                        confirm(
                          `Apagar o tema “${t.name}”? As capas continuam na biblioteca.`,
                        )
                      )
                        act(
                          () => deleteTheme({ themeId: t.id }),
                          "Tema apagado",
                        );
                    }}
                  >
                    <Trash2Icon />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
