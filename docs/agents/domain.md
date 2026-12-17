# Documentação de domínio

Como as skills de engenharia devem usar a documentação de domínio ao explorar o código.

## Antes de explorar, leia

- **`GLOSSARY.md`** na raiz do repositório
- **`docs/adr/`**: leia os ADRs (registros de decisão) da área em que for trabalhar

Se esses arquivos não existirem, **siga em frente sem avisar** e sem sugerir criá-los. O `/domain-modeling` (usado pelo `/grill-with-docs` e pelo `/improve-codebase-architecture`) cria quando um termo ou decisão é realmente definido.

Os requisitos do sistema estão em `docs/readmeDashPulse.md`.

## Estrutura de arquivos

O repositório tem um contexto único:

```
/
├── GLOSSARY.md
├── docs/adr/
│   └── 0001-exemplo-de-decisao.md
├── backend/
└── frontend/
```

## Use o vocabulário do glossário

Ao nomear um conceito do domínio (título de issue, proposta de refatoração, hipótese, nome de teste), use o termo definido no `GLOSSARY.md`, sem trocar por sinônimos que ele manda evitar.

Se o conceito não estiver no glossário, é um sinal: ou o termo não faz parte do projeto (reconsidere) ou há uma lacuna de verdade (anote para o `/domain-modeling`).

## Aponte conflitos com ADRs

Se a sua proposta contrariar um ADR, diga isso claramente em vez de ignorar a decisão:

> _Contraria o ADR-0007, mas vale reabrir porque…_
