# Só o cliente do Postgres (pg_dump/pg_restore 18, mesma versão do banco) + aws-cli, sobre o Alpine puro:
# bem menos pacotes que a imagem postgres:18-alpine (que traz o servidor inteiro). apk upgrade: correções
# de segurança publicadas depois da imagem base.
FROM alpine:3.24
RUN apk upgrade --no-cache && apk add --no-cache postgresql18-client aws-cli
COPY backup.sh /backup.sh
RUN chmod +x /backup.sh
CMD ["/backup.sh"]
