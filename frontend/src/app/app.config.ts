import { ApplicationConfig, isDevMode, inject, provideAppInitializer } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { provideServiceWorker } from '@angular/service-worker';
import { apiUrlInterceptor } from './core/interceptors/api-url.interceptor';
import { credentialsInterceptor } from './core/interceptors/credentials.interceptor';
import { jwtInterceptor } from './core/interceptors/jwt.interceptor';
import { authErrorInterceptor } from './core/interceptors/auth-error.interceptor';
import { AuthService } from './core/auth/auth.service';

function initializeAuth(authService: AuthService) {
  return () => authService.tryRestoreSession();
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptors([
      apiUrlInterceptor,
      credentialsInterceptor,
      jwtInterceptor,
      authErrorInterceptor
    ])),
    provideAppInitializer(() => {
      const initializerFn = initializeAuth(inject(AuthService));
      return initializerFn();
    }),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerImmediately'
    })
  ]
};
