"use client";
// "O que a cliente muda nos modelos prontos": regra do produto que todos os modelos herdam (§6.6).
import {
  type DesignRules,
  fixedOptionId,
  type ReadyTextMode,
} from "@capaki/domain";
import { cn } from "cn";
import { LockIcon, TypeIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { saveDesignRules } from "@/app/painel/produtos/actions";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { EditorGroup } from "./types";
import { useRun } from "./use-run";

const TEXT_MODES: { id: ReadyTextMode; title: string; hint: string }[] = [
  {
    id: "free",
    title: "Muda tudo",
    hint: "Troca, move, adiciona e apaga textos; muda fonte, cor, tamanho e tarja.",
  },
  {
    id: "words",
    title: "Só as palavras",
    hint: "Troca só o que está escrito nas suas caixas. Lugar, fonte, cor e tamanho ficam como você fez.",
  },
];

export function DesignRulesCard({
  productId,
  rules,
  groups,
  lockedTexts,
}: {
  productId: string;
  rules: DesignRules;
  groups: EditorGroup[];
  /** Textos marcados como fixos no layout padrão do produto. */
  lockedTexts: string[];
}) {
  const [draft, setDraft] = useState(rules);
  const { run, pending } = useRun();
  const fixed = new Set(draft.fixedGroupIds);
  const dirty =
    draft.texts !== rules.texts ||
    draft.coverAdjust !== rules.coverAdjust ||
    [...fixed].sort().join() !== [...rules.fixedGroupIds].sort().join();
  const choosable = groups.filter((g) => g.options.length > 0);

  const setGroupFixed = (groupId: string, isFixed: boolean) =>
    setDraft((d) => ({
      ...d,
      fixedGroupIds: isFixed
        ? [...d.fixedGroupIds, groupId]
        : d.fixedGroupIds.filter((id) => id !== groupId),
    }));

  return (
    <div className="grid gap-5" data-testid="design-rules">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">Textos</legend>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
          {TEXT_MODES.map((m) => {
            const active = draft.texts === m.id;
            return (
              // biome-ignore lint/a11y/useSemanticElements: cartão inteiro tocável no celular
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setDraft((d) => ({ ...d, texts: m.id }))}
                className={cn(
                  "flex min-h-11 flex-col gap-1 rounded-2xl border p-3 text-left transition-colors",
                  active
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "hover:bg-muted",
                )}
                data-testid={`texts-${m.id}`}
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <span
                    className={cn(
                      "grid size-4 shrink-0 place-items-center rounded-full border",
                      active ? "border-primary bg-primary" : "border-input",
                    )}
                    aria-hidden
                  >
                    {active ? (
                      <span className="size-1.5 rounded-full bg-primary-foreground" />
                    ) : null}
                  </span>
                  {m.title}
                </span>
                <span className="text-xs text-muted-foreground">{m.hint}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <LockIcon className="size-4" aria-hidden />
            {lockedTexts.length === 0
              ? "Nenhum texto fixo."
              : `Textos fixos: ${lockedTexts.map((t) => `“${t || "(vazio)"}”`).join(", ")}.`}
          </span>
          <Link
            href={`/painel/produtos/${productId}/layout`}
            className="inline-flex h-11 items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
          >
            <TypeIcon className="size-4" aria-hidden />
            Escolher no layout do texto
          </Link>
        </div>
      </fieldset>

      <div className="flex items-start justify-between gap-3 rounded-2xl bg-muted/50 p-3">
        <div className="min-w-0 text-sm">
          <p id="rule-cover-adjust" className="font-semibold">
            Ajustar o enquadramento da capa
          </p>
          <p className="text-muted-foreground">
            {draft.coverAdjust
              ? "A cliente aproxima e arrasta a imagem da capa."
              : "A capa fica com o enquadramento que você deixou."}
          </p>
        </div>
        <Switch
          aria-labelledby="rule-cover-adjust"
          checked={draft.coverAdjust}
          onCheckedChange={(coverAdjust) =>
            setDraft((d) => ({ ...d, coverAdjust }))
          }
        />
      </div>

      {choosable.length > 0 ? (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-semibold">
            Opções que a cliente escolhe
          </legend>
          <p className="-mt-1 mb-1 text-sm text-muted-foreground">
            Desligada, a opção fica fixa no padrão (estrela) em todos os modelos
            prontos.
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {choosable.map((g) => {
              const isFixed = fixed.has(g.id);
              const def = g.options.find(
                (o) => o.id === fixedOptionId(g),
              )?.name;
              const labelId = `rule-group-${g.id}`;
              return (
                <li
                  key={g.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border p-3"
                >
                  <div className="min-w-0 text-sm">
                    <p id={labelId} className="truncate font-medium">
                      {g.name}
                    </p>
                    <p className="truncate text-muted-foreground">
                      {isFixed
                        ? `Fixo: ${def ?? "padrão"}`
                        : "A cliente escolhe"}
                    </p>
                  </div>
                  <Switch
                    aria-labelledby={labelId}
                    checked={!isFixed}
                    onCheckedChange={(on) => setGroupFixed(g.id, !on)}
                  />
                </li>
              );
            })}
          </ul>
        </fieldset>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        {dirty ? (
          <Button
            variant="ghost"
            className="h-11"
            disabled={pending}
            onClick={() => setDraft(rules)}
          >
            Desfazer
          </Button>
        ) : null}
        <Button
          className="h-11 rounded-xl px-6 text-base font-semibold"
          disabled={!dirty || pending}
          onClick={() =>
            run(
              () => saveDesignRules(productId, draft),
              "Salvo! Vale para todos os modelos prontos deste produto.",
            )
          }
          data-testid="save-design-rules"
        >
          Salvar regras
        </Button>
      </div>
    </div>
  );
}
