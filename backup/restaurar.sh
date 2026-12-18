#!/usr/bin/env bash
# Restaura um backup no banco da DATABASE_URL, que precisa estar vazio
# Uso: restaurar.sh <nome do arquivo em /backups>
# Variáveis: DATABASE_URL e BACKUP_SENHA
set -euo pipefail
. /backup/comum.sh

: "${DATABASE_URL:?defina a DATABASE_URL}"
: "${BACKUP_SENHA:?defina a BACKUP_SENHA}"

# O arquivo é sempre escolhido por quem restaura
if (($# != 1)); then
  echo "Diga qual backup restaurar. Arquivos em /backups:" >&2
  ls /backups >&2
  exit 1
fi
arquivo="/backups/${1#/backups/}"
if [[ ! -f $arquivo ]]; then
  echo "Arquivo não encontrado: $arquivo" >&2
  exit 1
fi

# Nunca por cima de dados: qualquer tabela, visão ou sequência barra a restauração
objetos="$(psql -X -At -v ON_ERROR_STOP=1 --dbname="$DATABASE_URL" -c "
  SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'")"
if [[ $objetos != 0 ]]; then
  echo "O banco não está vazio: nada foi restaurado" >&2
  exit 1
fi

conferir "$arquivo"

# Uma transação só: numa falha, o banco continua vazio
abrir "$arquivo" | pg_restore --single-transaction --no-owner --no-privileges --dbname="$DATABASE_URL"
contar "$DATABASE_URL"
echo "Backup restaurado: $arquivo"
