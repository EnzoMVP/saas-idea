// E-mail transacional atrás de uma interface própria (pesquisa técnica §13): Resend quando há
// RESEND_API_KEY; sem chave (desenvolvimento), só escreve no console.
// Sempre chame de um job do worker, nunca dentro de um request (exceto fluxos que exigem, como reset de senha).

import { Resend } from "resend";

export interface EmailMessage {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  /** Cabeçalhos extras (ex.: List-Unsubscribe nos e-mails de reconquista). */
  headers?: Record<string, string>;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

class ConsoleEmailSender implements EmailSender {
  async send(message: EmailMessage): Promise<void> {
    console.log(
      `[e-mail] para ${[message.to].flat().join(", ")} · ${message.subject}\n${message.text}`,
    );
  }
}

class ResendEmailSender implements EmailSender {
  private readonly client: Resend;
  constructor(
    apiKey: string,
    private readonly from: string,
  ) {
    this.client = new Resend(apiKey);
  }
  async send(message: EmailMessage): Promise<void> {
    const { error } = await this.client.emails.send({
      from: this.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
      ...(message.replyTo ? { replyTo: message.replyTo } : {}),
      ...(message.headers ? { headers: message.headers } : {}),
    });
    if (error) throw new Error(`resend: ${error.name}: ${error.message}`);
  }
}

let sender: EmailSender | undefined;

export function getEmailSender(): EmailSender {
  if (sender) return sender;
  const key = process.env.RESEND_API_KEY;
  const brand = process.env.NEXT_PUBLIC_BRAND_NAME ?? "Capricha";
  const from = process.env.EMAIL_FROM || `${brand} <nao-responda@example.com>`;
  sender = key ? new ResendEmailSender(key, from) : new ConsoleEmailSender();
  return sender;
}

/** Troca o envio (testes). */
export function setEmailSender(next: EmailSender | undefined): void {
  sender = next;
}

export function sendEmail(message: EmailMessage): Promise<void> {
  return getEmailSender().send(message);
}

function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** HTML simples e legível no celular: título, texto (parágrafos separados por linha em branco), um botão e rodapé. */
export function simpleEmailHtml(input: {
  title: string;
  body: string;
  actionLabel?: string;
  actionUrl?: string;
  footer?: { text: string; linkLabel: string; linkUrl: string };
}): string {
  const button =
    input.actionLabel && input.actionUrl
      ? `<p style="margin:24px 0"><a href="${escapeHtml(input.actionUrl)}" style="background:#111827;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${escapeHtml(input.actionLabel)}</a></p>`
      : "";
  const paragraphs = input.body
    .split(/\n\s*\n/)
    .map(
      (p) =>
        `<p style="font-size:15px;line-height:1.5">${escapeHtml(p.trim())}</p>`,
    )
    .join("");
  const footer = input.footer
    ? `<p style="margin-top:32px;font-size:12px;line-height:1.5;color:#6b7280">${escapeHtml(input.footer.text)} <a href="${escapeHtml(input.footer.linkUrl)}" style="color:#6b7280">${escapeHtml(input.footer.linkLabel)}</a></p>`
    : "";
  return `<!doctype html><html lang="pt-BR"><body style="font-family:system-ui,sans-serif;color:#111827;max-width:520px;margin:0 auto;padding:24px"><h1 style="font-size:20px">${escapeHtml(input.title)}</h1>${paragraphs}${button}${footer}</body></html>`;
}
