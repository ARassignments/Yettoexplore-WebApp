import { Injectable, NgZone } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class DropdownInitService {
  constructor(private ngZone: NgZone) {}

  /**
   * Initializes Bootstrap 5 Dropdown instances natively using the single global
   * bootstrap.bundle.min.js loaded in angular.json.
   * Uses Popper `strategy: 'fixed'` for dropdowns inside `.table-responsive`
   * so menus are never clipped by table overflow containers.
   */
  init(delayMs: number = 0): void {
    this.ngZone.runOutsideAngular(() => {
      setTimeout(() => {
        const win = window as any;
        const BootstrapDropdown = win?.bootstrap?.Dropdown;
        if (!BootstrapDropdown || typeof document === 'undefined') {
          return;
        }

        document.querySelectorAll('[data-bs-toggle="dropdown"]').forEach((el: Element) => {
          try {
            const isInsideTable = !!el.closest('.table-responsive');
            const options = isInsideTable
              ? { popperConfig: { strategy: 'fixed' } }
              : undefined;
            BootstrapDropdown.getOrCreateInstance(el, options);
          } catch {
            // Ignore malformed dropdown triggers
          }
        });
      }, delayMs);
    });
  }

  /**
   * Gracefully closes all currently open Bootstrap dropdowns (e.g. on route change).
   */
  closeAll(): void {
    const win = window as any;
    const BootstrapDropdown = win?.bootstrap?.Dropdown;
    if (typeof document === 'undefined') {
      return;
    }

    document.querySelectorAll('[data-bs-toggle="dropdown"][aria-expanded="true"], [data-bs-toggle="dropdown"].show').forEach((el: Element) => {
      try {
        const instance = BootstrapDropdown?.getInstance(el);
        if (instance) {
          instance.hide();
        } else {
          el.classList.remove('show');
          el.setAttribute('aria-expanded', 'false');
        }
      } catch {
        // Ignore cleanup errors
      }
    });
  }

  destroy(): void {
    this.closeAll();
  }
}
