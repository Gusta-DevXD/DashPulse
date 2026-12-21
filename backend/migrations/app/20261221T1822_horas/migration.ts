#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/d211b340df4bede749db7e4afbb5e184d82054b3631cfb0458fbed65ea737c96/contract';
import endContract from '../../snapshots/d211b340df4bede749db7e4afbb5e184d82054b3631cfb0458fbed65ea737c96/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/fb204c9434318172c4aba327b9deb05dd7dbcfccbbc3955a55d9a969253a2982/contract';
import startContract from '../../snapshots/fb204c9434318172c4aba327b9deb05dd7dbcfccbbc3955a55d9a969253a2982/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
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
        table: 'Feriado',
        columns: [
          col('data', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('nome', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Horario',
        columns: [
          col('domingo', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('nome', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('quarta', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('quinta', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('sabado', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('segunda', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('sexta', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('terca', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Marcacao',
        columns: [
          col('colaboradorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('data', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('hora', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('origem', 'text', {
            notNull: true,
            default: lit('MANUAL'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('Marcacao_origem_check_25b386e5', sql`"origem" IN ('MANUAL', 'RELOGIO')`),
        ],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Colaborador',
        column: col('horarioId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'Feriado',
        constraint: 'Feriado_data_key',
        columns: ['data'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Horario',
        constraint: 'Horario_nome_key',
        columns: ['nome'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Marcacao',
        constraint: 'Marcacao_colaboradorId_data_hora_key',
        columns: ['colaboradorId', 'data', 'hora'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Colaborador',
        index: 'Colaborador_horarioId_idx_c9e4c1b4',
        columns: ['horarioId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Marcacao',
        index: 'Marcacao_colaboradorId_idx_79c061b8',
        columns: ['colaboradorId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Colaborador',
        foreignKey: {
          name: 'Colaborador_horarioId_fkey',
          columns: ['horarioId'],
          references: { schema: 'public', table: 'Horario', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Marcacao',
        foreignKey: {
          name: 'Marcacao_colaboradorId_fkey',
          columns: ['colaboradorId'],
          references: { schema: 'public', table: 'Colaborador', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
