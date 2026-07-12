// IndexedDB wrapper for offline storage
const DB_NAME = 'hse_offline_db';
const DB_VERSION = 1;

export interface PendingOperation {
  id: string;
  table: string;
  operation: 'insert' | 'update' | 'delete';
  data: any;
  timestamp: number;
  synced: boolean;
}

class OfflineStorage {
  private db: IDBDatabase | null = null;
  private initPromise: Promise<IDBDatabase> | null = null;

  async init(): Promise<IDBDatabase> {
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => {
        this.db = null;
        this.initPromise = null;
        reject(request.error);
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => {
          this.db = null;
          this.initPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          this.db = null;
          this.initPromise = null;
        };
        this.db = db;
        resolve(db);
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Store for pending operations
        if (!db.objectStoreNames.contains('pending_operations')) {
          const store = db.createObjectStore('pending_operations', { keyPath: 'id' });
          store.createIndex('synced', 'synced', { unique: false });
          store.createIndex('timestamp', 'timestamp', { unique: false });
        }

        // Stores for offline data caching
        const tables = [
          'safety_trainings',
          'health_examinations',
          'incidents',
          'risk_assessments',
          'ergonomic_assessments',
          'daily_reports',
          'work_permits'
        ];

        tables.forEach(table => {
          if (!db.objectStoreNames.contains(table)) {
            db.createObjectStore(table, { keyPath: 'id' });
          }
        });
      };
    });

    return this.initPromise;
  }

  private async getDB(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    return this.init();
  }

  private async getTransaction(storeNames: string[], mode: IDBTransactionMode, retryCount = 1): Promise<IDBTransaction> {
    const db = await this.getDB();
    try {
      return db.transaction(storeNames, mode);
    } catch (err: any) {
      const isClosing = err?.name === 'InvalidStateError' || 
                        err?.message?.toLowerCase().includes('closing') || 
                        err?.message?.toLowerCase().includes('closed');
      if (isClosing && retryCount > 0) {
        this.db = null;
        this.initPromise = null;
        await this.init();
        return this.getTransaction(storeNames, mode, retryCount - 1);
      }
      throw err;
    }
  }

  async addPendingOperation(operation: Omit<PendingOperation, 'id' | 'timestamp' | 'synced'>): Promise<void> {
    const pendingOp: PendingOperation = {
      ...operation,
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      synced: false
    };

    const transaction = await this.getTransaction(['pending_operations'], 'readwrite');
    return new Promise((resolve, reject) => {
      const store = transaction.objectStore('pending_operations');
      const request = store.add(pendingOp);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getPendingOperations(): Promise<PendingOperation[]> {
    const transaction = await this.getTransaction(['pending_operations'], 'readonly');
    return new Promise((resolve, reject) => {
      const store = transaction.objectStore('pending_operations');
      const request = store.getAll();

      request.onsuccess = () => {
        const all = request.result as PendingOperation[];
        const unsynced = all.filter(op => !op.synced);
        resolve(unsynced);
      };
      request.onerror = () => reject(request.error);
    });
  }

  async markOperationSynced(id: string): Promise<void> {
    const transaction = await this.getTransaction(['pending_operations'], 'readwrite');
    return new Promise((resolve, reject) => {
      const store = transaction.objectStore('pending_operations');
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async cacheData(table: string, data: any[]): Promise<void> {
    const transaction = await this.getTransaction([table], 'readwrite');
    return new Promise((resolve, reject) => {
      const store = transaction.objectStore(table);
      
      store.clear();
      
      data.forEach(item => store.add(item));

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  async getCachedData(table: string): Promise<any[]> {
    const transaction = await this.getTransaction([table], 'readonly');
    return new Promise((resolve, reject) => {
      const store = transaction.objectStore(table);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async addCachedItem(table: string, item: any): Promise<void> {
    const transaction = await this.getTransaction([table], 'readwrite');
    return new Promise((resolve, reject) => {
      const store = transaction.objectStore(table);
      const request = store.put(item);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async removeCachedItem(table: string, id: string): Promise<void> {
    const transaction = await this.getTransaction([table], 'readwrite');
    return new Promise((resolve, reject) => {
      const store = transaction.objectStore(table);
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }
}

export const offlineStorage = new OfflineStorage();
