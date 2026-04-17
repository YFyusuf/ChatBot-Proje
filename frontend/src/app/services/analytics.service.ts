import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface RevenueCategory {
  product_category_name_english: string;
  total_revenue: number;
}

@Injectable({
  providedIn: 'root',
})
export class AnalyticsService {
  constructor(private http: HttpClient) { }

  getTotalRevenue(): Observable<TotalRevenueResponse> {
    return this.http.get<TotalRevenueResponse>('http://localhost:8081/api/dashboard/total-revenue');
  }

  getTotalCustomers(): Observable<TotalCustomersResponse> {
    return this.http.get<TotalCustomersResponse>('http://localhost:8081/api/dashboard/total-customers');
  }

  getConversionRate(): Observable<ConversionRateResponse> {
    return this.http.get<ConversionRateResponse>('http://localhost:8081/api/dashboard/conversion-rate');
  }
  getTotalOrders(): Observable<TotalOrdersResponse> {
    return this.http.get<TotalOrdersResponse>('http://localhost:8081/api/dashboard/total-orders');
  }
  getTopRevenueCategories(): Observable<RevenueCategory[]> {
    return this.http.get<RevenueCategory[]>('http://localhost:8081/api/analytics/top-revenue-categories');
  }
  getRecentOrders(): Observable<RecentOrder[]> {
    return this.http.get<RecentOrder[]>('http://localhost:8081/api/dashboard/recent-orders');
  }
}
export interface TotalOrdersResponse {
  total_orders: number;
}
export interface TotalRevenueResponse {
  total_revenue: number;
}

export interface TotalCustomersResponse {
  total_customers: number;
}

export interface ConversionRateResponse {
  conversion_rate: number;
}
export interface RecentOrder {
  order_id: string;
  customer_id: string;
  order_purchase_timestamp: string;
  total_amount: number;
  order_status: string;
}