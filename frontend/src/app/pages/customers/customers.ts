import { Component, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule, DecimalPipe } from '@angular/common';

interface Customer {
  customer_id: string;
  customer_name: string;
  review_count: number;
  avg_rating: number;
  total_spent: number;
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
  error = signal<string | null>(null);
  searchTerm = signal('');

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.http.get<Customer[]>('http://localhost:8081/api/customers').subscribe({
      next: (data) => {
        this.customers.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Failed to load customer data.');
        this.loading.set(false);
      }
    });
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
