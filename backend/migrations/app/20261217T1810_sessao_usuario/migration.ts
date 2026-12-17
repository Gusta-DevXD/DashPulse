#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/2d973beb7fed11fe96af113b36c207ef62280e588b41f619c8d678c79b7e1a65/contract';
import startContract from '../../snapshots/2d973beb7fed11fe96af113b36c207ef62280e588b41f619c8d678c79b7e1a65/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/63436ec21a83acd88859ef67a277c1d95fae408fcf1c0c2d8492d5d213f444ec/contract';
import endContract from '../../snapshots/63436ec21a83acd88859ef67a277c1d95fae408fcf1c0c2d8492d5d213f444ec/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Usuario',
        column: col('versaoSessao', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
