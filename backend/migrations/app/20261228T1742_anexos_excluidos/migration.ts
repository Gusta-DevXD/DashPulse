#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/35fd8cfcd6d9c253ef9bbf52728c627734c1fe7a2977f9646217c2973ec8db78/contract';
import endContract from '../../snapshots/35fd8cfcd6d9c253ef9bbf52728c627734c1fe7a2977f9646217c2973ec8db78/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/690ff17e3cd4963365761fc615c3dfab0ff067db070f422258f5a85920ba6216/contract';
import startContract from '../../snapshots/690ff17e3cd4963365761fc615c3dfab0ff067db070f422258f5a85920ba6216/contract.json' with { type: 'json' };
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
        table: 'AnexoExcluido',
        columns: [
          col('colaboradorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('conteudo', 'bytea', { notNull: true, codecRef: { codecId: 'pg/bytea@1' } }),
          col('enviadoEm', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('enviadoPorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('exameId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('excluidoEm', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('excluidoPorId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('faltaId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('formato', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('hash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('nomeArquivo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('tamanho', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('tipo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'AnexoExcluido_tipo_check_eddb2c40',
            sql`"tipo" IN ('CONTRATO', 'DOCUMENTO', 'ATESTADO', 'ASO', 'OUTRO')`,
          ),
        ],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
