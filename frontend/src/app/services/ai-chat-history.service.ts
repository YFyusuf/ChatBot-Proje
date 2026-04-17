import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface AiChatSession {
    id: number;
    title: string;
    created_at: string;
    updated_at: string;
    message_count: number;
    last_message: string;
}

export interface AiChatHistoryMessage {
    id: number;
    role: 'USER' | 'AI';
    content: string;
    metadata_json?: string | null;
    created_at: string;
}

@Injectable({ providedIn: 'root' })
export class AiChatHistoryService {
    private apiUrl = 'http://localhost:8081/api/ai-chat';

    constructor(private http: HttpClient) {}

    getSessions(): Observable<AiChatSession[]> {
        return this.http.get<AiChatSession[]>(`${this.apiUrl}/sessions`);
    }

    createSession(title: string): Observable<{ id: number; title: string }> {
        return this.http.post<{ id: number; title: string }>(`${this.apiUrl}/sessions`, { title });
    }

    getMessages(sessionId: number): Observable<AiChatHistoryMessage[]> {
        return this.http.get<AiChatHistoryMessage[]>(`${this.apiUrl}/sessions/${sessionId}/messages`);
    }

    saveMessage(sessionId: number, role: 'USER' | 'AI', content: string, metadataJson?: string): Observable<{ id: number }> {
        return this.http.post<{ id: number }>(`${this.apiUrl}/sessions/${sessionId}/messages`, {
            role,
            content,
            metadataJson: metadataJson ?? null,
        });
    }

    deleteSession(sessionId: number): Observable<{ message: string }> {
        return this.http.delete<{ message: string }>(`${this.apiUrl}/sessions/${sessionId}`);
    }

    clearAll(): Observable<{ message: string }> {
        return this.http.delete<{ message: string }>(`${this.apiUrl}/sessions`);
    }
}
