// Instância do Better Auth (pesquisa técnica §3). E-mail + senha, Google (se configurado) e plugin admin.
// Tabelas em packages/db/src/schema/auth.ts, acessadas pela conexão de sistema (fora do RLS de loja).
import "server-only";
import { getSystemDb, schema } from "@capaki/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins/admin";
import { APP_URL, BRAND_NAME } from "@/lib/brand";
import { sendEmail } from "@/lib/notifications";
import { normalizeWhatsapp } from "@/lib/panel/whatsapp";

/** Login com Google só aparece quando as credenciais existem no ambiente. */
export function isGoogleEnabled(): boolean {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** E-mails que viram admin da plataforma ao se cadastrar (ADMIN_EMAILS=a@x.com,b@y.com). */
function isPlatformAdminEmail(email: string): boolean {
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

function resetPasswordEmail(name: string, url: string) {
  const first = name.split(" ")[0] || "olá";
  const text = [
    `Oi, ${first}!`,
    "",
    `Recebemos um pedido para trocar a senha da sua conta no ${BRAND_NAME}.`,
    "Para criar uma senha nova, abra o link abaixo (vale por 1 hora):",
    "",
    url,
    "",
    "Se não foi você, é só ignorar este e-mail. Sua senha continua a mesma.",
  ].join("\n");
  const html = `<p>Oi, ${escapeHtml(first)}!</p>
<p>Recebemos um pedido para trocar a senha da sua conta no ${escapeHtml(BRAND_NAME)}.</p>
<p><a href="${escapeHtml(url)}">Criar uma senha nova</a> (o link vale por 1 hora).</p>
<p>Se não foi você, é só ignorar este e-mail. Sua senha continua a mesma.</p>`;
  return { text, html };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export const auth = betterAuth({
  appName: BRAND_NAME,
  baseURL: process.env.BETTER_AUTH_URL ?? APP_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(getSystemDb(), {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.rateLimit,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      // Sem await: não deixa o tempo de resposta revelar se o e-mail existe.
      void sendEmail({
        to: user.email,
        subject: `Trocar sua senha · ${BRAND_NAME}`,
        ...resetPasswordEmail(user.name, url),
      }).catch((err: unknown) => console.error("[auth] e-mail de senha", err));
    },
  },
  socialProviders: isGoogleEnabled()
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID ?? "",
          clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
          prompt: "select_account",
        },
      }
    : {},
  account: {
    accountLinking: { enabled: true, trustedProviders: ["google"] },
  },
  user: {
    additionalFields: {
      whatsapp: { type: "string", required: false, input: true },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  rateLimit: { storage: "database" },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const raw = (user as { whatsapp?: unknown }).whatsapp;
          const whatsapp =
            typeof raw === "string" ? normalizeWhatsapp(raw) : null;
          return {
            data: {
              ...user,
              whatsapp,
              role: isPlatformAdminEmail(user.email) ? "admin" : "user",
            },
          };
        },
      },
    },
  },
  plugins: [admin(), nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
