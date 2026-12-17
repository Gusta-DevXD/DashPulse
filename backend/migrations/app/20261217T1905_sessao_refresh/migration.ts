#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/2948465520a8e126eda6f2a92ad3b7236d6310dd98530793c720d3b9597ff6b1/contract';
import startContract from '../../snapshots/2948465520a8e126eda6f2a92ad3b7236d6310dd98530793c720d3b9597ff6b1/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/67846a7f3a0a4acfe5ae6ec47b5a495f1f40c098dbe2100f9a60d57d2ea1fc13/contract';
import endContract from '../../snapshots/67846a7f3a0a4acfe5ae6ec47b5a495f1f40c098dbe2100f9a60d57d2ea1fc13/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'SessaoRefresh',
        columns: [
          col('criadoEm', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('expiraEm', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('tokenHash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('usadoEm', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('usuarioId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('versaoSessao', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'SessaoRefresh',
        constraint: 'SessaoRefresh_tokenHash_key',
        columns: ['tokenHash'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SessaoRefresh',
        index: 'SessaoRefresh_usuarioId_idx_5f01c7d6',
        columns: ['usuarioId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SessaoRefresh',
        foreignKey: {
          name: 'SessaoRefresh_usuarioId_fkey',
          columns: ['usuarioId'],
          references: { schema: 'public', table: 'Usuario', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
