import { Injectable } from '@angular/core';
import { CategoryService } from './category.service';
import { StorageService } from './storage.service';
import { BackupService } from './backup.service';
import { TelemetryService } from './telemetry.service';
import {
  CategoryMapping, ImportOptions, MmData, TargetCategory, buildImport, defaultMapping, extractDatabase, readMmData,
} from '../core/mmbackup';
import { Category } from '../models/category.model';

/**
 * Importazione dei backup di Money Manager (.mmbackup). Il file viene aperto SUL DISPOSITIVO (fflate + sql.js in
 * WebAssembly, caricati solo quando servono): nessun dato viene inviato a server. I movimenti vengono aggiunti a quelli
 * esistenti e salvati cifrati sul dispositivo come ogni altra modifica.
 */
@Injectable({ providedIn: 'root' })
export class MmImportService {
  constructor(
    private categories: CategoryService,
    private storage: StorageService,
    private backup: BackupService,
    private telemetry: TelemetryService,
  ) {}

  /** Legge il file e restituisce i dati da mostrare nell'anteprima. */
  async read(file: File): Promise<MmData> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { unzipSync } = await import('fflate');
    const dbBytes = extractDatabase(bytes, unzipSync);
    const mod: any = await import('sql.js');
    const initSqlJs = mod.default ?? mod;
    const SQL = await initSqlJs({ locateFile: (f: string) => new URL(`assets/sqljs/${f}`, document.baseURI).href });
    const db = new SQL.Database(dbBytes);
    try {
      return readMmData(sql => {
        const res = db.exec(sql);
        if (!res.length) return [];
        const { columns, values } = res[0];
        return values.map((row: unknown[]) => Object.fromEntries(columns.map((c: string, i: number) => [c, row[i]])));
      });
    } finally {
      db.close();
    }
  }

  targets(): TargetCategory[] {
    return this.categories.all.map(c => ({ id: c.id, name: c.name, type: c.type }));
  }

  defaultMapping(data: MmData): CategoryMapping {
    return defaultMapping(data.categories, this.targets());
  }

  /** Applica l'importazione: backup automatico di sicurezza, poi categorie, movimenti e budget. */
  /**
   * Applica l'importazione: backup automatico di sicurezza, poi categorie, movimenti e budget.
   * Reimportare lo stesso backup (o uno più recente) aggiunge solo ciò che manca: movimenti e categorie già
   * importati restano come sono, con le eventuali modifiche fatte nell'app.
   */
  async apply(data: MmData, mapping: CategoryMapping, opts: Omit<ImportOptions, 'month'>): Promise<{ added: number; updated: number; skipped: number; categories: number; budgets: number }> {
    await this.backup.autoBackup();
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const res = buildImport(data, mapping, { ...opts, month });
    const categories = this.categories.addMissingCustom(res.newCategories as Category[]);
    const { added, updated, skipped } = this.storage.importData({ transactions: res.transactions, budgets: res.budgets }, { keepExisting: true });
    this.telemetry.track('import_money_manager', { movimenti: added, categorie: categories });
    return { added, updated, skipped, categories, budgets: res.budgets.length };
  }
}
