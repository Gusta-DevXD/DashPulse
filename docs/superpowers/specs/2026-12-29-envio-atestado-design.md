# Envio de atestado pelo funcionário (RF43, segunda parte)

## Contexto

O funcionário já pede férias pelo sistema, mas o atestado ainda chega por fora: o RH recebe o papel, lança a falta e anexa o arquivo. É a parte que falta do RF43.

**Resultado esperado:** a pessoa envia o arquivo e as datas, o ADMIN ou o RH aprova ou recusa com motivo, e a aprovação já faz o lançamento. A resposta aparece no Início, como nas férias.

## Caminhos considerados

- **Mesma tabela das solicitações, com uma coluna de tipo (escolhido):** aproveita a lista, o cancelamento e o aviso no Início, e serve depois para a correção de ponto. Exige separar as regras de cada tipo.
- Tabela própria: isola melhor o dado de saúde, mas duplica telas, rotas e avisos.

## Regras

```
ABERTA ──> APROVADA   lança faltas justificadas ou afastamento, na mesma transação
       ──> RECUSADA   com motivo; o arquivo continua no pedido
       ──> CANCELADA  pela própria pessoa; o arquivo vai para AnexoExcluido
```

### Envio

- **Quem:** qualquer perfil ligado a um colaborador ativo. O colaborador sai do login.
- **O quê:** um arquivo (PDF, JPEG ou PNG, até 3 MB), o primeiro e o último dia. Só dias inteiros.
- **Sem dado de saúde digitado:** não há campo de observação, diagnóstico nem CID.
- **Datas:** início entre 90 dias atrás e hoje, nunca antes da admissão. No máximo 180 dias corridos, contra erro de digitação; acima disso, o RH lança à mão.
- **Barra:** outro atestado aberto nas mesmas datas, ou mais de 5 envios em 24 horas. O limite existe porque o arquivo cancelado fica guardado e ocuparia o banco sem controle.
- **Não barra:** falta, férias ou afastamento já lançados nas datas. Quem resolve é o RH.

### Resposta

- **Quem:** ADMIN e RH. Ninguém responde ao próprio atestado.
- **Colaborador desativado:** só é possível recusar.
- **O RH escolhe o lançamento**, com a sugestão já marcada: até 15 dias corridos, faltas; mais de 15, afastamento.

| Situação nas datas | Aprovar como faltas | Aprovar como afastamento |
|---|---|---|
| Nada lançado | Cria as faltas justificadas | Cria o afastamento |
| Já há falta | Passa a justificada e mantém o motivo que tinha | A falta sai, e a auditoria guarda como era |
| Já há férias ou afastamento | `409`, e o pedido continua aberto | `409`, e o pedido continua aberto |

- **Dias que viram falta:** só os de trabalho. Com horário cadastrado, pula folgas e feriados; sem horário, pula só os feriados. Um atestado de sexta a terça não cria falta no sábado e no domingo. Se não sobrar nenhum dia e também não houver falta para justificar, responde `409` explicando.
- **Dias futuros** do atestado também viram falta. A tela de Faltas continua recusando data futura digitada à mão.
- **Motivo gravado:** "Atestado médico". GESTOR e FINANCEIRO continuam sem receber motivo.

### Avisos para o RH

Não impedem a aprovação, exceto o de férias ou afastamento:

- Enviado N dias depois do início.
- Já há N faltas lançadas nesses dias, e o que acontece com elas em cada escolha.
- Há férias ou afastamento nesses dias: ajuste antes de aprovar.
- Há marcação de ponto em N dias: a aprovação zera a carga do dia, e as horas trabalhadas viram extras.

### Arquivo

- **Quem baixa:** ADMIN, RH e a própria pessoa. Para os outros, responde `404`, como se não existisse. Todo download é auditado (`BAIXAR`).
- **Na tela da falta:** o atestado aprovado aparece entre os anexos das faltas do período, sem o botão de excluir.
- **Exclusão:** o arquivo de uma solicitação não pode ser excluído por `/api/anexos` (`409`); ele sai só no cancelamento.
- **Guarda:** nada é apagado. O prazo de guarda segue a confirmar com a empresa.

## Banco

Uma migração, só com acréscimos e sem tabela nova:

| Onde | O que entra |
|---|---|
| `Solicitacao` | `tipo` (`FERIAS` ou `ATESTADO`, padrão `FERIAS`) e `lancamento` (`FALTAS` ou `AFASTAMENTO`, vazio até a aprovação) |
| `Anexo` e `AnexoExcluido` | `solicitacaoId`, opcional |

Os pedidos que já existem ficam como `FERIAS`.

## API

| Rota | Quem | O que faz |
|---|---|---|
| `POST /api/solicitacoes/atestados?inicio=&fim=` | todos | Envia. O corpo é o arquivo; o nome vai em `X-Nome-Arquivo`, como nos anexos |
| `GET /api/solicitacoes/:id/arquivo` | dono, ADMIN, RH | Baixa o arquivo |
| `PATCH /api/solicitacoes/:id/resposta` | ADMIN, RH | Já existe. No atestado, `{ aprovada: true, lancamento }`; nas férias, `lancamento` é recusado |
| `/minhas`, `/minhas/vistas`, `/:id/cancelamento`, `GET /` | como hoje | Passam a devolver `tipo`, `lancamento` e `arquivo` (nome e tamanho, ou nulo) |

O arquivo e as datas vão na mesma chamada: não sobra arquivo sem pedido, nem pedido sem arquivo.

## Código

**Reaproveitar:**

- `conferirAusencia` e `lancarAusencia` (`backend/src/shared/database/ausencias.ts`)
- `excluirAnexos` (`backend/src/shared/database/anexos.ts`)
- `conferirPdf` (`backend/src/shared/regras/pdf.ts`), `emTransacao` e `registrarAuditoria`
- No frontend: `ResumoSolicitacao`, `RespostaSolicitacao`, `AvisosSolicitacoes`, `Confirmacao` e `baixarDaApi`

**Mover para `shared/`, sem mudar o comportamento,** porque dois módulos passam a usar: a leitura do corpo (`receber-arquivo.middleware.ts`), a conferência de nome, formato e PDF (hoje em `anexo.service.ts` e `anexo.dto.ts`) e a gravação do anexo.

**Criar:**

- `shared/regras/atestados.ts`: sugestão, dias que viram falta e avisos. Funções puras.
- `shared/database/faltas.ts`: justifica, cria ou retira as faltas de um período, com auditoria.

**Pontos que quebram se forem esquecidos:**

- A lista de documentos do colaborador traz todo anexo sem falta nem exame. Sem `solicitacaoId IS NULL`, o atestado apareceria ali como documento.
- A checagem de "outro pedido aberto" precisa comparar só pedidos do mesmo tipo.
- Saldo e avisos de férias não valem para atestado.
- Aprovar hoje sempre lança `FERIAS`: precisa decidir pelo tipo.

## Telas

**Minhas solicitações** ganha o botão "Enviar atestado" ao lado de "Pedir férias". O formulário fica em `/minhas-solicitacoes/atestado`:

```
Enviar atestado
Só para dias inteiros. Para algumas horas, como uma consulta, fale com o RH.

Primeiro dia   [ 28/12/2026 ]
Último dia     [ 30/12/2026 ]   3 dias
Arquivo        [ Escolher arquivo ]  PDF, JPEG ou PNG
               Só o RH, a administração e você veem o arquivo.

[ Enviar atestado ]  [ Voltar ]
```

**Solicitações (ADMIN e RH)** mostra o tipo em cada pedido:

```
Maria Souza                       [Atestado] [Aguardando resposta]
28/12/2026 a 30/12/2026 · 3 dias
atestado.jpg · 420 KB  [Baixar]
• Enviado 1 dia depois do início.
• Já há 1 falta lançada nesses dias.

Lançar como  (•) Faltas justificadas (sugerido)  ( ) Afastamento
[ Aprovar ]  [ Recusar ]
```

**Início:** a contagem do RH passa a falar em "solicitações", e a resposta à pessoa diz se é de férias ou de atestado.

**Foto:** toda foto é redimensionada no navegador e vira JPEG antes do envio, e não só as maiores que 3 MB. Assim a localização gravada na foto sai sempre, e o banco ocupa menos. O lado maior fica em 2.000 px, suficiente para ler um atestado. Se o navegador não conseguir abrir a imagem, vai a original, se couber em 3 MB. PDF acima de 3 MB é recusado com mensagem clara.

## Limitações

- **Atestado de horas** fica fora: o RH usa o ajuste do banco de horas.
- **Atestados seguidos** não são somados na sugestão dos 15 dias. O RH vê a lista e decide.
- **Vales:** falta aprovada com data anterior ao último corte não é descontada sozinha, e trocar falta por afastamento tira o desconto futuro. Já é assim hoje; corrige-se com ajuste no fechamento.
- **Falta futura** criada pela aprovação só pode ser excluída, não editada, até o dia chegar.
- **Depois de aprovado,** o pedido não acompanha mudanças feitas nas faltas ou no afastamento.
- **Afastamento** não tem lista de anexos: o arquivo fica em Solicitações.
- **Sem antivírus** e sem aviso por e-mail, como hoje.
- **dashpulse-web:** só atestados fictícios até a hospedagem definitiva.

## Entregas

Branch `feat/envio-atestado`. Em cada entrega, código e testes ficam numa cópia temporária, são mostrados no texto com comentários breves e só entram no projeto com aprovação. Os commits são do usuário.

| Entrega | Conteúdo | Commits sugeridos |
|---|---|---|
| A1 | Este documento e a linha do roteiro; mover a conferência de arquivos para `shared/` | `docs: desenho do envio de atestado`, `refactor: conferencia de arquivos compartilhada` |
| A2 | Migração e API | `feat: tipo e arquivo nas solicitacoes`, `feat: api do envio de atestado` |
| B | Telas | `feat: telas do envio de atestado` |
| C | Teste no Edge, documentação e publicação | `docs: envio de atestado` |

**Documentação da entrega C:** `READMEsolicitacao`, `READMEanexo`, `READMEfalta`, `READMEfuncionario`, `READMEvales`, `readmeDashPulse` e `CLAUDE.md`.

**Só com autorização:** migração no Supabase de teste (antes do merge), push, PR e exclusão da branch. Commits e PR sem menção ao Claude e sem detalhar falhas.

## Verificação

- **Regras (`npm run test:unit`):** sugestão em 15 e 16 dias, dias de trabalho com e sem horário, feriado, dias futuros e avisos.
- **Rotas (`npm run test:api`):**
  - envio: arquivo inválido, PDF recusado, datas fora do limite, sobreposição, limite de 24 horas, usuário sem colaborador ou inativo;
  - aprovação nas duas formas, com e sem falta existente, e `409` com férias;
  - duas respostas ao mesmo tempo, próprio pedido, recusa e cancelamento;
  - download pelo dono, pelo RH, por outro funcionário e pelo GESTOR, com a auditoria;
  - atestado fora da lista de documentos do colaborador;
  - pedidos de férias funcionando como antes.
- **Frontend:** `npm test`, `npm run lint` e `npm run build`.
- **Edge, com o build entregue pela API** (para valer a CSP): enviar, aprovar, recusar, cancelar e baixar, em 360 e 1280 px, nos dois temas e só com teclado.
- **Celular real, com o usuário:** foto da câmera no Android e no iPhone, conferindo a orientação e se o texto está legível.
