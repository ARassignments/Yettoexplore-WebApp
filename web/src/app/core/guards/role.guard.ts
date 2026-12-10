import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserRole } from '../models/user.model';

export const roleGuard = (allowedRoles: (UserRole | string)[]): CanActivateFn => {
  return (route, state) => {
    const router = inject(Router);
    const token = typeof window !== 'undefined' ? localStorage.getItem('yte_auth_token') : null;
    const userStr = typeof window !== 'undefined' ? localStorage.getItem('yte_user') : null;

    if (!token || !userStr) {
      return router.createUrlTree(['/auth'], {
        queryParams: { returnUrl: state.url },
      });
    }

    try {
      const user = JSON.parse(userStr);
      if (allowedRoles.includes(user.role)) {
        return true;
      }
    } catch (e) {
      console.error('Failed to parse user role', e);
    }

    return router.createUrlTree(['/']);
  };
};
