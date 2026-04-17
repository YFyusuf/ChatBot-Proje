import { Component, OnInit, signal } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrderDetail, OrderService, OrderSummary } from '../../services/order.service';

@Component({
    selector: 'app-orders',
    standalone: true,
    imports: [CommonModule, RouterLink, CurrencyPipe, DatePipe],
    templateUrl: './orders.html',
    styleUrl: './orders.scss',
})
export class Orders implements OnInit {
    orders = signal<OrderSummary[]>([]);
    selectedOrder = signal<OrderDetail | null>(null);
    expandedOrderId = signal<number | null>(null);
    loading = signal(true);
    detailLoading = signal(false);
    error = signal<string | null>(null);
    deletingOrderId = signal<number | null>(null);

    constructor(
        public auth: AuthService,
        private router: Router,
        private orderService: OrderService
    ) { }

    ngOnInit() {
        if (this.auth.isAdmin()) {
            this.router.navigate(['/dashboard']);
            return;
        }

        this.loadOrders();
    }

    loadOrders() {
        this.loading.set(true);
        this.error.set(null);

        this.orderService.getOrders().subscribe({
            next: (orders) => {
                this.orders.set(orders);
                this.loading.set(false);
            },
            error: () => {
                this.error.set('Orders could not be loaded.');
                this.loading.set(false);
            }
        });
    }

    toggleDetail(order: OrderSummary) {
        if (this.expandedOrderId() === order.id) {
            this.expandedOrderId.set(null);
            this.selectedOrder.set(null);
            return;
        }

        this.expandedOrderId.set(order.id);
        this.selectedOrder.set(null);
        this.detailLoading.set(true);

        this.orderService.getOrderDetail(order.id).subscribe({
            next: (detail) => {
                this.selectedOrder.set(detail);
                this.detailLoading.set(false);
            },
            error: () => {
                this.error.set('Order detail could not be loaded.');
                this.detailLoading.set(false);
            }
        });
    }

    removeOrder(order: OrderSummary, event: Event) {
        event.stopPropagation();
        const ok = confirm('Remove this order from your history?');
        if (!ok) return;

        this.deletingOrderId.set(order.id);
        this.orderService.removeOrder(order.id).subscribe({
            next: () => {
                this.orders.update(list => list.filter(item => item.id !== order.id));
                if (this.expandedOrderId() === order.id) {
                    this.expandedOrderId.set(null);
                    this.selectedOrder.set(null);
                }
                this.deletingOrderId.set(null);
            },
            error: () => {
                this.error.set('Order could not be removed.');
                this.deletingOrderId.set(null);
            }
        });
    }

    statusClass(status: string | null | undefined): string {
        return (status ?? 'unknown').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    }

    shortPreview(order: OrderSummary): string {
        const preview = order.item_preview || '';
        return preview.length > 96 ? `${preview.slice(0, 96)}...` : preview;
    }
}
