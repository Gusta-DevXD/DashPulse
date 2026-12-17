#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/2d973beb7fed11fe96af113b36c207ef62280e588b41f619c8d678c79b7e1a65/contract';
import endContract from '../../snapshots/2d973beb7fed11fe96af113b36c207ef62280e588b41f619c8d678c79b7e1a65/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/8ce8b74399f96b712935864e4cb555cbca94c18db6f6cc2ada6dd301d7d10ece/contract';
import startContract from '../../snapshots/8ce8b74399f96b712935864e4cb555cbca94c18db6f6cc2ada6dd301d7d10ece/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Colaborador',
        column: col('dataFim', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumnWithTemporaryDefault({
        schema: 'public',
        table: 'Colaborador',
        column: 'salario',
        type: 'numeric(10,2)',
        temporaryDefault: sql`0`,
      }),
      this.addRequiredColumnToEmptyTable({
        schema: 'public',
        table: 'Colaborador',
        column: 'tipoContrato',
        type: 'text',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Colaborador',
        constraint: 'Colaborador_tipoContrato_check_1f3058cc',
        expression: sql`"tipoContrato" IN ('CLT', 'ESTAGIO')`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
