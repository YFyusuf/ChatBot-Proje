import { Component, signal, OnDestroy, afterNextRender, inject, PLATFORM_ID } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CurrencyPipe, isPlatformBrowser } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { CartService } from '../../services/cart.service';
import { PaymentService } from '../../services/payment.service';
import { OrderService } from '../../services/order.service';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [RouterLink, CurrencyPipe, ReactiveFormsModule],
  templateUrl: './checkout.html',
  styleUrl: './checkout.scss',
})
export class Checkout implements OnDestroy {
  private platformId = inject(PLATFORM_ID);
  private fb = inject(FormBuilder);

  // Sipariş alıcı formu — tüm alanlar zorunlu, backend ile aynı kurallar
  customerForm = this.fb.group({
    firstName: ['', [Validators.required, Validators.maxLength(120)]],
    lastName: ['', [Validators.required, Validators.maxLength(120)]],
    address: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(1000)]],
  });

  constructor(
    public cart: CartService,
    private paymentService: PaymentService,
    private orderService: OrderService,
    private router: Router
  ) {
    afterNextRender(() => {
      if (this.cart.items().length === 0) {
        this.router.navigate(['/cart']);
        return;
      }
      this.initStripe();
    });
  }

  loading = signal(true);
  processing = signal(false);
  paymentSuccess = signal(false);
  errorMessage = signal<string | null>(null);

  private stripe: any = null;
  private cardElement: any = null;
  private clientSecret: string | null = null;

  private async initStripe() {
    if (!isPlatformBrowser(this.platformId)) return;

    try {
      const stripeGlobal = (window as any)['Stripe'];
      if (!stripeGlobal) {
        throw new Error('Stripe.js could not be loaded. Check your internet connection.');
      }

      let config: any;
      try {
        config = await firstValueFrom(this.paymentService.loadConfig());
      } catch (httpErr: any) {
        const msg = httpErr?.error?.error ?? `Payment config could not be loaded (${httpErr?.status ?? 'network error'}).`;
        throw new Error(msg);
      }
      if (!config?.publishableKey) {
        throw new Error('Stripe publishable key is not configured. Set STRIPE_PUBLISHABLE_KEY.');
      }
      this.paymentService.publishableKey = config.publishableKey;
      this.stripe = stripeGlobal(config.publishableKey);

      const amount = this.cart.totalPrice();
      let intent: any;
      try {
        intent = await firstValueFrom(this.paymentService.createPaymentIntent(amount));
      } catch (httpErr: any) {
        const msg = httpErr?.error?.error ?? `Payment intent could not be created (${httpErr?.status ?? 'network error'}).`;
        throw new Error(msg);
      }
      if (!intent || !intent.clientSecret) throw new Error('PaymentIntent could not be created.');
      this.clientSecret = intent.clientSecret;

      const elements = this.stripe.elements();
      this.cardElement = elements.create('card', {
        style: {
          base: {
            color: '#e2e8f0',
            fontFamily: '"Inter", sans-serif',
            fontSize: '16px',
            '::placeholder': { color: '#64748b' },
          },
          invalid: { color: '#f87171' },
        },
      });
      this.cardElement.mount('#card-element');
      this.loading.set(false);
    } catch (err: any) {
      console.error('Stripe init error:', err);
      this.errorMessage.set(err?.message ?? 'Payment system could not be initialized.');
      this.loading.set(false);
    }
  }

  ngOnDestroy() {
    if (this.cardElement) {
      this.cardElement.destroy();
    }
  }

  async submitPayment() {
    if (!this.clientSecret || !this.stripe || !this.cardElement || this.processing()) return;

    // Form validasyonunu Stripe'tan ÖNCE çalıştır — geçersizse ödemeyi başlatma
    this.customerForm.markAllAsTouched();
    if (this.customerForm.invalid) {
      this.errorMessage.set('Lütfen ad, soyad ve açık adres alanlarını eksiksiz doldurun.');
      return;
    }

    this.processing.set(true);
    this.errorMessage.set(null);

    const { error, paymentIntent } = await this.stripe.confirmCardPayment(this.clientSecret, {
      payment_method: { card: this.cardElement },
    });

    if (error) {
      this.errorMessage.set(error.message ?? 'Payment failed. Please try again.');
      this.processing.set(false);
    } else if (paymentIntent?.status === 'succeeded') {
      const { firstName, lastName, address } = this.customerForm.getRawValue();
      this.orderService.createOrder({
        items: this.cart.items(),
        subtotal: this.cart.subtotal(),
        shippingCost: this.cart.shippingCost(),
        grandTotal: this.cart.totalPrice(),
        paymentMethod: 'Stripe Test',
        paymentIntentId: paymentIntent.id,
        firstName: (firstName ?? '').trim(),
        lastName: (lastName ?? '').trim(),
        address: (address ?? '').trim(),
      }).subscribe({
        next: () => {
          this.cart.clearCart();
          this.paymentSuccess.set(true);
          this.processing.set(false);
        },
        error: (err: any) => {
          console.error('Order save error:', err);
          const detail = err?.error?.error ?? err?.error?.message ?? err?.message ?? `HTTP ${err?.status}`;
          this.errorMessage.set(`Payment succeeded, but the order could not be saved (${detail}). Please contact support.`);
          this.processing.set(false);
        }
      });
    }
  }

  hasError(controlName: 'firstName' | 'lastName' | 'address'): boolean {
    const ctrl = this.customerForm.controls[controlName];
    return ctrl.invalid && (ctrl.dirty || ctrl.touched);
  }

  errorFor(controlName: 'firstName' | 'lastName' | 'address'): string | null {
    const ctrl = this.customerForm.controls[controlName];
    if (!ctrl.errors) return null;
    if (ctrl.errors['required']) return 'Bu alan zorunludur.';
    if (ctrl.errors['minlength']) return `En az ${ctrl.errors['minlength'].requiredLength} karakter olmalı.`;
    if (ctrl.errors['maxlength']) return `En fazla ${ctrl.errors['maxlength'].requiredLength} karakter olabilir.`;
    return 'Geçersiz değer.';
  }
}
