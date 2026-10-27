// Notificações (e-mail + push). Implementação em @capaki/orders/notify, compartilhada com o worker.
// `sendEmail` também serve ao módulo de autenticação (reset de senha):
//   import { sendEmail } from "@/lib/notifications";
// Sem RESEND_API_KEY o e-mail só aparece no console (desenvolvimento).
import "server-only";

export {
  type EmailMessage,
  type PushMessage,
  sendEmail,
  sendPush,
  simpleEmailHtml,
} from "@capaki/orders/notify";
