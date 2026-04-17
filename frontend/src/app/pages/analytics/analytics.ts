import { Component, OnInit } from '@angular/core';
import { DecimalPipe, CurrencyPipe } from '@angular/common';
import { RevenueCategory, AnalyticsService } from '../../services/analytics.service';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, registerables, ChartConfiguration } from 'chart.js';

@Component({
    selector: 'app-analytics',
    standalone: true,
    imports: [DecimalPipe, CurrencyPipe, BaseChartDirective],
    templateUrl: './analytics.html',
    styleUrl: './analytics.scss'
})
export class AnalyticsComponent implements OnInit {

    constructor(
        private analyticsService: AnalyticsService,
        public auth: AuthService,
        public cart: CartService
    ) {
        Chart.register(...registerables);
    }

    // ── Admin analytics ──────────────────────────────────────
    topRevenueCategories: RevenueCategory[] = [];
    loading = true;
    error = '';

    barChartData: ChartConfiguration<'bar'>['data'] = {
        labels: [],
        datasets: [{ label: 'Revenue', data: [], backgroundColor: '#4f46e5' }]
    };

    pieChartData: ChartConfiguration<'pie'>['data'] = {
        labels: [],
        datasets: [{ data: [] }]
    };

    barChartOptions: ChartConfiguration<'bar'>['options'] = {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
            x: { ticks: { color: '#9ca3af' }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { ticks: { color: '#9ca3af' }, grid: { color: 'rgba(255,255,255,0.05)' } }
        },
        plugins: { legend: { display: false } }
    };

    pieChartOptions: ChartConfiguration<'pie'>['options'] = {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: 20 },
        plugins: {
            legend: {
                position: 'right',
                align: 'center',
                labels: {
                    color: '#e5e7eb',
                    padding: 15,
                    font: { size: 13, family: "'Inter', sans-serif" }
                }
            }
        }
    };

    // ── User analytics (cart-based) ──────────────────────────
    get userTotalItems(): number { return this.cart.itemCount(); }
    get userTotalSpend(): number { return this.cart.subtotal(); }
    get userUniqueProducts(): number { return this.cart.items().length; }

    get userCategoryBreakdown(): { category: string; count: number; total: number }[] {
        const map: { [cat: string]: { count: number; total: number } } = {};
        this.cart.items().forEach(i => {
            if (!map[i.category]) map[i.category] = { count: 0, total: 0 };
            map[i.category].count += i.quantity;
            map[i.category].total += i.price * i.quantity;
        });
        return Object.entries(map)
            .map(([category, v]) => ({ category, ...v }))
            .sort((a, b) => b.total - a.total);
    }

    get userPieData(): ChartConfiguration<'pie'>['data'] {
        const cats = this.userCategoryBreakdown;
        const colors = ['#6366f1', '#8b5cf6', '#c084fc', '#f59e0b', '#34d399', '#f87171', '#38bdf8', '#a3e635'];
        return {
            labels: cats.map(c => c.category),
            datasets: [{
                data: cats.map(c => c.total),
                backgroundColor: cats.map((_, i) => colors[i % colors.length]),
                borderWidth: 0
            }]
        };
    }

    get userBarData(): ChartConfiguration<'bar'>['data'] {
        const cats = this.userCategoryBreakdown;
        return {
            labels: cats.map(c => c.category),
            datasets: [{
                label: 'Spending (₺)',
                data: cats.map(c => c.total),
                backgroundColor: '#6366f1'
            }]
        };
    }

    ngOnInit(): void {
        if (this.auth.isAdmin()) {
            this.loadAdminAnalytics();
        } else {
            this.loading = false;
        }
    }

    private loadAdminAnalytics() {
        this.analyticsService.getTopRevenueCategories().subscribe({
            next: (data) => {
                this.topRevenueCategories = data;
                this.barChartData.labels = data.map(d => d.product_category_name_english);
                this.barChartData.datasets[0].data = data.map(d => d.total_revenue);
                this.pieChartData.labels = data.map(d => d.product_category_name_english.replaceAll('_', ' '));
                this.pieChartData.datasets[0].data = data.map(d => d.total_revenue);
                this.loading = false;
            },
            error: () => { this.error = 'Failed to load analytics data.'; this.loading = false; }
        });
    }
}
