import type { ChosenCustomerFile } from "@capaki/db/schema";
import {
  formatBrl,
  formatWhatsapp,
  isPendingStatus,
  LOW_BALANCE_THRESHOLD,
} from "@capaki/domain";
import { countOrdersByWhatsapp } from "@capaki/orders";
import { COVER_TYPE_LABELS, LOW_DPI_THRESHOLD } from "@capaki/print-engine";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Download,
  MessageCircle,
  Pencil,
  Send,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { requireSeller } from "@/lib/auth/session";
import { getOrderDetail } from "@/lib/orders/panel";
import { AutoRefresh } from "../_components/auto-refresh";
import { CoverThumb } from "../_components/cover-thumb";
import { EraseCustomerData } from "../_components/erase-customer-data";
import { actorLabel, formatDateTime, formatUntil } from "../_components/format";
import { OrderActions } from "../_components/order-actions";
import { StatusBadge } from "../_components/status-badge";

export const metadata: Metadata = { title: "Pedido" };

const BACK_LABELS = {
  same_as_front: "Igual à capa",
  art: "Imagem",
  solid: "Cor sólida",
} as const;

export default async function OrderDetailPage(
  props: PageProps<"/painel/pedidos/[id]">,
) {
  const { store } = await requireSeller();
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const order = await getOrderDetail(
    store.id,
    store.name,
    id,
    store.customerContactTemplate,
  );
  if (!order) notFound();
  const now = new Date();
  const waitingPdf =
    (order.status === "approved" || order.status === "in_production") &&
    !order.pdfReady;
  const waitingThumbs = order.items.some((i) => !i.thumbUrl);
  const available = store.creditBalance - store.creditReserved;
  const customerErased = !order.customerName && !order.customerWhatsapp;
  const sameWhatsappOrders = order.customerWhatsapp
    ? await countOrdersByWhatsapp(store.id, order.customerWhatsapp)
    : 1;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-5 sm:py-8">
      <AutoRefresh active={waitingPdf || waitingThumbs} />
      <Link
        href="/painel/pedidos"
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Pedidos
      </Link>

      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight tabular-nums">
            Pedido #{order.number}
          </h1>
          <StatusBadge status={order.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          Recebido em {formatDateTime(order.submittedAt)} ·{" "}
          {formatBrl(order.totalCents)} ·{" "}
          {order.creditsRequired === 1
            ? "1 crédito"
            : `${order.creditsRequired} créditos`}
        </p>
        {order.expiresAt && isPendingStatus(order.status) && (
          <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="size-4" aria-hidden /> Expira{" "}
            {formatUntil(order.expiresAt, now)} se não for aprovado.
          </p>
        )}
      </header>

      {order.status === "awaiting_credits" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="font-medium">Pedido em espera por falta de créditos</p>
          <p>
            Você tem {available}{" "}
            {available === 1 ? "crédito disponível" : "créditos disponíveis"}
            {"; "}
            este pedido precisa de {order.creditsRequired}. Ao comprar créditos,
            ele é liberado automaticamente na ordem de chegada.
          </p>
        </div>
      )}
      {order.status === "awaiting_approval" &&
        available <= LOW_BALANCE_THRESHOLD && (
          <p className="text-sm text-muted-foreground">
            Os créditos deste pedido já estão reservados. Restam {available}{" "}
            disponíveis para os próximos.
          </p>
        )}
      {order.hasLowResWarning && (
        <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            Imagem em baixa resolução: a impressão pode sair borrada. Confira
            com a cliente antes de aprovar.
          </p>
        </div>
      )}

      <section className="sticky top-0 z-10 -mx-4 border-b bg-background/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:rounded-xl sm:border sm:bg-card sm:p-4">
        <OrderActions
          orderId={order.id}
          status={order.status}
          pdfReady={order.pdfReady}
          canRenderPdf={order.canRenderPdf}
          usesCustomerImage={order.items.some((i) => i.usesCustomerImage)}
        />
        {waitingPdf && (
          <p className="pt-2 text-sm text-muted-foreground">
            O PDF está sendo gerado e aparece aqui em instantes. Se demorar,
            toque em “Gerar PDF”.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <h2 className="text-sm font-medium text-muted-foreground">Cliente</h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            {customerErased ? (
              <p className="text-sm text-muted-foreground">
                Nome e WhatsApp apagados (LGPD)
              </p>
            ) : (
              <p className="font-medium">{order.customerName ?? "—"}</p>
            )}
            {order.customerWhatsapp && (
              <p className="text-sm text-muted-foreground tabular-nums">
                {formatWhatsapp(order.customerWhatsapp)}
              </p>
            )}
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {order.chatCustomerLink && (
              <a
                href={order.chatCustomerLink}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({
                  variant: "outline",
                  size: "lg",
                  className: "flex-1",
                })}
              >
                <MessageCircle aria-hidden /> Chamar no WhatsApp
              </a>
            )}
            {order.notifyCustomerLink && (
              <a
                href={order.notifyCustomerLink}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({
                  size: "lg",
                  className:
                    "flex-1 bg-emerald-600 text-white hover:bg-emerald-700",
                })}
              >
                <Send aria-hidden /> Avisar cliente
              </a>
            )}
          </div>
        </div>
        {order.notifyCustomerLink && (
          <p className="text-xs text-muted-foreground">
            “Avisar cliente” abre o seu WhatsApp com uma mensagem pronta sobre o
            status atual e o link de acompanhamento.
          </p>
        )}
        {!customerErased && (
          <EraseCustomerData
            orderId={order.id}
            sameWhatsappOrders={sameWhatsappOrders}
          />
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">
          {order.items.length === 1 ? "1 item" : `${order.items.length} itens`}
        </h2>
        {order.items.map((item, index) => {
          const texts = item.design.textBoxes.filter((t) => t.text.trim());
          const editable = [
            "awaiting_approval",
            "awaiting_credits",
            "approved",
            "in_production",
          ].includes(order.status);
          return (
            <article
              key={item.id}
              className="flex gap-3 rounded-xl border bg-card p-3 sm:gap-4 sm:p-4"
            >
              {/* Miniatura gerada pelo worker com o mesmo motor do PDF: mostra exatamente o que vai imprimir. */}
              <CoverThumb
                url={item.thumbUrl}
                alt={`Capa do item ${index + 1}`}
                className="w-24 self-start sm:w-32"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <h3 className="font-medium">
                    {item.productName} {item.sizeLabel}
                  </h3>
                  <span className="text-sm tabular-nums">
                    {item.quantity} × {formatBrl(item.unitPriceCents)}
                  </span>
                </div>
                {/* Celular: rótulo em cima do valor (lado a lado não cabia ao lado da miniatura). */}
                <dl className="grid grid-cols-1 text-sm [&_dd]:mb-1 [&_dt]:text-xs sm:grid-cols-[auto_1fr] sm:gap-x-3 sm:gap-y-0.5 sm:[&_dd]:mb-0 sm:[&_dt]:text-sm">
                  <dt className="text-muted-foreground">Capa</dt>
                  <dd>
                    {COVER_TYPE_LABELS[item.printSpec.coverType]} ·{" "}
                    {item.mode === "diy" ? "Faça você mesmo" : "Modelo pronto"}
                  </dd>
                  {item.options.map((o) => (
                    <div key={o.groupId} className="contents">
                      <dt className="text-muted-foreground">{o.groupName}</dt>
                      <dd className="flex items-center gap-1.5">
                        {o.colorHex && (
                          <span
                            className="inline-block size-3 rounded-full ring-1 ring-border"
                            style={{ backgroundColor: o.colorHex }}
                            aria-hidden
                          />
                        )}
                        {o.customerFile ? (
                          <CustomerFileLink
                            orderId={order.id}
                            file={o.customerFile}
                            available={item.availableFileIds.includes(
                              o.customerFile.uploadId,
                            )}
                          />
                        ) : (
                          o.optionName
                        )}
                      </dd>
                    </div>
                  ))}
                  {!item.options.some((o) => o.groupKind === "back_cover") && (
                    <>
                      <dt className="text-muted-foreground">Contracapa</dt>
                      <dd>{BACK_LABELS[item.design.backCover.kind]}</dd>
                    </>
                  )}
                  {texts.length > 0 && (
                    <>
                      <dt className="text-muted-foreground">Textos</dt>
                      <dd className="break-words">
                        {texts.map((t) => `“${t.text}”`).join(" · ")}
                      </dd>
                    </>
                  )}
                </dl>
                {item.lowRes && (
                  <p className="inline-flex w-fit items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                    <AlertTriangle className="size-3.5" aria-hidden />
                    Baixa resolução
                    {item.effectiveDpi ? ` (${item.effectiveDpi} DPI)` : ""}
                  </p>
                )}
                {item.version > 1 && (
                  <p className="text-xs text-muted-foreground">
                    Corrigido por você · versão {item.version}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  {editable && (
                    <Link
                      href={`/painel/pedidos/${order.id}/itens/${item.id}`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      <Pencil aria-hidden /> Editar
                    </Link>
                  )}
                  {item.pdfAvailable && order.items.length > 1 && (
                    <a
                      href={`/painel/pedidos/${order.id}/pdf?item=${item.id}`}
                      className={buttonVariants({
                        variant: "ghost",
                        size: "sm",
                      })}
                    >
                      <Download aria-hidden /> PDF do item
                    </a>
                  )}
                </div>
              </div>
            </article>
          );
        })}
        <div className="flex items-center justify-between rounded-xl bg-muted/60 px-4 py-3">
          <span className="text-sm text-muted-foreground">
            Total (combinado com a cliente)
          </span>
          <span className="text-lg font-semibold tabular-nums">
            {formatBrl(order.totalCents)}
          </span>
        </div>
      </section>

      <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
        <h2 className="text-sm font-medium text-muted-foreground">Histórico</h2>
        <ol className="flex flex-col gap-2">
          {order.timeline.map((e) => (
            <li key={e.id} className="flex gap-3 text-sm">
              <span className="w-24 shrink-0 text-muted-foreground tabular-nums">
                {formatDateTime(e.at)}
              </span>
              <span>
                {e.label}{" "}
                <span className="text-muted-foreground">
                  ({actorLabel(e.actor)})
                </span>
                {e.note && (
                  <span className="block text-muted-foreground">{e.note}</span>
                )}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

/** Miolo/envelope da cliente: segue como ela enviou; a vendedora baixa o original (§4.3). */
function CustomerFileLink({
  orderId,
  file,
  available,
}: {
  orderId: string;
  file: ChosenCustomerFile;
  available: boolean;
}) {
  const what = file.kind === "interior" ? "Miolo" : "Envelope";
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="break-all">
        {what} da cliente: {file.fileName}
        {file.dpi !== null && file.dpi < LOW_DPI_THRESHOLD ? (
          <span className="ml-1 text-xs text-amber-700 dark:text-amber-300">
            (baixa resolução, {file.dpi} DPI)
          </span>
        ) : null}
      </span>
      {available ? (
        <a
          href={`/painel/pedidos/${orderId}/arquivos/${file.uploadId}`}
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "w-fit",
          })}
        >
          <Download aria-hidden /> Baixar arquivo da cliente
        </a>
      ) : (
        <span className="text-xs text-muted-foreground">
          Arquivo apagado na entrega do pedido.
        </span>
      )}
    </span>
  );
}
