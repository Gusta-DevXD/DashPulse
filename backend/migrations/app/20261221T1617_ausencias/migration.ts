#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/b971a5e3f8af129abeff9fc02bc739d48937f8117f09010d394f13f3e63dd1c1/contract';
import startContract from '../../snapshots/b971a5e3f8af129abeff9fc02bc739d48937f8117f09010d394f13f3e63dd1c1/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ebeea502d02b8f8e8c8c2f70bc5702e1b61afa2d85b93f83ae6bb1c4f6877ccd/contract';
import endContract from '../../snapshots/ebeea502d02b8f8e8c8c2f70bc5702e1b61afa2d85b93f83ae6bb1c4f6877ccd/contract.json' with { type: 'json' };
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
        table: 'Ausencia',
        columns: [
          col('colaboradorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('fim', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('inicio', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('motivo', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('tipo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('Ausencia_tipo_check_65333963', sql`"tipo" IN ('FERIAS', 'AFASTAMENTO')`),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Ausencia',
        index: 'Ausencia_colaboradorId_idx_79c061b8',
        columns: ['colaboradorId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Ausencia',
        foreignKey: {
          name: 'Ausencia_colaboradorId_fkey',
          columns: ['colaboradorId'],
          references: { schema: 'public', table: 'Colaborador', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
