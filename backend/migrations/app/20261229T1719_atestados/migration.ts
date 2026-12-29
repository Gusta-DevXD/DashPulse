#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/6b8afe7787cedc0fc5cf341aacefbb42b6e135d98edee6f596a5515b6b733914/contract';
import startContract from '../../snapshots/6b8afe7787cedc0fc5cf341aacefbb42b6e135d98edee6f596a5515b6b733914/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/dd692b85262b1a774ab885dee48db01086820697ab6e9ff25f22bf05fd2ab352/contract';
import endContract from '../../snapshots/dd692b85262b1a774ab885dee48db01086820697ab6e9ff25f22bf05fd2ab352/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Anexo',
        column: col('solicitacaoId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'AnexoExcluido',
        column: col('solicitacaoId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Solicitacao',
        column: col('lancamento', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Solicitacao',
        column: col('tipo', 'text', {
          notNull: true,
          default: lit('FERIAS'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Solicitacao',
        constraint: 'Solicitacao_lancamento_check_270961bd',
        expression: sql`"lancamento" IN ('FALTAS', 'AFASTAMENTO')`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Solicitacao',
        constraint: 'Solicitacao_tipo_check_149d7c7a',
        expression: sql`"tipo" IN ('FERIAS', 'ATESTADO')`,
      }),
      this.createIndex({
        schema: 'public',
        table: 'Anexo',
        index: 'Anexo_solicitacaoId_idx_d9708c5e',
        columns: ['solicitacaoId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Anexo',
        foreignKey: {
          name: 'Anexo_solicitacaoId_fkey',
          columns: ['solicitacaoId'],
          references: { schema: 'public', table: 'Solicitacao', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
