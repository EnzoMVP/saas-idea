"use client";
// Etapa 3: grupos de opções com sugestões editáveis (arame, contracapa, miolo, calendário).
import { cn } from "cn";
import { ArrowRightIcon, PlusIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { createGroupsWithOptions } from "@/app/painel/produtos/actions";
import { FormError } from "@/components/panel/form";
import { ColorInput } from "@/components/panel/products/color-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  GROUP_KIND_HINTS,
  type SuggestedGroup,
  type SuggestedOption,
} from "@/lib/panel/option-suggestions";

interface GroupDraft extends SuggestedGroup {
  enabled: boolean;
}

function isValidHex(v: string | undefined): v is string {
  return !!v && /^#[0-9a-f]{6}$/i.test(v);
}

function OptionRow({
  group,
  option,
  onChange,
  onRemove,
}: {
  group: GroupDraft;
  option: SuggestedOption;
  onChange: (next: SuggestedOption) => void;
  onRemove: () => void;
}) {
  const back = option.backCover;
  return (
    <li className="flex items-center gap-2">
      {group.kind === "wire" ? (
        <ColorInput
          label={`Cor de ${option.name || "arame"}`}
          value={option.colorHex ?? "#c0c0c0"}
          onChange={(colorHex) => onChange({ ...option, colorHex })}
          showHex={false}
        />
      ) : null}
      {group.kind === "back_cover" ? (
        back?.kind === "solid" ? (
          <ColorInput
            label={`Cor de ${option.name || "contracapa"}`}
            value={back.colorHex}
            onChange={(colorHex) =>
              onChange({ ...option, backCover: { kind: "solid", colorHex } })
            }
            showHex={false}
          />
        ) : (
          <span
            title="Mesma imagem da capa"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary/40 to-amber-200 text-[10px] font-bold text-white"
          >
            =
          </span>
        )
      ) : null}
      <Input
        value={option.name}
        maxLength={60}
        aria-label="Nome da opção"
        onChange={(e) => onChange({ ...option, name: e.target.value })}
        className="h-10 flex-1 rounded-lg text-base md:text-sm"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        aria-label={`Remover ${option.name}`}
        onClick={onRemove}
        className="text-muted-foreground"
      >
        <XIcon />
      </Button>
    </li>
  );
}

export function OptionsSuggestionsForm({
  productId,
  productName,
  suggestions,
}: {
  productId: string;
  productName: string;
  suggestions: SuggestedGroup[];
}) {
  const router = useRouter();
  const [groups, setGroups] = useState<GroupDraft[]>(
    suggestions.map((g) => ({ ...g, enabled: true })),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function update(id: string, patch: (g: GroupDraft) => GroupDraft) {
    setGroups((all) => all.map((g) => (g.id === id ? patch(g) : g)));
  }

  function addOption(group: GroupDraft) {
    const option: SuggestedOption =
      group.kind === "wire"
        ? { name: "", colorHex: "#c0c0c0" }
        : group.kind === "back_cover"
          ? { name: "", backCover: { kind: "solid", colorHex: "#f6dfe4" } }
          : { name: "" };
    update(group.id, (g) => ({ ...g, options: [...g.options, option] }));
  }

  async function save() {
    const chosen = groups
      .filter((g) => g.enabled)
      .map((g) => ({
        name: g.name.trim(),
        kind: g.kind,
        options: g.options
          .filter((o) => o.name.trim())
          .map((o) => ({
            name: o.name.trim(),
            colorHex:
              g.kind === "wire" && isValidHex(o.colorHex) ? o.colorHex : null,
            backCover: g.kind === "back_cover" ? (o.backCover ?? null) : null,
          })),
      }));
    const empty = chosen.find((g) => g.options.length === 0 || !g.name);
    if (empty) {
      setError(
        `O grupo “${empty.name || "sem nome"}” precisa de nome e de pelo menos uma opção.`,
      );
      return;
    }
    if (chosen.length === 0) {
      setError("Ligue pelo menos um grupo, ou pule esta etapa.");
      return;
    }
    setPending(true);
    setError(null);
    const result = await createGroupsWithOptions(productId, chosen);
    if (!result.ok) {
      setError(result.error);
      setPending(false);
      return;
    }
    toast.success("Opções salvas!");
    router.push("/painel/comecar?passo=4");
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Sugestões para{" "}
        <strong className="text-foreground">{productName}</strong>. Mude os
        nomes, as cores e desligue o que você não oferece. A primeira opção de
        cada grupo vem marcada para a cliente.
      </p>
      <FormError message={error} />
      {groups.map((group) => (
        <section
          key={group.id}
          className={cn(
            "rounded-2xl border bg-background p-4 transition",
            !group.enabled && "opacity-60",
          )}
        >
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <Input
                value={group.name}
                maxLength={60}
                aria-label="Nome do grupo"
                onChange={(e) =>
                  update(group.id, (g) => ({ ...g, name: e.target.value }))
                }
                className="h-10 rounded-lg border-transparent px-1 text-base font-semibold shadow-none hover:border-input md:text-base"
              />
              <p className="px-1 text-xs text-muted-foreground">
                {GROUP_KIND_HINTS[group.kind]}
              </p>
            </div>
            <Switch
              checked={group.enabled}
              onCheckedChange={(enabled) =>
                update(group.id, (g) => ({ ...g, enabled }))
              }
              aria-label={`Oferecer ${group.name}`}
              className="mt-2"
            />
          </div>
          {group.enabled ? (
            <>
              <ul className="mt-3 grid gap-2">
                {group.options.map((option, index) => (
                  <OptionRow
                    // biome-ignore lint/suspicious/noArrayIndexKey: lista local sem id estável
                    key={index}
                    group={group}
                    option={option}
                    onChange={(next) =>
                      update(group.id, (g) => ({
                        ...g,
                        options: g.options.map((o, i) =>
                          i === index ? next : o,
                        ),
                      }))
                    }
                    onRemove={() =>
                      update(group.id, (g) => ({
                        ...g,
                        options: g.options.filter((_, i) => i !== index),
                      }))
                    }
                  />
                ))}
              </ul>
              <Button
                type="button"
                variant="ghost"
                className="mt-2 h-10 rounded-xl text-primary"
                onClick={() => addOption(group)}
              >
                <PlusIcon />
                Adicionar opção
              </Button>
            </>
          ) : null}
        </section>
      ))}
      <Button
        className="h-12 rounded-xl text-base font-semibold"
        onClick={save}
        disabled={pending}
      >
        {pending ? "Salvando..." : "Salvar opções"}
        <ArrowRightIcon />
      </Button>
    </div>
  );
}
