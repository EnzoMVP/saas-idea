// WhatsApp brasileiro: máscara para digitação e normalização para só dígitos com DDI 55 (ex.: 5511999998888).

/** Só os dígitos do número nacional (DDD + número), sem o 55, no máximo 11. */
function nationalDigits(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.length > 11 && digits.startsWith("55")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.replace(/^0+/, "");
  return digits.slice(0, 11);
}

/** Máscara enquanto digita: "(11) 99999-8888" / "(11) 3333-4444". */
export function maskWhatsapp(raw: string): string {
  const d = nationalDigits(raw);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const rest = d.slice(2);
  if (rest.length <= 4) return `(${ddd}) ${rest}`;
  const split = rest.length === 9 ? 5 : 4;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

/**
 * Normaliza para "55" + DDD + número. Aceita celular (9 dígitos começando com 9) e fixo (8 dígitos).
 * Retorna null se não for um número brasileiro válido.
 */
export function normalizeWhatsapp(raw: string): string | null {
  const d = nationalDigits(raw);
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99 || d[1] === "0") return null;
  const number = d.slice(2);
  if (number.length === 9 && !number.startsWith("9")) return null;
  if (number.length === 8 && !/^[2-5]/.test(number)) return null;
  return `55${d}`;
}

/** "5511999998888" → "(11) 99999-8888" (para exibir). */
export function formatWhatsapp(normalized: string): string {
  return maskWhatsapp(normalized);
}
