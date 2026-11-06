-- Tutorial guiado do painel (spec §6.2.1). NULL = loja sem tutorial (todas as existentes); lojas novas gravam o estado inicial.
ALTER TABLE "stores" ADD COLUMN "tour" jsonb;