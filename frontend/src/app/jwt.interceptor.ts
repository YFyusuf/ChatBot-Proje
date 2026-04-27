import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from './services/auth.service';

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
    const authService = inject(AuthService);
    const token = authService.getToken();
    const shouldAttachToken =
        req.url.startsWith('http://localhost:8081/') ||
        req.url.startsWith('http://127.0.0.1:8081/') ||
        req.url.startsWith('/api/');

    const outgoing = token && shouldAttachToken
        ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
        : req;

    return next(outgoing);
};
