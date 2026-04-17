import { Component, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule, DecimalPipe } from '@angular/common';

interface Shipment {
  shipment_id: string;
  product_name: string;
  customer_name: string;
  amount: number;
  category: string;
  status: string;
}

@Component({
  selector: 'app-shipments',
  standalone: true,
  imports: [CommonModule, DecimalPipe],
  templateUrl: './shipments.html',
  styleUrl: './shipments.scss'
})
export class Shipments implements OnInit {
  shipments = signal<Shipment[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  filterStatus = signal('All');

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.http.get<Shipment[]>('http://localhost:8081/api/shipments').subscribe({
      next: (data) => { this.shipments.set(data); this.loading.set(false); },
      error: () => { this.error.set('Failed to load shipments.'); this.loading.set(false); }
    });
  }

  get filtered(): Shipment[] {
    if (this.filterStatus() === 'All') return this.shipments();
    return this.shipments().filter(s => s.status === this.filterStatus());
  }

  setFilter(status: string) { this.filterStatus.set(status); }

  get deliveredCount() { return this.shipments().filter(s => s.status === 'Delivered').length; }
  get inTransitCount() { return this.shipments().filter(s => s.status === 'In Transit').length; }
  get processingCount() { return this.shipments().filter(s => s.status === 'Processing').length; }
}
