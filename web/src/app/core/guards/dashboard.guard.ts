import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ALLOWED_ROLES } from '../models/user.model';

export const dashboardGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);

  if (typeof window === 'undefined') {
    return true;
  }

  const token = localStorage.getItem('yte_auth_token');
  const userStr = localStorage.getItem('yte_user');

  if (!token || !userStr) {
    return router.createUrlTree(['/auth'], {
      queryParams: { returnUrl: state.url },
    });
  }

  try {
    const user = JSON.parse(userStr);
    if (user?.role && ALLOWED_ROLES.includes(user.role)) {
      return true;
    }
  } catch {
    // Corrupted session
  }

  localStorage.removeItem('yte_auth_token');
  localStorage.removeItem('yte_user');
  return router.createUrlTree(['/auth']);
};
