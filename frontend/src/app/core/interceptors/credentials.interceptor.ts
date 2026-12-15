import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../../environments/environment';

/**
 * Ensures cookies (including the HttpOnly refresh token) are sent
 * only with requests targeting the application's own API.
 */
export const credentialsInterceptor: HttpInterceptorFn = (req, next) => {
  const isApiRequest = req.url.startsWith('/api/') ||
    (!!environment.apiUrl && req.url.startsWith(environment.apiUrl));

  if (isApiRequest) {
    return next(req.clone({ withCredentials: true }));
  }
  return next(req);
};
