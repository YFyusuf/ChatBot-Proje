import { Component, OnInit, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule, DecimalPipe } from '@angular/common';

interface Customer {
  customer_id: string;
  customer_name: string;
  review_count: number;
  avg_rating: number;
  total_spent: number;
}

interface CustomerPage {
  content: Customer[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

@Component({
  selector: 'app-customers',
  standalone: true,
  imports: [CommonModule, DecimalPipe],
  templateUrl: './customers.html',
  styleUrl: './customers.scss'
})
export class Customers implements OnInit {
  customers = signal<Customer[]>([]);
  loading = signal(true);
  loadingMore = signal(false);
  error = signal<string | null>(null);
  searchTerm = signal('');

  page = signal(0);
  size = signal(50);
  totalElements = signal(0);
  totalPages = signal(0);

  readonly hasMore = computed(() => this.page() + 1 < this.totalPages());

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.loadPage(0);
  }

  private loadPage(page: number) {
    const first = page === 0;
    first ? this.loading.set(true) : this.loadingMore.set(true);
    this.error.set(null);

    this.http
      .get<CustomerPage>(`http://localhost:8081/api/customers?page=${page}&size=${this.size()}`)
      .subscribe({
        next: (res) => {
          this.customers.update(list => first ? res.content : [...list, ...res.content]);
          this.page.set(res.page);
          this.size.set(res.size);
          this.totalElements.set(res.totalElements);
          this.totalPages.set(res.totalPages);
          this.loading.set(false);
          this.loadingMore.set(false);
        },
        error: () => {
          this.error.set('Failed to load customer data.');
          this.loading.set(false);
          this.loadingMore.set(false);
        }
      });
  }

  loadMore() {
    if (!this.hasMore() || this.loadingMore()) return;
    this.loadPage(this.page() + 1);
  }

  get filteredCustomers(): Customer[] {
    const term = this.searchTerm().toLowerCase();
    if (!term) return this.customers();
    return this.customers().filter(c =>
      c.customer_name?.toLowerCase().includes(term) ||
      c.customer_id?.toLowerCase().includes(term)
    );
  }

  onSearch(event: Event) {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  getInitials(name: string): string {
    if (!name) return '?';
    return name.split(' ').map(w => w.charAt(0).toUpperCase()).slice(0, 2).join('');
  }

  getStars(rating: number): number[] {
    return Array(Math.round(rating || 0)).fill(0);
  }
}
