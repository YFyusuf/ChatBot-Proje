import { Injectable, signal, computed } from '@angular/core';

export interface CartItem {
    id: number;
    productId?: string;
    name: string;
    price: number;
    image: string;
    category: string;
    quantity: number;
}

@Injectable({ providedIn: 'root' })
export class CartService {
    private currentUserEmail: string | null = null;

    items = signal<CartItem[]>([]);

    itemCount = computed(() =>
        this.items().reduce((total, item) => total + item.quantity, 0)
    );

    subtotal = computed(() =>
        this.items().reduce((total, item) => total + item.price * item.quantity, 0)
    );

    shippingCost = computed(() => {
        const threshold = Number(localStorage.getItem('dp_free_shipping_threshold') ?? 2000);
        return this.subtotal() > threshold ? 0 : 49.99;
    });

    totalPrice = computed(() =>
        this.subtotal() + this.shippingCost()
    );

    toastMessage = signal('');
    toastVisible = signal(false);

    /** Kullanıcı girişinde çağrılır — o kullanıcının sepetini yükler */
    loadForUser(email: string) {
        this.saveCurrentCart(); // önce mevcut kullanıcının sepetini kaydet
        this.currentUserEmail = email;
        const stored = localStorage.getItem(`dp_cart_${email}`);
        try {
            this.items.set(stored ? JSON.parse(stored) : []);
        } catch {
            this.items.set([]);
        }
    }

    /** Kullanıcı çıkışında çağrılır — sepeti kaydeder ve temizler */
    saveAndClear() {
        this.saveCurrentCart();
        this.currentUserEmail = null;
        this.items.set([]);
    }

    private saveCurrentCart() {
        if (this.currentUserEmail) {
            localStorage.setItem(`dp_cart_${this.currentUserEmail}`, JSON.stringify(this.items()));
        }
    }

    addToCart(product: { id: number; productId?: string; name: string; price: number; image: string; category: string }, quantity = 1) {
        this.items.update(items => {
            const existing = items.find(i => i.id === product.id);
            if (existing) {
                return items.map(i =>
                    i.id === product.id
                        ? { ...i, quantity: Math.min(i.quantity + quantity, 10) }
                        : i
                );
            }
            return [...items, { ...product, quantity }];
        });
        this.saveCurrentCart();
        this.showToast(`"${product.name}" added to cart!`);
    }

    removeFromCart(productId: number) {
        this.items.update(items => items.filter(i => i.id !== productId));
        this.saveCurrentCart();
    }

    updateQuantity(productId: number, quantity: number) {
        if (quantity <= 0) { this.removeFromCart(productId); return; }
        this.items.update(items =>
            items.map(i => i.id === productId ? { ...i, quantity: Math.min(quantity, 10) } : i)
        );
        this.saveCurrentCart();
    }

    clearCart() {
        this.items.set([]);
        this.saveCurrentCart();
    }

    private showToast(message: string) {
        this.toastMessage.set(message);
        this.toastVisible.set(true);
        setTimeout(() => this.toastVisible.set(false), 3000);
    }
}
