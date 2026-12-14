import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './auth.service';

export const permissionGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const required = (route.data?.['permissions'] || []) as string[];
  if (!auth.isAuthenticated()) return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });

  // Recuperación defensiva para instalaciones antiguas que tengan token, pero
  // no el usuario persistido. En el uso normal esta petición no se ejecuta.
  if (!auth.currentUser()) {
    return auth.refreshCurrentUser().pipe(
      map(() => required.length === 0 || required.some(permission => auth.hasPermission(permission))
        ? true
        : router.parseUrl('/profile')),
      catchError(() => {
        auth.logout();
        return of(router.parseUrl('/login'));
      })
    );
  }

  // App actualiza la sesión una vez al arrancar. No bloqueamos cada cambio de
  // pantalla con otra petición /me; el backend mantiene la autorización real.
  return required.length === 0 || required.some(permission => auth.hasPermission(permission))
    ? true
    : router.parseUrl('/profile');
};
