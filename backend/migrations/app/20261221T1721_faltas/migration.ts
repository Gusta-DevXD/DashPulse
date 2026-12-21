#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/ebeea502d02b8f8e8c8c2f70bc5702e1b61afa2d85b93f83ae6bb1c4f6877ccd/contract';
import startContract from '../../snapshots/ebeea502d02b8f8e8c8c2f70bc5702e1b61afa2d85b93f83ae6bb1c4f6877ccd/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/fb204c9434318172c4aba327b9deb05dd7dbcfccbbc3955a55d9a969253a2982/contract';
import endContract from '../../snapshots/fb204c9434318172c4aba327b9deb05dd7dbcfccbbc3955a55d9a969253a2982/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Falta',
        columns: [
          col('colaboradorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('data', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('justificada', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('motivo', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Falta',
        constraint: 'Falta_colaboradorId_data_key',
        columns: ['colaboradorId', 'data'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Falta',
        index: 'Falta_colaboradorId_idx_79c061b8',
        columns: ['colaboradorId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Falta',
        foreignKey: {
          name: 'Falta_colaboradorId_fkey',
          columns: ['colaboradorId'],
          references: { schema: 'public', table: 'Colaborador', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
