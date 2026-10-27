// Exportação dos pedidos em planilha (§7: antes de encerrar a conta, ou quando quiser).
// CSV para o Excel em português: UTF-8 com BOM (acentos certos), separador ";", vírgula decimal, CRLF.

import { schema, withStore } from "@capaki/db";
import type { ChosenOption } from "@capaki/db/schema";
import {
  formatWhatsapp,
  ORDER_STATUS_LABELS,
  type OrderStatus,
} from "@capaki/domain";
import { asc, eq } from "drizzle-orm";

const { orders, orderItems } = schema;

export const CSV_BOM = "﻿";
const SEP = ";";
const EOL = "\r\n";
const TZ = "America/Sao_Paulo";

export interface ExportItem {
  productName: string;
  sizeLabel: string;
  quantity: number;
  options: Pick<ChosenOption, "groupName" | "optionName">[];
  texts: string[];
}

export interface ExportOrder {
  number: number;
  status: OrderStatus;
  customerName: string | null;
  customerWhatsapp: string | null;
  totalCents: number;
  creditsRequired: number;
  submittedAt: Date;
  approvedAt: Date | null;
  deliveredAt: Date | null;
  items: ExportItem[];
}

export const CSV_HEADER = [
  "Pedido",
  "Recebido em",
  "Status",
  "Cliente",
  "WhatsApp",
  "Itens",
  "Quantidade",
  "Total (R$)",
  "Créditos",
  "Aprovado em",
  "Entregue em",
] as const;

/**
 * Uma célula: neutraliza fórmula (texto digitado pela cliente começando com = + - @ vira texto no
 * Excel, com apóstrofo na frente) e põe aspas quando precisa.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\r\n]|^\s|\s$/.test(safe)
    ? `"${safe.replaceAll('"', '""')}"`
    : safe;
}

/** 12345 → "123,45" (sem "R$" e sem ponto de milhar: o Excel lê como número). */
export function csvMoney(cents: number): string {
  const abs = Math.abs(Math.round(cents));
  return `${cents < 0 ? "-" : ""}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

/** "27/10/2026 14:30" no horário de Brasília (o Excel em português reconhece como data). */
export function csvDateTime(d: Date | null): string {
  if (!d) return "";
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

/** WhatsApp legível e sempre como texto (só dígitos viraria número em notação científica). */
export function csvWhatsapp(phone: string | null): string {
  if (!phone) return "";
  const formatted = formatWhatsapp(phone);
  return formatted === phone
    ? `${phone.slice(0, 2)} ${phone.slice(2)}`
    : formatted;
}

/** "2× Agenda 2027 A5 (Arame: Dourado; Textos: “Maria”, “2027”)". */
export function describeItem(item: ExportItem): string {
  const details = item.options.map((o) => `${o.groupName}: ${o.optionName}`);
  const texts = item.texts.map((t) => t.trim()).filter(Boolean);
  if (texts.length > 0)
    details.push(`Textos: ${texts.map((t) => `“${t}”`).join(", ")}`);
  const name = `${item.quantity}× ${item.productName} ${item.sizeLabel}`.trim();
  return details.length > 0 ? `${name} (${details.join("; ")})` : name;
}

export function orderCsvRow(o: ExportOrder): string[] {
  return [
    String(o.number),
    csvDateTime(o.submittedAt),
    ORDER_STATUS_LABELS[o.status],
    o.customerName ?? "",
    csvWhatsapp(o.customerWhatsapp),
    o.items.map(describeItem).join(" | "),
    String(o.items.reduce((s, i) => s + i.quantity, 0)),
    csvMoney(o.totalCents),
    String(o.creditsRequired),
    csvDateTime(o.approvedAt),
    csvDateTime(o.deliveredAt),
  ];
}

/** Planilha completa (com BOM). Uma linha por pedido. */
export function buildOrdersCsv(list: readonly ExportOrder[]): string {
  const lines = [CSV_HEADER, ...list.map(orderCsvRow)].map((row) =>
    row.map(csvCell).join(SEP),
  );
  return CSV_BOM + lines.join(EOL) + EOL;
}

/** Nome do arquivo: pedidos-{slug}-2026-10-27.csv (data de Brasília). */
export function ordersCsvFileName(slug: string, now: Date): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
  return `pedidos-${slug}-${day}.csv`;
}

/** Todos os pedidos da loja, do mais antigo ao mais novo (contexto da loja: RLS). */
export async function loadOrdersForExport(
  storeId: string,
): Promise<ExportOrder[]> {
  return withStore(storeId, async (tx) => {
    const rows = await tx
      .select()
      .from(orders)
      .where(eq(orders.storeId, storeId))
      .orderBy(asc(orders.number));
    const items = await tx
      .select({
        orderId: orderItems.orderId,
        productName: orderItems.productName,
        sizeLabel: orderItems.sizeLabel,
        quantity: orderItems.quantity,
        options: orderItems.options,
        design: orderItems.design,
      })
      .from(orderItems)
      .where(eq(orderItems.storeId, storeId))
      .orderBy(asc(orderItems.position));
    const byOrder = new Map<string, ExportItem[]>();
    for (const i of items) {
      const list = byOrder.get(i.orderId) ?? [];
      list.push({
        productName: i.productName,
        sizeLabel: i.sizeLabel,
        quantity: i.quantity,
        options: i.options,
        texts: i.design.textBoxes.map((t) => t.text),
      });
      byOrder.set(i.orderId, list);
    }
    return rows.map((o) => ({
      number: o.number,
      status: o.status,
      customerName: o.customerName,
      customerWhatsapp: o.customerWhatsapp,
      totalCents: o.totalCents,
      creditsRequired: o.creditsRequired,
      submittedAt: o.submittedAt,
      approvedAt: o.approvedAt,
      deliveredAt: o.deliveredAt,
      items: byOrder.get(o.id) ?? [],
    }));
  });
}

export async function exportOrdersCsv(storeId: string): Promise<string> {
  return buildOrdersCsv(await loadOrdersForExport(storeId));
}
