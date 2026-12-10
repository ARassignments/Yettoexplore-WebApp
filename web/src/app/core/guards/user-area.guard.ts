import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ALLOWED_ROLES } from '../models/user.model';

export const userAreaGuard: CanActivateFn = (route, state) => {
  const router = inject(Router);

  if (typeof window === 'undefined') {
    return true;
  }

  const token = localStorage.getItem('yte_auth_token');
  const userStr = localStorage.getItem('yte_user');

  if (!token || !userStr) {
    return true;
  }

  try {
    const user = JSON.parse(userStr);
    if (user?.role && ALLOWED_ROLES.includes(user.role)) {
      if (state.url.startsWith('/auth')) {
        return true;
      }
      return router.createUrlTree(['/dashboard']);
    }
  } catch (e) {
    console.error('User area guard error', e);
  }

  return true;
};
