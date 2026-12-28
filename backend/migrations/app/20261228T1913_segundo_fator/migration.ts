#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/35fd8cfcd6d9c253ef9bbf52728c627734c1fe7a2977f9646217c2973ec8db78/contract';
import startContract from '../../snapshots/35fd8cfcd6d9c253ef9bbf52728c627734c1fe7a2977f9646217c2973ec8db78/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/6b8afe7787cedc0fc5cf341aacefbb42b6e135d98edee6f596a5515b6b733914/contract';
import endContract from '../../snapshots/6b8afe7787cedc0fc5cf341aacefbb42b6e135d98edee6f596a5515b6b733914/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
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
        table: 'AparelhoLembrado',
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
      this.createTable({
        schema: 'public',
        table: 'CodigoLogin',
        columns: [
          col('codigoHash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('criadoEm', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('desafioHash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('expiraEm', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('tentativas', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('usuarioId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('versaoSessao', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Usuario',
        column: col('pedirCodigo', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'AparelhoLembrado',
        constraint: 'AparelhoLembrado_tokenHash_key',
        columns: ['tokenHash'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'CodigoLogin',
        constraint: 'CodigoLogin_desafioHash_key',
        columns: ['desafioHash'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AparelhoLembrado',
        index: 'AparelhoLembrado_usuarioId_idx_5f01c7d6',
        columns: ['usuarioId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CodigoLogin',
        index: 'CodigoLogin_usuarioId_idx_5f01c7d6',
        columns: ['usuarioId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AparelhoLembrado',
        foreignKey: {
          name: 'AparelhoLembrado_usuarioId_fkey',
          columns: ['usuarioId'],
          references: { schema: 'public', table: 'Usuario', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'CodigoLogin',
        foreignKey: {
          name: 'CodigoLogin_usuarioId_fkey',
          columns: ['usuarioId'],
          references: { schema: 'public', table: 'Usuario', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
