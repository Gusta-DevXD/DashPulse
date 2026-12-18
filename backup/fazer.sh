#!/usr/bin/env bash
# Faz um backup do banco, criptografado, em /backups
# Variáveis: DATABASE_URL, BACKUP_SENHA e, opcional, MANTER_DIAS (padrão 30)
set -euo pipefail

: "${DATABASE_URL:?defina a DATABASE_URL}"
: "${BACKUP_SENHA:?defina a BACKUP_SENHA}"
MANTER_DIAS="${MANTER_DIAS:-30}"
if [[ ! $MANTER_DIAS =~ ^[0-9]+$ ]]; then
  echo "MANTER_DIAS precisa ser um número inteiro de dias" >&2
  exit 1
fi

pasta=/backups
# Sem volume montado, o arquivo sumiria junto com o contêiner
if ! mountpoint -q "$pasta"; then
  echo "Monte um volume em $pasta (ex.: -v dashpulse-backups:$pasta)" >&2
  exit 1
fi

# A data no nome, em UTC, deixa os arquivos em ordem
arquivo="$pasta/dashpulse-$(date -u +%Y%m%d-%H%M%S).dump.gpg"
# Só ganha o nome final se tudo der certo; numa falha, o pedaço é apagado
parcial="$arquivo.parcial"
trap 'rm -f "$parcial"' EXIT

# O dump vai direto para o gpg, sem ficar aberto em disco. A senha entra pelo
# descritor 3, para não aparecer na lista de processos
pg_dump --format=custom --dbname="$DATABASE_URL" |
  gpg --batch --quiet --symmetric --cipher-algo AES256 --no-symkey-cache \
    --pinentry-mode loopback --passphrase-fd 3 --output "$parcial" 3<<<"$BACKUP_SENHA"
mv "$parcial" "$arquivo"
echo "Backup feito: $arquivo ($(du -h "$arquivo" | cut -f1))"

# Só chega aqui com um backup novo: apaga os antigos, nunca o que acabou de sair
find "$pasta" -maxdepth 1 -name 'dashpulse-*.dump.gpg' -mtime +"$MANTER_DIAS" \
  ! -path "$arquivo" -printf 'Apagado (antigo): %p\n' -delete
