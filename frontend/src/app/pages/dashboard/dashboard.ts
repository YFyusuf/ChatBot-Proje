import { Component, OnInit, ChangeDetectorRef, computed } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AnalyticsService, RecentOrder } from '../../services/analytics.service';
import { AuthService } from '../../services/auth.service';
import { CartService, CartItem } from '../../services/cart.service';

@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [CurrencyPipe, DatePipe, DecimalPipe, RouterLink],
    templateUrl: './dashboard.html',
    styleUrl: './dashboard.scss'
})
export class Dashboard implements OnInit {
    constructor(
        private analyticsService: AnalyticsService,
        private cdr: ChangeDetectorRef,
        public auth: AuthService,
        public cart: CartService
    ) { }

    // ── Admin stats ─────────────────────────────────────────────
    loading = true;
    totalOrders = '';
    totalRevenue = '';
    totalCustomers = '';
    conversionRate = '';
    recentOrders: RecentOrder[] = [];

    get adminStats() {
        return [
            { title: 'Total Sales', value: this.totalRevenue, currency: '₺', isPositive: true, icon: 'sales' },
            { title: 'Active Users', value: this.totalCustomers, isPositive: true, icon: 'users' },
            { title: 'Total Orders', value: this.totalOrders, isPositive: false, icon: 'orders' },
            { title: 'Conversion Rate', value: this.conversionRate, isPositive: true, icon: 'conversion' }
        ];
    }

    // ── User stats (cart-based) ──────────────────────────────────
    get userCartItems(): CartItem[] { return this.cart.items(); }

    get userCartTotal(): number { return this.cart.totalPrice(); }

    get userUniqueCategories(): number {
        return new Set(this.cart.items().map(i => i.category)).size;
    }

    get userMostExpensive(): CartItem | null {
        const items = this.cart.items();
        if (!items.length) return null;
        return items.reduce((max, i) => i.price > max.price ? i : max, items[0]);
    }

    get userCategorySpending(): { category: string; total: number }[] {
        const map: { [cat: string]: number } = {};
        this.cart.items().forEach(i => {
            map[i.category] = (map[i.category] || 0) + i.price * i.quantity;
        });
        return Object.entries(map)
            .map(([category, total]) => ({ category, total }))
            .sort((a, b) => b.total - a.total);
    }

    get userStats() {
        return [
            { title: 'Items in Cart', value: String(this.cart.itemCount()), icon: 'cart', color: 'purple' },
            { title: 'Cart Total', value: '₺' + this.cart.subtotal().toLocaleString('tr-TR', { minimumFractionDigits: 2 }), icon: 'sales', color: 'green' },
            { title: 'Categories', value: String(this.userUniqueCategories), icon: 'analytics', color: 'blue' },
            { title: 'Unique Products', value: String(this.cart.items().length), icon: 'orders', color: 'orange' }
        ];
    }

    ngOnInit(): void {
        if (this.auth.isAdmin()) {
            this.loadAdminDashboard();
        } else {
            this.loading = false;
        }
    }

    private loadAdminDashboard() {
        forkJoin({
            revenue: this.analyticsService.getTotalRevenue(),
            customers: this.analyticsService.getTotalCustomers(),
            orders: this.analyticsService.getTotalOrders(),
            conversion: this.analyticsService.getConversionRate()
        }).subscribe({
            next: ({ revenue, customers, orders, conversion }) => {
                this.totalRevenue = Number(revenue.total_revenue).toLocaleString('tr-TR', {
                    minimumFractionDigits: 2, maximumFractionDigits: 2
                });
                this.totalCustomers = Number(customers.total_customers).toLocaleString('tr-TR');
                this.totalOrders = Number(orders.total_orders).toLocaleString('tr-TR');
                this.conversionRate = `%${Number(conversion.conversion_rate).toLocaleString('tr-TR', {
                    minimumFractionDigits: 2, maximumFractionDigits: 2
                })}`;
                this.loading = false;
                this.cdr.detectChanges();
            },
            error: () => { this.loading = false; }
        });

        this.analyticsService.getRecentOrders().subscribe({
            next: (data) => { this.recentOrders = data; },
            error: () => { }
        });
    }
}
