#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/8ce8b74399f96b712935864e4cb555cbca94c18db6f6cc2ada6dd301d7d10ece/contract';
import endContract from '../../snapshots/8ce8b74399f96b712935864e4cb555cbca94c18db6f6cc2ada6dd301d7d10ece/contract.json' with { type: 'json' };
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

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'Cargo',
        columns: [
          col('cargaHorariaSemanal', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('descricao', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('nome', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('salarioReferencia', 'numeric(10,2)', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1', typeParams: { precision: 10, scale: 2 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Colaborador',
        columns: [
          col('ativo', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('cargoId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('cpf', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('dataAdmissao', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('nome', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('telefone', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('usuarioId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'LogAuditoria',
        columns: [
          col('acao', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('criadoEm', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('entidade', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('entidadeId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('usuarioId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Usuario',
        columns: [
          col('ativo', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('criadoEm', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('perfil', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('senhaHash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Usuario_perfil_check_3d9c4ffc',
            sql`"perfil" IN ('ADMIN', 'FINANCEIRO', 'RH', 'FUNCIONARIO', 'GESTOR')`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Cargo',
        constraint: 'Cargo_nome_key',
        columns: ['nome'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Colaborador',
        constraint: 'Colaborador_cpf_key',
        columns: ['cpf'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Colaborador',
        constraint: 'Colaborador_usuarioId_key',
        columns: ['usuarioId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Usuario',
        constraint: 'Usuario_email_key',
        columns: ['email'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Colaborador',
        index: 'Colaborador_cargoId_idx_757edd6a',
        columns: ['cargoId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Colaborador',
        foreignKey: {
          name: 'Colaborador_cargoId_fkey',
          columns: ['cargoId'],
          references: { schema: 'public', table: 'Cargo', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Colaborador',
        foreignKey: {
          name: 'Colaborador_usuarioId_fkey',
          columns: ['usuarioId'],
          references: { schema: 'public', table: 'Usuario', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
