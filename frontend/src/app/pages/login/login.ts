import { Component, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  isRegisterMode = signal(false);
  isLoading = signal(false);
  showPassword = signal(false);
  showConfirmPassword = signal(false);

  loginForm: FormGroup;
  registerForm: FormGroup;
  loginError = signal<string | null>(null);
  registerError = signal<string | null>(null);

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private route: ActivatedRoute,
    private auth: AuthService
  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
    });

    this.registerForm = this.fb.group({
      firstName: ['', [Validators.required, Validators.minLength(2)]],
      lastName: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required, Validators.minLength(6)]],
    });
  }

  toggleMode() {
    this.isRegisterMode.update(v => !v);
    this.loginForm.reset();
    this.registerForm.reset();
  }

  togglePassword() {
    this.showPassword.update(v => !v);
  }

  toggleConfirmPassword() {
    this.showConfirmPassword.update(v => !v);
  }

  onLogin() {
    this.loginForm.markAllAsTouched();
    if (this.loginForm.invalid) return;

    this.isLoading.set(true);
    this.loginError.set(null);

    const { email, password } = this.loginForm.value;
    this.auth.login({ email, password }).subscribe({
      next: (success) => {
        this.isLoading.set(false);
        if (success) {
          const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '/dashboard';
          this.router.navigateByUrl(returnUrl);
        } else {
          this.loginError.set('Hatalı e-posta veya şifre.');
        }
      },
      error: () => {
        this.isLoading.set(false);
        this.loginError.set('Sunucuya bağlanılamadı. Lütfen tekrar deneyin.');
      }
    });
  }

  onRegister() {
    this.registerForm.markAllAsTouched();
    if (this.registerForm.invalid) return;

    const { password, confirmPassword } = this.registerForm.value;
    if (password !== confirmPassword) {
      this.registerForm.get('confirmPassword')?.setErrors({ mismatch: true });
      return;
    }

    this.isLoading.set(true);
    this.registerError.set(null);

    const { firstName, lastName, email } = this.registerForm.value;
    this.auth.register({ firstName, lastName, email, password }).subscribe({
      next: (success) => {
        this.isLoading.set(false);
        if (success) {
          this.router.navigate(['/dashboard']);
        } else {
          this.registerError.set('Kayıt başarısız. E-posta zaten kullanımda olabilir.');
        }
      },
      error: () => {
        this.isLoading.set(false);
        this.registerError.set('Sunucuya bağlanılamadı. Lütfen tekrar deneyin.');
      }
    });
  }

  get lf() { return this.loginForm.controls; }
  get rf() { return this.registerForm.controls; }
}
