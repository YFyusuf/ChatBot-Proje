import { Component, signal, OnInit, OnDestroy, HostListener } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CurrencyPipe, CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Subject, debounceTime, distinctUntilChanged, takeUntil } from 'rxjs';
import { CartService } from '../../services/cart.service';
import { AuthService } from '../../services/auth.service';
import { ProductService } from '../../services/product.service';
import { Product } from '../../models/product';

interface ProductForm {
  productId: string;
  productName: string;
  category: string;
  discountedPrice: number;
  actualPrice: number;
  discountPercentage: number;
  rating: number;
  ratingCount: number;
  aboutProduct: string;
  imgLink: string;
  productLink: string;
}

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [RouterLink, CurrencyPipe, CommonModule, FormsModule],
  templateUrl: './product-list.html',
  styleUrl: './product-list.scss',
})
export class ProductList implements OnInit, OnDestroy {
  constructor(
    private cartService: CartService,
    public auth: AuthService,
    private productService: ProductService,
    private http: HttpClient
  ) { }

  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();

  products = signal<Product[]>([]);
  loading = signal(false);
  initialLoading = signal(true);
  error = signal<string | null>(null);

  currentPage = 0;
  pageSize = 20;
  activeFilter = signal('All');
  categories = signal<string[]>(['All']);

  // Search state
  searchQuery = signal('');
  isSearching = signal(false);
  searchResults = signal<Product[]>([]);

  // Admin modal state
  showModal = signal(false);
  editingProduct = signal<ProductForm | null>(null);
  confirmDeleteProductId = signal<string | null>(null);
  modalSaving = signal(false);
  toast = signal<string | null>(null);

  emptyForm(): ProductForm {
    return {
      productId: '',
      productName: '',
      category: '',
      discountedPrice: 0,
      actualPrice: 0,
      discountPercentage: 0,
      rating: 0,
      ratingCount: 0,
      aboutProduct: '',
      imgLink: '',
      productLink: ''
    };
  }

  @HostListener('window:scroll', [])
  onWindowScroll() {
    const pos = (document.documentElement.scrollTop || document.body.scrollTop) + document.documentElement.offsetHeight;
    const max = document.documentElement.scrollHeight;
    if (pos >= max - 200 && !this.loading() && !this.initialLoading()) {
      this.onScroll();
    }
  }

  ngOnInit() {
    this.loadCategories();
    this.loadProducts(this.currentPage);

    // Arama: 400ms debounce ile sunucuya gönder
    this.searchSubject.pipe(
      debounceTime(400),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(query => {
      if (query.trim().length > 0) {
        this.runSearch(query.trim());
      } else {
        this.searchResults.set([]);
        this.isSearching.set(false);
      }
    });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearchInput(value: string) {
    this.searchQuery.set(value);
    this.searchSubject.next(value);
  }

  clearSearch() {
    this.searchQuery.set('');
    this.searchResults.set([]);
    this.isSearching.set(false);
  }

  private runSearch(query: string) {
    this.isSearching.set(true);
    this.productService.searchProducts(query).subscribe({
      next: (data) => {
        this.searchResults.set(data.map(p => ({
          ...p,
          category: this.mapCategory(p.category)
        })));
        this.isSearching.set(false);
      },
      error: () => {
        this.isSearching.set(false);
        this.showToast('Arama sırasında hata oluştu.');
      }
    });
  }

  loadCategories() {
    this.http.get<{ category_name: string }[]>('http://localhost:8081/api/products/categories').subscribe({
      next: (data) => {
        const mapped = data
          .map(c => this.mapCategory(c.category_name))
          .filter((v, i, arr) => v && arr.indexOf(v) === i)
          .sort();
        this.categories.set(['All', ...mapped]);
      }
    });
  }

  loadProducts(page: number) {
    if (page === 0) this.initialLoading.set(true);
    else this.loading.set(true);

    this.productService.getProducts(page, this.pageSize).subscribe({
      next: (data) => {
        const formattedProducts = data.map(p => ({
          ...p,
          price: Math.floor(Math.random() * 800) + 199,
          discount: Math.random() > 0.5 ? Math.floor(Math.random() * 30) + 10 : 0,
          finalPrice: 0,
          category: this.mapCategory(p.category)
        })).map(p => ({
          ...p,
          finalPrice: p.price - (p.price * p.discount / 100)
        }));

        if (page === 0) {
          this.products.set(formattedProducts);
        } else {
          this.products.update(current => [...current, ...formattedProducts]);
        }

        this.initialLoading.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Failed to load products.');
        this.initialLoading.set(false);
        this.loading.set(false);
      }
    });
  }

  onScroll() {
    this.currentPage++;
    this.loadProducts(this.currentPage);
  }

  setFilter(category: string) {
    this.activeFilter.set(category);
  }

  get filteredProducts(): Product[] {
    const source = this.searchQuery().trim().length > 0
      ? this.searchResults()
      : this.products();
    if (this.activeFilter() === 'All') return source;
    return source.filter(p => p.category === this.activeFilter());
  }

  getCategoryInitials(category: string): string {
    if (!category) return 'GN';
    return category.split(' ').map(word => word.charAt(0).toUpperCase()).slice(0, 2).join('');
  }

  getCategoryGradient(category: string): string {
    return 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #c084fc 100%)';
  }

  private mapCategory(raw: string): string {
    if (!raw) return 'General';
    const first = raw.split('|')[0].trim();
    const map: { [key: string]: string } = {
      'Computers&Accessories': 'Computers & Accessories',
      'Electronics': 'Electronics',
      'Home&Kitchen': 'Home & Kitchen',
      'OfficeProducts': 'Office Products',
      'MusicalInstruments': 'Musical Instruments',
      'Car&Motorbike': 'Car & Motorbike',
      'Toys&Games': 'Toys & Games',
      'Sports,Fitness&Outdoors': 'Sports & Outdoors',
      'Health&PersonalCare': 'Health & Personal Care',
      'Beauty': 'Beauty',
      'Clothing&Accessories': 'Clothing & Accessories',
      'Industrial&Scientific': 'Industrial & Scientific',
      'HomeImprovement': 'Home Improvement',
      'Kitchen&HomeAppliances': 'Kitchen & Appliances',
      'GroceryAndGourmetFoods': 'Grocery & Gourmet',
      'PetSupplies': 'Pet Supplies',
      'BabyProducts': 'Baby Products',
    };
    return map[first] ?? first.replace(/&/g, ' & ').replace(/([a-z])([A-Z])/g, '$1 $2');
  }

  quickAddToCart(event: Event, product: Product) {
    event.preventDefault();
    event.stopPropagation();
    this.cartService.addToCart({
      id: Number(product.productId.replace(/\D/g, '').slice(0, 9)) || 0,
      productId: product.productId,
      name: product.productName,
      price: product.discountedPrice,
      image: product.imgLink,
      category: product.category,
    });
  }

  // ── Admin: Add Product ──────────────────────────────────────────
  openAddModal(event: Event) {
    event.preventDefault();
    this.editingProduct.set(this.emptyForm());
    this.showModal.set(true);
  }

  // ── Admin: Edit Product ─────────────────────────────────────────
  openEditModal(event: Event, product: Product) {
    event.preventDefault();
    event.stopPropagation();
    this.editingProduct.set({
      productId: product.productId,
      productName: product.productName,
      category: product.category,
      discountedPrice: product.discountedPrice,
      actualPrice: product.actualPrice,
      discountPercentage: product.discountPercentage,
      rating: product.rating,
      ratingCount: product.ratingCount,
      aboutProduct: product.aboutProduct ?? '',
      imgLink: product.imgLink ?? '',
      productLink: product.productLink ?? ''
    });
    this.showModal.set(true);
  }

  closeModal() {
    this.showModal.set(false);
    this.editingProduct.set(null);
  }

  saveProduct() {
    const form = this.editingProduct();
    if (!form) return;
    this.modalSaving.set(true);

    const isNew = !form.productId;
    const req = isNew
      ? this.http.post<any>('http://localhost:8081/api/products', form)
      : this.http.put<any>(`http://localhost:8081/api/products/${form.productId}`, form);

    req.subscribe({
      next: (saved) => {
        const mapped = { ...saved, category: this.mapCategory(saved.category) };
        if (isNew) {
          this.products.update(list => [mapped, ...list]);
        } else {
          this.products.update(list => list.map(p => p.productId === saved.productId ? mapped : p));
        }
        this.modalSaving.set(false);
        this.closeModal();
        this.showToast(isNew ? 'Product created successfully.' : 'Product updated successfully.');
      },
      error: () => {
        this.modalSaving.set(false);
        this.showToast('Failed to save product.');
      }
    });
  }

  // ── Admin: Delete Product ───────────────────────────────────────
  confirmDeleteProduct(event: Event, productId: string) {
    event.preventDefault();
    event.stopPropagation();
    this.confirmDeleteProductId.set(productId);
  }

  cancelDeleteProduct() {
    this.confirmDeleteProductId.set(null);
  }

  deleteProduct(productId: string) {
    this.http.delete(`http://localhost:8081/api/products/${productId}`).subscribe({
      next: () => {
        this.products.update(list => list.filter(p => p.productId !== productId));
        this.confirmDeleteProductId.set(null);
        this.showToast('Product deleted.');
      },
      error: () => {
        this.confirmDeleteProductId.set(null);
        this.showToast('Failed to delete product.');
      }
    });
  }

  private showToast(msg: string) {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(null), 3000);
  }
}
