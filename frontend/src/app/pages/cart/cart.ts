import { Component, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CurrencyPipe } from '@angular/common';
import { CartService } from '../../services/cart.service';
import { AuthService } from '../../services/auth.service';

@Component({
    selector: 'app-cart',
    imports: [RouterLink, CurrencyPipe],
    templateUrl: './cart.html',
    styleUrl: './cart.scss',
})
export class Cart implements OnInit {
    constructor(
        public cart: CartService,
        public auth: AuthService,
        private router: Router
    ) { }

    ngOnInit() {
        if (this.auth.isAdmin()) {
            this.router.navigate(['/product-list']);
        }
    }

    checkout() {
        if (this.cart.items().length === 0) return;
        this.router.navigate(['/checkout']);
    }
}
