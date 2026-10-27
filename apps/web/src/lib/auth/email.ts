// Interface mínima de envio de e-mail usada pelo auth (recuperar senha).
// O módulo de notificações registra o remetente real (Resend, via fila) com `setEmailSender`.
// Até lá, em desenvolvimento o e-mail é só impresso no console.
import "server-only";

export interface EmailMessage {
  to: string;
  subject: string;
  /** Texto puro (sempre enviado). */
  text: string;
  html?: string;
}

export type EmailSender = (message: EmailMessage) => Promise<void>;

const consoleSender: EmailSender = async (message) => {
  if (process.env.NODE_ENV === "production") {
    console.warn(
      `[email] nenhum remetente configurado; e-mail para ${message.to} não foi enviado (${message.subject})`,
    );
    return;
  }
  console.info(
    `\n[email:dev] para: ${message.to}\nassunto: ${message.subject}\n\n${message.text}\n`,
  );
};

let sender: EmailSender = consoleSender;

/** Troca o remetente (ex.: o módulo de notificações registra o Resend no boot). */
export function setEmailSender(next: EmailSender): void {
  sender = next;
}

export function sendEmail(message: EmailMessage): Promise<void> {
  return sender(message);
}
