FROM postgres:18-alpine
# apk upgrade: correções de segurança publicadas depois da imagem base (ex.: libxml2).
RUN apk upgrade --no-cache && apk add --no-cache aws-cli
COPY backup.sh /backup.sh
RUN chmod +x /backup.sh
CMD ["/backup.sh"]
