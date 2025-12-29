/**
 * Enhanced Storage Controller with Optimistic Updates
 * 
 * Features:
 * - Optimistic UI updates (instant feedback)
 * - Automatic rollback on failure
 * - Background persistence
 * - Event-driven state changes
 * - Memory-efficient route data management
 * 
 * @file src/core/storage.js
 * @version 3.0 - Optimistic Updates
 */

import { RouteDB, withRetry } from './indexeddb.js';

/**
 * Event emitter for state changes
 */
class StateEventEmitter {
  constructor() {
    this.listeners = new Map();
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    
    // Return unsubscribe function
    return () => this.off(event, callback);
  }

  off(event, callback) {
    this.listeners.get(event)?.delete(callback);
  }

  emit(event, data) {
    this.listeners.get(event)?.forEach(callback => {
      try {
        callback(data);
      } catch (error) {
        console.error(`Error in event listener for ${event}:`, error);
      }
    });
  }
}

/**
 * Auto-save indicator UI component
 */
class AutoSaveIndicator {
  constructor() {
    this.element = null;
    this.hideTimeout = null;
  }

  init() {
    if (this.element) return;
    
    this.element = document.createElement('div');
    this.element.id = 'autoSaveIndicator';
    this.element.className = 'auto-save-indicator';
    this.element.innerHTML = `
      <span class="save-icon">💾</span>
      <span class="save-text">Saving...</span>
    `;
    this.element.style.cssText = `
      position: fixed;
      bottom: 80px;
      right: 16px;
      background: rgba(0, 0, 0, 0.8);
      color: white;
      padding: 8px 12px;
      border-radius: 20px;
      font-size: 12px;
      display: flex;
      align-items: center;
      gap: 6px;
      z-index: 9999;
      opacity: 0;
      transform: translateY(10px);
      transition: all 0.3s ease;
      pointer-events: none;
    `;
    
    document.body.appendChild(this.element);
  }

  show(message = 'Saving...') {
    this.init();
    
    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout);
    }
    
    this.element.querySelector('.save-text').textContent = message;
    this.element.querySelector('.save-icon').textContent = '💾';
    this.element.style.opacity = '1';
    this.element.style.transform = 'translateY(0)';
  }

  showSaved() {
    this.init();
    
    this.element.querySelector('.save-text').textContent = 'Saved';
    this.element.querySelector('.save-icon').textContent = '✓';
    this.element.style.background = 'rgba(16, 185, 129, 0.9)';
    
    this.hideTimeout = setTimeout(() => {
      this.hide();
    }, 1500);
  }

  showError() {
    this.init();
    
    this.element.querySelector('.save-text').textContent = 'Save failed';
    this.element.querySelector('.save-icon').textContent = '⚠️';
    this.element.style.background = 'rgba(239, 68, 68, 0.9)';
    
    this.hideTimeout = setTimeout(() => {
      this.hide();
    }, 3000);
  }

  hide() {
    if (this.element) {
      this.element.style.opacity = '0';
      this.element.style.transform = 'translateY(10px)';
      this.element.style.background = 'rgba(0, 0, 0, 0.8)';
    }
  }
}

/**
 * Enhanced AppState with Optimistic Updates
 */
export class AppState {
  constructor() {
    // Route data
    this.routeData = [];
    this.pathPoints = [];
    this.totalDistance = 0;
    this.elapsedTime = 0;
    this.isTracking = false;
    this.isPaused = false;
    this.startTime = null;
    this.lastCoords = null;
    
    // Backup management
    this.lastBackupTime = 0;
    this.backupInterval = null;
    this.pendingSave = null;
    
    // Optimistic updates
    this.optimisticSessions = new Map(); // Local cache for instant UI
    this.pendingOperations = new Map();  // Track in-flight operations
    
    // Event system
    this.events = new StateEventEmitter();
    
    // UI indicators
    this.saveIndicator = new AutoSaveIndicator();
    
    // IndexedDB integration
    this.routeDB = new RouteDB();
    this.dbReady = false;
    this.initDB();
  }

  // ==================== INITIALIZATION ====================

  /**
   * Initialize IndexedDB with migration
   */
  async initDB() {
    try {
      await this.routeDB.init();
      this.dbReady = true;
      console.log('✅ IndexedDB ready - Large storage capacity available');
      
      // Migrate localStorage data if exists
      await this.migrateFromLocalStorage();
      
      // Load existing sessions into optimistic cache
      await this.loadSessionsToCache();
      
      // Clear expired cache entries
      await this.routeDB.clearExpiredCache().catch(() => {});
      
    } catch (error) {
      console.warn('⚠️ IndexedDB failed, falling back to localStorage:', error);
      this.dbReady = false;
    }
  }

  /**
   * Load sessions into memory cache for instant access
   */
  async loadSessionsToCache() {
    try {
      const sessions = await this.routeDB.getAllRoutes({ limit: 50 });
      
      for (const session of sessions) {
        this.optimisticSessions.set(session.id, session);
      }
      
      console.log(`📦 Loaded ${sessions.length} sessions to cache`);
    } catch (error) {
      console.warn('Failed to load sessions to cache:', error);
    }
  }

  /**
   * Migrate existing localStorage data to IndexedDB
   */
  async migrateFromLocalStorage() {
    try {
      const migrationStatus = localStorage.getItem('indexeddb_migration');
      if (migrationStatus === 'completed') {
        return;
      }

      const oldSessions = JSON.parse(localStorage.getItem('sessions') || '[]');
      if (oldSessions.length > 0) {
        console.log(`🔄 Migrating ${oldSessions.length} routes to IndexedDB...`);
        
        // Use batch save for efficiency
        const migratedSessions = oldSessions.map(session => ({
          ...session,
          migrated: true,
          migratedAt: new Date().toISOString(),
          version: '3.0'
        }));
        
        await this.routeDB.saveRoutesBatch(migratedSessions);
        
        // Backup and clear localStorage
        localStorage.setItem('sessions_backup_pre_migration', localStorage.getItem('sessions'));
        localStorage.removeItem('sessions');
        
        console.log(`✅ Migrated ${oldSessions.length} routes`);
      }
      
      // Migrate backup
      const oldBackup = localStorage.getItem('route_backup');
      if (oldBackup) {
        await this.routeDB.saveBackup(JSON.parse(oldBackup));
        localStorage.removeItem('route_backup');
      }

      localStorage.setItem('indexeddb_migration', 'completed');
      
    } catch (error) {
      console.error('❌ Migration failed:', error);
    }
  }

  // ==================== OPTIMISTIC UPDATES ====================

  /**
   * Save session with optimistic update
   * UI updates immediately, persistence happens in background
   */
  async saveSession(name) {
    if (!name || this.routeData.length === 0) {
      throw new Error('Invalid session data');
    }

    const session = {
      id: Date.now(),
      name,
      date: new Date().toISOString(),
      totalDistance: this.totalDistance,
      elapsedTime: this.elapsedTime,
      data: [...this.routeData],
      dataSize: JSON.stringify(this.routeData).length,
      version: '3.0',
      synced: false
    };

    // 1. OPTIMISTIC: Update local cache immediately
    this.optimisticSessions.set(session.id, session);
    this.events.emit('sessionAdded', session);
    
    // 2. Show saving indicator
    this.saveIndicator.show('Saving...');

    // 3. PERSIST: Save to database in background
    const operationId = `save_${session.id}`;
    this.pendingOperations.set(operationId, { type: 'save', session });

    try {
      if (this.dbReady) {
        await this.routeDB.saveRoute(session);
      } else {
        // Fallback to localStorage
        const sessions = JSON.parse(localStorage.getItem('sessions') || '[]');
        sessions.push(session);
        localStorage.setItem('sessions', JSON.stringify(sessions));
      }

      // Success - clear backup
      await this.clearRouteBackup();
      
      // Update indicator
      this.saveIndicator.showSaved();
      this.events.emit('sessionSaved', session);
      
      console.log('✅ Route saved:', session.name);
      return session;

    } catch (error) {
      // 4. ROLLBACK: Remove from optimistic cache on failure
      this.optimisticSessions.delete(session.id);
      this.events.emit('sessionRemoved', session.id);
      this.saveIndicator.showError();
      
      console.error('❌ Failed to save route:', error);
      throw error;
      
    } finally {
      this.pendingOperations.delete(operationId);
    }
  }

  /**
   * Delete session with optimistic update
   */
  async deleteSession(sessionId) {
    // 1. Store for potential rollback
    const session = this.optimisticSessions.get(sessionId);
    
    // 2. OPTIMISTIC: Remove from cache immediately
    this.optimisticSessions.delete(sessionId);
    this.events.emit('sessionRemoved', sessionId);
    
    this.saveIndicator.show('Deleting...');

    try {
      // 3. PERSIST: Delete from database
      if (this.dbReady) {
        await this.routeDB.deleteRoute(sessionId);
      } else {
        const sessions = JSON.parse(localStorage.getItem('sessions') || '[]');
        const filtered = sessions.filter(s => s.id !== sessionId);
        localStorage.setItem('sessions', JSON.stringify(filtered));
      }

      this.saveIndicator.showSaved();
      this.events.emit('sessionDeleted', sessionId);
      
      console.log('🗑️ Session deleted:', sessionId);

    } catch (error) {
      // 4. ROLLBACK: Restore to cache on failure
      if (session) {
        this.optimisticSessions.set(sessionId, session);
        this.events.emit('sessionAdded', session);
      }
      this.saveIndicator.showError();
      
      console.error('❌ Failed to delete session:', error);
      throw error;
    }
  }

  /**
   * Get all sessions (from optimistic cache for instant response)
   */
  async getSessions() {
    // Return from cache first (instant)
    const cached = Array.from(this.optimisticSessions.values())
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    
    if (cached.length > 0) {
      return cached;
    }

    // Fallback to database if cache is empty
    try {
      if (this.dbReady) {
        const sessions = await this.routeDB.getAllRoutes();
        
        // Update cache
        for (const session of sessions) {
          this.optimisticSessions.set(session.id, session);
        }
        
        return sessions;
      } else {
        return JSON.parse(localStorage.getItem('sessions') || '[]');
      }
    } catch (error) {
      console.error('Failed to get sessions:', error);
      return [];
    }
  }

  /**
   * Get a single session by ID
   */
  async getSession(sessionId) {
    // Try cache first
    if (this.optimisticSessions.has(sessionId)) {
      return this.optimisticSessions.get(sessionId);
    }

    // Fall back to database
    try {
      if (this.dbReady) {
        return await this.routeDB.getRoute(sessionId);
      } else {
        const sessions = JSON.parse(localStorage.getItem('sessions') || '[]');
        return sessions.find(s => s.id === sessionId) || null;
      }
    } catch (error) {
      console.error('Failed to get session:', error);
      return null;
    }
  }

  // ==================== ROUTE DATA MANAGEMENT ====================

  /**
   * Add a route point with smart batching
   */
  addRoutePoint(entry) {
    this.routeData.push({
      ...entry,
      timestamp: entry.timestamp || Date.now()
    });
    
    // Emit event for UI updates
    this.events.emit('routePointAdded', entry);
    
    // Smart backup: every 10 points or every 2 minutes
    const shouldBackup = this.routeData.length % 10 === 0 || 
                        (Date.now() - this.lastBackupTime) > 120000;
    
    if (shouldBackup && this.isTracking) {
      this.autoSave();
    }
  }

  /**
   * Get route data (returns copy to prevent mutation)
   */
  getRouteData() {
    return [...this.routeData];
  }

  /**
   * Clear route data
   */
  clearRouteData() {
    this.routeData = [];
    this.pathPoints = [];
    this.totalDistance = 0;
    this.elapsedTime = 0;
    this.lastCoords = null;
    this.isTracking = false;
    this.isPaused = false;
    this.stopAutoBackup();
    this.clearRouteBackup();
    
    this.events.emit('routeCleared');
  }

  /**
   * Update total distance
   */
  updateDistance(distance) {
    this.totalDistance = distance;
    this.events.emit('distanceUpdated', distance);
  }

  getTotalDistance() {
    return this.totalDistance;
  }

  // ==================== TRACKING STATE ====================

  /**
   * Set tracking state with auto backup management
   */
  setTrackingState(isTracking, isPaused = false) {
    this.isTracking = isTracking;
    this.isPaused = isPaused;
    
    if (isTracking && !isPaused) {
      this.startAutoBackup();
    } else {
      this.stopAutoBackup();
    }
    
    this.events.emit('trackingStateChanged', { isTracking, isPaused });
  }

  getTrackingState() {
    return { 
      isTracking: this.isTracking,
      isPaused: this.isPaused 
    };
  }

  setElapsedTime(time) {
    this.elapsedTime = time;
  }

  getElapsedTime() {
    return this.elapsedTime;
  }

  setStartTime(time) {
    this.startTime = time;
  }

  getStartTime() {
    return this.startTime;
  }

  // ==================== PATH TRACKING ====================

  addPathPoint(coords) {
    this.lastCoords = coords;
    this.pathPoints.push(coords);
  }

  getLastCoords() {
    return this.lastCoords;
  }

  getPathPoints() {
    return [...this.pathPoints];
  }

  // ==================== BACKUP SYSTEM ====================

  /**
   * Auto-save with debouncing
   */
  autoSave() {
    // Debounce to prevent too frequent saves
    if (this.pendingSave) {
      clearTimeout(this.pendingSave);
    }

    this.pendingSave = setTimeout(async () => {
      await this.saveBackup();
      this.pendingSave = null;
    }, 500);
  }

  /**
   * Save current route as backup
   */
  async saveBackup() {
    if (this.routeData.length === 0) return;

    const backupData = {
      routeData: this.routeData,
      pathPoints: this.pathPoints,
      totalDistance: this.totalDistance,
      elapsedTime: this.elapsedTime,
      startTime: this.startTime,
      backupTime: Date.now(),
      version: '3.0'
    };

    try {
      if (this.dbReady) {
        await this.routeDB.saveBackup(backupData);
      } else {
        localStorage.setItem('route_backup', JSON.stringify(backupData));
      }
      
      this.lastBackupTime = Date.now();
      console.log('💾 Route backed up:', this.routeData.length, 'points');
      
    } catch (error) {
      console.error('❌ Backup failed:', error);
      // Try localStorage as fallback
      try {
        localStorage.setItem('route_backup', JSON.stringify(backupData));
      } catch (e) {
        console.error('❌ Fallback backup also failed:', e);
      }
    }
  }

  /**
   * Check for unsaved route
   */
  async checkForUnsavedRoute() {
    try {
      let backupData = null;

      if (this.dbReady) {
        backupData = await this.routeDB.getBackup();
      }
      
      // Also check localStorage as fallback
      if (!backupData) {
        const localBackup = localStorage.getItem('route_backup');
        if (localBackup) {
          backupData = JSON.parse(localBackup);
        }
      }

      if (backupData && backupData.routeData && backupData.routeData.length > 0) {
        // Validate backup age (max 7 days)
        const maxAge = 7 * 24 * 60 * 60 * 1000;
        if (Date.now() - backupData.backupTime > maxAge) {
          console.log('🗑️ Backup too old, clearing');
          await this.clearRouteBackup();
          return null;
        }
        
        return backupData;
      }

      return null;
      
    } catch (error) {
      console.error('❌ Error checking backup:', error);
      return null;
    }
  }

  /**
   * Restore from backup
   */
  restoreFromBackup(backupData) {
    try {
      if (!backupData || typeof backupData !== 'object') {
        console.error('❌ Invalid backup data');
        return false;
      }
      
      // Restore data
      this.routeData = Array.isArray(backupData.routeData) ? backupData.routeData : [];
      this.pathPoints = Array.isArray(backupData.pathPoints) ? backupData.pathPoints : [];
      this.totalDistance = typeof backupData.totalDistance === 'number' ? backupData.totalDistance : 0;
      this.elapsedTime = typeof backupData.elapsedTime === 'number' ? backupData.elapsedTime : 0;
      this.startTime = backupData.startTime || null;
      
      // Rebuild pathPoints from routeData if missing
      if (this.pathPoints.length === 0 && this.routeData.length > 0) {
        const locationPoints = this.routeData.filter(p => p && p.type === 'location' && p.coords);
        this.pathPoints = locationPoints.map(p => p.coords);
        console.log(`🔧 Rebuilt ${this.pathPoints.length} pathPoints`);
      }
      
      // Set last coords
      if (this.pathPoints.length > 0) {
        this.lastCoords = this.pathPoints[this.pathPoints.length - 1];
      }
      
      // Don't auto-resume tracking
      this.isTracking = false;
      this.isPaused = false;

      console.log(`✅ Route restored: ${this.routeData.length} points, ${this.totalDistance.toFixed(2)} km`);
      
      // Update UI
      this.updateDistanceDisplay();
      this.updateTimerDisplay();
      
      // Redraw on map
      setTimeout(() => this.redrawRouteOnMap(), 500);
      
      this.events.emit('routeRestored', backupData);
      
      return true;
      
    } catch (error) {
      console.error('❌ Restore failed:', error);
      return false;
    }
  }

  /**
   * Start auto backup interval
   */
  startAutoBackup() {
    if (this.backupInterval) {
      clearInterval(this.backupInterval);
    }

    this.backupInterval = setInterval(() => {
      if (this.isTracking && this.routeData.length > 0) {
        this.autoSave();
      }
    }, 30000); // Every 30 seconds

    console.log('🔄 Auto backup started');
  }

  /**
   * Stop auto backup
   */
  stopAutoBackup() {
    if (this.backupInterval) {
      clearInterval(this.backupInterval);
      this.backupInterval = null;
    }
  }

  /**
   * Clear backup
   */
  async clearRouteBackup() {
    try {
      if (this.dbReady) {
        await this.routeDB.clearBackup();
      }
      localStorage.removeItem('route_backup');
      this.stopAutoBackup();
      console.log('🧹 Backup cleared');
    } catch (error) {
      console.error('❌ Failed to clear backup:', error);
    }
  }

  // ==================== UI UPDATES ====================

  /**
   * Update distance display
   */
  updateDistanceDisplay() {
    const distanceElement = document.getElementById('distance');
    if (distanceElement) {
      if (this.totalDistance < 1) {
        distanceElement.textContent = `${(this.totalDistance * 1000).toFixed(0)} m`;
      } else {
        distanceElement.textContent = `${this.totalDistance.toFixed(2)} km`;
      }
    }
  }

  /**
   * Update timer display
   */
  updateTimerDisplay() {
    const timerElement = document.getElementById('timer');
    if (timerElement) {
      const elapsed = this.elapsedTime;
      const hours = Math.floor(elapsed / 3600000);
      const minutes = Math.floor((elapsed % 3600000) / 60000);
      const seconds = Math.floor((elapsed % 60000) / 1000);
      
      timerElement.textContent = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
  }

  /**
   * Redraw route on map
   */
  redrawRouteOnMap() {
    try {
      const app = window.AccessNatureApp;
      const mapController = app?.getController('map');
      
      if (mapController && this.routeData.length > 0) {
        mapController.showRouteData(this.routeData);
        console.log('🗺️ Route redrawn on map');
      } else if (!mapController) {
        // Retry after map initializes
        setTimeout(() => this.redrawRouteOnMap(), 2000);
      }
    } catch (error) {
      console.error('❌ Failed to redraw route:', error);
    }
  }

  // ==================== STORAGE INFO ====================

  /**
   * Get storage information
   */
  async getStorageInfo() {
    const info = {
      indexedDBSupported: this.dbReady,
      storageType: this.dbReady ? 'IndexedDB' : 'localStorage',
      migrationCompleted: localStorage.getItem('indexeddb_migration') === 'completed',
      cachedSessions: this.optimisticSessions.size,
      pendingOperations: this.pendingOperations.size
    };

    try {
      if (this.dbReady) {
        const estimate = await this.routeDB.getStorageEstimate();
        info.usage = estimate.usage;
        info.quota = estimate.quota;
        info.usagePercent = estimate.usagePercent;
        info.usageFormatted = this.formatBytes(estimate.usage);
        info.quotaFormatted = this.formatBytes(estimate.quota);
      } else {
        let totalSize = 0;
        for (let key in localStorage) {
          if (localStorage.hasOwnProperty(key)) {
            totalSize += localStorage[key].length;
          }
        }
        info.usage = totalSize;
        info.quota = 5 * 1024 * 1024;
        info.usagePercent = ((totalSize / info.quota) * 100).toFixed(1);
        info.usageFormatted = this.formatBytes(totalSize);
        info.quotaFormatted = this.formatBytes(info.quota);
      }
    } catch (error) {
      console.error('Failed to get storage info:', error);
    }

    return info;
  }

  /**
   * Format bytes to human readable
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  // ==================== CLEANUP ====================

  /**
   * Clear all sessions
   */
  async clearAllSessions() {
    try {
      // Clear optimistic cache
      this.optimisticSessions.clear();
      
      if (this.dbReady) {
        const routes = await this.routeDB.getAllRoutes();
        await this.routeDB.deleteRoutesBatch(routes.map(r => r.id));
      }
      
      localStorage.removeItem('sessions');
      
      this.events.emit('allSessionsCleared');
      console.log('🧹 All sessions cleared');
      
    } catch (error) {
      console.error('❌ Failed to clear sessions:', error);
    }
  }

  /**
   * Clear all app data
   */
  async clearAllAppData() {
    try {
      if (this.dbReady) {
        await this.routeDB.clearAllData();
      }
      
      localStorage.clear();
      this.optimisticSessions.clear();
      this.clearRouteData();
      
      this.events.emit('allDataCleared');
      console.log('🧹 All app data cleared');
      
    } catch (error) {
      console.error('❌ Failed to clear all data:', error);
      localStorage.clear();
      this.clearRouteData();
    }
  }

  /**
   * Reset state
   */
  async reset() {
    this.clearRouteData();
    this.setTrackingState(false);
  }

  // ==================== EVENT SUBSCRIPTIONS ====================

  /**
   * Subscribe to state events
   */
  on(event, callback) {
    return this.events.on(event, callback);
  }

  /**
   * Unsubscribe from state events
   */
  off(event, callback) {
    this.events.off(event, callback);
  }
}

// Export event types for documentation
export const StateEvents = {
  SESSION_ADDED: 'sessionAdded',
  SESSION_SAVED: 'sessionSaved',
  SESSION_REMOVED: 'sessionRemoved',
  SESSION_DELETED: 'sessionDeleted',
  ROUTE_POINT_ADDED: 'routePointAdded',
  ROUTE_CLEARED: 'routeCleared',
  ROUTE_RESTORED: 'routeRestored',
  DISTANCE_UPDATED: 'distanceUpdated',
  TRACKING_STATE_CHANGED: 'trackingStateChanged',
  ALL_SESSIONS_CLEARED: 'allSessionsCleared',
  ALL_DATA_CLEARED: 'allDataCleared'
};
