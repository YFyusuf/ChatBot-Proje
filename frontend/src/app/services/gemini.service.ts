import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
    providedIn: 'root'
})
export class GeminiService {
    // Kendi Python FastAPI sunucumuzun adresi
    private apiUrl = 'http://127.0.0.1:8000/api/chat';

    // Dışarıyla konuşmak için HttpClient'i içeri alıyoruz
    constructor(private http: HttpClient) { }

    // Component'ten çağrılacak olan asıl fonksiyon
    askAgent(userMessage: string, currentUserId: string = 'user_123'): Observable<any> {

        // Python'daki FastAPI'nin bizden beklediği format
        const body = {
            message: userMessage,
            user_id: currentUserId
        };

        // Python'a POST isteği atıyoruz
        return this.http.post<any>(this.apiUrl, body);
    }
}