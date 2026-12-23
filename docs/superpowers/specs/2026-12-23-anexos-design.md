# Anexos: documentos do colaborador, comprovante da falta e ASO (RF14, RF28, passo 7)

## Contexto

Passo 7 do roteiro: guardar arquivos no sistema, com as regras da LGPD para dado de saúde. Proposta aprovada pelo usuário em 23/12/2026.

Hoje a API não recebe arquivos (a importação de colaboradores lê o CSV no navegador e manda JSON) e o `express.json()` usa o limite padrão de 100 KB. A hospedagem definitiva não foi decidida: o teste na Vercel não tem disco e corta requisições acima de 4,5 MB; no Docker há disco, mas o backup cobre só o banco.

## Decisões

- **O que entra:** contrato e documentos do colaborador (RF14), comprovante da falta (RF28) e o ASO do exame.
- **Quem acessa:** só ADMIN e RH, em todos os anexos. Atestado e ASO são dado de saúde; contrato e documentos têm CPF e salário. O GESTOR continua vendo a lista de faltas, sem os anexos (como já acontece com o motivo). O FUNCIONARIO fica para o RF42.
- **Onde ficam: no PostgreSQL**, numa tabela `Anexo` (coluna `Bytes`). Funciona igual na Vercel e no Docker, entra no backup sem mudança e grava na mesma transação da auditoria. Custo: o tamanho do banco (o Supabase Free tem 500 MB).
- **Envio:** corpo bruto (`express.raw`) só na rota de envio, sem biblioteca nova e sem base64. PDF, JPEG ou PNG, até 3 MB (abaixo do corte da Vercel). A API confere os primeiros bytes do arquivo, não só o `Content-Type`. Até 10 anexos por registro.
- **Sem edição:** para trocar um arquivo, exclui e envia de novo.
- **Excluir falta ou exame apaga os anexos dele** na mesma transação, com auditoria. Colaborador não é excluído (só inativado), então os anexos dele ficam.
- **Auditoria (RF05):** envio e exclusão, com nome, tamanho e hash, nunca o conteúdo. **Exceção à regra "leituras não são auditadas": cada download é registrado** (a LGPD pede saber quem acessou dado de saúde).
- **Download sempre como arquivo baixado** (`Content-Disposition: attachment`), com `X-Content-Type-Options: nosniff` e `Cache-Control: no-store`. O navegador baixa pelo `chamarApi` (o token fica só na memória), então a CSP não muda.

## Fora desta entrega

Prazo de guarda e exclusão automática, versões do mesmo arquivo, pré-visualização na tela, compressão de foto do celular (acima de 3 MB é recusada com mensagem clara), anexo em afastamento (cabe na mesma tabela depois).

## Fluxo de trabalho

Branch `feat/anexos` a partir da `main`. Uma etapa por vez: mostrar o código na resposta antes de aplicar, comentários breves em pt-BR, o usuário faz os commits, sem menção ao Claude.

## Etapas

### 0. Documento e roteiro
- Este arquivo.
- `docs/readmeDashPulse.md`: passo 7 em andamento, com o ASO.

### 1. Banco
`backend/prisma/schema.prisma`:
- `enum TipoAnexo { CONTRATO DOCUMENTO ATESTADO ASO OUTRO }`.
- `Anexo`: id, colaboradorId → Colaborador (obrigatório), faltaId? → Falta, exameId? → Exame, tipo, nomeArquivo, formato (`application/pdf`, `image/jpeg`, `image/png`), tamanho (Int, bytes), hash (SHA-256 em hex), conteudo (Bytes), enviadoPorId → Usuario, enviadoEm; índices em colaboradorId, faltaId e exameId.
- Relações de volta em `Colaborador`, `Falta`, `Exame` e `Usuario`. Sem `@@map` (o `backup/testar.sh` confere os nomes dos models).
- `npm run prisma:generate`, `npx prisma migration plan --name anexos`, `npm run prisma:migrate` (rodar de `C:\`).
- No Supabase de teste, a migração pode exigir desligar de novo o gatilho `ensure_rls`.

### 2. Módulo `anexo` (backend), com modelo no `cargo`
Rotas em `/api/anexos`, todas com `autenticar` + `autorizar("ADMIN", "RH")`:
- `GET /?colaboradorId=` (ou `faltaId=` / `exameId=`): lista sem o conteúdo. Por colaborador, traz só os anexos do próprio colaborador (sem falta nem exame).
- `POST /?colaboradorId=&tipo=` (ou `faltaId=` / `exameId=`): corpo bruto, `Content-Type` do arquivo, nome em `X-Nome-Arquivo` (codificado com `encodeURIComponent`). Na falta, o tipo é ATESTADO; no exame, ASO; no colaborador, CONTRATO, DOCUMENTO ou OUTRO. O `colaboradorId` da falta e do exame vem do próprio registro.
- `GET /:id/arquivo`: o arquivo, com os cabeçalhos acima, e a auditoria do download.
- `DELETE /:id`.
- Erros: 413 `ARQUIVO_GRANDE`, 415 `FORMATO_INVALIDO` (inclui bytes que não batem com o formato), 404 do registro de destino, 409 `LIMITE_ANEXOS`.
- `falta` e `exame`: a exclusão apaga os anexos na mesma transação e registra cada um na auditoria.
- Testes: unitários (conferência dos bytes, nome do arquivo, limites) e de rota (perfis, GESTOR barrado, formatos, tamanho, cascata, auditoria do envio, da exclusão e do download).

### 3. Telas (frontend)
- `frontend/src/api/anexos.ts`: enviar (corpo bruto pelo `chamarApi`), listar, baixar (blob + link temporário) e excluir.
- `frontend/src/components/Anexos.tsx`: lista (nome, tipo, tamanho, data), enviar, baixar, excluir, com `Campo` e mensagens da API (RF44). A checagem de formato e tamanho antes do envio fica num arquivo próprio, com teste em `frontend/test/`.
- Nas telas de edição de `ColaboradorForm`, `FaltaForm` e `ExameForm`, só para ADMIN e RH. Em registro novo, aparece depois de salvar.

### 4. Fechamento
- Teste no Edge (playwright-core numa pasta temporária, API 3334 e Vite 5174): envio, download e exclusão nas 3 telas; GESTOR sem anexos na falta; 360 px, teclado, leitor de tela.
- `docs/READMEanexo.md`; limitações atualizadas em `READMEfalta.md`, `READMEexame.md` e `READMEcolaborador.md`; `CLAUDE.md` (módulo `anexo`, lista de docs, exceção da auditoria de download, a API passa a receber arquivo nessa rota); `README.md`; `readmeDashPulse.md` (RF14 e RF28 concluídos); `READMEvercel.md` (16 tabelas, limite de 500 MB).
- Migração no Supabase de teste antes do merge, PR `feat/anexos` → `main`, conferência no ar.

## Verificação

- Backend: `npx tsc --noEmit`, `npx tsc -p test`, `npm test`.
- Frontend: `npm run lint`, `npm test`, `npm run build`.
