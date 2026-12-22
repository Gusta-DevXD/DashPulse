#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/3ee357de95f149cd41c224b73ce4cc9b9d1a6e640ae913d0e4b777d3c59f3bfb/contract';
import startContract from '../../snapshots/3ee357de95f149cd41c224b73ce4cc9b9d1a6e640ae913d0e4b777d3c59f3bfb/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/a9da44e47be71a6cdd2518033379eaecf4b3d3431416e40b962af267800a828a/contract';
import endContract from '../../snapshots/a9da44e47be71a6cdd2518033379eaecf4b3d3431416e40b962af267800a828a/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Evento',
        columns: [
          col('criadoEm', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('criadoPorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('data', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('descricao', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('horaFim', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('horaInicio', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('local', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('titulo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'EventoParticipante',
        columns: [
          col('eventoId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('usuarioId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'EventoParticipante',
        constraint: 'EventoParticipante_eventoId_usuarioId_key',
        columns: ['eventoId', 'usuarioId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Evento',
        index: 'Evento_criadoPorId_idx_b3526585',
        columns: ['criadoPorId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Evento',
        index: 'Evento_data_idx_45c4cf84',
        columns: ['data'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'EventoParticipante',
        index: 'EventoParticipante_eventoId_idx_58f6b36b',
        columns: ['eventoId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'EventoParticipante',
        index: 'EventoParticipante_usuarioId_idx_5f01c7d6',
        columns: ['usuarioId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Evento',
        foreignKey: {
          name: 'Evento_criadoPorId_fkey',
          columns: ['criadoPorId'],
          references: { schema: 'public', table: 'Usuario', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'EventoParticipante',
        foreignKey: {
          name: 'EventoParticipante_eventoId_fkey',
          columns: ['eventoId'],
          references: { schema: 'public', table: 'Evento', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'EventoParticipante',
        foreignKey: {
          name: 'EventoParticipante_usuarioId_fkey',
          columns: ['usuarioId'],
          references: { schema: 'public', table: 'Usuario', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
