#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/690ff17e3cd4963365761fc615c3dfab0ff067db070f422258f5a85920ba6216/contract';
import endContract from '../../snapshots/690ff17e3cd4963365761fc615c3dfab0ff067db070f422258f5a85920ba6216/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/b035c7b7f2dfbf812adea5a813d8d90f2e5db2487b2879bbf8ee5bb99b191830/contract';
import startContract from '../../snapshots/b035c7b7f2dfbf812adea5a813d8d90f2e5db2487b2879bbf8ee5bb99b191830/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'LimiteTentativa',
        columns: [
          col('chave', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('expiraEm', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('total', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['chave'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'LimiteTentativa',
        index: 'LimiteTentativa_expiraEm_idx_775818ab',
        columns: ['expiraEm'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
