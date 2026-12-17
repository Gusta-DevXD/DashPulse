# Issue tracker: GitHub

As tarefas (issues) e especificações deste repositório ficam no GitHub Issues. Use a CLI `gh` para todas as operações.

> O `gh` precisa estar instalado e autenticado: `winget install GitHub.cli` e depois `gh auth login`.
> O repositório é público, então as issues também são.

## Convenções

- **Criar uma issue**: `gh issue create --title "..." --body "..."`. Para corpo com várias linhas, use heredoc.
- **Ler uma issue**: `gh issue view <numero> --json number,title,body,labels,comments`.
- **Listar issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'`, com os filtros `--label` e `--state` que fizerem sentido.
- **Tornar uma issue sub-issue de outra**: `gh issue create --parent <pai> ...`, ou depois `gh issue edit <pai> --add-sub-issue <filha>` (`gh` 2.94+). Em versões antigas: `gh api --method POST repos/<dono>/<repo>/issues/<pai>/sub_issues -F sub_issue_id=<id-de-banco-da-filha>` (id de banco, como em **Bloqueios**). Sem sub-issues, escreva `Parte de #<pai>` no topo do corpo da filha.
- **Comentar**: `gh issue comment <numero> --body "..."`
- **Adicionar / remover etiquetas**: `gh issue edit <numero> --add-label "..."` / `--remove-label "..."`
- **Fechar**: `gh issue close <numero> --comment "..."`

O repositório é identificado pelo `git remote -v`; o `gh` faz isso sozinho dentro do clone.

## Pull requests na triagem

**PRs as a request surface: no.** _(Os PRs externos não entram na triagem. Mude para `yes` se o repositório passar a tratar PRs de fora como pedidos; o `/triage` lê essa marcação.)_

Quando for `yes`, os PRs seguem as mesmas etiquetas e estados das issues, com os comandos `gh pr`:

- **Ler um PR**: `gh pr view <numero> --comments` e `gh pr diff <numero>` para o diff.
- **Listar PRs externos**: `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comentar / etiquetar / fechar**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

Issues e PRs usam a mesma numeração no GitHub. Um `#42` pode ser qualquer um dos dois: tente `gh pr view 42` e, se falhar, `gh issue view 42`.

## Quando uma skill disser "publish to the issue tracker"

Crie uma issue no GitHub.

## Quando uma skill disser "fetch the relevant ticket"

Leia como em **Ler uma issue**, acima.

## Operações do Wayfinder (`/wayfinder`)

O **mapa** é uma issue única, e as tarefas são issues **filhas** dele.

- **Mapa**: issue com a etiqueta `wayfinder:map`, contendo no corpo Notes / Decisions-so-far / Fog. `gh issue create --label wayfinder:map`.
- **Tarefa filha**: issue ligada ao mapa como sub-issue (veja **Tornar uma issue sub-issue de outra**). Sem sub-issues, inclua a filha numa lista de tarefas no corpo do mapa e escreva `Parte de #<mapa>` no topo dela. Etiquetas: `wayfinder:<tipo>` (`research`/`prototype`/`grilling`/`task`). Quando alguém assume a tarefa, ela é atribuída a essa pessoa.
- **Bloqueios**: use as dependências nativas do GitHub. Para criar: `gh api --method POST repos/<dono>/<repo>/issues/<filha>/dependencies/blocked_by -F issue_id=<id-de-banco-da-bloqueadora>`. O id de banco vem de `gh api repos/<dono>/<repo>/issues/<n> --jq .id` (não é o `#numero` nem o `node_id`). O campo `issue_dependencies_summary.blocked_by` conta só os bloqueios abertos. Sem dependências nativas, escreva `Blocked by: #<n>, #<n>` no topo da filha. A tarefa fica liberada quando todas as bloqueadoras forem fechadas.
- **Próximas tarefas**: liste as filhas abertas do mapa (`gh issue list --state open`), descarte as que têm bloqueio aberto ou responsável, e siga a ordem do mapa.
- **Assumir**: `gh issue edit <n> --add-assignee @me`, a primeira escrita da sessão.
- **Resolver**: `gh issue comment <n> --body "<resposta>"`, depois `gh issue close <n>` e, por fim, acrescente um resumo com link em Decisions-so-far no mapa.
