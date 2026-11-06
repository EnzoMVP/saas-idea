"use client";

import { Check, ImagePlus, LayoutTemplate, Upload } from "lucide-react";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type Mode = "template" | "diy";

const MODES: {
  key: Mode;
  icon: typeof ImagePlus;
  title: string;
  text: string;
}[] = [
  {
    key: "template",
    icon: LayoutTemplate,
    title: "Modelo pronto",
    text: "Parte de um modelo seu e personaliza em cima: nome, fonte, cor do arame, miolo, envelope canguru. Tudo dentro do que você oferece.",
  },
  {
    key: "diy",
    icon: ImagePlus,
    title: "Faça você mesmo",
    text: "Monta do zero com os seus materiais ou sobe os arquivos dela: capa, miolo e envelope canguru.",
  },
];

// O que cada caminho garante; a diferença está na liberdade de trazer arquivos próprios.
const GUARANTEES: Record<Mode, string[]> = {
  template: [
    "Só os tamanhos, arames e opções que você cadastrou",
    "O texto nunca sai da área segura de impressão",
    "Ela vê a agenda em 3D antes de enviar o pedido",
  ],
  diy: [
    "Capa, miolo e envelope dela chegam junto com o pedido",
    "Ela confirma que tem direito de usar as imagens",
    "Aviso de imagem em baixa resolução antes de enviar",
  ],
};

const FONTS = [
  { key: "italic", className: "font-display italic" },
  { key: "serif", className: "font-display font-semibold" },
  { key: "sans", className: "font-sans font-bold tracking-wide uppercase" },
];

const COLORS = [
  { name: "Tinta", value: "var(--ink)" },
  { name: "Framboesa", value: "var(--primary)" },
  { name: "Sálvia", value: "var(--sage-deep)" },
  { name: "Branco", value: "var(--card)" },
];

// Materiais da loja de exemplo: a cliente só escolhe entre o que a vendedora cadastrou.
const WIRES = [
  { name: "Rosa", value: "var(--primary)" },
  { name: "Dourado", value: "oklch(0.78 0.11 85)" },
  { name: "Preto", value: "var(--ink)" },
];
const SIZES = ["A5", "A4"];
const INTERIORS = ["Semanal", "Diário"];
const ENVELOPES = ["Sem", "Com"];
// No faça você mesmo, miolo e envelope podem ser o arquivo dela (índice depois das opções).
const HER_FILE = "Dela";
const HER_FILES = [
  { part: "Capa", file: "foto-do-passeio.jpg" },
  { part: "Miolo", file: "miolo-mariana.pdf" },
  { part: "Envelope", file: "envelope-canguru.png" },
];

const STUDIO_RINGS = Array.from({ length: 10 }, (_, i) => `studio-ring-${i}`);

function ChoiceButton({
  selected,
  onClick,
  label,
  children,
  className,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "grid min-h-11 min-w-11 place-items-center rounded-xl border-2 bg-card transition-[border-color,box-shadow,scale] duration-150 outline-none active:scale-95 motion-reduce:active:scale-100 focus-visible:ring-3 focus-visible:ring-primary",
        selected
          ? "border-primary shadow-[0_4px_12px_-6px_oklch(0.56_0.155_12/0.6)]"
          : "border-[color-mix(in_oklch,var(--muted-foreground),var(--card)_45%)] hover:border-primary/60",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Grupo de opções da vendedora; no faça você mesmo ganha a escolha "Dela" (arquivo próprio). */
function OptionRow({
  label,
  options,
  herFile,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  herFile: boolean;
  value: number;
  onChange: (i: number) => void;
}) {
  const all = herFile ? [...options, HER_FILE] : options;
  return (
    <fieldset className="flex min-w-0 flex-wrap items-center gap-2">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden="true" className="text-xs font-medium">
        {label}
      </span>
      {all.map((o, i) => (
        <ChoiceButton
          key={o}
          selected={value === i}
          onClick={() => onChange(i)}
          label={o === HER_FILE ? `${label}: arquivo dela` : `${label} ${o}`}
          className="px-2 text-sm font-semibold"
        >
          {o}
        </ChoiceButton>
      ))}
    </fieldset>
  );
}

/**
 * Para a cliente: os dois caminhos da loja (modelo pronto ou do zero), num produto que a visitante
 * edita de verdade. As escolhas ficam presas aos materiais da vendedora.
 */
export function CustomerStudio() {
  const id = useId();
  const [mode, setMode] = useState<Mode>("template");
  const [name, setName] = useState("Mariana");
  const [font, setFont] = useState(0);
  const [color, setColor] = useState(0);
  const [plate, setPlate] = useState(true);
  const [wire, setWire] = useState(0);
  const [size, setSize] = useState(0);
  const [interior, setInterior] = useState(0);
  const [envelope, setEnvelope] = useState(1);
  const modeRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const shown = name.trim() || "Seu nome";
  const fontClass = FONTS[font]?.className;
  const textColor = COLORS[color]?.value;

  function pickMode(next: Mode) {
    setMode(next);
    // Na foto, texto branco sem tarja costuma ser a escolha; no modelo, volta ao padrão da vendedora.
    // No faça você mesmo, miolo e envelope começam com o arquivo dela.
    if (next === "diy") {
      setColor(3);
      setPlate(false);
      setInterior(INTERIORS.length);
      setEnvelope(ENVELOPES.length);
    } else {
      setColor(0);
      setPlate(true);
      setInterior(0);
      setEnvelope(1);
    }
  }

  // Grupo de rádio: um só ponto de Tab; as setas trocam e selecionam (padrão ARIA).
  function onModeKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step =
      e.key === "ArrowDown" || e.key === "ArrowRight"
        ? 1
        : e.key === "ArrowUp" || e.key === "ArrowLeft"
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + MODES.length) % MODES.length;
    const target = MODES[next];
    if (!target) return;
    pickMode(target.key);
    modeRefs.current[next]?.focus();
  }

  return (
    <section
      id="para-a-cliente"
      aria-labelledby="para-a-cliente-title"
      className="scroll-mt-16 border-y border-border/70 bg-[var(--paper)] py-16 sm:py-24"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:grid-rows-[1fr_auto_auto_auto_1fr] lg:gap-x-16">
        <div className="flex flex-col gap-6 lg:col-start-2 lg:row-start-2">
          <h2
            id="para-a-cliente-title"
            className="font-display text-3xl leading-[1.08] font-medium text-balance sm:text-5xl"
          >
            Ela monta o produto dela.{" "}
            <span className="text-primary italic">Pronto ou do zero.</span>
          </h2>
          <p className="max-w-xl text-lg text-pretty text-muted-foreground">
            No{" "}
            <strong className="font-semibold text-foreground">
              modelo pronto
            </strong>
            , ela parte de uma agenda que você montou e ajusta tudo em cima do
            que você oferece. No{" "}
            <strong className="font-semibold text-foreground">
              faça você mesmo
            </strong>
            , ela tem liberdade para trazer as imagens e os arquivos dela. Nos
            dois, você não desenha nada.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Como a cliente começa"
          className="flex flex-col gap-2 lg:col-start-2 lg:row-start-3"
        >
          {MODES.map((m, index) => {
            const selected = mode === m.key;
            return (
              // biome-ignore lint/a11y/useSemanticElements: cartões grandes com descrição, não rádios nativos
              <button
                key={m.key}
                ref={(el) => {
                  modeRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => pickMode(m.key)}
                onKeyDown={(e) => onModeKey(e, index)}
                className={cn(
                  "flex items-start gap-4 rounded-2xl border-2 p-4 text-left transition-[border-color,background-color] outline-none focus-visible:ring-3 focus-visible:ring-primary",
                  selected
                    ? "border-primary bg-card"
                    : "border-transparent hover:bg-card/60",
                )}
              >
                <m.icon
                  className={cn(
                    "mt-0.5 size-6 shrink-0",
                    selected ? "text-primary" : "text-muted-foreground",
                  )}
                  aria-hidden="true"
                />
                <span className="flex flex-col gap-1">
                  <span className="font-semibold">{m.title}</span>
                  <span className="text-sm leading-relaxed text-muted-foreground">
                    {m.text}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Demonstração: a visitante monta o produto como a cliente faria. */}
        <div className="studio min-w-0 rounded-[1.75rem] border border-border bg-card p-4 shadow-[0_30px_60px_-40px_oklch(0.3_0.06_15/0.5)] sm:p-6 lg:col-start-1 lg:row-span-5 lg:row-start-1 lg:self-center">
          <div className="mb-4 flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold">Ana Papelaria · Agenda 2027</span>
            <span className="rounded-full bg-[var(--butter)]/70 px-2.5 py-1 font-semibold">
              Experimente
            </span>
          </div>

          <div className="studio-stage" aria-hidden="true">
            <div
              className="studio-cover"
              data-mode={mode}
              style={
                { "--studio-wire": WIRES[wire]?.value } as React.CSSProperties
              }
            >
              <div className="studio-art studio-art-template" />
              <div className="studio-art studio-art-photo">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 120 160"
                  preserveAspectRatio="xMidYMid slice"
                >
                  <defs>
                    <linearGradient
                      id={`${id}-sky`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0" stopColor="oklch(0.86 0.05 235)" />
                      <stop offset="0.55" stopColor="oklch(0.9 0.06 40)" />
                      <stop offset="1" stopColor="oklch(0.92 0.085 92)" />
                    </linearGradient>
                  </defs>
                  <rect width="120" height="160" fill={`url(#${id}-sky)`} />
                  <circle cx="82" cy="72" r="16" fill="oklch(0.95 0.08 85)" />
                  <path
                    d="M0 112c22-14 44-16 66-6s38 8 54-2v56H0z"
                    fill="oklch(0.72 0.07 150)"
                  />
                  <path
                    d="M0 128c26-8 52-6 76 2s34 6 44 2v28H0z"
                    fill="oklch(0.58 0.07 155)"
                  />
                </svg>
              </div>
              <div className="studio-rings">
                {STUDIO_RINGS.map((ring) => (
                  <span key={ring} />
                ))}
              </div>
              <div className={cn("studio-text", plate && "studio-text-plate")}>
                <span
                  key={`${font}-${mode}`}
                  className={cn("studio-name", fontClass)}
                  style={{ color: textColor }}
                >
                  {shown}
                </span>
                {mode === "template" ? (
                  <span className="studio-year" style={{ color: textColor }}>
                    2027
                  </span>
                ) : null}
              </div>
            </div>
            {mode === "diy" ? (
              <span className="studio-file">
                <ImagePlus className="size-3.5" aria-hidden="true" />
                {HER_FILES[0]?.file}
              </span>
            ) : null}
          </div>

          <div className="mt-5 grid min-w-0 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-muted-foreground">
                Nome na capa
              </span>
              <input
                value={name}
                maxLength={16}
                onChange={(e) => setName(e.target.value)}
                className="h-11 rounded-xl border-2 border-[color-mix(in_oklch,var(--muted-foreground),var(--card)_20%)] bg-background px-3 text-base font-medium outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/30"
              />
            </label>

            <fieldset className="flex min-w-0 flex-col gap-1.5">
              <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">
                Fonte
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {FONTS.map((f, i) => (
                  <ChoiceButton
                    key={f.key}
                    selected={font === i}
                    onClick={() => setFont(i)}
                    label={`Fonte ${i + 1}: ${shown}`}
                    className="overflow-hidden px-2"
                  >
                    <span
                      className={cn("max-w-full truncate text-sm", f.className)}
                    >
                      {shown}
                    </span>
                  </ChoiceButton>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
              <fieldset className="flex min-w-0 flex-col">
                <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">
                  Cor do texto
                </legend>
                <div className="flex flex-wrap gap-2">
                  {COLORS.map((c, i) => (
                    <ChoiceButton
                      key={c.name}
                      selected={color === i}
                      onClick={() => setColor(i)}
                      label={c.name}
                      className="rounded-full"
                    >
                      <span
                        className="size-6 rounded-full border border-border"
                        style={{ background: c.value }}
                      />
                    </ChoiceButton>
                  ))}
                </div>
              </fieldset>
              <fieldset className="flex min-w-0 flex-col">
                <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">
                  Tarja
                </legend>
                <ChoiceButton
                  selected={plate}
                  onClick={() => setPlate((p) => !p)}
                  label={`Tarja: ${plate ? "com" : "sem"}`}
                  className="px-3 text-sm font-semibold"
                >
                  {plate ? "Com" : "Sem"}
                </ChoiceButton>
              </fieldset>
            </div>

            {/* Faça você mesmo: os arquivos que ela trouxe. */}
            {mode === "diy" ? (
              <div className="rounded-2xl border-2 border-dashed border-primary/35 p-3">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">
                  Arquivos dela
                </p>
                <ul className="flex flex-col gap-1.5 text-sm">
                  {HER_FILES.map((f) => (
                    <li key={f.part} className="flex items-center gap-2">
                      <Upload
                        className="size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span className="w-16 shrink-0 text-xs font-semibold">
                        {f.part}
                      </span>
                      <span className="min-w-0 truncate text-muted-foreground">
                        {f.file}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Opções da vendedora: no modelo pronto, a cliente só escolhe entre elas. */}
            <div className="rounded-2xl bg-muted/70 p-3">
              <p className="mb-2 text-xs font-semibold text-muted-foreground">
                Opções da Ana Papelaria
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <fieldset className="flex min-w-0 flex-wrap items-center gap-2">
                  <legend className="sr-only">Arame</legend>
                  <span aria-hidden="true" className="text-xs font-medium">
                    Arame
                  </span>
                  {WIRES.map((w, i) => (
                    <ChoiceButton
                      key={w.name}
                      selected={wire === i}
                      onClick={() => setWire(i)}
                      label={`Arame ${w.name}`}
                      className="rounded-full"
                    >
                      <span
                        className="size-4 rounded-full"
                        style={{ boxShadow: `0 0 0 3px ${w.value}` }}
                      />
                    </ChoiceButton>
                  ))}
                </fieldset>
                <fieldset className="flex min-w-0 flex-wrap items-center gap-2">
                  <legend className="sr-only">Tamanho</legend>
                  <span aria-hidden="true" className="text-xs font-medium">
                    Tamanho
                  </span>
                  {SIZES.map((s, i) => (
                    <ChoiceButton
                      key={s}
                      selected={size === i}
                      onClick={() => setSize(i)}
                      label={`Tamanho ${s}`}
                      className="px-2 text-sm font-semibold"
                    >
                      {s}
                    </ChoiceButton>
                  ))}
                </fieldset>
                <OptionRow
                  label="Miolo"
                  options={INTERIORS}
                  herFile={mode === "diy"}
                  value={interior}
                  onChange={setInterior}
                />
                <OptionRow
                  label="Envelope canguru"
                  options={ENVELOPES}
                  herFile={mode === "diy"}
                  value={envelope}
                  onChange={setEnvelope}
                />
              </div>
            </div>
          </div>
        </div>

        <ul
          className="flex flex-col gap-2 text-sm lg:col-start-2 lg:row-start-4"
          aria-live="polite"
        >
          {GUARANTEES[mode].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <Check
                className="mt-0.5 size-4 shrink-0 text-[var(--sage-deep)]"
                aria-hidden="true"
              />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
