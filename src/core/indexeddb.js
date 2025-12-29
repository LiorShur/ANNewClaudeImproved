/**
 * Enhanced IndexedDB Wrapper for Route Storage
 * 
 * Features:
 * - Batch operations for better performance
 * - Transaction queuing to prevent conflicts
 * - Retry logic with exponential backoff
 * - Connection pooling/reuse
 * - Optimistic locking support
 * 
 * @file src/core/indexeddb.js
 * @version 3.0 - Performance Enhanced
 */

// Singleton instance for connection reuse
let dbInstance = null;

/**
 * Transaction Queue - Prevents concurrent transaction conflicts
 */
class TransactionQueue {
  constructor() {
    this.queue = [];
    this.processing = false;
  }

  async enqueue(operation, priority = 'normal') {
    return new Promise((resolve, reject) => {
      const item = { operation, resolve, reject, priority };
      
      if (priority === 'high') {
        // Insert at front of queue for high priority
        this.queue.unshift(item);
      } else {
        this.queue.push(item);
      }
      
      this.process();
    });
  }

  async process() {
    if (this.processing || this.queue.length === 0) return;
    
    this.processing = true;
    
    while (this.queue.length > 0) {
      const { operation, resolve, reject } = this.queue.shift();
      
      try {
        const result = await operation();
        resolve(result);
      } catch (error) {
        reject(error);
      }
      
      // Small delay between operations to prevent overwhelming IndexedDB
      await new Promise(r => setTimeout(r, 10));
    }
    
    this.processing = false;
  }

  get length() {
    return this.queue.length;
  }

  clear() {
    this.queue = [];
  }
}

/**
 * Retry utility with exponential backoff
 */
async function withRetry(operation, options = {}) {
  const {
    maxRetries = 3,
    baseDelay = 100,
    maxDelay = 5000,
    shouldRetry = (error) => true
  } = options;

  let lastError;
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      
      if (!shouldRetry(error) || attempt === maxRetries - 1) {
        throw error;
      }
      
      // Exponential backoff with jitter
      const delay = Math.min(
        baseDelay * Math.pow(2, attempt) + Math.random() * 100,
        maxDelay
      );
      
      console.log(`[IndexedDB] Retry ${attempt + 1}/${maxRetries} after ${delay.toFixed(0)}ms`);
      await new Promise(r => setTimeout(r, delay));
    }
  }
  
  throw lastError;
}

/**
 * Enhanced RouteDB Class
 */
export class RouteDB {
  constructor() {
    this.dbName = 'AccessNatureDB';
    this.version = 2; // Bumped version for new features
    this.db = null;
    this.transactionQueue = new TransactionQueue();
    this.pendingWrites = new Map();
    this.writeBuffer = [];
    this.flushTimeout = null;
    this.FLUSH_DELAY = 100; // ms - batch writes within this window
    this.FLUSH_SIZE = 50;   // Flush when buffer reaches this size
  }

  /**
   * Get singleton instance
   */
  static async getInstance() {
    if (!dbInstance) {
      dbInstance = new RouteDB();
      await dbInstance.init();
    }
    return dbInstance;
  }

  /**
   * Initialize database with retry logic
   */
  async init() {
    if (this.db) return this.db;

    return withRetry(async () => {
      return new Promise((resolve, reject) => {
        const request = indexedDB.open(this.dbName, this.version);
        
        request.onerror = () => {
          console.error('❌ IndexedDB failed to open:', request.error);
          reject(request.error);
        };
        
        request.onsuccess = () => {
          this.db = request.result;
          
          // Handle connection errors
          this.db.onerror = (event) => {
            console.error('❌ IndexedDB error:', event.target.error);
          };
          
          // Handle version change (another tab upgraded the DB)
          this.db.onversionchange = () => {
            this.db.close();
            this.db = null;
            dbInstance = null;
            console.warn('⚠️ Database version changed, please reload');
          };
          
          console.log('✅ IndexedDB initialized successfully (v' + this.version + ')');
          resolve(this.db);
        };
        
        request.onupgradeneeded = (event) => {
          const db = event.target.result;
          const oldVersion = event.oldVersion;
          
          console.log(`🔧 IndexedDB upgrade: v${oldVersion} → v${this.version}`);
          
          // Routes store
          if (!db.objectStoreNames.contains('routes')) {
            const routeStore = db.createObjectStore('routes', { keyPath: 'id' });
            routeStore.createIndex('date', 'date');
            routeStore.createIndex('name', 'name');
            routeStore.createIndex('totalDistance', 'totalDistance');
            routeStore.createIndex('synced', 'synced'); // New: track sync status
            console.log('📁 Routes store created');
          }
          
          // Backups store
          if (!db.objectStoreNames.contains('backups')) {
            db.createObjectStore('backups', { keyPath: 'type' });
            console.log('💾 Backups store created');
          }
          
          // Settings store
          if (!db.objectStoreNames.contains('settings')) {
            db.createObjectStore('settings', { keyPath: 'key' });
            console.log('⚙️ Settings store created');
          }
          
          // Trail guides store
          if (!db.objectStoreNames.contains('trail_guides')) {
            const guidesStore = db.createObjectStore('trail_guides', { keyPath: 'id' });
            guidesStore.createIndex('userId', 'userId');
            guidesStore.createIndex('isPublic', 'isPublic');
            guidesStore.createIndex('generatedAt', 'generatedAt');
            console.log('🌐 Trail guides store created');
          }
          
          // NEW: Pending operations store (for offline sync)
          if (!db.objectStoreNames.contains('pending_operations')) {
            const pendingStore = db.createObjectStore('pending_operations', { 
              keyPath: 'id', 
              autoIncrement: true 
            });
            pendingStore.createIndex('type', 'type');
            pendingStore.createIndex('timestamp', 'timestamp');
            console.log('📤 Pending operations store created');
          }
          
          // NEW: Cache store (for API responses)
          if (!db.objectStoreNames.contains('cache')) {
            const cacheStore = db.createObjectStore('cache', { keyPath: 'key' });
            cacheStore.createIndex('expires', 'expires');
            console.log('🗄️ Cache store created');
          }
          
          console.log('✅ IndexedDB schema creation complete');
        };
      });
    }, {
      maxRetries: 3,
      shouldRetry: (error) => {
        // Don't retry if it's a blocked error (user needs to close other tabs)
        return !error.message?.includes('blocked');
      }
    });
  }

  /**
   * Ensure database is ready
   */
  async ensureReady() {
    if (!this.db) {
      await this.init();
    }
    return this.db;
  }

  // ==================== BATCH OPERATIONS ====================

  /**
   * Save multiple routes in a single transaction (batch)
   * @param {Array} routes - Array of route objects
   * @returns {Promise<Array>} - Array of saved route IDs
   */
  async saveRoutesBatch(routes) {
    if (!routes || routes.length === 0) return [];
    
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['routes'], 'readwrite');
        const store = transaction.objectStore('routes');
        const savedIds = [];
        
        transaction.oncomplete = () => {
          console.log(`✅ Batch saved ${savedIds.length} routes`);
          resolve(savedIds);
        };
        
        transaction.onerror = () => {
          console.error('❌ Batch save failed:', transaction.error);
          reject(transaction.error);
        };
        
        for (const route of routes) {
          const request = store.put({
            ...route,
            updatedAt: Date.now()
          });
          
          request.onsuccess = () => {
            savedIds.push(route.id);
          };
        }
      });
    });
  }

  /**
   * Delete multiple routes in a single transaction
   * @param {Array} ids - Array of route IDs to delete
   */
  async deleteRoutesBatch(ids) {
    if (!ids || ids.length === 0) return;
    
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['routes'], 'readwrite');
        const store = transaction.objectStore('routes');
        
        transaction.oncomplete = () => {
          console.log(`🗑️ Batch deleted ${ids.length} routes`);
          resolve();
        };
        
        transaction.onerror = () => reject(transaction.error);
        
        for (const id of ids) {
          store.delete(id);
        }
      });
    });
  }

  /**
   * Buffered write - batches writes within a time window
   * @param {Object} routeData - Route to save
   */
  async saveRouteBuffered(routeData) {
    this.writeBuffer.push(routeData);
    
    // Flush immediately if buffer is full
    if (this.writeBuffer.length >= this.FLUSH_SIZE) {
      return this.flushWriteBuffer();
    }
    
    // Otherwise, schedule flush
    if (!this.flushTimeout) {
      this.flushTimeout = setTimeout(() => this.flushWriteBuffer(), this.FLUSH_DELAY);
    }
    
    // Return a promise that resolves when this specific write is flushed
    return new Promise((resolve, reject) => {
      this.pendingWrites.set(routeData.id, { resolve, reject });
    });
  }

  /**
   * Flush the write buffer
   */
  async flushWriteBuffer() {
    if (this.flushTimeout) {
      clearTimeout(this.flushTimeout);
      this.flushTimeout = null;
    }
    
    if (this.writeBuffer.length === 0) return;
    
    const toWrite = [...this.writeBuffer];
    this.writeBuffer = [];
    
    try {
      await this.saveRoutesBatch(toWrite);
      
      // Resolve all pending promises
      for (const route of toWrite) {
        const pending = this.pendingWrites.get(route.id);
        if (pending) {
          pending.resolve(route.id);
          this.pendingWrites.delete(route.id);
        }
      }
    } catch (error) {
      // Reject all pending promises
      for (const route of toWrite) {
        const pending = this.pendingWrites.get(route.id);
        if (pending) {
          pending.reject(error);
          this.pendingWrites.delete(route.id);
        }
      }
      throw error;
    }
  }

  // ==================== SINGLE OPERATIONS (with queue) ====================

  /**
   * Save a single route (queued)
   */
  async saveRoute(routeData) {
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['routes'], 'readwrite');
        const store = transaction.objectStore('routes');
        
        const request = store.add({
          ...routeData,
          createdAt: routeData.createdAt || Date.now(),
          updatedAt: Date.now()
        });
        
        request.onsuccess = () => {
          console.log(`✅ Route saved: ${routeData.name}`);
          resolve(request.result);
        };
        
        request.onerror = () => {
          // If add fails due to key existing, try put
          if (request.error?.name === 'ConstraintError') {
            const putRequest = store.put(routeData);
            putRequest.onsuccess = () => resolve(putRequest.result);
            putRequest.onerror = () => reject(putRequest.error);
          } else {
            reject(request.error);
          }
        };
      });
    });
  }

  /**
   * Update an existing route (queued)
   */
  async updateRoute(routeData) {
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['routes'], 'readwrite');
        const store = transaction.objectStore('routes');
        
        const request = store.put({
          ...routeData,
          updatedAt: Date.now()
        });
        
        request.onsuccess = () => {
          console.log(`✅ Route updated: ${routeData.name}`);
          resolve(request.result);
        };
        
        request.onerror = () => reject(request.error);
      });
    });
  }

  /**
   * Get all routes (with optional sorting)
   */
  async getAllRoutes(options = {}) {
    await this.ensureReady();
    
    const { sortBy = 'date', sortOrder = 'desc', limit = null } = options;
    
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['routes'], 'readonly');
      const store = transaction.objectStore('routes');
      
      const request = store.getAll();
      
      request.onsuccess = () => {
        let routes = request.result || [];
        
        // Sort
        routes.sort((a, b) => {
          const aVal = a[sortBy] || 0;
          const bVal = b[sortBy] || 0;
          return sortOrder === 'desc' ? bVal - aVal : aVal - bVal;
        });
        
        // Limit
        if (limit) {
          routes = routes.slice(0, limit);
        }
        
        console.log(`📂 Retrieved ${routes.length} routes`);
        resolve(routes);
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get a single route by ID
   */
  async getRoute(id) {
    await this.ensureReady();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['routes'], 'readonly');
      const store = transaction.objectStore('routes');
      
      const request = store.get(id);
      
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete a single route
   */
  async deleteRoute(id) {
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['routes'], 'readwrite');
        const store = transaction.objectStore('routes');
        
        const request = store.delete(id);
        
        request.onsuccess = () => {
          console.log(`🗑️ Route deleted: ${id}`);
          resolve();
        };
        
        request.onerror = () => reject(request.error);
      });
    });
  }

  /**
   * Search routes by name or date
   */
  async searchRoutes(query) {
    const routes = await this.getAllRoutes();
    const lowerQuery = query.toLowerCase();
    
    return routes.filter(route => 
      route.name?.toLowerCase().includes(lowerQuery) ||
      route.date?.includes(query)
    );
  }

  // ==================== BACKUP OPERATIONS ====================

  /**
   * Save backup data
   */
  async saveBackup(backupData) {
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['backups'], 'readwrite');
        const store = transaction.objectStore('backups');
        
        const backup = {
          type: 'route_backup',
          data: backupData,
          timestamp: Date.now()
        };
        
        const request = store.put(backup);
        
        request.onsuccess = () => {
          console.log('💾 Backup saved');
          resolve(request.result);
        };
        
        request.onerror = () => reject(request.error);
      });
    }, 'high'); // High priority for backups
  }

  /**
   * Get backup data
   */
  async getBackup() {
    await this.ensureReady();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['backups'], 'readonly');
      const store = transaction.objectStore('backups');
      
      const request = store.get('route_backup');
      
      request.onsuccess = () => {
        const result = request.result?.data || null;
        if (result) {
          console.log('📥 Backup retrieved');
        }
        resolve(result);
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear backup
   */
  async clearBackup() {
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['backups'], 'readwrite');
        const store = transaction.objectStore('backups');
        
        const request = store.delete('route_backup');
        
        request.onsuccess = () => {
          console.log('🧹 Backup cleared');
          resolve();
        };
        
        request.onerror = () => reject(request.error);
      });
    });
  }

  // ==================== SETTINGS OPERATIONS ====================

  /**
   * Save a setting
   */
  async saveSetting(key, value) {
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['settings'], 'readwrite');
        const store = transaction.objectStore('settings');
        
        const request = store.put({ key, value, updated: Date.now() });
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    });
  }

  /**
   * Get a setting
   */
  async getSetting(key, defaultValue = null) {
    await this.ensureReady();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['settings'], 'readonly');
      const store = transaction.objectStore('settings');
      
      const request = store.get(key);
      
      request.onsuccess = () => {
        resolve(request.result?.value ?? defaultValue);
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get multiple settings at once
   */
  async getSettings(keys) {
    await this.ensureReady();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['settings'], 'readonly');
      const store = transaction.objectStore('settings');
      const results = {};
      let completed = 0;
      
      for (const key of keys) {
        const request = store.get(key);
        
        request.onsuccess = () => {
          results[key] = request.result?.value ?? null;
          completed++;
          
          if (completed === keys.length) {
            resolve(results);
          }
        };
        
        request.onerror = () => {
          completed++;
          if (completed === keys.length) {
            resolve(results);
          }
        };
      }
    });
  }

  // ==================== CACHE OPERATIONS ====================

  /**
   * Set a cached value with expiration
   */
  async setCache(key, value, ttlMs = 5 * 60 * 1000) {
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['cache'], 'readwrite');
        const store = transaction.objectStore('cache');
        
        const request = store.put({
          key,
          value,
          expires: Date.now() + ttlMs,
          created: Date.now()
        });
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    });
  }

  /**
   * Get a cached value (returns null if expired)
   */
  async getCache(key) {
    await this.ensureReady();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['cache'], 'readonly');
      const store = transaction.objectStore('cache');
      
      const request = store.get(key);
      
      request.onsuccess = () => {
        const result = request.result;
        
        if (!result || result.expires < Date.now()) {
          resolve(null);
        } else {
          resolve(result.value);
        }
      };
      
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear expired cache entries
   */
  async clearExpiredCache() {
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['cache'], 'readwrite');
        const store = transaction.objectStore('cache');
        const index = store.index('expires');
        const now = Date.now();
        
        const range = IDBKeyRange.upperBound(now);
        const request = index.openCursor(range);
        let deleted = 0;
        
        request.onsuccess = (event) => {
          const cursor = event.target.result;
          
          if (cursor) {
            cursor.delete();
            deleted++;
            cursor.continue();
          } else {
            console.log(`🧹 Cleared ${deleted} expired cache entries`);
            resolve(deleted);
          }
        };
        
        request.onerror = () => reject(request.error);
      });
    });
  }

  // ==================== PENDING OPERATIONS (Offline Sync) ====================

  /**
   * Add a pending operation for offline sync
   */
  async addPendingOperation(type, data) {
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['pending_operations'], 'readwrite');
        const store = transaction.objectStore('pending_operations');
        
        const request = store.add({
          type,
          data,
          timestamp: Date.now(),
          retries: 0
        });
        
        request.onsuccess = () => {
          console.log(`📤 Pending operation added: ${type}`);
          resolve(request.result);
        };
        
        request.onerror = () => reject(request.error);
      });
    });
  }

  /**
   * Get all pending operations
   */
  async getPendingOperations() {
    await this.ensureReady();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction(['pending_operations'], 'readonly');
      const store = transaction.objectStore('pending_operations');
      
      const request = store.getAll();
      
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Remove a pending operation after successful sync
   */
  async removePendingOperation(id) {
    await this.ensureReady();
    
    return this.transactionQueue.enqueue(async () => {
      return new Promise((resolve, reject) => {
        const transaction = this.db.transaction(['pending_operations'], 'readwrite');
        const store = transaction.objectStore('pending_operations');
        
        const request = store.delete(id);
        
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    });
  }

  // ==================== UTILITY METHODS ====================

  /**
   * Get storage usage estimate
   */
  async getStorageEstimate() {
    try {
      if ('storage' in navigator && 'estimate' in navigator.storage) {
        const estimate = await navigator.storage.estimate();
        return {
          usage: estimate.usage || 0,
          quota: estimate.quota || 0,
          usagePercent: estimate.quota 
            ? ((estimate.usage / estimate.quota) * 100).toFixed(1) 
            : 0
        };
      }
    } catch (error) {
      console.warn('Storage estimate not available:', error);
    }
    
    return { usage: 0, quota: 0, usagePercent: 0 };
  }

  /**
   * Get count of items in a store
   */
  async getCount(storeName = 'routes') {
    await this.ensureReady();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      
      const request = store.count();
      
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear all data from all stores
   */
  async clearAllData() {
    await this.ensureReady();
    
    const stores = ['routes', 'backups', 'settings', 'trail_guides', 'pending_operations', 'cache'];
    
    return this.transactionQueue.enqueue(async () => {
      const transaction = this.db.transaction(stores, 'readwrite');
      
      const promises = stores.map(storeName => {
        return new Promise((resolve, reject) => {
          try {
            const store = transaction.objectStore(storeName);
            const request = store.clear();
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
          } catch (e) {
            // Store might not exist in older versions
            resolve();
          }
        });
      });
      
      await Promise.all(promises);
      console.log('🧹 All IndexedDB data cleared');
    });
  }

  /**
   * Export all data (for backup/migration)
   */
  async exportAllData() {
    await this.ensureReady();
    
    const routes = await this.getAllRoutes();
    const backup = await this.getBackup();
    
    return {
      exportDate: new Date().toISOString(),
      version: this.version,
      routes,
      backup,
      stats: {
        routeCount: routes.length,
        storageEstimate: await this.getStorageEstimate()
      }
    };
  }

  /**
   * Import data (from backup)
   */
  async importData(data) {
    if (!data || !data.routes) {
      throw new Error('Invalid import data');
    }
    
    // Import routes in batches
    if (data.routes.length > 0) {
      await this.saveRoutesBatch(data.routes);
    }
    
    // Import backup if present
    if (data.backup) {
      await this.saveBackup(data.backup);
    }
    
    console.log(`✅ Imported ${data.routes.length} routes`);
    return { imported: data.routes.length };
  }

  /**
   * Close database connection
   */
  close() {
    // Flush any pending writes first
    this.flushWriteBuffer();
    
    if (this.db) {
      this.db.close();
      this.db = null;
      dbInstance = null;
      console.log('🔒 IndexedDB connection closed');
    }
  }
}

// Export utilities
export { withRetry, TransactionQueue };

// Export singleton getter
export const getDB = RouteDB.getInstance;
