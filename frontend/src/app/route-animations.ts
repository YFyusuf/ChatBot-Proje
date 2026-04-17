import {
    trigger,
    transition,
    style,
    animate,
    query,
    group,
} from '@angular/animations';

/**
 * Sayfa geçişlerinde "Fade + Slide Up" animasyonu.
 * router-outlet etrafındaki bir div'e [@routeAnimation] olarak bağlanır.
 */
export const routeAnimation = trigger('routeAnimation', [
    // Her sayfa değişiminde çalışır (* <=> *)
    transition('* <=> *', [
        // ===== Giren ve çıkan sayfa stilleri =====
        query(':enter, :leave', [
            style({
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
            }),
        ], { optional: true }),

        // ===== Giren sayfa: başlangıç durumu =====
        query(':enter', [
            style({
                opacity: 0,
                transform: 'translateY(20px)',
            }),
        ], { optional: true }),

        // ===== Çıkan ve giren aynı anda =====
        group([
            // Çıkan sayfa eriyerek kaybolsun
            query(':leave', [
                animate('200ms ease-out', style({
                    opacity: 0,
                    transform: 'translateY(-10px)',
                })),
            ], { optional: true }),

            // Giren sayfa eriyerek ve yukarı kayarak gelsin
            query(':enter', [
                animate('350ms 100ms ease-out', style({
                    opacity: 1,
                    transform: 'translateY(0)',
                })),
            ], { optional: true }),
        ]),
    ]),
]);
