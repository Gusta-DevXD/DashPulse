#!/usr/bin/env bash
# Confere que o backup mais novo abre e restaura, num PostgreSQL temporário
# dentro do próprio contêiner: o servidor de produção não é tocado
# Variável: BACKUP_SENHA
set -euo pipefail
. /backup/comum.sh

: "${BACKUP_SENHA:?defina a BACKUP_SENHA}"

shopt -s nullglob
backups=(/backups/dashpulse-*.dump.gpg)
if ((${#backups[@]} == 0)); then
  echo "Nenhum backup em /backups" >&2
  exit 1
fi
arquivo="${backups[-1]}" # o nome tem a data: o último é o mais novo
echo "Testando $arquivo"
conferir "$arquivo"

# O banco temporário fica todo nesta pasta, apagada na saída
temp="$(mktemp -d)"
trap 'pg_ctl -D "$temp/dados" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$temp"' EXIT

initdb -D "$temp/dados" --username=postgres --auth=trust --encoding=UTF8 --no-sync >/dev/null
# Sem rede: só atende pelo socket, dentro da própria pasta
pg_ctl -D "$temp/dados" -w -l "$temp/servidor.log" -o "-c listen_addresses='' -k $temp" start >/dev/null
banco="host=$temp user=postgres dbname=postgres"

abrir "$arquivo" | pg_restore --exit-on-error --no-owner --no-privileges --dbname="$banco"

contagem="$(contar "$banco")"
echo "$contagem"

# Cada model do schema precisa ter a sua tabela no backup
modelos="$(grep -oP '^model \K\w+' /backup/schema.prisma)"
for modelo in $modelos; do
  if ! grep -q "^public\.$modelo " <<<"$contagem"; then
    echo "Falta a tabela $modelo no backup" >&2
    exit 1
  fi
done
echo "Backup restaurado e conferido"
