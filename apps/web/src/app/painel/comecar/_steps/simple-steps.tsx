"use client";
// Etapas que só marcam a etapa como feita (capas, modelos prontos, fontes, folha de teste) e a loja no ar.
import { ArrowRightIcon, CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { markOnboardingStep } from "@/app/painel/loja/actions";
import { ShareActions } from "@/components/panel/share-actions";
import { Button } from "@/components/ui/button";

export function MarkDoneButton({
  step,
  next,
  label,
  variant = "default",
}: {
  step: Parameters<typeof markOnboardingStep>[0];
  next: string;
  label: string;
  variant?: "default" | "outline";
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant={variant}
      className="h-12 rounded-xl text-base font-semibold"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await markOnboardingStep(step);
        router.push(next);
        router.refresh();
      }}
    >
      <CheckIcon />
      {label}
    </Button>
  );
}

export function PublishStep({
  storeName,
  url,
}: {
  storeName: string;
  url: string;
}) {
  const router = useRouter();
  const [marked, setMarked] = useState(false);
  async function mark() {
    if (marked) return;
    setMarked(true);
    await markOnboardingStep("publishedDone");
    router.refresh();
  }
  return (
    <div className="grid grid-cols-1 gap-5">
      <ShareActions storeName={storeName} url={url} onShared={mark} />
      <Button
        variant="outline"
        className="h-12 rounded-xl text-base font-semibold"
        onClick={async () => {
          await mark();
          router.push("/painel");
        }}
      >
        Ir para o início
        <ArrowRightIcon />
      </Button>
    </div>
  );
}
