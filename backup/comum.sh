# Funções usadas pelo testar.sh e pelo restaurar.sh

# Descriptografa um backup e manda para a saída padrão
abrir() {
  gpg --batch --quiet --decrypt --no-symkey-cache \
    --pinentry-mode loopback --passphrase-fd 3 "$1" 3<<<"$BACKUP_SENHA"
}

# Lê o arquivo inteiro: senha errada ou arquivo estragado aparecem aqui,
# antes de qualquer banco ser tocado
conferir() {
  if ! abrir "$1" >/dev/null; then
    echo "Senha errada ou arquivo corrompido: $1" >&2
    exit 1
  fi
}

# Mostra cada tabela do banco com a quantidade de linhas
contar() {
  psql -X -q -At -F ' ' -v ON_ERROR_STOP=1 --dbname="$1" <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I.%I', schemaname || '.' || tablename, schemaname, tablename)
FROM pg_tables
WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
ORDER BY schemaname, tablename \gexec
SQL
}
