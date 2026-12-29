# Anexos

Contrato e documentos do colaborador (RF14), comprovante da falta (RF28) e ASO do exame. O porquê de cada escolha está na [especificação](superpowers/specs/2026-12-23-anexos-design.md).

> **Status:** implementado. Migração `20261223T1218_anexos`, que cria a tabela `Anexo`. Os arquivos ficam no próprio PostgreSQL.

## Rotas e permissões

| Rota | Respostas |
|---|---|
| `GET /api/anexos?colaboradorId=` (ou `faltaId=`, `exameId=`) | 200, 400 |
| `POST /api/anexos?colaboradorId=&tipo=` (ou `faltaId=`, `exameId=`) | 201, 400, 404, 409, 413, 415 |
| `GET /api/anexos/:id/arquivo` | 200, 400, 404 |
| `DELETE /api/anexos/:id` | 200, 400, 404, 409 |

Só ADMIN e RH. Sem token a resposta é `401`; os outros perfis recebem `403`.

- Informe um só dono. Por colaborador, a lista traz só os documentos dele, sem os arquivos de faltas, exames e solicitações.
- O atestado que a própria pessoa envia usa outra rota, com as mesmas regras de arquivo (`READMEsolicitacao.md`). Aprovado como faltas, ele aparece na lista de cada falta do período e não conta no limite de 10. Excluí-lo por aqui responde `409 ANEXO_DE_SOLICITACAO`.
- A lista vem do mais recente para o mais antigo, sem o conteúdo dos arquivos.

## Envio

O corpo é o próprio arquivo, sem multipart nem base64. O nome vai no cabeçalho `X-Nome-Arquivo`, codificado com `encodeURIComponent`.

```bash
curl -X POST "http://localhost:3333/api/anexos?colaboradorId=3&tipo=CONTRATO" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/pdf" \
  -H "X-Nome-Arquivo: contrato.pdf" \
  --data-binary @contrato.pdf
```

| Regra | Recusa |
|---|---|
| Até 3 MB | `413 ARQUIVO_GRANDE` |
| PDF, JPEG ou PNG; os primeiros bytes, o `Content-Type` e a extensão têm de combinar | `415 FORMATO_INVALIDO` |
| PDF sem script, formulário XFA, arquivo embutido, abertura de programa ou envio de dados, e sem senha ou restrição | `415 PDF_RECUSADO` |
| Arquivo não vazio | `400 ARQUIVO_VAZIO` |
| Nome com até 150 caracteres, sem barra nem caractere de controle | `400 VALIDACAO_INVALIDA` |
| Tipo: no colaborador, obrigatório (`CONTRATO`, `DOCUMENTO` ou `OUTRO`); na falta (`ATESTADO`) e no exame (`ASO`), a API define | `400 VALIDACAO_INVALIDA` |
| Até 10 anexos por registro | `409 LIMITE_ANEXOS` |
| Colaborador, falta ou exame existente | `404 DESTINO_NAO_ENCONTRADO` |

## O que acontece com o registro

- Excluir uma falta ou um exame exclui os anexos dele, na mesma transação.
- O arquivo excluído sai da tela e da API, mas fica guardado na tabela `AnexoExcluido`, com quem excluiu e quando. Não há tela para vê-lo: a consulta é direto no banco.
- Trocar o colaborador de uma falta ou de um exame leva os anexos junto.
- Colaborador não é excluído: os documentos continuam, mesmo desativado.
- Não há edição: para trocar um arquivo, exclua e envie de novo.

## Auditoria (LGPD)

No `LogAuditoria`, com a entidade `Anexo`: `CRIAR` (nome, tipo, tamanho e hash), `EXCLUIR` (o registro anterior), `EDITAR` (troca de colaborador) e `BAIXAR`. O download é a única leitura auditada do sistema; se o registro falhar, o arquivo não sai. O conteúdo nunca vai para o log.

O arquivo é sempre baixado, nunca aberto na página (`Content-Disposition: attachment`), com `nosniff` e `no-store`.

## Telas

Na edição de colaborador (**Documentos**), falta (**Comprovante**) e exame (**ASO**). Num registro novo, o bloco aparece ao abrir o registro de novo pela lista. O envio é imediato, separado do botão Salvar.

## Limitações conhecidas

- **Sem antivírus:** a API recusa PDF com conteúdo ativo (`shared/regras/pdf.ts`), mas não reconhece vírus nem arquivo feito para explorar uma falha do leitor. Imagens são conferidas só pelo começo. Mantenha o leitor de PDF atualizado.
- Arquivos enviados antes desta conferência não foram verificados.
- Sem prazo de guarda nem exclusão automática: o histórico e os arquivos excluídos ficam guardados. Antes de usar dados reais, a empresa precisa confirmar o prazo legal (LGPD).
- Um arquivo enviado por engano também fica guardado depois de excluído.
- Os arquivos aumentam o banco e o backup.
- Foto acima de 3 MB é recusada nestas telas. Só o envio de atestado pela própria pessoa reduz a foto.
- Sem pré-visualização, versões do mesmo arquivo nem anexo em férias e afastamentos.
- As listas de faltas e de exames não mostram quais registros têm arquivo.
- Não há tela para ver quem baixou: a consulta é no banco.

## Testes

`backend/test/unit/pdf.test.ts`, `backend/test/unit/anexo.service.test.ts`, `backend/test/api/anexo.test.ts` e `frontend/test/anexoForm.test.ts`.
