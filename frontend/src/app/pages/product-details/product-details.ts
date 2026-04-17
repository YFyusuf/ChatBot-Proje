import { Component, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ProductService } from '../../services/product.service';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { CartService } from '../../services/cart.service';
import { Product } from '../../models/product';
@Component({
  selector: 'app-product-details',
  standalone: true,
  imports: [CommonModule, RouterLink, CurrencyPipe],
  templateUrl: './product-details.html',
  styleUrl: './product-details.scss'
})
export class ProductDetails implements OnInit {
  product = signal<any | null>(null);
  loading = signal(true);
  quantity = signal(1); // Miktar sinyali
  addedToCart = signal(false); // Sepete eklendi mi sinyali
  imgError=false;
  constructor(
    private route: ActivatedRoute,
    private productService: ProductService,
    private cartService: CartService
  ) { }

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.productService.getProductById(id).subscribe({
        next: (data) => {
          // HTML hata vermesin diye veritabanından gelmeyen alanları mock'luyoruz
          const enrichedProduct = {
            ...data,
            name: data.productName || 'Product',
            category: data.category ? data.category.split('|')[0].replace(/&/g, ' & ').replace(/([a-z])([A-Z])/g, '$1 $2').trim() : 'General',
            price: data.discountedPrice || 450,
            originalPrice: data.actualPrice || 600,
            rating: data.rating || 4.5,
            reviewCount: data.ratingCount || 128,
            description: data.aboutProduct || "This product is manufactured to the highest quality standards.",
            features: ["Durable Material", "Ergonomic Design", "2-Year Warranty"],
            image: data.imgLink || 'assets/product-placeholder.jpg',
            isNew: true
          };
          this.product.set(enrichedProduct);
          this.loading.set(false);
        },
        error: () => {
          this.product.set(null);
          this.loading.set(false);
        }
      });
    }
  }

  // HTML'deki hata veren metodlar:
  incrementQuantity() { if (this.quantity() < 10) this.quantity.update(q => q + 1); }
  decrementQuantity() { if (this.quantity() > 1) this.quantity.update(q => q - 1); }

  getStars(rating: number = 0): number[] {
    return Array(Math.floor(rating)).fill(0);
  }

  getDiscount(): number {
    const p = this.product();
    if (!p || !p.originalPrice) return 0;
    return Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100);
  }

  addToCart() {
    const p = this.product();
    if (p) {
      // DİKKAT: Obje burada bitiyor, quantity ikinci parametre olarak dışarıda!
      this.cartService.addToCart({
        id: p.productId, // Service 'number' bekliyor ama sende 'string' olabilir, hata verirse p.productId as any yapabilirsin
        name: p.category + " Ürünü",
        price: p.finalPrice || p.price,
        image: p.image || '',
        category: p.category
      }, this.quantity()); // QUANTITY BURADA OLMALI!

      this.addedToCart.set(true);
      setTimeout(() => this.addedToCart.set(false), 2000);
    }
  }
  getCategoryIcon(category: string): string {
  const cat = (category || '').toLowerCase();
  if (cat.includes('cable') || cat.includes('usb')) return '🔌';
  if (cat.includes('phone') || cat.includes('mobile')) return '📱';
  if (cat.includes('computer') || cat.includes('laptop')) return '💻';
  if (cat.includes('tv') || cat.includes('television')) return '📺';
  if (cat.includes('camera')) return '📷';
  if (cat.includes('audio') || cat.includes('headphone')) return '🎧';
  if (cat.includes('network') || cat.includes('wifi')) return '📡';
  return '📦';
}
}
