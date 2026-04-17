import { Component, signal, OnDestroy, afterNextRender, inject, PLATFORM_ID } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CurrencyPipe, isPlatformBrowser } from '@angular/common';
import { CartService } from '../../services/cart.service';
import { PaymentService } from '../../services/payment.service';
import { OrderService } from '../../services/order.service';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './checkout.html',
  styleUrl: './checkout.scss',
})
export class Checkout implements OnDestroy {
  private platformId = inject(PLATFORM_ID);

  constructor(
    public cart: CartService,
    private paymentService: PaymentService,
    private orderService: OrderService,
    private router: Router
  ) {
    // afterNextRender sadece tarayıcıda, DOM hazır olduktan sonra çalışır — SSR sorunu yok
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
      // Stripe.js CDN'den yüklendi (index.html), global olarak var
      const stripeGlobal = (window as any)['Stripe'];
      if (!stripeGlobal) {
        throw new Error('Stripe.js could not be loaded. Check your internet connection.');
      }

      const config = await this.paymentService.loadConfig().toPromise();
      if (!config?.publishableKey) {
        throw new Error('Stripe publishable key is not configured.');
      }
      this.paymentService.publishableKey = config.publishableKey;
      this.stripe = stripeGlobal(config.publishableKey);

      // Backend'den PaymentIntent oluştur
      const amount = this.cart.totalPrice();
      let intent: any;
      try {
        intent = await this.paymentService.createPaymentIntent(amount).toPromise();
      } catch (httpErr: any) {
        const msg = httpErr?.error?.error ?? 'Backend could not create payment. Make sure backend is running.';
        throw new Error(msg);
      }
      if (!intent || !intent.clientSecret) throw new Error('PaymentIntent could not be created.');
      this.clientSecret = intent.clientSecret;

      // Stripe Card Element'i mount et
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
      this.errorMessage.set(
        err?.message?.includes('400') || err?.status === 400
          ? 'Stripe API key is invalid. Check application.properties.'
          : (err?.message ?? 'Payment system could not be initialized.')
      );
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

    this.processing.set(true);
    this.errorMessage.set(null);

    const { error, paymentIntent } = await this.stripe.confirmCardPayment(this.clientSecret, {
      payment_method: { card: this.cardElement },
    });

    if (error) {
      this.errorMessage.set(error.message ?? 'Payment failed. Please try again.');
      this.processing.set(false);
    } else if (paymentIntent?.status === 'succeeded') {
      this.orderService.createOrder({
        items: this.cart.items(),
        subtotal: this.cart.subtotal(),
        shippingCost: this.cart.shippingCost(),
        grandTotal: this.cart.totalPrice(),
        paymentMethod: 'Stripe Test',
        paymentIntentId: paymentIntent.id,
      }).subscribe({
        next: () => {
          this.cart.clearCart();
          this.paymentSuccess.set(true);
          this.processing.set(false);
        },
        error: () => {
          this.errorMessage.set('Payment succeeded, but the order could not be saved. Please contact support.');
          this.processing.set(false);
        }
      });
    }
  }
}
