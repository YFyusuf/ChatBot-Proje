import { Injectable, signal, computed, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, map, catchError, of } from 'rxjs';
import { CartService } from './cart.service';

export interface User {
    email: string;
    firstName: string;
    lastName: string;
    role: string;
}

export interface AuthResponse {
    token: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
}

@Injectable({
    providedIn: 'root'
})
export class AuthService {
    private readonly API_URL = 'http://localhost:8081/api/auth';

    private userSignal = signal<User | null>(null);

    readonly currentUser = this.userSignal.asReadonly();
    readonly isLoggedIn = computed(() => this.userSignal() !== null);
    readonly isAdmin = computed(() => this.userSignal()?.role === 'ADMIN');

    get isAuthenticated(): boolean {
        return this.userSignal() !== null;
    }

    constructor(
        @Inject(PLATFORM_ID) private platformId: Object,
        private router: Router,
        private http: HttpClient,
        private cartService: CartService
    ) {
        this.initAuthState();
    }

    /**
     * Uygulama her FRESH açılışında oturum sıfırlanır — kullanıcı hep login
     * sayfasından başlar.  SPA içi route geçişlerinde AuthService singleton
     * kaldığı için signal devam eder.  Yeni tab / hard refresh → logout.
     *
     * İmza: sessionStorage kullanıyoruz çünkü (a) tab kapandığında otomatik
     * temizlenir, (b) localStorage'da stale token bırakmaz.
     */
    private initAuthState() {
        if (!isPlatformBrowser(this.platformId)) return;

        // Eski localStorage kayıtlarını (eski sürümden kalma) temizle.
        localStorage.removeItem('dp_auth_user');
        localStorage.removeItem('dp_token');

        const storedUser = sessionStorage.getItem('dp_auth_user');
        const token = sessionStorage.getItem('dp_token');
        if (storedUser && token) {
            try {
                const user: User = JSON.parse(storedUser);
                this.userSignal.set(user);
                this.cartService.loadForUser(user.email);
            } catch {
                this.clearSessionStorage();
            }
        }
    }

    private clearSessionStorage() {
        if (isPlatformBrowser(this.platformId)) {
            sessionStorage.removeItem('dp_auth_user');
            sessionStorage.removeItem('dp_token');
        }
    }

    login(credentials: { email: string; password: string }): Observable<boolean> {
        return this.http.post<AuthResponse>(`${this.API_URL}/login`, credentials).pipe(
            tap(response => this.setSession(response)),
            map(() => true),
            catchError(() => of(false))
        );
    }

    register(data: { firstName: string; lastName: string; email: string; password: string }): Observable<boolean> {
        return this.http.post<AuthResponse>(`${this.API_URL}/register`, data).pipe(
            tap(response => this.setSession(response)),
            map(() => true),
            catchError(() => of(false))
        );
    }

    private setSession(response: AuthResponse) {
        const user: User = {
            email: response.email,
            firstName: response.firstName,
            lastName: response.lastName,
            role: response.role,
        };
        this.userSignal.set(user);
        if (isPlatformBrowser(this.platformId)) {
            sessionStorage.setItem('dp_auth_user', JSON.stringify(user));
            sessionStorage.setItem('dp_token', response.token);
        }
        this.cartService.loadForUser(user.email);
    }

    getToken(): string | null {
        if (isPlatformBrowser(this.platformId)) {
            return sessionStorage.getItem('dp_token');
        }
        return null;
    }

    logout() {
        this.cartService.saveAndClear();
        this.userSignal.set(null);
        this.clearSessionStorage();
        this.router.navigate(['/login']);
    }
}
