/**
 * Inline Form Validation Utility
 * Real-time validation with ARIA-live announcements
 * 
 * Features:
 * - Real-time field validation
 * - Debounced input handling
 * - ARIA-live announcements for accessibility
 * - Custom validation rules
 * - Form-level validation
 * - Visual feedback states
 * 
 * @file src/utils/formValidation.js
 * @version 1.0
 */

/**
 * Built-in validation rules
 */
const VALIDATION_RULES = {
  required: {
    validate: (value) => value !== null && value !== undefined && value.toString().trim() !== '',
    message: 'This field is required'
  },
  
  email: {
    validate: (value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    message: 'Please enter a valid email address'
  },
  
  minLength: (min) => ({
    validate: (value) => !value || value.length >= min,
    message: `Must be at least ${min} characters`
  }),
  
  maxLength: (max) => ({
    validate: (value) => !value || value.length <= max,
    message: `Must be no more than ${max} characters`
  }),
  
  pattern: (regex, message) => ({
    validate: (value) => !value || regex.test(value),
    message: message || 'Invalid format'
  }),
  
  min: (minVal) => ({
    validate: (value) => !value || parseFloat(value) >= minVal,
    message: `Must be at least ${minVal}`
  }),
  
  max: (maxVal) => ({
    validate: (value) => !value || parseFloat(value) <= maxVal,
    message: `Must be no more than ${maxVal}`
  }),
  
  match: (fieldName, getMessage) => ({
    validate: (value, formData) => !value || value === formData[fieldName],
    message: getMessage ? getMessage(fieldName) : `Must match ${fieldName}`
  }),
  
  url: {
    validate: (value) => {
      if (!value) return true;
      try {
        new URL(value);
        return true;
      } catch {
        return false;
      }
    },
    message: 'Please enter a valid URL'
  },
  
  phone: {
    validate: (value) => !value || /^[\d\s\-+()]{10,}$/.test(value),
    message: 'Please enter a valid phone number'
  },
  
  alphanumeric: {
    validate: (value) => !value || /^[a-zA-Z0-9]+$/.test(value),
    message: 'Only letters and numbers allowed'
  },
  
  noSpaces: {
    validate: (value) => !value || !/\s/.test(value),
    message: 'Spaces are not allowed'
  }
};

/**
 * Debounce utility
 */
function debounce(fn, delay) {
  let timeoutId;
  return function(...args) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn.apply(this, args), delay);
  };
}

/**
 * Form Validator Class
 */
class FormValidator {
  constructor(form, options = {}) {
    this.form = typeof form === 'string' ? document.querySelector(form) : form;
    
    if (!this.form) {
      console.error('[FormValidator] Form not found');
      return;
    }
    
    // Options
    this.options = {
      validateOnInput: true,
      validateOnBlur: true,
      debounceDelay: 300,
      showSuccessState: true,
      scrollToError: true,
      ...options
    };
    
    // State
    this.fields = new Map();
    this.errors = new Map();
    this.touched = new Set();
    this.isValid = true;
    
    // Callbacks
    this.onValidate = options.onValidate || null;
    this.onSubmit = options.onSubmit || null;
    this.onError = options.onError || null;
    
    // Initialize
    this.init();
  }

  /**
   * Initialize validator
   */
  init() {
    // Inject styles
    this.injectStyles();
    
    // Setup form
    this.form.setAttribute('novalidate', 'true');
    this.form.addEventListener('submit', (e) => this.handleSubmit(e));
    
    // Setup fields
    this.setupFields();
    
    console.log('[FormValidator] Initialized');
  }

  /**
   * Inject validation styles
   */
  injectStyles() {
    if (document.getElementById('form-validation-styles')) return;
    
    const styles = document.createElement('style');
    styles.id = 'form-validation-styles';
    styles.textContent = `
      /* Field states */
      .field-valid {
        border-color: var(--color-success, #10b981) !important;
      }
      
      .field-error {
        border-color: var(--color-danger, #ef4444) !important;
      }
      
      .field-error:focus {
        box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.2) !important;
      }
      
      .field-valid:focus {
        box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.2) !important;
      }
      
      /* Error message */
      .field-error-message {
        color: var(--color-danger, #ef4444);
        font-size: 12px;
        margin-top: 4px;
        display: flex;
        align-items: center;
        gap: 4px;
        animation: error-appear 0.2s ease;
      }
      
      .field-error-message::before {
        content: '⚠';
        font-size: 14px;
      }
      
      @keyframes error-appear {
        from {
          opacity: 0;
          transform: translateY(-4px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
      
      /* Success indicator */
      .field-success-indicator {
        position: absolute;
        right: 12px;
        top: 50%;
        transform: translateY(-50%);
        color: var(--color-success, #10b981);
        font-size: 16px;
        animation: success-pop 0.3s ease;
      }
      
      @keyframes success-pop {
        0% { transform: translateY(-50%) scale(0); }
        50% { transform: translateY(-50%) scale(1.2); }
        100% { transform: translateY(-50%) scale(1); }
      }
      
      /* Field wrapper for positioning */
      .field-wrapper {
        position: relative;
      }
      
      /* Shake animation for errors */
      .field-shake {
        animation: field-shake 0.4s ease;
      }
      
      @keyframes field-shake {
        0%, 100% { transform: translateX(0); }
        20%, 60% { transform: translateX(-5px); }
        40%, 80% { transform: translateX(5px); }
      }
      
      /* Screen reader only */
      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }
    `;
    
    document.head.appendChild(styles);
  }

  /**
   * Setup form fields
   */
  setupFields() {
    const inputs = this.form.querySelectorAll('input, select, textarea');
    
    inputs.forEach(input => {
      const name = input.name || input.id;
      if (!name) return;
      
      // Create error container
      this.createErrorContainer(input);
      
      // Debounced input handler
      const debouncedValidate = debounce(() => {
        if (this.touched.has(name)) {
          this.validateField(name);
        }
      }, this.options.debounceDelay);
      
      // Input event
      if (this.options.validateOnInput) {
        input.addEventListener('input', debouncedValidate);
      }
      
      // Blur event
      if (this.options.validateOnBlur) {
        input.addEventListener('blur', () => {
          this.touched.add(name);
          this.validateField(name);
        });
      }
      
      // Focus event (clear error state temporarily)
      input.addEventListener('focus', () => {
        input.classList.remove('field-shake');
      });
    });
  }

  /**
   * Create error container for a field
   */
  createErrorContainer(input) {
    const name = input.name || input.id;
    
    // Check if already has error container
    let errorContainer = input.parentElement.querySelector('.field-error-message');
    if (!errorContainer) {
      errorContainer = document.createElement('div');
      errorContainer.className = 'field-error-message';
      errorContainer.id = `${name}-error`;
      errorContainer.setAttribute('role', 'alert');
      errorContainer.setAttribute('aria-live', 'polite');
      errorContainer.style.display = 'none';
      
      // Insert after input
      input.insertAdjacentElement('afterend', errorContainer);
    }
    
    // Link input to error
    input.setAttribute('aria-describedby', errorContainer.id);
    
    return errorContainer;
  }

  /**
   * Add validation rules for a field
   * @param {string} fieldName - Field name
   * @param {Array|Object} rules - Validation rules
   */
  addRules(fieldName, rules) {
    const ruleArray = Array.isArray(rules) ? rules : [rules];
    this.fields.set(fieldName, ruleArray);
    return this;
  }

  /**
   * Add multiple field rules at once
   * @param {Object} fieldsConfig - { fieldName: rules, ... }
   */
  addFieldRules(fieldsConfig) {
    Object.entries(fieldsConfig).forEach(([fieldName, rules]) => {
      this.addRules(fieldName, rules);
    });
    return this;
  }

  /**
   * Validate a single field
   * @param {string} fieldName - Field name
   * @returns {boolean} - Whether field is valid
   */
  validateField(fieldName) {
    const input = this.form.querySelector(`[name="${fieldName}"], #${fieldName}`);
    if (!input) return true;
    
    const rules = this.fields.get(fieldName) || [];
    const value = input.value;
    const formData = this.getFormData();
    
    let fieldError = null;
    
    for (const rule of rules) {
      const ruleObj = typeof rule === 'string' ? VALIDATION_RULES[rule] : rule;
      
      if (!ruleObj) continue;
      
      const isValid = ruleObj.validate(value, formData);
      
      if (!isValid) {
        fieldError = ruleObj.message;
        break;
      }
    }
    
    // Update error state
    if (fieldError) {
      this.errors.set(fieldName, fieldError);
      this.showFieldError(input, fieldError);
    } else {
      this.errors.delete(fieldName);
      this.showFieldSuccess(input);
    }
    
    // Update overall validity
    this.isValid = this.errors.size === 0;
    
    // Callback
    this.onValidate?.(fieldName, !fieldError, fieldError);
    
    return !fieldError;
  }

  /**
   * Validate all fields
   * @returns {boolean} - Whether form is valid
   */
  validateAll() {
    // Mark all as touched
    this.form.querySelectorAll('input, select, textarea').forEach(input => {
      const name = input.name || input.id;
      if (name) this.touched.add(name);
    });
    
    // Validate each configured field
    this.fields.forEach((rules, fieldName) => {
      this.validateField(fieldName);
    });
    
    return this.errors.size === 0;
  }

  /**
   * Show error state for a field
   */
  showFieldError(input, message) {
    input.classList.remove('field-valid');
    input.classList.add('field-error');
    input.setAttribute('aria-invalid', 'true');
    
    // Shake animation
    input.classList.add('field-shake');
    setTimeout(() => input.classList.remove('field-shake'), 400);
    
    // Update error message
    const errorContainer = input.parentElement.querySelector('.field-error-message');
    if (errorContainer) {
      errorContainer.textContent = message;
      errorContainer.style.display = 'flex';
    }
    
    // Remove success indicator
    const successIndicator = input.parentElement.querySelector('.field-success-indicator');
    if (successIndicator) {
      successIndicator.remove();
    }
  }

  /**
   * Show success state for a field
   */
  showFieldSuccess(input) {
    input.classList.remove('field-error');
    input.removeAttribute('aria-invalid');
    
    // Hide error message
    const errorContainer = input.parentElement.querySelector('.field-error-message');
    if (errorContainer) {
      errorContainer.style.display = 'none';
    }
    
    // Show success state if enabled and field has value
    if (this.options.showSuccessState && input.value) {
      input.classList.add('field-valid');
      
      // Add success indicator
      let successIndicator = input.parentElement.querySelector('.field-success-indicator');
      if (!successIndicator) {
        successIndicator = document.createElement('span');
        successIndicator.className = 'field-success-indicator';
        successIndicator.textContent = '✓';
        successIndicator.setAttribute('aria-hidden', 'true');
        
        // Wrap input if needed
        if (!input.parentElement.classList.contains('field-wrapper')) {
          const wrapper = document.createElement('div');
          wrapper.className = 'field-wrapper';
          input.parentElement.insertBefore(wrapper, input);
          wrapper.appendChild(input);
        }
        
        input.parentElement.appendChild(successIndicator);
      }
    } else {
      input.classList.remove('field-valid');
      const successIndicator = input.parentElement.querySelector('.field-success-indicator');
      if (successIndicator) successIndicator.remove();
    }
  }

  /**
   * Handle form submission
   */
  handleSubmit(event) {
    event.preventDefault();
    
    const isValid = this.validateAll();
    
    if (!isValid) {
      // Scroll to first error
      if (this.options.scrollToError) {
        const firstError = this.form.querySelector('.field-error');
        if (firstError) {
          firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
          firstError.focus();
        }
      }
      
      // Callback
      this.onError?.(this.getErrors());
      return;
    }
    
    // Submit callback
    if (this.onSubmit) {
      this.onSubmit(this.getFormData());
    }
  }

  /**
   * Get form data as object
   */
  getFormData() {
    const formData = new FormData(this.form);
    const data = {};
    
    formData.forEach((value, key) => {
      // Handle multiple values (checkboxes, etc.)
      if (data[key]) {
        if (!Array.isArray(data[key])) {
          data[key] = [data[key]];
        }
        data[key].push(value);
      } else {
        data[key] = value;
      }
    });
    
    return data;
  }

  /**
   * Get all errors
   */
  getErrors() {
    const errors = {};
    this.errors.forEach((message, field) => {
      errors[field] = message;
    });
    return errors;
  }

  /**
   * Reset form validation state
   */
  reset() {
    this.errors.clear();
    this.touched.clear();
    this.isValid = true;
    
    // Clear visual states
    this.form.querySelectorAll('input, select, textarea').forEach(input => {
      input.classList.remove('field-error', 'field-valid', 'field-shake');
      input.removeAttribute('aria-invalid');
      
      const errorContainer = input.parentElement.querySelector('.field-error-message');
      if (errorContainer) {
        errorContainer.style.display = 'none';
      }
      
      const successIndicator = input.parentElement.querySelector('.field-success-indicator');
      if (successIndicator) {
        successIndicator.remove();
      }
    });
  }

  /**
   * Set field value programmatically
   */
  setFieldValue(fieldName, value) {
    const input = this.form.querySelector(`[name="${fieldName}"], #${fieldName}`);
    if (input) {
      input.value = value;
      if (this.touched.has(fieldName)) {
        this.validateField(fieldName);
      }
    }
  }

  /**
   * Set error message manually
   */
  setError(fieldName, message) {
    const input = this.form.querySelector(`[name="${fieldName}"], #${fieldName}`);
    if (input) {
      this.errors.set(fieldName, message);
      this.showFieldError(input, message);
    }
  }

  /**
   * Clear error for a field
   */
  clearError(fieldName) {
    const input = this.form.querySelector(`[name="${fieldName}"], #${fieldName}`);
    if (input) {
      this.errors.delete(fieldName);
      this.showFieldSuccess(input);
    }
  }

  /**
   * Destroy validator
   */
  destroy() {
    this.reset();
    this.fields.clear();
  }
}

/**
 * Create a validator with common presets
 */
function createValidator(form, config = {}) {
  const validator = new FormValidator(form, config.options);
  
  if (config.rules) {
    validator.addFieldRules(config.rules);
  }
  
  return validator;
}

// Export everything
export {
  FormValidator,
  VALIDATION_RULES,
  createValidator
};

export default FormValidator;

// Make globally available
if (typeof window !== 'undefined') {
  window.FormValidator = FormValidator;
  window.createValidator = createValidator;
}

console.log('✅ Form validation utility loaded');
