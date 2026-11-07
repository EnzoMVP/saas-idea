"use client";
// "Ajuda" no fim da barra lateral (e no "Mais" do celular): por enquanto, refazer o tutorial guiado (§6.2.1).
import { cn } from "cn";
import { CircleHelpIcon, GraduationCapIcon, Loader2Icon } from "lucide-react";
import { useTransition } from "react";
import { restartTourAction } from "@/app/painel/tour-actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function HelpMenu({ className }: { className?: string }) {
  const [pending, start] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-foreground/75 outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
          className,
        )}
        data-testid="help-menu"
      >
        {pending ? (
          <Loader2Icon className="size-5 animate-spin" />
        ) : (
          <CircleHelpIcon className="size-5" />
        )}
        Ajuda
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-56">
        <DropdownMenuItem
          disabled={pending}
          onClick={() => start(() => restartTourAction())}
          data-testid="tour-restart"
        >
          <GraduationCapIcon />
          Refazer tutorial
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** No "Mais" do celular: o mesmo "Refazer tutorial", como item da lista. */
export function RestartTourItem({ onDone }: { onDone?: () => void }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          onDone?.();
          await restartTourAction();
        })
      }
      className="flex h-14 w-full items-center gap-3 rounded-2xl px-3 text-base font-medium transition-colors hover:bg-muted"
    >
      {pending ? (
        <Loader2Icon className="size-5 animate-spin" />
      ) : (
        <GraduationCapIcon className="size-5" />
      )}
      <span className="flex-1 text-left">Ajuda: refazer tutorial</span>
    </button>
  );
}
