import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Product } from '../models/product';
// Backend'den (Spring Boot) gelecek verinin kalıbı (Entity ile uyumlu)

@Injectable({
    providedIn: 'root'
})
export class ProductService {

    // Spring Boot'un çalıştığı adres ve kapı
    private apiUrl = 'http://localhost:8081/api/products';

    constructor(private http: HttpClient) { }

    /**
     * Sayfalı ürün çekme fonksiyonu
     * @param page Kaçıncı sayfa (0'dan başlar)
     * @param size Bir sayfada kaç ürün olacağı (Varsayılan: 20)
     */
    getProducts(page: number, size: number = 20): Observable<Product[]> {
        // Parametreleri URL'e güvenli bir şekilde ekliyoruz: ?page=x&size=y
        const params = new HttpParams()
            .set('page', page.toString())
            .set('size', size.toString());

        return this.http.get<Product[]>(this.apiUrl, { params });
    }
    getProductById(id: string): Observable<Product> {
        return this.http.get<Product>(`${this.apiUrl}/${id}`);
    }

    searchProducts(name: string, page = 0, size = 20): Observable<Product[]> {
        const params = new HttpParams()
            .set('name', name)
            .set('page', page.toString())
            .set('size', size.toString());
        return this.http.get<Product[]>(`${this.apiUrl}/search`, { params });
    }
}