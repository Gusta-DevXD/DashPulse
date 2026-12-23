#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/15b62448abf93ec1f9868ae95d7066bb103dc5f401ca509b0c96c563c523a578/contract';
import endContract from '../../snapshots/15b62448abf93ec1f9868ae95d7066bb103dc5f401ca509b0c96c563c523a578/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/97bd3bd697d3cbc95ce5ea8ba173874c7d9cd954a1711ffead566c10b9dc522d/contract';
import startContract from '../../snapshots/97bd3bd697d3cbc95ce5ea8ba173874c7d9cd954a1711ffead566c10b9dc522d/contract.json' with { type: 'json' };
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
        table: 'FechamentoVale',
        columns: [
          col('faltasAte', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('faltasDe', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('fechadoEm', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('fechadoPorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('mes', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'ItemVale',
        columns: [
          col('ajuste', 'numeric(10,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 10, scale: 2 } },
          }),
          col('ajusteMotivo', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('base', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('colaboradorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('dias', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('faltas', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('fechamentoId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('pagoEm', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('tipoNome', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('total', 'numeric(10,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 10, scale: 2 } },
          }),
          col('valeId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('valor', 'numeric(10,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 10, scale: 2 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('ItemVale_base_check_6056bfd0', sql`"base" IN ('DIARIO', 'MENSAL')`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'TipoVale',
        columns: [
          col('ativo', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('base', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('descontaFaltas', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('nome', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('valorPadrao', 'numeric(10,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 10, scale: 2 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('TipoVale_base_check_6056bfd0', sql`"base" IN ('DIARIO', 'MENSAL')`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'ValeColaborador',
        columns: [
          col('colaboradorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('fim', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('inicio', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('tipoId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('valor', 'numeric(10,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 10, scale: 2 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'FechamentoVale',
        constraint: 'FechamentoVale_mes_key',
        columns: ['mes'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ItemVale',
        constraint: 'ItemVale_fechamentoId_valeId_key',
        columns: ['fechamentoId', 'valeId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'TipoVale',
        constraint: 'TipoVale_nome_key',
        columns: ['nome'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'FechamentoVale',
        index: 'FechamentoVale_fechadoPorId_idx_7fa2cc1c',
        columns: ['fechadoPorId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ItemVale',
        index: 'ItemVale_colaboradorId_idx_79c061b8',
        columns: ['colaboradorId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ItemVale',
        index: 'ItemVale_fechamentoId_idx_b3850b40',
        columns: ['fechamentoId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ItemVale',
        index: 'ItemVale_valeId_idx_c84858b1',
        columns: ['valeId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ValeColaborador',
        index: 'ValeColaborador_colaboradorId_idx_79c061b8',
        columns: ['colaboradorId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ValeColaborador',
        index: 'ValeColaborador_tipoId_idx_fa9c4b6d',
        columns: ['tipoId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'FechamentoVale',
        foreignKey: {
          name: 'FechamentoVale_fechadoPorId_fkey',
          columns: ['fechadoPorId'],
          references: { schema: 'public', table: 'Usuario', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ItemVale',
        foreignKey: {
          name: 'ItemVale_colaboradorId_fkey',
          columns: ['colaboradorId'],
          references: { schema: 'public', table: 'Colaborador', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ItemVale',
        foreignKey: {
          name: 'ItemVale_fechamentoId_fkey',
          columns: ['fechamentoId'],
          references: { schema: 'public', table: 'FechamentoVale', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ItemVale',
        foreignKey: {
          name: 'ItemVale_valeId_fkey',
          columns: ['valeId'],
          references: { schema: 'public', table: 'ValeColaborador', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ValeColaborador',
        foreignKey: {
          name: 'ValeColaborador_colaboradorId_fkey',
          columns: ['colaboradorId'],
          references: { schema: 'public', table: 'Colaborador', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ValeColaborador',
        foreignKey: {
          name: 'ValeColaborador_tipoId_fkey',
          columns: ['tipoId'],
          references: { schema: 'public', table: 'TipoVale', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
