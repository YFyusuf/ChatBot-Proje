import { Component, signal, computed, ViewChild, ElementRef, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { CartService } from '../../services/cart.service';
import { AuthService } from '../../services/auth.service';
import {
    AiChatHistoryMessage,
    AiChatHistoryService,
    AiChatSession
} from '../../services/ai-chat-history.service';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, ChartConfiguration, registerables } from 'chart.js';

Chart.register(...registerables);

interface AiTable {
    columns: { key: string; label: string }[];
    rows: Record<string, unknown>[];
}

interface AiChart {
    type: 'bar' | 'pie';
    title: string;
    labels: string[];
    data: number[];
}

interface ChatMessage {
    role: 'user' | 'ai';
    content: string;
    timestamp: Date;
    table?: AiTable;
    chart?: AiChart;
    securityEvent?: string;
}

export const INDIVIDUAL_SUGGESTED_QUESTIONS: string[] = [
    'Bekleyen siparişlerim var mı?',
    'Son siparişlerimi göster',
    'Toplam ne kadar harcadım?',
    'Satın aldığım ürünler neler?',
    'Kargom nerede, teslim tarihi ne zaman?',
    'Sepetimde ne var?',
    'En son siparişimin durumu nedir?',
];

export const CORPORATE_SUGGESTED_QUESTIONS: string[] = [
    'Geçen aya göre satışlar nasıl değişti?',
    "Stoku 10'un altına düşen ürünler?",
    'En değerli 5 müşterim kimler?',
    'Bekleyen siparişlerin toplam değeri nedir?',
    'Hangi kategoride iade oranı en yüksek?',
    'Bu hafta yapılan sevkiyatların durumu?',
    '1 yıldız alan ürünleri listele',
    'Aylık gelir trendini grafik olarak göster',
];

interface MessageMetadata {
    table?: AiTable | null;
    chart?: AiChart | null;
}

@Component({
    selector: 'app-ai-assistant',
    standalone: true,
    imports: [CommonModule, FormsModule, BaseChartDirective],
    templateUrl: './ai-assistant.html',
    styleUrl: './ai-assistant.scss'
})
export class AiAssistantComponent implements OnInit {
    userInput = signal('');
    isTyping = signal(false);
    historyOpen = signal(false);
    historyLoading = signal(false);
    activeSessionId = signal<number | null>(null);
    sessions = signal<AiChatSession[]>([]);
    messages = signal<ChatMessage[]>([this.welcomeMessage()]);

    @ViewChild('chatBody') chatBody!: ElementRef;
    // Python agent'a DOĞRUDAN bağlanılmaz; store_id/kimlik enjeksiyonu yalnızca
    // Spring proxy üzerinden yapılır (AiAssistantController).
    private readonly chatApiUrl = 'http://localhost:8081/api/ai/chat';
    readonly suggestedQuestions = computed(() => {
        const role = this.authService.currentUser()?.role?.toUpperCase();
        return (role === 'ADMIN' || role === 'CORPORATE')
            ? CORPORATE_SUGGESTED_QUESTIONS
            : INDIVIDUAL_SUGGESTED_QUESTIONS;
    });

    private http = inject(HttpClient);
    private cartService = inject(CartService);
    private authService = inject(AuthService);
    private historyService = inject(AiChatHistoryService);

    ngOnInit() {
        this.loadSessions();
    }

    async sendMessage() {
        const text = this.userInput().trim();
        if (!text || this.isTyping()) return;

        const userMessage: ChatMessage = { role: 'user', content: text, timestamp: new Date() };
        this.messages.update(messages => [...messages, userMessage]);
        this.userInput.set('');
        this.isTyping.set(true);
        this.scrollToBottom();

        let sessionId: number | null = null;
        try {
            sessionId = await this.ensureSession(text);
            await firstValueFrom(this.historyService.saveMessage(sessionId, 'USER', text));
        } catch (error) {
            console.warn('AI sohbet gecmisi kaydedilemedi:', error);
        }

        const payload = {
            query: text,
            message: text,
            cartItems: this.cartService.items().map(item => ({
                id: item.id,
                name: item.name,
                price: item.price,
                image: item.image,
                category: item.category,
                quantity: item.quantity
            }))
        };

        try {
            const response = await firstValueFrom(
                this.http.post<any>(this.chatApiUrl, payload, { headers: this.authHeaders() })
            );
            const aiResponse = response.answer || response.response || response.reply || 'Cevap alinamadi.';
            const aiMessage: ChatMessage = {
                role: 'ai',
                content: aiResponse,
                table: response.table,
                chart: response.chart,
                securityEvent: response.security_event,
                timestamp: new Date()
            };

            this.messages.update(messages => [...messages, aiMessage]);

            if (sessionId) {
                await firstValueFrom(
                    this.historyService.saveMessage(sessionId, 'AI', aiResponse, this.metadataFor(aiMessage))
                );
                await this.loadSessions();
            }
        } catch (error: any) {
            console.error('Yapay Zeka Hatasi:', error);
            const serverMessage = error?.status === 401
                ? 'Oturum dogrulanamadi. Lutfen sayfayi yenileyip tekrar deneyin.'
                : error?.error?.response || error?.error?.message;
            const fallback = 'Uzgunum, AI servisine ulasilamiyor. Lutfen birazdan tekrar deneyin.';
            const errorMessage: ChatMessage = {
                role: 'ai',
                content: serverMessage ?? fallback,
                securityEvent: error?.status === 403 ? 'FORBIDDEN' : undefined,
                timestamp: new Date()
            };
            this.messages.update(messages => [...messages, errorMessage]);

            if (sessionId) {
                try {
                    await firstValueFrom(this.historyService.saveMessage(sessionId, 'AI', errorMessage.content));
                    await this.loadSessions();
                } catch (historyError) {
                    console.warn('AI hata mesaji gecmise kaydedilemedi:', historyError);
                }
            }
        } finally {
            this.isTyping.set(false);
            this.scrollToBottom();
        }
    }

    onKeydown(event: KeyboardEvent) {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            this.sendMessage();
        }
    }

    async toggleHistory() {
        this.historyOpen.update(value => !value);
        if (this.historyOpen()) {
            await this.loadSessions();
        }
    }

    startNewChat() {
        if (this.isTyping()) return;
        this.activeSessionId.set(null);
        this.userInput.set('');
        this.messages.set([this.welcomeMessage()]);
        this.scrollToBottom();
    }

    async openSession(sessionId: number) {
        if (this.isTyping()) return;

        this.historyLoading.set(true);
        try {
            const historyMessages = await firstValueFrom(this.historyService.getMessages(sessionId));
            const restored = historyMessages.map(message => this.messageFromHistory(message));
            this.activeSessionId.set(sessionId);
            this.messages.set(restored.length ? restored : [this.welcomeMessage()]);
            this.historyOpen.set(false);
            this.scrollToBottom();
        } catch (error) {
            console.error('Sohbet gecmisi acilamadi:', error);
        } finally {
            this.historyLoading.set(false);
        }
    }

    async deleteSession(sessionId: number, event?: MouseEvent) {
        event?.stopPropagation();
        if (this.isTyping()) return;

        try {
            await firstValueFrom(this.historyService.deleteSession(sessionId));
            if (this.activeSessionId() === sessionId) {
                this.startNewChat();
            }
            await this.loadSessions();
        } catch (error) {
            console.error('Sohbet silinemedi:', error);
        }
    }

    async clearHistory() {
        if (this.isTyping() || !this.sessions().length) return;
        const confirmed = window.confirm('Tum AI sohbet gecmisini silmek istiyor musun?');
        if (!confirmed) return;

        try {
            await firstValueFrom(this.historyService.clearAll());
            this.startNewChat();
            this.sessions.set([]);
            this.historyOpen.set(false);
        } catch (error) {
            console.error('Sohbet gecmisi temizlenemedi:', error);
        }
    }

    async loadSessions() {
        this.historyLoading.set(true);
        try {
            const sessions = await firstValueFrom(this.historyService.getSessions());
            this.sessions.set(sessions);
        } catch (error) {
            console.warn('AI sohbet gecmisi yuklenemedi:', error);
        } finally {
            this.historyLoading.set(false);
        }
    }

    formatTime(date: Date) {
        const parsed = date instanceof Date ? date : new Date(date);
        return parsed.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    }

    formatSessionDate(value: string) {
        return new Date(value).toLocaleDateString('tr-TR', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    sessionPreview(session: AiChatSession) {
        return session.last_message?.trim() || 'Henuz mesaj yok';
    }

    chartData(chart: AiChart): ChartConfiguration<'bar' | 'pie'>['data'] {
        return {
            labels: chart.labels,
            datasets: [{
                data: chart.data,
                label: chart.title,
                backgroundColor: [
                    '#60a5fa',
                    '#34d399',
                    '#fbbf24',
                    '#f87171',
                    '#a78bfa',
                    '#22d3ee',
                    '#fb7185',
                    '#4ade80',
                ],
                borderWidth: 0,
            }]
        };
    }

    chartOptions(): ChartConfiguration<'bar' | 'pie'>['options'] {
        return {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: '#cbd5e1' }
                }
            },
            scales: {
                x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.06)' } },
                y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.06)' } }
            }
        };
    }

    formatCell(value: unknown): string {
        if (value === null || value === undefined) return '-';
        if (typeof value === 'number') {
            return Number.isInteger(value) ? value.toLocaleString('tr-TR') : value.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
        }
        return String(value);
    }

    useSuggestion(question: string) {
        if (this.isTyping()) return;
        this.userInput.set(question);
        this.sendMessage();
    }

    private authHeaders(): HttpHeaders {
        const token = this.authService.getToken?.();
        return token
            ? new HttpHeaders({ Authorization: `Bearer ${token}` })
            : new HttpHeaders();
    }

    private async ensureSession(firstMessage: string): Promise<number> {
        const currentSessionId = this.activeSessionId();
        if (currentSessionId) return currentSessionId;

        const session = await firstValueFrom(this.historyService.createSession(firstMessage));
        this.activeSessionId.set(session.id);
        return session.id;
    }

    private metadataFor(message: ChatMessage): string | undefined {
        if (!message.table && !message.chart) return undefined;
        return JSON.stringify({
            table: message.table ?? null,
            chart: message.chart ?? null
        });
    }

    private messageFromHistory(message: AiChatHistoryMessage): ChatMessage {
        const metadata = this.parseMetadata(message.metadata_json);
        return {
            role: message.role === 'USER' ? 'user' : 'ai',
            content: message.content,
            timestamp: new Date(message.created_at),
            table: metadata.table ?? undefined,
            chart: metadata.chart ?? undefined
        };
    }

    private parseMetadata(metadataJson?: string | null): MessageMetadata {
        if (!metadataJson) return {};
        try {
            return JSON.parse(metadataJson) as MessageMetadata;
        } catch {
            return {};
        }
    }

    private welcomeMessage(): ChatMessage {
        return {
            role: 'ai',
            content: 'Merhaba! Ben Storelytics AI. Urunler, siparisler, kargo, yorumlar, grafikler ve sepetiniz hakkinda yardimci olabilirim.',
            timestamp: new Date()
        };
    }

    private scrollToBottom() {
        setTimeout(() => {
            if (this.chatBody) {
                this.chatBody.nativeElement.scrollTop = this.chatBody.nativeElement.scrollHeight;
            }
        }, 50);
    }
}
