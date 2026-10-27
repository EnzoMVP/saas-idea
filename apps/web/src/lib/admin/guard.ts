import "server-only";
import { notFound, unstable_rethrow } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";

export interface AdminActor {
  userId: string;
  email: string;
}

/**
 * Porta do painel admin: qualquer falha de autenticação vira 404 (a rota não "existe" para quem não é admin).
 * Use no layout E em cada server action (actions não passam pelo layout).
 */
export async function assertAdmin(): Promise<AdminActor> {
  try {
    const session = await requireAdmin();
    if (!session.isAdmin) notFound();
    return { userId: session.userId, email: session.email };
  } catch (err) {
    // redirect()/notFound() do Next precisam seguir adiante.
    unstable_rethrow(err);
    notFound();
  }
}
