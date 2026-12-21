#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/1f3e16b4aa6e0a2558ad43ec45859841161a91eca4071f5db5cebc69929d378e/contract';
import startContract from '../../snapshots/1f3e16b4aa6e0a2558ad43ec45859841161a91eca4071f5db5cebc69929d378e/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/b971a5e3f8af129abeff9fc02bc739d48937f8117f09010d394f13f3e63dd1c1/contract';
import endContract from '../../snapshots/b971a5e3f8af129abeff9fc02bc739d48937f8117f09010d394f13f3e63dd1c1/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Exame',
        columns: [
          col('colaboradorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('dataRealizacao', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('dataVencimento', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('observacao', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('tipo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Exame_tipo_check_e7e67dbd',
            sql`"tipo" IN ('ADMISSIONAL', 'PERIODICO', 'RETORNO_TRABALHO', 'MUDANCA_FUNCAO', 'DEMISSIONAL')`,
          ),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Exame',
        index: 'Exame_colaboradorId_idx_79c061b8',
        columns: ['colaboradorId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Exame',
        foreignKey: {
          name: 'Exame_colaboradorId_fkey',
          columns: ['colaboradorId'],
          references: { schema: 'public', table: 'Colaborador', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
