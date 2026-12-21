#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/3ee357de95f149cd41c224b73ce4cc9b9d1a6e640ae913d0e4b777d3c59f3bfb/contract';
import endContract from '../../snapshots/3ee357de95f149cd41c224b73ce4cc9b9d1a6e640ae913d0e4b777d3c59f3bfb/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d211b340df4bede749db7e4afbb5e184d82054b3631cfb0458fbed65ea737c96/contract';
import startContract from '../../snapshots/d211b340df4bede749db7e4afbb5e184d82054b3631cfb0458fbed65ea737c96/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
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
        table: 'AjusteHoras',
        columns: [
          col('colaboradorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('criadoEm', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('data', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('minutos', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('motivo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('tipo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'AjusteHoras_tipo_check_79cb9a0e',
            sql`"tipo" IN ('SALDO_INICIAL', 'AJUSTE')`,
          ),
        ],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Colaborador',
        column: col('controleHorasDesde', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'AjusteHoras',
        index: 'AjusteHoras_colaboradorId_data_idx_efb49939',
        columns: ['colaboradorId', 'data'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'AjusteHoras',
        index: 'AjusteHoras_colaboradorId_idx_79c061b8',
        columns: ['colaboradorId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'AjusteHoras',
        foreignKey: {
          name: 'AjusteHoras_colaboradorId_fkey',
          columns: ['colaboradorId'],
          references: { schema: 'public', table: 'Colaborador', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
