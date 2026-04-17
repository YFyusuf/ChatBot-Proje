import { Routes } from '@angular/router';
import { Login } from './pages/login/login';
import { ProductList } from './pages/product-list/product-list';
import { ProductDetails } from './pages/product-details/product-details';
import { AiAssistantComponent } from './pages/ai-assistant/ai-assistant';
import { Cart } from './pages/cart/cart';
import { Checkout } from './pages/checkout/checkout';
import { Dashboard } from './pages/dashboard/dashboard';
import { Orders } from './pages/orders/orders';
import { AnalyticsComponent } from './pages/analytics/analytics';
import { Customers } from './pages/customers/customers';
import { Settings } from './pages/settings/settings';
import { Shipments } from './pages/shipments/shipments';
import { Reviews } from './pages/reviews/reviews';
import { AdminUsers } from './pages/admin-users/admin-users';
import { authGuard, adminGuard, noAuthGuard } from './guards/auth.guard';

export const routes: Routes = [
    { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    { path: 'dashboard', component: Dashboard, canActivate: [authGuard], data: { animation: 'DashboardPage' } },
    { path: 'login', component: Login, canActivate: [noAuthGuard], data: { animation: 'LoginPage' } },
    { path: 'product-list', component: ProductList, canActivate: [authGuard], data: { animation: 'ProductsPage' } },
    { path: 'product/:id', component: ProductDetails, canActivate: [authGuard], data: { animation: 'ProductDetailPage' } },
    { path: 'ai-assistant', component: AiAssistantComponent, canActivate: [authGuard], data: { animation: 'AiAssistantPage' } },
    { path: 'cart', component: Cart, canActivate: [authGuard], data: { animation: 'CartPage' } },
    { path: 'checkout', component: Checkout, canActivate: [authGuard], data: { animation: 'CheckoutPage' } },
    { path: 'orders', component: Orders, canActivate: [authGuard], data: { animation: 'OrdersPage' } },
    { path: 'analytics', component: AnalyticsComponent, canActivate: [authGuard], data: { animation: 'AnalyticsPage' } },
    { path: 'customers', component: Customers, canActivate: [authGuard], data: { animation: 'CustomersPage' } },
    { path: 'settings', component: Settings, canActivate: [authGuard], data: { animation: 'SettingsPage' } },
    { path: 'shipments', component: Shipments, canActivate: [authGuard], data: { animation: 'ShipmentsPage' } },
    { path: 'reviews', component: Reviews, canActivate: [authGuard], data: { animation: 'ReviewsPage' } },
    { path: 'admin/users', component: AdminUsers, canActivate: [adminGuard], data: { animation: 'AdminUsersPage' } },
];
