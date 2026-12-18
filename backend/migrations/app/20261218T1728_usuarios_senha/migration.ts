#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/1f3e16b4aa6e0a2558ad43ec45859841161a91eca4071f5db5cebc69929d378e/contract';
import endContract from '../../snapshots/1f3e16b4aa6e0a2558ad43ec45859841161a91eca4071f5db5cebc69929d378e/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/67846a7f3a0a4acfe5ae6ec47b5a495f1f40c098dbe2100f9a60d57d2ea1fc13/contract';
import startContract from '../../snapshots/67846a7f3a0a4acfe5ae6ec47b5a495f1f40c098dbe2100f9a60d57d2ea1fc13/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'TokenSenha',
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
          col('usuarioId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.dropNotNull({ schema: 'public', table: 'Usuario', column: 'senhaHash' }),
      this.addUnique({
        schema: 'public',
        table: 'TokenSenha',
        constraint: 'TokenSenha_tokenHash_key',
        columns: ['tokenHash'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'TokenSenha',
        index: 'TokenSenha_usuarioId_idx_5f01c7d6',
        columns: ['usuarioId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'TokenSenha',
        foreignKey: {
          name: 'TokenSenha_usuarioId_fkey',
          columns: ['usuarioId'],
          references: { schema: 'public', table: 'Usuario', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
