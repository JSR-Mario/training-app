import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/refresh',
  '/auth/logout',
  '/auth/register',
  '/auth/verify-email',
  '/auth/resend-verification',
  '/auth/forgot-password',
  '/auth/reset-password'
];

export const authErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const isPublicAuth = PUBLIC_AUTH_PATHS.some(path => req.url.includes(path));
      if (error.status === 401 && !isPublicAuth) {
        return authService.refreshToken().pipe(
          switchMap((tokenResponse) => {
            const authReq = req.clone({
              setHeaders: {
                Authorization: `Bearer ${tokenResponse.accessToken}`
              }
            });
            return next(authReq);
          })
        );
      }
      return throwError(() => error);
    })
  );
};
