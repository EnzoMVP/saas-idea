// Tarefas a enfileirar DEPOIS do commit. As operações transacionais devolvem a lista em vez de
// enfileirar no meio da transação (se a transação falhar, nada é enfileirado).

import { enqueue, type JobName, type JobPayloads } from "@capaki/queue";

export type QueuedJob = {
  [N in JobName]: { name: N; data: JobPayloads[N] };
}[JobName];

export function job<N extends JobName>(
  name: N,
  data: JobPayloads[N],
): QueuedJob {
  return { name, data } as QueuedJob;
}

/** Enfileira as tarefas. Falha de fila não desfaz o que já foi gravado: só registra no log. */
export async function dispatchJobs(jobs: readonly QueuedJob[]): Promise<void> {
  for (const j of jobs) {
    try {
      await enqueue(j.name, j.data as never);
    } catch (err) {
      console.error(`[orders] falha ao enfileirar ${j.name}`, err);
    }
  }
}
