# Backup do banco

Cópia do banco inteiro num arquivo criptografado, com teste de restauração. Roda num contêiner à parte (estágio `backup` do [Dockerfile](../Dockerfile)) e só precisa da `DATABASE_URL`, então não depende da hospedagem.

> **Status:** os scripts estão prontos. O agendamento e a cópia para fora do servidor entram junto com a hospedagem. Até lá, o backup é feito à mão e fica no mesmo servidor: se ele se perder, os backups vão junto.

## Preparar

```bash
docker build --target backup -t dashpulse-backup .
```

Crie um `backup.env` fora do repositório, com os valores **sem aspas**:

| Variável | Regra |
|---|---|
| `DATABASE_URL` | O banco que vai ser copiado |
| `BACKUP_SENHA` | Criptografa os arquivos (AES-256). Use uma longa, gerada como a `JWT_SECRET` no [README](../README.md) |
| `MANTER_DIAS` | Opcional, padrão 30: apaga os backups mais velhos que isso |

**Guarde a `BACKUP_SENHA` também no cofre de senhas da empresa, fora do servidor.** Sem ela, nenhum backup abre. Se ela mudar, guarde a antiga: os arquivos já feitos continuam com ela.

## Fazer

```bash
docker run --rm --env-file backup.env -v dashpulse-backups:/backups dashpulse-backup
```

Cria `dashpulse-AAAAMMDD-HHMMSS.dump.gpg`, com o horário em UTC, no volume `dashpulse-backups`. Se algo falhar, nenhum arquivo novo aparece e os antigos ficam como estão. Os vencidos só são apagados depois de um backup que deu certo.

Para usar uma pasta do servidor no lugar do volume, troque `dashpulse-backups` pelo caminho dela. No Linux, ela precisa pertencer ao usuário do contêiner: `sudo chown 999:999 /caminho/da/pasta`.

## Testar

```bash
docker run --rm --env-file backup.env -v dashpulse-backups:/backups dashpulse-backup bash /backup/testar.sh
```

Restaura o backup mais novo num PostgreSQL temporário, dentro do próprio contêiner, sem tocar no banco de produção. Mostra quantas linhas há em cada tabela e falha se o arquivo não abrir, se a restauração der erro ou se faltar a tabela de algum `model` do `schema.prisma`.

## Restaurar

Só restaura num banco **vazio**, nunca por cima de dados. O banco antigo continua intacto, para você consultar ou apagar depois.

1. Pare a aplicação, para ninguém gravar no banco antigo: `docker stop dashpulse`
2. Escolha o arquivo:

   ```bash
   docker run --rm -v dashpulse-backups:/backups dashpulse-backup ls /backups
   ```

3. Crie um banco vazio, pelo painel da hospedagem ou com `CREATE DATABASE`.
4. Restaure, com o endereço do banco novo e o nome do arquivo:

   ```bash
   docker run --rm --env-file backup.env -e DATABASE_URL="postgresql://..." -v dashpulse-backups:/backups dashpulse-backup bash /backup/restaurar.sh dashpulse-AAAAMMDD-HHMMSS.dump.gpg
   ```

5. No banco novo, encerre as sessões. O banco volta ao momento do backup, e quem tinha saído do sistema depois dele ficaria conectado de novo:

   ```sql
   UPDATE "Usuario" SET "versaoSessao" = "versaoSessao" + 1;
   ```

6. Coloque o endereço novo no `producao.env` e no `backup.env`.
7. Rode a imagem das migrações e recrie a aplicação, com os comandos do [README](../README.md). Antes, remova o contêiner antigo com `docker rm dashpulse`: reiniciar não relê o `producao.env`.
8. Entre no sistema e confira os usuários: quem foi desativado ou trocou de senha depois do backup voltou ao que era.

Para recuperar só alguns registros, faça os passos 2 a 4 e copie o que falta a partir do banco novo, sem parar a aplicação.

## Limitações

- O que foi digitado depois do último backup se perde.
- O `producao.env` e o `backup.env` não entram no backup. Guarde uma cópia no cofre.
- Nada avisa quando um backup falha. Os scripts terminam com erro, e o agendamento vai precisar usar isso.
- Dados apagados do sistema continuam nos backups até eles vencerem, o que importa para a LGPD.
- Depois de uma migração que cria tabela, reconstrua a imagem e faça um backup novo. A lista de tabelas que o teste cobra é copiada do `schema.prisma` na construção, e um backup anterior à tabela é recusado.
- O `pg_dump` não pode ser mais antigo que o servidor. Para outra versão do PostgreSQL: `docker build --build-arg PG_VERSAO=17 --target backup -t dashpulse-backup .`
- Se a hospedagem criar tabelas próprias no banco novo, ele não conta como vazio e a restauração é recusada.

No Git Bash do Windows, rode antes `export MSYS_NO_PATHCONV=1`, senão ele altera os caminhos dos comandos.
