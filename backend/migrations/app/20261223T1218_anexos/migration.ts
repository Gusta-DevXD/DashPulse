#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/97bd3bd697d3cbc95ce5ea8ba173874c7d9cd954a1711ffead566c10b9dc522d/contract';
import endContract from '../../snapshots/97bd3bd697d3cbc95ce5ea8ba173874c7d9cd954a1711ffead566c10b9dc522d/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/a9da44e47be71a6cdd2518033379eaecf4b3d3431416e40b962af267800a828a/contract';
import startContract from '../../snapshots/a9da44e47be71a6cdd2518033379eaecf4b3d3431416e40b962af267800a828a/contract.json' with { type: 'json' };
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
        table: 'Anexo',
        columns: [
          col('colaboradorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('conteudo', 'bytea', { notNull: true, codecRef: { codecId: 'pg/bytea@1' } }),
          col('enviadoEm', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('enviadoPorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('exameId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('faltaId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('formato', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('hash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('nomeArquivo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('tamanho', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('tipo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Anexo_tipo_check_eddb2c40',
            sql`"tipo" IN ('CONTRATO', 'DOCUMENTO', 'ATESTADO', 'ASO', 'OUTRO')`,
          ),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Anexo',
        index: 'Anexo_colaboradorId_idx_79c061b8',
        columns: ['colaboradorId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Anexo',
        index: 'Anexo_enviadoPorId_idx_a8da0367',
        columns: ['enviadoPorId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Anexo',
        index: 'Anexo_exameId_idx_5f86ea62',
        columns: ['exameId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Anexo',
        index: 'Anexo_faltaId_idx_9c635e71',
        columns: ['faltaId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Anexo',
        foreignKey: {
          name: 'Anexo_colaboradorId_fkey',
          columns: ['colaboradorId'],
          references: { schema: 'public', table: 'Colaborador', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Anexo',
        foreignKey: {
          name: 'Anexo_enviadoPorId_fkey',
          columns: ['enviadoPorId'],
          references: { schema: 'public', table: 'Usuario', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Anexo',
        foreignKey: {
          name: 'Anexo_exameId_fkey',
          columns: ['exameId'],
          references: { schema: 'public', table: 'Exame', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Anexo',
        foreignKey: {
          name: 'Anexo_faltaId_fkey',
          columns: ['faltaId'],
          references: { schema: 'public', table: 'Falta', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
