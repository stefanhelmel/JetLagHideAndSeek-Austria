import { persistentAtom } from "@nanostores/persistent";
import { atom } from "nanostores";

export type AlertKind =
    | "curse"
    | "veto"
    | "randomize"
    | "move"
    | "phase"
    | "question"
    | "answer"
    | "info";

export interface GameAlert {
    id: string;
    kind: AlertKind;
    titleDe: string;
    titleEn: string;
    messageDe: string;
    messageEn: string;
    timestamp: number;
}

export const activeGameAlert = atom<GameAlert | null>(null);
export const alertHistory = atom<GameAlert[]>([]);
export const alertSoundEnabled = persistentAtom<boolean>(
    "jetlag_at_alertSound",
    true,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);

const TONE_SEQUENCES: Record<AlertKind, number[]> = {
    curse: [440, 349, 261],
    veto: [520, 390],
    randomize: [480, 640],
    move: [440, 554, 659],
    phase: [523, 659, 784],
    question: [660, 880],
    answer: [587, 880],
    info: [620],
};

export function playAlertTone(kind: AlertKind): void {
    if (typeof window === "undefined") return;
    try {
        const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const freqs = TONE_SEQUENCES[kind] || [620];
        const noteDur = 0.13;

        freqs.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = kind === "curse" || kind === "veto" ? "triangle" : "sine";
            osc.frequency.value = freq;

            const start = ctx.currentTime + idx * (noteDur + 0.03);
            gain.gain.setValueAtTime(0.001, start);
            gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, start + noteDur);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + noteDur + 0.01);
        });

        setTimeout(() => {
            void ctx.close().catch(() => {});
        }, freqs.length * 180 + 200);
    } catch {
        // Ignore audio blocks or headless test environments
    }
}

export function triggerGameAlert(
    input: Omit<GameAlert, "id" | "timestamp">,
): GameAlert {
    const now = Date.now();
    const alert: GameAlert = {
        ...input,
        id: `alert-${now}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: now,
    };

    activeGameAlert.set(alert);
    alertHistory.set([alert, ...alertHistory.get()].slice(0, 20));

    if (alertSoundEnabled.get()) {
        playAlertTone(input.kind);
    }

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        try {
            const strong =
                input.kind === "curse" ||
                input.kind === "veto" ||
                input.kind === "move" ||
                input.kind === "phase";
            navigator.vibrate(strong ? [220, 90, 220] : [120]);
        } catch {
            // Ignore vibration restrictions
        }
    }

    if (
        typeof document !== "undefined" &&
        document.hidden &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
    ) {
        try {
            new Notification(input.titleDe, { body: input.messageDe });
        } catch {
            // Ignore notification errors on restricted browsers
        }
    }

    return alert;
}

export function dismissGameAlert(): void {
    activeGameAlert.set(null);
}

export async function requestBrowserNotificationPermission(): Promise<
    NotificationPermission | "unsupported"
> {
    if (typeof Notification === "undefined") return "unsupported";
    if (Notification.permission === "granted") return "granted";
    try {
        return await Notification.requestPermission();
    } catch {
        return Notification.permission;
    }
}
