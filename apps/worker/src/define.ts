import type { JobName, JobPayloads } from "@capaki/queue";

export interface JobDefinition<N extends JobName = JobName> {
  name: N;
  /** Quantas tarefas desta fila rodam ao mesmo tempo (PDF e imagens são pesados). */
  concurrency?: number;
  /** Expressão cron (fuso America/Sao_Paulo) para tarefas periódicas. */
  cron?: string;
  // Sintaxe de método (bivariante) para que JobDefinition<"x"> caiba em JobDefinition<JobName>.
  handler(data: JobPayloads[N], jobId: string): Promise<void>;
}

export function defineJob<N extends JobName>(
  def: JobDefinition<N>,
): JobDefinition<N> {
  return def;
}
