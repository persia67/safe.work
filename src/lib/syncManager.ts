import { offlineStorage, PendingOperation } from './offlineStorage';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const BASE = (import.meta as any).env?.VITE_SERVER_URL || '';

function authHeaders(): Record<string, string> {
  try {
    const raw = localStorage.getItem('hse_local_session_v1');
    if (!raw) return {};
    const s = JSON.parse(raw);
    return s?.access_token ? { Authorization: `Bearer ${s.access_token}` } : {};
  } catch { return {}; }
}

class SyncManager {
  private syncInterval: number | null = null;
  private isSyncing = false;

  async startAutoSync(intervalMs = 30000): Promise<void> {
    if (this.syncInterval) return;
    
    // Initial sync
    this.syncAll().catch(console.error);

    this.syncInterval = window.setInterval(() => {
      this.syncAll().catch(console.error);
    }, intervalMs);
  }

  stopAutoSync(): void {
    if (this.syncInterval) {
      window.clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  async syncAll(): Promise<void> {
    if (!navigator.onLine || !BASE || this.isSyncing) return;

    this.isSyncing = true;
    try {
      const ops = await offlineStorage.getPendingOperations();
      if (ops.length === 0) return;

      // Sort operations by timestamp so they are applied in correct chronological order
      const sortedOps = [...ops].sort((a, b) => a.timestamp - b.timestamp);

      for (const op of sortedOps) {
        try {
          await this.syncOperation(op);
          await offlineStorage.markOperationSynced(op.id);
        } catch (error) {
          console.error(`Failed to sync operation ${op.id}:`, error);
          // Stop processing if an operation fails, to preserve chronological order of dependent operations
          break;
        }
      }
    } finally {
      this.isSyncing = false;
    }
  }

  private async syncOperation(op: PendingOperation): Promise<void> {
    const path = `/api/${op.table}`;
    let url = `${BASE}${path}`;
    let method = 'POST';
    let body: string | null = null;

    if (op.operation === 'insert') {
      method = 'POST';
      body = JSON.stringify(Array.isArray(op.data) ? op.data : [op.data]);
    } else if (op.operation === 'update') {
      method = 'PATCH';
      url = `${BASE}${path}${op.data.query || ''}`;
      body = JSON.stringify(op.data.payload);
    } else if (op.operation === 'delete') {
      method = 'DELETE';
      url = `${BASE}${path}${op.data.query || ''}`;
    }

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: body || undefined,
    });

    if (!res.ok) {
      throw new Error(`Sync server responded with ${res.status}: ${await res.text()}`);
    }
  }

  async saveOffline(table: string, operation: 'insert' | 'update' | 'delete', data: unknown): Promise<void> {
    await offlineStorage.addPendingOperation({
      table,
      operation,
      data,
    });
  }

  async loadFromCache(table: string): Promise<unknown[]> {
    return offlineStorage.getCachedData(table);
  }

  async cacheServerData(table: string, data: unknown[]): Promise<void> {
    await offlineStorage.cacheData(table, data);
  }
}

export const syncManager = new SyncManager();
