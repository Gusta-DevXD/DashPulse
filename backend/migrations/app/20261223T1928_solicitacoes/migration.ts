#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/15b62448abf93ec1f9868ae95d7066bb103dc5f401ca509b0c96c563c523a578/contract';
import startContract from '../../snapshots/15b62448abf93ec1f9868ae95d7066bb103dc5f401ca509b0c96c563c523a578/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/6bc8482ab64633e4084acc1d4eaaa9f466b6c321bd9d8418b740de4d26b81eec/contract';
import endContract from '../../snapshots/6bc8482ab64633e4084acc1d4eaaa9f466b6c321bd9d8418b740de4d26b81eec/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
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
        table: 'Solicitacao',
        columns: [
          col('colaboradorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('criadaEm', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('fim', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('inicio', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('motivoRecusa', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('observacao', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('respondidaEm', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('respondidaPorId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('ABERTA'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('vistaEm', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Solicitacao_status_check_ab0d810b',
            sql`"status" IN ('ABERTA', 'APROVADA', 'RECUSADA', 'CANCELADA')`,
          ),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Solicitacao',
        index: 'Solicitacao_colaboradorId_idx_79c061b8',
        columns: ['colaboradorId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Solicitacao',
        index: 'Solicitacao_respondidaPorId_idx_e602ea93',
        columns: ['respondidaPorId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Solicitacao',
        foreignKey: {
          name: 'Solicitacao_colaboradorId_fkey',
          columns: ['colaboradorId'],
          references: { schema: 'public', table: 'Colaborador', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Solicitacao',
        foreignKey: {
          name: 'Solicitacao_respondidaPorId_fkey',
          columns: ['respondidaPorId'],
          references: { schema: 'public', table: 'Usuario', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
