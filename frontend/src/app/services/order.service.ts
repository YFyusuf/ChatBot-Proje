import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CartItem } from './cart.service';

export interface OrderSummary {
    id: number;
    order_id: string;
    customer_name?: string;
    order_date: string;
    grand_total: number;
    status: string;
    shipment_status: string;
    tracking_number: string;
    item_count: number;
    item_preview?: string;
}

export interface OrderItem {
    id: number;
    product_id: string;
    product_name: string;
    category: string;
    image_url: string;
    quantity: number;
    unit_price: number;
    line_total: number;
}

export interface OrderDetail extends OrderSummary {
    payment_method: string;
    sales_channel: string;
    fulfillment: string;
    estimated_delivery: string;
    items: OrderItem[];
}

export interface CreateOrderPayload {
    items: CartItem[];
    subtotal: number;
    shippingCost: number;
    grandTotal: number;
    paymentMethod: string;
    paymentIntentId?: string;
}

@Injectable({ providedIn: 'root' })
export class OrderService {
    private apiUrl = 'http://localhost:8081/api/orders';

    constructor(private http: HttpClient) {}

    getOrders(): Observable<OrderSummary[]> {
        return this.http.get<OrderSummary[]>(this.apiUrl);
    }

    getOrderDetail(id: number): Observable<OrderDetail> {
        return this.http.get<OrderDetail>(`${this.apiUrl}/${id}`);
    }

    createOrder(payload: CreateOrderPayload): Observable<OrderSummary> {
        return this.http.post<OrderSummary>(this.apiUrl, payload);
    }

    removeOrder(id: number): Observable<{ message: string }> {
        return this.http.delete<{ message: string }>(`${this.apiUrl}/${id}`);
    }
}
