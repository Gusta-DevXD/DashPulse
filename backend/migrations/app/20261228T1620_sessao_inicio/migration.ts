#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/6bc8482ab64633e4084acc1d4eaaa9f466b6c321bd9d8418b740de4d26b81eec/contract';
import startContract from '../../snapshots/6bc8482ab64633e4084acc1d4eaaa9f466b6c321bd9d8418b740de4d26b81eec/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/b035c7b7f2dfbf812adea5a813d8d90f2e5db2487b2879bbf8ee5bb99b191830/contract';
import endContract from '../../snapshots/b035c7b7f2dfbf812adea5a813d8d90f2e5db2487b2879bbf8ee5bb99b191830/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'SessaoRefresh',
        column: col('iniciadaEm', 'timestamptz(3)', {
          notNull: true,
          default: fn(sql`now()`),
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
