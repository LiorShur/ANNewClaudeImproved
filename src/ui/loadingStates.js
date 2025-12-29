/**
 * Enhanced Loading States Utility
 * Provides comprehensive loading indicators, skeletons, and operation feedback
 * 
 * Features:
 * - Skeleton loaders with shimmer effect
 * - Button loading states
 * - Full-page overlays
 * - Progress bars
 * - Inline spinners
 * - Operation wrappers with automatic state management
 * - Toast integration
 * 
 * @file src/ui/loadingStates.js
 * @version 2.0 - Enhanced
 */

/**
 * Loading States Manager
 */
class LoadingStates {
  constructor() {
    this.activeLoaders = new Map();
    this.styleInjected = false;
    this.toastRef = null;
  }

  /**
   * Initialize (inject styles if needed)
   */
  init() {
    if (this.styleInjected) return;
    this.injectStyles();
    this.styleInjected = true;
  }

  /**
   * Inject CSS styles
   */
  injectStyles() {
    if (document.getElementById('loading-states-styles')) return;
    
    const styles = document.createElement('style');
    styles.id = 'loading-states-styles';
    styles.textContent = `
      /* ==============================================
         SKELETON LOADERS
         ============================================== */
      
      .skeleton {
        background: linear-gradient(90deg, #e8e8e8 25%, #f5f5f5 50%, #e8e8e8 75%);
        background-size: 200% 100%;
        animation: skeleton-shimmer 1.5s infinite ease-in-out;
        border-radius: 4px;
      }
      
      @keyframes skeleton-shimmer {
        0% { background-position: 200% 0; }
        100% { background-position: -200% 0; }
      }
      
      /* Skeleton variants */
      .skeleton-text {
        height: 1em;
        margin: 0.5em 0;
        width: 100%;
      }
      
      .skeleton-text-sm {
        height: 0.75em;
        width: 60%;
      }
      
      .skeleton-text-lg {
        height: 1.25em;
        width: 80%;
      }
      
      .skeleton-title {
        height: 1.5em;
        width: 70%;
        margin-bottom: 0.75em;
      }
      
      .skeleton-avatar {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        flex-shrink: 0;
      }
      
      .skeleton-avatar-lg {
        width: 64px;
        height: 64px;
      }
      
      .skeleton-image {
        width: 100%;
        height: 150px;
        border-radius: 8px;
      }
      
      .skeleton-button {
        height: 40px;
        width: 100px;
        border-radius: 8px;
      }
      
      .skeleton-badge {
        height: 24px;
        width: 60px;
        border-radius: 12px;
      }
      
      /* Skeleton card templates */
      .skeleton-card {
        padding: 16px;
        border-radius: 12px;
        background: #fff;
        box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      }
      
      .skeleton-trail-card {
        background: #fff;
        border-radius: 12px;
        padding: 16px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      }
      
      .skeleton-trail-card .skeleton-image {
        height: 120px;
        margin-bottom: 12px;
      }
      
      .skeleton-report-card {
        background: #fff;
        border-radius: 8px;
        padding: 12px;
        display: flex;
        gap: 12px;
        align-items: flex-start;
        box-shadow: 0 1px 4px rgba(0,0,0,0.06);
      }
      
      .skeleton-report-card .skeleton-icon {
        width: 40px;
        height: 40px;
        border-radius: 8px;
        flex-shrink: 0;
      }
      
      .skeleton-report-card .skeleton-content {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      
      .skeleton-list-item {
        display: flex;
        gap: 12px;
        padding: 12px;
        align-items: center;
      }
      
      /* ==============================================
         BUTTON LOADING STATES
         ============================================== */
      
      .btn-loading {
        position: relative;
        color: transparent !important;
        pointer-events: none;
      }
      
      .btn-loading * {
        opacity: 0;
      }
      
      .btn-loading::after {
        content: '';
        position: absolute;
        width: 20px;
        height: 20px;
        top: 50%;
        left: 50%;
        margin: -10px 0 0 -10px;
        border: 2px solid rgba(255,255,255,0.3);
        border-radius: 50%;
        border-top-color: #fff;
        animation: btn-spinner 0.7s linear infinite;
      }
      
      .btn-loading.btn-secondary::after,
      .btn-loading.btn-outline::after,
      .btn-loading.btn-ghost::after {
        border-color: rgba(0,0,0,0.15);
        border-top-color: #333;
      }
      
      @keyframes btn-spinner {
        to { transform: rotate(360deg); }
      }
      
      /* Button success state */
      .btn-success-flash {
        animation: btn-success 0.5s ease;
      }
      
      @keyframes btn-success {
        0% { transform: scale(1); }
        50% { transform: scale(1.05); background-color: var(--color-success, #10b981); }
        100% { transform: scale(1); }
      }
      
      /* ==============================================
         SPINNERS
         ============================================== */
      
      .loading-spinner {
        width: 40px;
        height: 40px;
        border: 3px solid #e5e7eb;
        border-top-color: var(--color-primary, #4a7c59);
        border-radius: 50%;
        animation: spin 0.8s linear infinite;
      }
      
      .loading-spinner-sm {
        width: 20px;
        height: 20px;
        border-width: 2px;
      }
      
      .loading-spinner-lg {
        width: 60px;
        height: 60px;
        border-width: 4px;
      }
      
      .loading-spinner-white {
        border-color: rgba(255,255,255,0.3);
        border-top-color: #fff;
      }
      
      @keyframes spin {
        to { transform: rotate(360deg); }
      }
      
      /* Dot spinner */
      .loading-dots {
        display: flex;
        gap: 4px;
        align-items: center;
      }
      
      .loading-dots span {
        width: 8px;
        height: 8px;
        background: var(--color-primary, #4a7c59);
        border-radius: 50%;
        animation: dot-bounce 1.4s infinite ease-in-out both;
      }
      
      .loading-dots span:nth-child(1) { animation-delay: -0.32s; }
      .loading-dots span:nth-child(2) { animation-delay: -0.16s; }
      .loading-dots span:nth-child(3) { animation-delay: 0s; }
      
      @keyframes dot-bounce {
        0%, 80%, 100% { transform: scale(0); }
        40% { transform: scale(1); }
      }
      
      /* ==============================================
         FULL PAGE OVERLAY
         ============================================== */
      
      .loading-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(255, 255, 255, 0.95);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        z-index: 99999;
        opacity: 1;
        transition: opacity 0.3s ease;
      }
      
      .loading-overlay.dark {
        background: rgba(0, 0, 0, 0.85);
        color: white;
      }
      
      .loading-overlay.hidden {
        opacity: 0;
        pointer-events: none;
      }
      
      .loading-overlay .loading-content {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 16px;
        text-align: center;
        max-width: 300px;
      }
      
      .loading-overlay .loading-text {
        color: #666;
        font-size: 14px;
        line-height: 1.5;
      }
      
      .loading-overlay.dark .loading-text {
        color: #ccc;
      }
      
      .loading-overlay .loading-subtext {
        color: #999;
        font-size: 12px;
      }
      
      /* ==============================================
         PROGRESS BAR
         ============================================== */
      
      .progress-container {
        width: 100%;
        height: 4px;
        background: #e5e7eb;
        border-radius: 2px;
        overflow: hidden;
      }
      
      .progress-bar {
        height: 100%;
        background: linear-gradient(90deg, var(--color-primary, #4a7c59), var(--color-primary-light, #6b9975));
        border-radius: 2px;
        transition: width 0.3s ease;
      }
      
      .progress-bar.indeterminate {
        width: 30%;
        animation: progress-indeterminate 1.5s ease-in-out infinite;
      }
      
      @keyframes progress-indeterminate {
        0% { transform: translateX(-100%); }
        100% { transform: translateX(400%); }
      }
      
      .progress-bar.striped {
        background-image: linear-gradient(
          45deg,
          rgba(255,255,255,0.15) 25%,
          transparent 25%,
          transparent 50%,
          rgba(255,255,255,0.15) 50%,
          rgba(255,255,255,0.15) 75%,
          transparent 75%,
          transparent
        );
        background-size: 40px 40px;
        animation: progress-stripes 1s linear infinite;
      }
      
      @keyframes progress-stripes {
        from { background-position: 40px 0; }
        to { background-position: 0 0; }
      }
      
      /* ==============================================
         INLINE LOADING
         ============================================== */
      
      .inline-loader {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: #666;
        font-size: 14px;
      }
      
      .inline-loader .loading-spinner {
        width: 16px;
        height: 16px;
        border-width: 2px;
      }
      
      /* Content loading placeholder */
      .content-loading {
        min-height: 200px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
        color: #666;
        padding: 40px 20px;
      }
      
      /* ==============================================
         ANIMATIONS
         ============================================== */
      
      .fade-in {
        animation: fade-in 0.3s ease-out;
      }
      
      @keyframes fade-in {
        from { opacity: 0; transform: translateY(10px); }
        to { opacity: 1; transform: translateY(0); }
      }
      
      .fade-out {
        animation: fade-out 0.3s ease-out forwards;
      }
      
      @keyframes fade-out {
        from { opacity: 1; }
        to { opacity: 0; }
      }
      
      /* ==============================================
         OPERATION STATUS
         ============================================== */
      
      .operation-status {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        border-radius: 8px;
        font-size: 13px;
        transition: all 0.3s ease;
      }
      
      .operation-status.pending {
        background: #fef3c7;
        color: #92400e;
      }
      
      .operation-status.success {
        background: #d1fae5;
        color: #065f46;
      }
      
      .operation-status.error {
        background: #fee2e2;
        color: #991b1b;
      }
    `;
    
    document.head.appendChild(styles);
  }

  // ==================== BUTTON LOADING ====================
  
  /**
   * Set button to loading state
   * @param {HTMLElement|string} button - Button element or selector
   * @param {string} loadingText - Optional loading text
   * @returns {Function} - Function to restore button state
   */
  setButtonLoading(button, loadingText = null) {
    this.init();
    
    const btn = typeof button === 'string' ? document.querySelector(button) : button;
    if (!btn) return () => {};
    
    // Store original state
    const originalText = btn.textContent;
    const originalHTML = btn.innerHTML;
    const originalDisabled = btn.disabled;
    const buttonId = btn.id || `btn-${Date.now()}`;
    
    // Set loading state
    btn.classList.add('btn-loading');
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    
    if (loadingText) {
      btn.setAttribute('data-original-text', originalText);
    }
    
    // Store for cleanup
    this.activeLoaders.set(buttonId, { btn, originalHTML, originalDisabled });
    
    // Return restore function
    return (success = true) => {
      btn.classList.remove('btn-loading');
      btn.disabled = originalDisabled;
      btn.removeAttribute('aria-busy');
      
      if (success) {
        btn.classList.add('btn-success-flash');
        setTimeout(() => btn.classList.remove('btn-success-flash'), 500);
      }
      
      this.activeLoaders.delete(buttonId);
    };
  }

  /**
   * Clear button loading state
   * @param {HTMLElement|string} button - Button element or selector
   */
  clearButtonLoading(button) {
    const btn = typeof button === 'string' ? document.querySelector(button) : button;
    if (!btn) return;
    
    btn.classList.remove('btn-loading');
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
  }

  // ==================== SKELETON LOADERS ====================

  /**
   * Create a skeleton element
   * @param {string} type - Type of skeleton
   * @param {object} options - Options
   * @returns {HTMLElement}
   */
  createSkeleton(type = 'text', options = {}) {
    this.init();
    
    const el = document.createElement('div');
    el.className = `skeleton skeleton-${type}`;
    
    if (options.width) el.style.width = options.width;
    if (options.height) el.style.height = options.height;
    if (options.className) el.classList.add(options.className);
    
    return el;
  }

  /**
   * Create a trail card skeleton
   */
  createTrailCardSkeleton() {
    const card = document.createElement('div');
    card.className = 'skeleton-trail-card';
    card.innerHTML = `
      <div class="skeleton skeleton-image"></div>
      <div class="skeleton skeleton-title"></div>
      <div class="skeleton skeleton-text"></div>
      <div class="skeleton skeleton-text-sm"></div>
      <div style="display: flex; gap: 8px; margin-top: 12px;">
        <div class="skeleton skeleton-badge"></div>
        <div class="skeleton skeleton-badge"></div>
      </div>
    `;
    return card;
  }

  /**
   * Create a report card skeleton
   */
  createReportCardSkeleton() {
    const card = document.createElement('div');
    card.className = 'skeleton-report-card';
    card.innerHTML = `
      <div class="skeleton skeleton-icon"></div>
      <div class="skeleton-content">
        <div class="skeleton skeleton-title" style="width: 60%;"></div>
        <div class="skeleton skeleton-text" style="width: 80%;"></div>
        <div class="skeleton skeleton-text-sm" style="width: 40%;"></div>
      </div>
    `;
    return card;
  }

  /**
   * Create a list item skeleton
   */
  createListItemSkeleton() {
    const item = document.createElement('div');
    item.className = 'skeleton-list-item';
    item.innerHTML = `
      <div class="skeleton skeleton-avatar"></div>
      <div style="flex: 1; display: flex; flex-direction: column; gap: 6px;">
        <div class="skeleton skeleton-text" style="width: 70%;"></div>
        <div class="skeleton skeleton-text-sm" style="width: 50%;"></div>
      </div>
    `;
    return item;
  }

  /**
   * Show skeleton loaders in a container
   * @param {HTMLElement|string} container - Container
   * @param {number} count - Number of skeletons
   * @param {string} type - Type of skeleton
   */
  showSkeletons(container, count = 3, type = 'trail-card') {
    this.init();
    
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) return;
    
    // Store original content
    el.setAttribute('data-loading-original', el.innerHTML);
    el.innerHTML = '';
    
    const wrapper = document.createElement('div');
    wrapper.className = 'skeleton-wrapper';
    wrapper.style.display = 'flex';
    wrapper.style.flexDirection = 'column';
    wrapper.style.gap = '16px';
    
    for (let i = 0; i < count; i++) {
      let skeleton;
      switch (type) {
        case 'trail-card':
          skeleton = this.createTrailCardSkeleton();
          break;
        case 'report-card':
          skeleton = this.createReportCardSkeleton();
          break;
        case 'list-item':
          skeleton = this.createListItemSkeleton();
          break;
        default:
          skeleton = this.createSkeleton(type);
      }
      wrapper.appendChild(skeleton);
    }
    
    el.appendChild(wrapper);
  }

  /**
   * Hide skeleton loaders
   * @param {HTMLElement|string} container - Container
   * @param {string} newContent - New content (optional)
   */
  hideSkeletons(container, newContent = null) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) return;
    
    if (newContent !== null) {
      el.innerHTML = newContent;
    } else {
      const original = el.getAttribute('data-loading-original');
      if (original) {
        el.innerHTML = original;
        el.removeAttribute('data-loading-original');
      }
    }
    
    // Add fade-in animation to children
    Array.from(el.children).forEach((child, index) => {
      child.classList.add('fade-in');
      child.style.animationDelay = `${index * 50}ms`;
    });
  }

  // ==================== SPINNERS ====================

  /**
   * Create a spinner element
   * @param {string} size - Size: sm, md, lg
   * @param {string} color - Color variant
   */
  createSpinner(size = 'md', color = 'default') {
    this.init();
    
    const spinner = document.createElement('div');
    spinner.className = 'loading-spinner';
    
    if (size === 'sm') spinner.classList.add('loading-spinner-sm');
    if (size === 'lg') spinner.classList.add('loading-spinner-lg');
    if (color === 'white') spinner.classList.add('loading-spinner-white');
    
    return spinner;
  }

  /**
   * Create loading dots
   */
  createLoadingDots() {
    this.init();
    
    const dots = document.createElement('div');
    dots.className = 'loading-dots';
    dots.innerHTML = '<span></span><span></span><span></span>';
    return dots;
  }

  /**
   * Create inline loader with text
   * @param {string} text - Loading text
   */
  createInlineLoader(text = 'Loading...') {
    this.init();
    
    const loader = document.createElement('div');
    loader.className = 'inline-loader';
    loader.innerHTML = `
      <div class="loading-spinner loading-spinner-sm"></div>
      <span>${text}</span>
    `;
    return loader;
  }

  // ==================== CONTAINER LOADING ====================

  /**
   * Show loading state in a container
   * @param {HTMLElement|string} container - Container
   * @param {string} message - Loading message
   */
  showLoading(container, message = 'Loading...') {
    this.init();
    
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) return;
    
    el.setAttribute('data-loading-original', el.innerHTML);
    el.innerHTML = `
      <div class="content-loading">
        <div class="loading-spinner"></div>
        <div class="loading-text">${message}</div>
      </div>
    `;
  }

  /**
   * Hide loading state
   * @param {HTMLElement|string} container - Container
   * @param {string} newContent - New content
   */
  hideLoading(container, newContent = null) {
    this.hideSkeletons(container, newContent);
  }

  // ==================== PROGRESS BAR ====================

  /**
   * Create a progress bar
   * @param {object} options - Options
   */
  createProgressBar(options = {}) {
    this.init();
    
    const { indeterminate = false, striped = false, value = 0 } = options;
    
    const container = document.createElement('div');
    container.className = 'progress-container';
    
    const bar = document.createElement('div');
    bar.className = 'progress-bar';
    
    if (indeterminate) bar.classList.add('indeterminate');
    if (striped) bar.classList.add('striped');
    if (!indeterminate) bar.style.width = `${value}%`;
    
    container.appendChild(bar);
    
    return {
      element: container,
      update: (percent) => {
        bar.classList.remove('indeterminate');
        bar.style.width = `${Math.min(100, Math.max(0, percent))}%`;
      },
      setIndeterminate: () => {
        bar.classList.add('indeterminate');
        bar.style.width = '30%';
      }
    };
  }

  // ==================== FULL PAGE OVERLAY ====================

  /**
   * Show full-page loading overlay
   * @param {object} options - Options
   */
  showOverlay(options = {}) {
    this.init();
    
    const { 
      message = 'Loading...', 
      subtext = null,
      dark = false,
      progress = false 
    } = options;
    
    // Remove existing overlay
    this.hideOverlay();
    
    const overlay = document.createElement('div');
    overlay.id = 'app-loading-overlay';
    overlay.className = `loading-overlay${dark ? ' dark' : ''}`;
    
    let progressHTML = '';
    if (progress) {
      progressHTML = '<div class="progress-container" style="width: 200px;"><div class="progress-bar indeterminate"></div></div>';
    }
    
    overlay.innerHTML = `
      <div class="loading-content">
        <div class="loading-spinner loading-spinner-lg${dark ? ' loading-spinner-white' : ''}"></div>
        <div class="loading-text">${message}</div>
        ${subtext ? `<div class="loading-subtext">${subtext}</div>` : ''}
        ${progressHTML}
      </div>
    `;
    
    document.body.appendChild(overlay);
    
    return {
      element: overlay,
      updateMessage: (msg) => {
        const textEl = overlay.querySelector('.loading-text');
        if (textEl) textEl.textContent = msg;
      },
      updateProgress: (percent) => {
        const bar = overlay.querySelector('.progress-bar');
        if (bar) {
          bar.classList.remove('indeterminate');
          bar.style.width = `${percent}%`;
        }
      }
    };
  }

  /**
   * Hide full-page overlay
   */
  hideOverlay() {
    const overlay = document.getElementById('app-loading-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      setTimeout(() => overlay.remove(), 300);
    }
  }

  /**
   * Update overlay message
   * @param {string} message - New message
   */
  updateOverlayMessage(message) {
    const text = document.querySelector('#app-loading-overlay .loading-text');
    if (text) text.textContent = message;
  }

  // ==================== OPERATION WRAPPERS ====================

  /**
   * Wrap an async operation with overlay
   * @param {Function} asyncFn - Async function
   * @param {object} options - Options
   */
  async withOverlay(asyncFn, options = {}) {
    const overlay = this.showOverlay(options);
    
    try {
      return await asyncFn(overlay);
    } finally {
      this.hideOverlay();
    }
  }

  /**
   * Wrap an async operation with container loading
   * @param {HTMLElement|string} container - Container
   * @param {Function} asyncFn - Async function
   * @param {object} options - Options
   */
  async withLoading(container, asyncFn, options = {}) {
    const { 
      message = 'Loading...', 
      skeletonType = null, 
      skeletonCount = 3,
      showToast = false 
    } = options;
    
    if (skeletonType) {
      this.showSkeletons(container, skeletonCount, skeletonType);
    } else {
      this.showLoading(container, message);
    }
    
    try {
      const result = await asyncFn();
      return result;
    } catch (error) {
      if (showToast && window.toast) {
        window.toast.error(error.message || 'An error occurred');
      }
      throw error;
    }
  }

  /**
   * Wrap button click with loading state
   * @param {HTMLElement|string} button - Button
   * @param {Function} asyncFn - Async function
   * @param {object} options - Options
   */
  async withButtonLoading(button, asyncFn, options = {}) {
    const { showToast = true, successMessage = null } = options;
    
    const restore = this.setButtonLoading(button);
    
    try {
      const result = await asyncFn();
      restore(true);
      
      if (showToast && successMessage && window.toast) {
        window.toast.success(successMessage);
      }
      
      return result;
    } catch (error) {
      restore(false);
      
      if (showToast && window.toast) {
        window.toast.error(error.message || 'Operation failed');
      }
      
      throw error;
    }
  }

  // ==================== UTILITY ====================

  /**
   * Clear all active loaders
   */
  clearAll() {
    this.hideOverlay();
    
    this.activeLoaders.forEach(({ btn, originalHTML, originalDisabled }) => {
      btn.classList.remove('btn-loading');
      btn.disabled = originalDisabled;
      btn.removeAttribute('aria-busy');
    });
    
    this.activeLoaders.clear();
  }
}

// Create and export singleton
const loadingStates = new LoadingStates();

export { LoadingStates, loadingStates };
export default loadingStates;

// Make globally available
if (typeof window !== 'undefined') {
  window.loadingStates = loadingStates;
}

console.log('⏳ Enhanced loading states utility loaded');
