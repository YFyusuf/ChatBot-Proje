import { Component } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, ChildrenOutletContexts } from '@angular/router';
import { routeAnimation } from './route-animations';
import { CartService } from './services/cart.service';
import { AuthService } from './services/auth.service';

interface MenuItem {
  label: string;
  icon: string;
  route: string;
  badge?: string;
  cartBadge?: boolean;
  userOnly?: boolean;   // hidden for admins
}

interface MenuSection {
  title: string;
  items: MenuItem[];
  adminOnly?: boolean;
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  animations: [routeAnimation],
})
export class App {
  constructor(private contexts: ChildrenOutletContexts, public cart: CartService, public auth: AuthService) { }

  prepareRoute() {
    return this.contexts.getContext('primary')?.route?.snapshot?.data?.['animation'];
  }

  menuSections: MenuSection[] = [
    {
      title: 'MAIN MENU',
      items: [
        { label: 'Dashboard', icon: 'dashboard', route: '/dashboard' },
        { label: 'AI Assistant', icon: 'ai', route: '/ai-assistant', badge: 'New' },
        { label: 'Analytics', icon: 'analytics', route: '/analytics' },
        { label: 'Orders', icon: 'orders', route: '/orders', userOnly: true },
        { label: 'Products', icon: 'products', route: '/product-list' },
        { label: 'Cart', icon: 'cart', route: '/cart', cartBadge: true, userOnly: true },
      ]
    },
    {
      title: 'MANAGEMENT',
      adminOnly: true,
      items: [
        { label: 'Users', icon: 'users-admin', route: '/admin/users' },
        { label: 'Customers', icon: 'customers', route: '/customers' },
        { label: 'Store Settings', icon: 'settings', route: '/settings' },
        { label: 'Shipments', icon: 'shipments', route: '/shipments' },
        { label: 'Reviews', icon: 'reviews', route: '/reviews' },
      ]
    }
  ];
}
