#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/2948465520a8e126eda6f2a92ad3b7236d6310dd98530793c720d3b9597ff6b1/contract';
import endContract from '../../snapshots/2948465520a8e126eda6f2a92ad3b7236d6310dd98530793c720d3b9597ff6b1/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/63436ec21a83acd88859ef67a277c1d95fae408fcf1c0c2d8492d5d213f444ec/contract';
import startContract from '../../snapshots/63436ec21a83acd88859ef67a277c1d95fae408fcf1c0c2d8492d5d213f444ec/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'LogAuditoria',
        column: col('detalhes', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
