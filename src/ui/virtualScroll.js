/**
 * Virtual Scroll Component
 * Efficiently renders large lists by only rendering visible items
 * 
 * Features:
 * - Renders only visible items + buffer
 * - Smooth scrolling
 * - Dynamic item heights
 * - Lazy loading support
 * - Intersection Observer for visibility detection
 * 
 * @file src/ui/virtualScroll.js
 * @version 1.0
 */

/**
 * Virtual Scroll Manager
 */
export class VirtualScroll {
  constructor(options = {}) {
    this.container = null;
    this.itemHeight = options.itemHeight || 80;
    this.bufferSize = options.bufferSize || 5;
    this.items = [];
    this.renderedItems = new Map();
    this.renderItem = options.renderItem || this.defaultRenderItem;
    this.onItemVisible = options.onItemVisible || null;
    this.onLoadMore = options.onLoadMore || null;
    this.loadMoreThreshold = options.loadMoreThreshold || 200;
    
    // State
    this.scrollTop = 0;
    this.containerHeight = 0;
    this.totalHeight = 0;
    this.firstVisibleIndex = 0;
    this.lastVisibleIndex = 0;
    
    // Performance
    this.rafId = null;
    this.isUpdating = false;
    this.lastScrollTime = 0;
    
    // Dynamic heights cache
    this.heightCache = new Map();
    this.positionCache = [];
    
    // Intersection observer for lazy loading images
    this.observer = null;
  }

  /**
   * Initialize virtual scroll on a container
   * @param {HTMLElement|string} container - Container element or selector
   * @param {Array} items - Array of items to render
   */
  init(container, items = []) {
    this.container = typeof container === 'string' 
      ? document.querySelector(container) 
      : container;
    
    if (!this.container) {
      console.error('[VirtualScroll] Container not found');
      return;
    }

    this.items = items;
    this.containerHeight = this.container.clientHeight;
    
    // Setup container styles
    this.container.style.overflow = 'auto';
    this.container.style.position = 'relative';
    
    // Create content wrapper
    this.wrapper = document.createElement('div');
    this.wrapper.className = 'virtual-scroll-wrapper';
    this.wrapper.style.position = 'relative';
    this.wrapper.style.width = '100%';
    this.container.appendChild(this.wrapper);
    
    // Create viewport for rendered items
    this.viewport = document.createElement('div');
    this.viewport.className = 'virtual-scroll-viewport';
    this.viewport.style.position = 'absolute';
    this.viewport.style.width = '100%';
    this.viewport.style.willChange = 'transform';
    this.wrapper.appendChild(this.viewport);
    
    // Calculate initial positions
    this.calculatePositions();
    
    // Setup event listeners
    this.setupEventListeners();
    
    // Setup intersection observer
    this.setupIntersectionObserver();
    
    // Initial render
    this.update();
    
    console.log(`[VirtualScroll] Initialized with ${items.length} items`);
  }

  /**
   * Calculate positions for all items (supports dynamic heights)
   */
  calculatePositions() {
    this.positionCache = [];
    let currentTop = 0;
    
    for (let i = 0; i < this.items.length; i++) {
      const height = this.heightCache.get(i) || this.itemHeight;
      this.positionCache.push({
        top: currentTop,
        height: height
      });
      currentTop += height;
    }
    
    this.totalHeight = currentTop;
    this.wrapper.style.height = `${this.totalHeight}px`;
  }

  /**
   * Setup scroll and resize event listeners
   */
  setupEventListeners() {
    // Scroll handler with RAF throttling
    this.container.addEventListener('scroll', () => {
      if (this.rafId) return;
      
      this.rafId = requestAnimationFrame(() => {
        this.scrollTop = this.container.scrollTop;
        this.update();
        this.rafId = null;
        
        // Check if we need to load more
        this.checkLoadMore();
      });
    }, { passive: true });
    
    // Resize handler with debounce
    let resizeTimeout;
    const resizeObserver = new ResizeObserver(() => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        this.containerHeight = this.container.clientHeight;
        this.update();
      }, 100);
    });
    
    resizeObserver.observe(this.container);
  }

  /**
   * Setup intersection observer for lazy loading
   */
  setupIntersectionObserver() {
    this.observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting && this.onItemVisible) {
            const index = parseInt(entry.target.dataset.index, 10);
            this.onItemVisible(index, this.items[index]);
          }
        });
      },
      {
        root: this.container,
        rootMargin: '50px',
        threshold: 0.1
      }
    );
  }

  /**
   * Update visible items
   */
  update() {
    if (this.isUpdating || this.items.length === 0) return;
    this.isUpdating = true;
    
    // Find visible range using binary search
    const { first, last } = this.findVisibleRange();
    
    // Add buffer
    const firstWithBuffer = Math.max(0, first - this.bufferSize);
    const lastWithBuffer = Math.min(this.items.length - 1, last + this.bufferSize);
    
    // Track which items to remove
    const toRemove = new Set(this.renderedItems.keys());
    
    // Render visible items
    for (let i = firstWithBuffer; i <= lastWithBuffer; i++) {
      toRemove.delete(i);
      
      if (!this.renderedItems.has(i)) {
        this.renderItemAtIndex(i);
      }
    }
    
    // Remove items that are no longer visible
    toRemove.forEach(index => {
      const element = this.renderedItems.get(index);
      if (element) {
        this.observer?.unobserve(element);
        element.remove();
        this.renderedItems.delete(index);
      }
    });
    
    // Update viewport position for smooth scrolling
    const offsetTop = this.positionCache[firstWithBuffer]?.top || 0;
    this.viewport.style.transform = `translateY(${offsetTop}px)`;
    
    this.firstVisibleIndex = first;
    this.lastVisibleIndex = last;
    this.isUpdating = false;
  }

  /**
   * Find visible range using binary search
   */
  findVisibleRange() {
    const scrollTop = this.scrollTop;
    const scrollBottom = scrollTop + this.containerHeight;
    
    // Binary search for first visible item
    let first = this.binarySearch(scrollTop);
    
    // Find last visible item
    let last = first;
    while (last < this.items.length - 1) {
      const pos = this.positionCache[last + 1];
      if (pos && pos.top < scrollBottom) {
        last++;
      } else {
        break;
      }
    }
    
    return { first, last };
  }

  /**
   * Binary search for item at scroll position
   */
  binarySearch(scrollTop) {
    let low = 0;
    let high = this.items.length - 1;
    
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      const pos = this.positionCache[mid];
      
      if (pos.top + pos.height < scrollTop) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    
    return low;
  }

  /**
   * Render a single item at index
   */
  renderItemAtIndex(index) {
    const item = this.items[index];
    const position = this.positionCache[index];
    
    if (!item || !position) return;
    
    // Create item element
    const element = this.renderItem(item, index);
    element.dataset.index = index;
    element.style.position = 'absolute';
    element.style.top = `${position.top - (this.positionCache[this.firstVisibleIndex]?.top || 0)}px`;
    element.style.width = '100%';
    element.classList.add('virtual-scroll-item');
    
    this.viewport.appendChild(element);
    this.renderedItems.set(index, element);
    
    // Observe for lazy loading
    this.observer?.observe(element);
    
    // Measure actual height if different from estimate
    requestAnimationFrame(() => {
      const actualHeight = element.offsetHeight;
      if (actualHeight !== position.height) {
        this.heightCache.set(index, actualHeight);
        this.calculatePositions();
      }
    });
  }

  /**
   * Default item renderer
   */
  defaultRenderItem(item, index) {
    const div = document.createElement('div');
    div.className = 'virtual-scroll-item-default';
    div.style.padding = '16px';
    div.style.borderBottom = '1px solid #eee';
    div.innerHTML = `<span>Item ${index}</span>`;
    return div;
  }

  /**
   * Check if we need to load more items
   */
  checkLoadMore() {
    if (!this.onLoadMore) return;
    
    const scrollBottom = this.scrollTop + this.containerHeight;
    const remaining = this.totalHeight - scrollBottom;
    
    if (remaining < this.loadMoreThreshold) {
      this.onLoadMore();
    }
  }

  /**
   * Update items and re-render
   */
  setItems(items) {
    this.items = items;
    this.heightCache.clear();
    this.calculatePositions();
    
    // Clear current renders
    this.renderedItems.forEach((element, index) => {
      this.observer?.unobserve(element);
      element.remove();
    });
    this.renderedItems.clear();
    
    this.update();
  }

  /**
   * Append items (for infinite scroll)
   */
  appendItems(newItems) {
    const startIndex = this.items.length;
    this.items = [...this.items, ...newItems];
    this.calculatePositions();
    this.update();
  }

  /**
   * Prepend items
   */
  prependItems(newItems) {
    this.items = [...newItems, ...this.items];
    
    // Shift height cache
    const newCache = new Map();
    this.heightCache.forEach((height, index) => {
      newCache.set(index + newItems.length, height);
    });
    this.heightCache = newCache;
    
    this.calculatePositions();
    
    // Adjust scroll position to maintain view
    const addedHeight = newItems.length * this.itemHeight;
    this.container.scrollTop += addedHeight;
    
    this.update();
  }

  /**
   * Scroll to specific item
   */
  scrollToItem(index, behavior = 'smooth') {
    if (index < 0 || index >= this.items.length) return;
    
    const position = this.positionCache[index];
    if (position) {
      this.container.scrollTo({
        top: position.top,
        behavior
      });
    }
  }

  /**
   * Scroll to top
   */
  scrollToTop(behavior = 'smooth') {
    this.container.scrollTo({
      top: 0,
      behavior
    });
  }

  /**
   * Scroll to bottom
   */
  scrollToBottom(behavior = 'smooth') {
    this.container.scrollTo({
      top: this.totalHeight,
      behavior
    });
  }

  /**
   * Refresh item at index (re-render)
   */
  refreshItem(index) {
    const element = this.renderedItems.get(index);
    if (element) {
      this.observer?.unobserve(element);
      element.remove();
      this.renderedItems.delete(index);
      this.renderItemAtIndex(index);
    }
  }

  /**
   * Get currently visible items
   */
  getVisibleItems() {
    const visible = [];
    for (let i = this.firstVisibleIndex; i <= this.lastVisibleIndex; i++) {
      if (this.items[i]) {
        visible.push({ index: i, item: this.items[i] });
      }
    }
    return visible;
  }

  /**
   * Destroy virtual scroll
   */
  destroy() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
    }
    
    this.observer?.disconnect();
    
    this.renderedItems.forEach(element => element.remove());
    this.renderedItems.clear();
    
    if (this.wrapper) {
      this.wrapper.remove();
    }
    
    this.items = [];
    this.heightCache.clear();
    this.positionCache = [];
    
    console.log('[VirtualScroll] Destroyed');
  }
}

/**
 * Create a virtual scroll instance with common defaults
 */
export function createVirtualScroll(container, items, options = {}) {
  const vs = new VirtualScroll(options);
  vs.init(container, items);
  return vs;
}

/**
 * Virtual scroll styles (inject once)
 */
export function injectVirtualScrollStyles() {
  if (document.getElementById('virtual-scroll-styles')) return;
  
  const style = document.createElement('style');
  style.id = 'virtual-scroll-styles';
  style.textContent = `
    .virtual-scroll-wrapper {
      min-height: 100%;
    }
    
    .virtual-scroll-viewport {
      transform: translateZ(0);
    }
    
    .virtual-scroll-item {
      box-sizing: border-box;
    }
    
    .virtual-scroll-item-default {
      background: white;
      transition: background-color 0.2s ease;
    }
    
    .virtual-scroll-item-default:hover {
      background: #f5f5f5;
    }
    
    /* Loading placeholder */
    .virtual-scroll-loading {
      display: flex;
      justify-content: center;
      padding: 20px;
      color: #666;
    }
    
    /* Empty state */
    .virtual-scroll-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 40px 20px;
      color: #999;
      text-align: center;
    }
  `;
  
  document.head.appendChild(style);
}

// Auto-inject styles
injectVirtualScrollStyles();

export default VirtualScroll;
