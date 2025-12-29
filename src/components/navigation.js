/**
 * Unified Navigation Component
 * Consolidates globalNav.js and unifiedNav.js into a single, maintainable component
 * 
 * Features:
 * - Bottom navigation bar with Home, Add, Search, Profile
 * - Action sheets for Add and Search options
 * - Auth-aware profile button
 * - Fullscreen toggle support
 * - Haptic feedback integration
 * - Keyboard navigation support
 * - Memory-efficient event handling
 * 
 * @file src/components/navigation.js
 * @version 3.0 - Consolidated
 */

// SVG Icons (optimized, 24x24)
const ICONS = {
  home: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>`,
  add: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>`,
  profile: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>`,
  trail: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`,
  report: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>`,
  map: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>`
};

/**
 * Navigation Component Class
 */
export class Navigation {
  constructor(options = {}) {
    // Configuration
    this.currentPage = options.currentPage || this.detectCurrentPage();
    this.onNavigate = options.onNavigate || null;
    this.enableHaptics = options.enableHaptics !== false;
    
    // DOM elements
    this.navElement = null;
    this.actionSheetOverlay = null;
    
    // State
    this.isHidden = false;
    this.isSignedIn = false;
    this.userName = null;
    this.activeSheet = null;
    this.lastFocusedElement = null;
    
    // Event handlers (stored for cleanup)
    this.boundHandlers = new Map();
    
    // Auth check interval
    this.authCheckInterval = null;
  }

  /**
   * Detect current page from URL
   */
  detectCurrentPage() {
    const path = window.location.pathname.toLowerCase();
    if (path.includes('tracker')) return 'tracker';
    if (path.includes('reports')) return 'reports';
    if (path.includes('profile')) return 'profile';
    if (path.includes('admin')) return 'admin';
    return 'home';
  }

  /**
   * Initialize and mount the navigation
   */
  init() {
    // Prevent double initialization
    if (this.navElement) {
      console.warn('[Navigation] Already initialized');
      return this;
    }

    // Add body class for proper page offset
    document.body.classList.add('has-bottom-nav');
    
    if (this.currentPage === 'tracker') {
      document.body.classList.add('tracker-page');
    }
    
    // Render components
    this.render();
    this.createActionSheetOverlay();
    
    // Bind events
    this.bindEvents();
    
    // Check auth state
    this.checkAuthState();
    
    console.log('[Navigation] Initialized on page:', this.currentPage);
    return this;
  }

  /**
   * Render the navigation bar
   */
  render() {
    const nav = document.createElement('nav');
    nav.className = 'global-bottom-nav';
    nav.id = 'globalBottomNav';
    nav.setAttribute('role', 'navigation');
    nav.setAttribute('aria-label', 'Main navigation');

    nav.innerHTML = `
      <a href="index.html" 
         class="global-nav-item ${this.currentPage === 'home' ? 'active' : ''}" 
         aria-label="Home"
         aria-current="${this.currentPage === 'home' ? 'page' : 'false'}"
         data-page="home">
        <span class="nav-icon">${ICONS.home}</span>
        <span class="nav-label">Home</span>
      </a>

      <div class="global-nav-fab-container">
        <button class="global-nav-fab" 
                id="globalNavAdd" 
                aria-label="Add new content" 
                aria-haspopup="dialog"
                aria-expanded="false">
          ${ICONS.add}
        </button>
        <span class="global-nav-fab-label">Add</span>
      </div>

      <div class="global-nav-fab-container">
        <button class="global-nav-fab search-fab" 
                id="globalNavSearch" 
                aria-label="Search" 
                aria-haspopup="dialog"
                aria-expanded="false">
          ${ICONS.search}
        </button>
        <span class="global-nav-fab-label">Search</span>
      </div>

      <button class="global-nav-item ${this.currentPage === 'profile' ? 'active' : ''}" 
              aria-label="Profile" 
              id="globalNavProfile" 
              data-page="profile">
        <span class="nav-icon">${ICONS.profile}</span>
        <span class="nav-label" id="profileLabel">Profile</span>
      </button>
    `;

    this.navElement = nav;
    document.body.appendChild(nav);
  }

  /**
   * Create the action sheet overlay
   */
  createActionSheetOverlay() {
    const overlay = document.createElement('div');
    overlay.className = 'action-sheet-overlay';
    overlay.id = 'actionSheetOverlay';
    overlay.setAttribute('role', 'presentation');
    
    overlay.innerHTML = `
      <div class="action-sheet" 
           role="dialog" 
           aria-modal="true"
           aria-labelledby="actionSheetTitle">
        <div class="action-sheet-header">
          <h2 class="action-sheet-title" id="actionSheetTitle">Choose an option</h2>
          <button class="action-sheet-close" aria-label="Close menu">${ICONS.close}</button>
        </div>
        <div class="action-sheet-options" id="actionSheetOptions" role="menu">
        </div>
      </div>
    `;

    this.actionSheetOverlay = overlay;
    document.body.appendChild(overlay);
  }

  /**
   * Bind event listeners with cleanup tracking
   */
  bindEvents() {
    // Add button
    const addBtn = document.getElementById('globalNavAdd');
    if (addBtn) {
      const addHandler = (e) => {
        e.preventDefault();
        this.triggerHaptic('light');
        this.showAddSheet();
      };
      addBtn.addEventListener('click', addHandler);
      this.boundHandlers.set('addBtn', { element: addBtn, event: 'click', handler: addHandler });
    }

    // Search button
    const searchBtn = document.getElementById('globalNavSearch');
    if (searchBtn) {
      const searchHandler = (e) => {
        e.preventDefault();
        this.triggerHaptic('light');
        this.showSearchSheet();
      };
      searchBtn.addEventListener('click', searchHandler);
      this.boundHandlers.set('searchBtn', { element: searchBtn, event: 'click', handler: searchHandler });
    }

    // Overlay click (close)
    const overlayHandler = (e) => {
      if (e.target === this.actionSheetOverlay) {
        this.closeActionSheet();
      }
    };
    this.actionSheetOverlay.addEventListener('click', overlayHandler);
    this.boundHandlers.set('overlay', { element: this.actionSheetOverlay, event: 'click', handler: overlayHandler });

    // Close button
    const closeBtn = this.actionSheetOverlay.querySelector('.action-sheet-close');
    if (closeBtn) {
      const closeHandler = () => this.closeActionSheet();
      closeBtn.addEventListener('click', closeHandler);
      this.boundHandlers.set('closeBtn', { element: closeBtn, event: 'click', handler: closeHandler });
    }

    // Keyboard navigation
    const keyHandler = (e) => {
      if (e.key === 'Escape' && this.activeSheet) {
        this.closeActionSheet();
      }
    };
    document.addEventListener('keydown', keyHandler);
    this.boundHandlers.set('keyboard', { element: document, event: 'keydown', handler: keyHandler });

    // Hardware back button
    const popstateHandler = () => {
      if (this.activeSheet) {
        this.closeActionSheet();
      }
    };
    window.addEventListener('popstate', popstateHandler);
    this.boundHandlers.set('popstate', { element: window, event: 'popstate', handler: popstateHandler });

    // Fullscreen toggle
    const fullscreenHandler = (e) => {
      if (e.detail?.fullscreen) {
        this.hide();
      } else {
        this.show();
      }
    };
    window.addEventListener('fullscreenToggle', fullscreenHandler);
    this.boundHandlers.set('fullscreen', { element: window, event: 'fullscreenToggle', handler: fullscreenHandler });
  }

  /**
   * Check and update auth state
   */
  checkAuthState() {
    const profileItem = document.getElementById('globalNavProfile');
    const profileLabel = document.getElementById('profileLabel');
    if (!profileItem || !profileLabel) return;

    const updateAuthUI = () => {
      // Check various auth indicators
      const firebaseUser = window.auth?.currentUser;
      const authIndicator = document.querySelector('.auth-status.signed-in');
      const localToken = localStorage.getItem('accessNature_authToken');
      
      this.isSignedIn = !!(firebaseUser || authIndicator || localToken);
      
      if (this.isSignedIn) {
        this.userName = firebaseUser?.displayName || 
                       firebaseUser?.email?.split('@')[0] ||
                       localStorage.getItem('accessNature_userName') ||
                       'You';
        
        const displayName = this.userName.length > 10 
          ? this.userName.substring(0, 10) + '…' 
          : this.userName;
        
        profileItem.classList.add('signed-in');
        profileLabel.textContent = displayName;
        profileItem.setAttribute('aria-label', `Profile: ${this.userName}`);
      } else {
        profileItem.classList.remove('signed-in');
        profileLabel.textContent = 'Sign In';
        profileItem.setAttribute('aria-label', 'Sign in to your account');
      }
    };

    // Profile button click
    const profileHandler = () => {
      this.triggerHaptic('light');
      if (this.isSignedIn) {
        window.location.href = 'profile.html';
      } else {
        this.openAuthModal();
      }
    };
    profileItem.addEventListener('click', profileHandler);
    this.boundHandlers.set('profile', { element: profileItem, event: 'click', handler: profileHandler });

    // Initial check
    updateAuthUI();

    // Listen for auth changes
    const authChangeHandler = () => updateAuthUI();
    window.addEventListener('authStateChanged', authChangeHandler);
    this.boundHandlers.set('authChange', { element: window, event: 'authStateChanged', handler: authChangeHandler });
    
    // Firebase auth state listener
    if (window.auth?.onAuthStateChanged) {
      window.auth.onAuthStateChanged(updateAuthUI);
    }
    
    // Periodic check during load (limited)
    let checks = 0;
    this.authCheckInterval = setInterval(() => {
      updateAuthUI();
      checks++;
      if (checks >= 10) {
        clearInterval(this.authCheckInterval);
        this.authCheckInterval = null;
      }
    }, 500);
  }

  /**
   * Open auth modal
   */
  openAuthModal() {
    // Try modal element
    const authModal = document.getElementById('authModal');
    if (authModal) {
      authModal.classList.remove('hidden');
      authModal.style.display = 'flex';
      return;
    }
    
    // Try global function
    if (window.openAuthModal) {
      window.openAuthModal();
      return;
    }
    
    // Try auth indicator
    const authIndicator = document.querySelector('.auth-status:not(.signed-in)');
    if (authIndicator) {
      authIndicator.click();
      return;
    }
    
    // Fallback: redirect
    window.location.href = 'index.html?signin=true';
  }

  /**
   * Show "Add" action sheet
   */
  showAddSheet() {
    const options = `
      <button class="action-sheet-option" data-action="record-trail" role="menuitem">
        <div class="option-icon">${ICONS.trail}</div>
        <div class="option-content">
          <div class="option-title">Record Trail</div>
          <div class="option-desc">Track and document an accessible route</div>
        </div>
      </button>
      <button class="action-sheet-option" data-action="report-issue" role="menuitem">
        <div class="option-icon">${ICONS.report}</div>
        <div class="option-content">
          <div class="option-title">Report Issue</div>
          <div class="option-desc">Report an accessibility barrier</div>
        </div>
      </button>
    `;

    this.showActionSheet('Contribute', options, 'add');
    document.getElementById('globalNavAdd')?.setAttribute('aria-expanded', 'true');
  }

  /**
   * Show "Search" action sheet
   */
  showSearchSheet() {
    const options = `
      <button class="action-sheet-option" data-action="find-trails" role="menuitem">
        <div class="option-icon">${ICONS.map}</div>
        <div class="option-content">
          <div class="option-title">Find Trails</div>
          <div class="option-desc">Search accessible trail guides</div>
        </div>
      </button>
      <button class="action-sheet-option" data-action="find-reports" role="menuitem">
        <div class="option-icon">${ICONS.report}</div>
        <div class="option-content">
          <div class="option-title">Find Reports</div>
          <div class="option-desc">Browse accessibility reports near you</div>
        </div>
      </button>
    `;

    this.showActionSheet('Discover', options, 'search');
    document.getElementById('globalNavSearch')?.setAttribute('aria-expanded', 'true');
  }

  /**
   * Show action sheet with content
   */
  showActionSheet(title, optionsHTML, sheetType) {
    const titleEl = document.getElementById('actionSheetTitle');
    const optionsEl = document.getElementById('actionSheetOptions');
    
    if (titleEl) titleEl.textContent = title;
    if (optionsEl) optionsEl.innerHTML = optionsHTML;

    // Bind option clicks
    const options = optionsEl.querySelectorAll('.action-sheet-option');
    options.forEach(option => {
      option.addEventListener('click', () => {
        this.triggerHaptic('selection');
        const action = option.getAttribute('data-action');
        this.handleAction(action);
      });
    });

    // Add history state
    history.pushState({ actionSheet: true }, '');
    
    // Show overlay
    this.actionSheetOverlay?.classList.add('active');
    this.activeSheet = sheetType;
    
    // Focus first option
    setTimeout(() => {
      options[0]?.focus();
    }, 300);

    // Trap focus
    this.trapFocus(this.actionSheetOverlay.querySelector('.action-sheet'));
  }

  /**
   * Close action sheet
   */
  closeActionSheet() {
    this.actionSheetOverlay?.classList.remove('active');
    this.activeSheet = null;
    
    // Update ARIA
    document.getElementById('globalNavAdd')?.setAttribute('aria-expanded', 'false');
    document.getElementById('globalNavSearch')?.setAttribute('aria-expanded', 'false');
    
    // Return focus
    if (this.lastFocusedElement) {
      this.lastFocusedElement.focus();
      this.lastFocusedElement = null;
    }
  }

  /**
   * Handle action selection
   */
  handleAction(action) {
    this.closeActionSheet();
    this.triggerHaptic('success');

    const path = window.location.pathname;

    switch (action) {
      case 'record-trail':
        window.location.href = 'tracker.html';
        break;
        
      case 'report-issue':
        if (path.includes('reports')) {
          window.openReportModal?.();
        } else {
          window.location.href = 'reports.html?action=create';
        }
        break;
        
      case 'find-trails':
        if (path.includes('index') || path === '/' || path.endsWith('/')) {
          window.openTrailBrowser?.();
          // Scroll to trail browser
          document.getElementById('trailBrowser')?.scrollIntoView({ behavior: 'smooth' });
        } else {
          window.location.href = 'index.html?action=search-trails';
        }
        break;
        
      case 'find-reports':
        if (path.includes('reports')) {
          window.focusReportSearch?.();
          document.querySelector('.search-input')?.focus();
        } else {
          window.location.href = 'reports.html?action=search';
        }
        break;
    }

    // Callback
    this.onNavigate?.(action);
  }

  /**
   * Trap focus within element
   */
  trapFocus(element) {
    if (!element) return;
    
    this.lastFocusedElement = document.activeElement;
    
    const focusable = element.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    
    if (focusable.length === 0) return;
    
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    
    const trapHandler = (e) => {
      if (e.key !== 'Tab') return;
      
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    
    element.addEventListener('keydown', trapHandler);
    
    // Store for cleanup
    this.boundHandlers.set('focusTrap', { element, event: 'keydown', handler: trapHandler });
  }

  /**
   * Trigger haptic feedback
   */
  triggerHaptic(type = 'light') {
    if (!this.enableHaptics) return;
    
    try {
      // Try imported haptics module
      if (window.haptics && window.haptics[type]) {
        window.haptics[type]();
      } else if (navigator.vibrate) {
        const patterns = {
          light: 10,
          selection: [10, 30, 10],
          success: [10, 50, 10],
          error: [50, 30, 50]
        };
        navigator.vibrate(patterns[type] || 10);
      }
    } catch (e) {
      // Haptics not available
    }
  }

  /**
   * Set active navigation item
   */
  setActive(page) {
    const items = this.navElement?.querySelectorAll('.global-nav-item');
    items?.forEach(item => {
      const isActive = item.getAttribute('data-page') === page;
      item.classList.toggle('active', isActive);
      item.setAttribute('aria-current', isActive ? 'page' : 'false');
    });
    this.currentPage = page;
  }

  /**
   * Show navigation
   */
  show() {
    if (this.navElement) {
      this.navElement.classList.remove('hidden');
      this.navElement.setAttribute('aria-hidden', 'false');
      this.isHidden = false;
    }
  }

  /**
   * Hide navigation
   */
  hide() {
    if (this.navElement) {
      this.navElement.classList.add('hidden');
      this.navElement.setAttribute('aria-hidden', 'true');
      this.isHidden = true;
    }
  }

  /**
   * Toggle visibility
   */
  toggle() {
    this.isHidden ? this.show() : this.hide();
  }

  /**
   * Destroy component and cleanup
   */
  destroy() {
    // Clear auth check interval
    if (this.authCheckInterval) {
      clearInterval(this.authCheckInterval);
    }

    // Remove all event listeners
    this.boundHandlers.forEach(({ element, event, handler }) => {
      element.removeEventListener(event, handler);
    });
    this.boundHandlers.clear();

    // Remove DOM elements
    this.navElement?.remove();
    this.actionSheetOverlay?.remove();
    
    // Remove body classes
    document.body.classList.remove('has-bottom-nav', 'tracker-page');
    
    // Clear references
    this.navElement = null;
    this.actionSheetOverlay = null;
    
    console.log('[Navigation] Destroyed and cleaned up');
  }
}

// Singleton instance
let navigationInstance = null;

/**
 * Initialize navigation (creates singleton)
 */
export function initNavigation(options = {}) {
  if (!navigationInstance) {
    navigationInstance = new Navigation(options);
    navigationInstance.init();
    window.globalNav = navigationInstance;
  }
  return navigationInstance;
}

/**
 * Get navigation instance
 */
export function getNavigation() {
  return navigationInstance;
}

/**
 * Alias for backward compatibility
 */
export const initGlobalNav = initNavigation;
export const getGlobalNav = getNavigation;
export const GlobalNav = Navigation;

export default Navigation;
