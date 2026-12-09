import mqtt, { type MqttClient } from "mqtt";
import { atom } from "nanostores";
import { toast } from "react-toastify";

import { AUSTRIA_PRESETS, type RegionPresetKey } from "@/lib/austria-data";
import { triggerGameAlert } from "@/lib/alerts";
import {
    applyRegionPreset,
    autoReplyInRoom,
    gamePreset,
    type GpsPoint,
    hiderMode,
    hidingRadius,
    hidingRadiusUnits,
    leafletMapContext,
    myTeamId,
    peerSeekerLocations,
    pendingIncomingQuestions,
    playerNickname,
    playerRole,
    questions,
    resetMapState,
    savedRoomCode,
    shareSeekerGps,
} from "@/lib/context";
import {
    cardMode,
    type CardMode,
    enqueueQuestionDraw,
    resetDeckForNewRound,
} from "@/lib/deck";
import {
    type ActiveCurseState,
    type ActiveQuestionState,
    adjustSessionTimestampsForClockOffset,
    checkAndApplyOverdueQuestion,
    formatDurationMs,
    gameSession,
    type GameSessionState,
    getCurrentHiderTeam,
    getResponseDeadlineMs,
    hasActiveBlockingCurse,
    pauseClockState,
    resumeClockState,
    syncRoleFromTeamBinding,
} from "@/lib/game-session";
import { formatMsg, getTranslations } from "@/lib/i18n";
import {
    GAME_SIZE_CONFIG,
    OFFICIAL_QUESTIONS,
    type OfficialQuestionSpec,
    QUESTION_CATEGORIES,
    type QuestionCategory,
    rollRandomUnaskedQuestion,
} from "@/lib/rules";
import { evaluateQuestionAgainstHider } from "@/maps/evaluate";
import {
    type Question,
    type Questions,
    questionSchema,
    questionsSchema,
} from "@/maps/schema";

const ROOM_PREFIXES = ["WIEN", "DONAU", "ALPEN", "PRATER", "GRAZ"];
const MQTT_BROKERS = [
    "wss://broker.emqx.io:8084/mqtt",
    "wss://broker.hivemq.com:8884/mqtt",
];
const PBKDF2_SALT = "jetlag-at-v1";

export interface RoomPeer {
    id: string;
    name: string;
    role: "seeker" | "hider" | "solo";
    teamId?: string;
    lastSeen: number;
}

export interface RoomState {
    connected: boolean;
    status:
        | "disconnected"
        | "connecting"
        | "local"
        | "mqtt"
        | "reconnecting";
    roomCode: string;
    topicHash: string;
    brokerUrl: string | null;
    peers: Record<string, RoomPeer>;
    pendingRequestIds: string[];
}

export const roomState = atom<RoomState>({
    connected: false,
    status: "disconnected",
    roomCode: "",
    topicHash: "",
    brokerUrl: null,
    peers: {},
    pendingRequestIds: [],
});

export interface EncryptedEnvelope {
    v: 1;
    iv: string;
    ct: string;
}

type RoomMessageBody =
    | {
          type: "HELLO";
          name: string;
          role: "seeker" | "hider" | "solo";
          teamId?: string;
          reply?: boolean;
      }
    | {
          type: "SYNC_REQUEST";
      }
    | {
          type: "SYNC_STATE";
          preset: RegionPresetKey | "custom";
          questions: Question[];
          session?: GameSessionState;
          cardMode?: CardMode;
          isRetainedSnapshot?: boolean;
      }
    | {
          type: "GAME_SESSION_SYNC";
          session: GameSessionState;
          cardMode: CardMode;
      }
    | {
          type: "SEEKER_LOCATION";
          name: string;
          latitude: number;
          longitude: number;
          accuracy?: number;
          updatedAt: number;
      }
    | {
          type: "QUESTION_ASK";
          requestId: string;
          askedBy: string;
          catalogId?: string;
          category?: QuestionCategory;
          titleDe?: string;
          titleEn?: string;
          askCount?: number;
          deadlineAt?: number;
          question: Question;
      }
    | {
          type: "QUESTION_ANSWER";
          requestId: string;
          catalogId?: string;
          category?: QuestionCategory;
          titleDe?: string;
          titleEn?: string;
          askedBy?: string;
          askCount?: number;
          answeredQuestion: Question;
          summaryDe: string;
          summaryEn: string;
      }
    | {
          type: "PHOTO_QUESTION_ASK";
          requestId: string;
          askedBy: string;
          catalogId: string;
          titleDe: string;
          titleEn: string;
          askCount: number;
          deadlineAt: number;
      }
    | {
          type: "PHOTO_QUESTION_ANSWER";
          requestId: string;
          catalogId: string;
          titleDe: string;
          titleEn: string;
          askedBy: string;
          askCount: number;
          photoDataUrl?: string;
          cannotAnswer?: boolean;
          sentViaWhatsApp?: boolean;
          summaryDe: string;
          summaryEn: string;
      }
    | {
          type: "MANUAL_QUESTION_ASK";
          requestId: string;
          askedBy: string;
          catalogId: string;
          category: QuestionCategory;
          titleDe: string;
          titleEn: string;
          askCount: number;
          deadlineAt: number;
      }
    | {
          type: "MANUAL_QUESTION_ANSWER";
          requestId: string;
          catalogId: string;
          category: QuestionCategory;
          titleDe: string;
          titleEn: string;
          askedBy: string;
          askCount: number;
          booleanResult: boolean;
          summaryDe: string;
          summaryEn: string;
      }
    | {
          type: "QUESTION_VETO";
          requestId: string;
          catalogId: string;
          category: QuestionCategory;
          titleDe: string;
          titleEn: string;
          askedBy: string;
      }
    | {
          type: "QUESTION_RANDOMIZE";
          requestId: string;
          oldCatalogId: string;
          newSpec: OfficialQuestionSpec;
      }
    | {
          type: "CURSE_CAST";
          curse: ActiveCurseState;
          bannedCatalogIds?: string[];
          spottyMemoryDisabledCategory?: QuestionCategory | null;
      }
    | {
          type: "CURSE_CLEARED";
          curseEntryId: string;
      }
    | {
          type: "MOVE_PLAYED";
          originalStationName: string;
          moveEndsAt: number;
      };

type RoomEnvelope = {
    msgId: string;
    senderId: string;
    ts: number;
    body: RoomMessageBody;
};

const PRIVATE_FORBIDDEN_KEYS = new Set([
    "hiderMode",
    "hiderAnchorStation",
    "isHiderMode",
    "hiderCoords",
    "hiderLatitude",
    "hiderLongitude",
    "privateDetailsDe",
    "privateDetailsEn",
    "pendingIncomingQuestions",
    "hand",
    "deck",
    "discard",
    "hiderDeckState",
    "activeBatch",
    "pendingQueue",
]);

export function sanitizeStateForBroadcast<T>(value: T): T {
    if (value === null || typeof value !== "object") {
        return value;
    }
    if (Array.isArray(value)) {
        return value.map((item) => sanitizeStateForBroadcast(item)) as T;
    }
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (PRIVATE_FORBIDDEN_KEYS.has(k)) continue;
        clean[k] = sanitizeStateForBroadcast(v);
    }
    return clean as T;
}

export function normalizeRoomCode(code: string): string {
    return code.trim().toUpperCase().replace(/\s+/g, "-");
}

export function generateRoomCode(): string {
    const prefix =
        ROOM_PREFIXES[Math.floor(Math.random() * ROOM_PREFIXES.length)];
    const digits = String(Math.floor(1000 + Math.random() * 9000));
    return `${prefix}-${digits}`;
}

function getSubtle(): SubtleCrypto {
    if (typeof globalThis.crypto?.subtle === "undefined") {
        throw new Error("Web Crypto Subtle API unavailable");
    }
    return globalThis.crypto.subtle;
}

function bytesToBase64(bytes: Uint8Array): string {
    if (typeof Buffer !== "undefined") {
        return Buffer.from(bytes).toString("base64");
    }
    let bin = "";
    for (let i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
    if (typeof Buffer !== "undefined") {
        return new Uint8Array(Buffer.from(b64, "base64"));
    }
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
        out[i] = bin.charCodeAt(i);
    }
    return out;
}

export async function deriveTopicHash(roomCode: string): Promise<string> {
    const normalized = normalizeRoomCode(roomCode);
    const data = new TextEncoder().encode(`topic:${PBKDF2_SALT}:${normalized}`);
    const hashBuffer = await getSubtle().digest("SHA-256", data);
    const bytes = new Uint8Array(hashBuffer);
    return Array.from(bytes.slice(0, 8))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
}

export async function deriveRoomKey(roomCode: string): Promise<CryptoKey> {
    const normalized = normalizeRoomCode(roomCode);
    const subtle = getSubtle();
    const keyMaterial = await subtle.importKey(
        "raw",
        new TextEncoder().encode(normalized),
        "PBKDF2",
        false,
        ["deriveKey"],
    );
    return subtle.deriveKey(
        {
            name: "PBKDF2",
            salt: new TextEncoder().encode(PBKDF2_SALT),
            iterations: 100_000,
            hash: "SHA-256",
        },
        keyMaterial,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
    );
}

export async function encryptPayload(
    payload: unknown,
    roomCode: string,
): Promise<EncryptedEnvelope> {
    const key = await deriveRoomKey(roomCode);
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(
        JSON.stringify(sanitizeStateForBroadcast(payload)),
    );
    const cipherBuffer = await getSubtle().encrypt(
        { name: "AES-GCM", iv: iv as Uint8Array<ArrayBuffer> },
        key,
        encoded,
    );
    return {
        v: 1,
        iv: bytesToBase64(iv),
        ct: bytesToBase64(new Uint8Array(cipherBuffer)),
    };
}

export async function decryptPayload<T>(
    envelope: EncryptedEnvelope,
    roomCode: string,
): Promise<T> {
    if (!envelope || envelope.v !== 1 || !envelope.iv || !envelope.ct) {
        throw new Error("Invalid encrypted envelope");
    }
    const key = await deriveRoomKey(roomCode);
    const iv = base64ToBytes(envelope.iv);
    const ct = base64ToBytes(envelope.ct);
    const plainBuffer = await getSubtle().decrypt(
        { name: "AES-GCM", iv: iv as Uint8Array<ArrayBuffer> },
        key,
        ct as Uint8Array<ArrayBuffer>,
    );
    const json = new TextDecoder().decode(plainBuffer);
    return JSON.parse(json) as T;
}

const mySenderId =
    typeof globalThis.crypto?.randomUUID === "function"
        ? globalThis.crypto.randomUUID()
        : `player-${Math.random().toString(36).slice(2, 10)}`;

function inferCategoryFromQuestion(q: Question): QuestionCategory {
    if (q.id === "radius") return "radar";
    return q.id;
}

function applyIncomingRegionAndSize(session: GameSessionState) {
    const region = session.regionPreset;
    if (
        (region === "vienna" || region === "austria") &&
        gamePreset.get() !== region
    ) {
        applyRegionPreset(region);
        const cfg = AUSTRIA_PRESETS[region];
        const map = leafletMapContext.get();
        if (map) {
            map.setView(cfg.center, cfg.zoom);
        }
    }
    const sizeCfg = GAME_SIZE_CONFIG[session.gameSize];
    if (sizeCfg) {
        hidingRadius.set(sizeCfg.hidingZoneRadiusMeters / 1000);
        hidingRadiusUnits.set("kilometers");
    }
}

function finalizeAnsweredQuestionInSession(params: {
    requestId: string;
    catalogId: string;
    category: QuestionCategory;
    titleDe: string;
    titleEn: string;
    askedBy: string;
    askCount: number;
    summaryDe: string;
    summaryEn: string;
    photoDataUrl?: string;
    vetoed?: boolean;
}) {
    const now = Date.now();
    checkAndApplyOverdueQuestion(now);
    let cur = gameSession.get();

    const wasOverdue =
        cur.activeQuestion?.requestId === params.requestId &&
        cur.activeQuestion.overdueForfeited;

    // Resume clock if it had been paused due to overdue unanswered question
    if (
        wasOverdue &&
        (cur.phase === "seeking" || cur.phase === "endgame")
    ) {
        cur = resumeClockState(cur, now);
    }

    const nextAskedCounts = {
        ...cur.askedCounts,
        [params.catalogId]:
            (cur.askedCounts[params.catalogId] ?? 0) + 1,
    };

    const nextLog = [
        {
            id: params.requestId,
            catalogId: params.catalogId,
            category: params.category,
            titleDe: params.titleDe,
            titleEn: params.titleEn,
            askedBy: params.askedBy,
            answerSummaryDe: params.summaryDe,
            answerSummaryEn: params.summaryEn,
            photoDataUrl: params.photoDataUrl,
            vetoed: params.vetoed,
            timestamp: now,
        },
        ...cur.questionLog,
    ];

    gameSession.set({
        ...cur,
        activeQuestion: null,
        askedCounts: nextAskedCounts,
        questionLog: nextLog,
        sessionUpdatedAt: now,
    });
    pendingIncomingQuestions.set(
        pendingIncomingQuestions
            .get()
            .filter((q) => q.requestId !== params.requestId),
    );

    // If Hider answered within deadline and did NOT veto, trigger card draw!
    if (
        playerRole.get() === "hider" &&
        !params.vetoed &&
        !wasOverdue
    ) {
        if (cardMode.get() === "digital") {
            enqueueQuestionDraw(params.category, params.askCount);
        } else if (params.askCount > 1) {
            const catCfg = QUESTION_CATEGORIES[params.category];
            toast.warn(
                getTranslations().same === "Gleich"
                    ? `⚠️ ${params.askCount}× Wiederholung! Ziehe ${params.askCount}× separat je ${catCfg.draw} ziehen / ${catCfg.keep} behalten!`
                    : `⚠️ ${params.askCount}× Re-Ask! Separately Draw ${catCfg.draw}, Keep ${catCfg.keep} (${params.askCount} times)!`,
                { autoClose: 6000 },
            );
        }
    }

    return { wasOverdue };
}

const STATE_MUTATING_TYPES = new Set<RoomMessageBody["type"]>([
    "GAME_SESSION_SYNC",
    "QUESTION_ASK",
    "QUESTION_ANSWER",
    "PHOTO_QUESTION_ASK",
    "PHOTO_QUESTION_ANSWER",
    "MANUAL_QUESTION_ASK",
    "MANUAL_QUESTION_ANSWER",
    "QUESTION_VETO",
    "QUESTION_RANDOMIZE",
    "CURSE_CAST",
    "CURSE_CLEARED",
    "MOVE_PLAYED",
]);

function ensureOnlineOrWarn(): boolean {
    const st = roomState.get();
    if (st.connected && st.status === "reconnecting") {
        const isDe = getTranslations().same === "Gleich";
        toast.warn(
            isDe
                ? "Kein Netz (U-Bahn?) — warte kurz auf Wiederverbindung..."
                : "Offline (U-Bahn tunnel?) — waiting to reconnect...",
            { toastId: "room-reconnecting-warn", autoClose: 3000 },
        );
        return false;
    }
    return true;
}

function upsertPendingIncoming(
    entry: import("@/lib/context").PendingIncomingQuestion,
) {
    const existing = pendingIncomingQuestions.get();
    const idx = existing.findIndex((item) => item.requestId === entry.requestId);
    if (idx >= 0) {
        const next = [...existing];
        next[idx] = entry;
        pendingIncomingQuestions.set(next);
    } else {
        pendingIncomingQuestions.set([...existing, entry]);
    }
}

export async function hydrateHiderPendingFromActiveQuestion(
    activeQ: ActiveQuestionState | null,
) {
    if (!activeQ || playerRole.get() !== "hider") return;
    if (
        pendingIncomingQuestions
            .get()
            .some((item) => item.requestId === activeQ.requestId)
    ) {
        return;
    }

    if (activeQ.isPhoto || !activeQ.questionPayload) {
        upsertPendingIncoming({
            requestId: activeQ.requestId,
            askedBy: activeQ.askedBy,
            receivedAt: activeQ.askedAt,
            catalogId: activeQ.catalogId,
            category: activeQ.category,
            titleDe: activeQ.titleDe,
            titleEn: activeQ.titleEn,
            askCount: activeQ.askCount,
            isPhoto: activeQ.isPhoto,
            deadlineAt: activeQ.deadlineAt,
            verdictDe: activeQ.isPhoto
                ? `Foto-Frage: ${activeQ.titleDe}`
                : `${activeQ.titleDe} — manuell beantworten`,
            verdictEn: activeQ.isPhoto
                ? `Photo Question: ${activeQ.titleEn}`
                : `${activeQ.titleEn} — answer manually`,
            needsManualAnswer: !activeQ.isPhoto,
        });
        return;
    }

    const validQuestion = activeQ.questionPayload;
    const hiderCoords = hiderMode.get();
    if (hiderCoords === false) {
        upsertPendingIncoming({
            requestId: activeQ.requestId,
            askedBy: activeQ.askedBy,
            receivedAt: activeQ.askedAt,
            catalogId: activeQ.catalogId,
            category: activeQ.category,
            titleDe: activeQ.titleDe,
            titleEn: activeQ.titleEn,
            askCount: activeQ.askCount,
            isPhoto: false,
            deadlineAt: activeQ.deadlineAt,
            question: validQuestion,
            answeredQuestion: validQuestion,
            verdictDe:
                "Standort nicht gesperrt — GPS sperren oder manuell JA / NEIN wählen",
            verdictEn:
                "Spot not locked — lock GPS or choose YES / NO manually",
            needsManualAnswer: true,
        });
        return;
    }

    // Insert immediately so the Hider sees the question even while Overpass evaluates
    upsertPendingIncoming({
        requestId: activeQ.requestId,
        askedBy: activeQ.askedBy,
        receivedAt: activeQ.askedAt,
        catalogId: activeQ.catalogId,
        category: activeQ.category,
        titleDe: activeQ.titleDe,
        titleEn: activeQ.titleEn,
        askCount: activeQ.askCount,
        isPhoto: false,
        deadlineAt: activeQ.deadlineAt,
        question: validQuestion,
        answeredQuestion: validQuestion,
        verdictDe: "Wird automatisch ausgewertet...",
        verdictEn: "Auto-evaluating...",
        needsManualAnswer: true,
    });

    try {
        const evaluated = await evaluateQuestionAgainstHider(
            validQuestion,
            hiderCoords,
        );
        // Only update if still pending (not already answered/vetoed)
        if (
            !pendingIncomingQuestions
                .get()
                .some((item) => item.requestId === activeQ.requestId)
        ) {
            return;
        }
        upsertPendingIncoming({
            requestId: activeQ.requestId,
            askedBy: activeQ.askedBy,
            receivedAt: activeQ.askedAt,
            catalogId: activeQ.catalogId,
            category: activeQ.category,
            titleDe: activeQ.titleDe,
            titleEn: activeQ.titleEn,
            askCount: activeQ.askCount,
            isPhoto: false,
            deadlineAt: activeQ.deadlineAt,
            question: validQuestion,
            answeredQuestion: evaluated.answeredQuestion,
            verdictDe: evaluated.verdictDe,
            verdictEn: evaluated.verdictEn,
            booleanResult: evaluated.booleanResult,
            privateDetailsDe: evaluated.privateDetailsDe,
            privateDetailsEn: evaluated.privateDetailsEn,
            needsManualAnswer: false,
            evalError: false,
        });
    } catch (err) {
        console.error("Failed to evaluate pending question:", err);
        upsertPendingIncoming({
            requestId: activeQ.requestId,
            askedBy: activeQ.askedBy,
            receivedAt: activeQ.askedAt,
            catalogId: activeQ.catalogId,
            category: activeQ.category,
            titleDe: activeQ.titleDe,
            titleEn: activeQ.titleEn,
            askCount: activeQ.askCount,
            isPhoto: false,
            deadlineAt: activeQ.deadlineAt,
            question: validQuestion,
            answeredQuestion: validQuestion,
            verdictDe:
                "Auto-Prüfung fehlgeschlagen — bitte manuell JA / NEIN senden",
            verdictEn:
                "Auto-evaluation failed — please answer YES / NO manually",
            needsManualAnswer: true,
            evalError: true,
        });
    }
}

export async function reevaluatePendingIncomingQuestions() {
    const hiderCoords = hiderMode.get();
    if (hiderCoords === false) return;
    const list = pendingIncomingQuestions.get();
    for (const item of list) {
        if (item.isPhoto || !item.question) continue;
        try {
            const evaluated = await evaluateQuestionAgainstHider(
                item.question,
                hiderCoords,
            );
            upsertPendingIncoming({
                ...item,
                answeredQuestion: evaluated.answeredQuestion,
                verdictDe: evaluated.verdictDe,
                verdictEn: evaluated.verdictEn,
                booleanResult: evaluated.booleanResult,
                privateDetailsDe: evaluated.privateDetailsDe,
                privateDetailsEn: evaluated.privateDetailsEn,
                needsManualAnswer: false,
                evalError: false,
            });
        } catch (err) {
            console.error("Re-evaluation failed:", err);
        }
    }
}

class LiveRoomManager {
    private mqttClient: MqttClient | null = null;
    private bc: BroadcastChannel | null = null;
    private seenMsgIds = new Set<string>();
    private topic = "";
    private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    private connectionNonce = 0;
    private cleanupWindowListeners: (() => void) | null = null;

    async join(
        rawCode: string,
        role?: "seeker" | "hider" | "solo",
        nickname?: string,
    ) {
        const code = normalizeRoomCode(rawCode);
        if (!code) return;

        this.leave(false);
        const nonce = ++this.connectionNonce;

        savedRoomCode.set(code);
        if (role) playerRole.set(role);
        if (nickname !== undefined) playerNickname.set(nickname);

        const topicHash = await deriveTopicHash(code);
        if (nonce !== this.connectionNonce) return;

        this.topic = `jetlag-at/v1/${topicHash}`;

        roomState.set({
            connected: true,
            status: "connecting",
            roomCode: code,
            topicHash,
            brokerUrl: null,
            peers: {
                [mySenderId]: {
                    id: mySenderId,
                    name: this.getDisplayName(),
                    role: playerRole.get(),
                    teamId: myTeamId.get() || undefined,
                    lastSeen: Date.now(),
                },
            },
            pendingRequestIds: [],
        });

        if (typeof BroadcastChannel !== "undefined") {
            this.bc = new BroadcastChannel(`jetlag-at-room-${topicHash}`);
            this.bc.onmessage = (ev) => {
                void this.handleRawPayload(ev.data, code);
            };
            roomState.set({
                ...roomState.get(),
                status: "local",
            });
        }

        if (typeof window !== "undefined") {
            const handleWake = () => {
                if (nonce !== this.connectionNonce) return;
                if (
                    typeof document !== "undefined" &&
                    document.visibilityState === "hidden"
                ) {
                    return;
                }
                if (this.mqttClient && !this.mqttClient.connected) {
                    this.mqttClient.reconnect();
                }
                void this.announcePresence(true);
                void this.publish({ type: "SYNC_REQUEST" });
            };
            window.addEventListener("online", handleWake);
            document.addEventListener("visibilitychange", handleWake);
            this.cleanupWindowListeners = () => {
                window.removeEventListener("online", handleWake);
                document.removeEventListener("visibilitychange", handleWake);
            };
        }

        this.connectMqtt(code, 0, nonce);

        setTimeout(() => {
            if (nonce !== this.connectionNonce) return;
            void this.announcePresence(true);
            void this.publish({ type: "SYNC_REQUEST" });
        }, 300);
    }

    private connectMqtt(code: string, brokerIdx: number, nonce: number) {
        if (
            typeof window === "undefined" ||
            brokerIdx >= MQTT_BROKERS.length ||
            nonce !== this.connectionNonce
        ) {
            return;
        }

        const brokerUrl = MQTT_BROKERS[brokerIdx];
        try {
            const client = mqtt.connect(brokerUrl, {
                clientId: `jlat_${mySenderId.slice(0, 12)}_${Math.random().toString(16).slice(2, 6)}`,
                clean: true,
                connectTimeout: 6000,
                reconnectPeriod: 3500,
                keepalive: 30,
            });
            this.mqttClient = client;

            this.fallbackTimer = setTimeout(() => {
                if (
                    nonce === this.connectionNonce &&
                    !client.connected &&
                    brokerIdx + 1 < MQTT_BROKERS.length
                ) {
                    client.end(true);
                    this.connectMqtt(code, brokerIdx + 1, nonce);
                }
            }, 6500);

            client.on("connect", () => {
                if (nonce !== this.connectionNonce) {
                    client.end(true);
                    return;
                }
                if (this.fallbackTimer) {
                    clearTimeout(this.fallbackTimer);
                    this.fallbackTimer = null;
                }
                const stateTopic = `${this.topic}/state`;
                client.subscribe(
                    [this.topic, stateTopic],
                    { qos: 1 },
                    () => {
                        void this.announcePresence(true);
                        void this.publish({ type: "SYNC_REQUEST" });
                    },
                );
                roomState.set({
                    ...roomState.get(),
                    connected: true,
                    status: "mqtt",
                    brokerUrl,
                });
            });

            client.on("message", (_topic, payload) => {
                try {
                    const parsed = JSON.parse(
                        payload.toString(),
                    ) as EncryptedEnvelope;
                    void this.handleRawPayload(parsed, code);
                } catch {
                    // Ignore malformed MQTT messages
                }
            });

            const markReconnecting = () => {
                if (nonce !== this.connectionNonce) return;
                const cur = roomState.get();
                if (cur.connected && cur.status === "mqtt") {
                    roomState.set({ ...cur, status: "reconnecting" });
                }
            };
            client.on("offline", markReconnecting);
            client.on("reconnect", markReconnecting);
            client.on("close", markReconnecting);

            client.on("error", () => {
                if (
                    nonce === this.connectionNonce &&
                    !client.connected &&
                    brokerIdx + 1 < MQTT_BROKERS.length
                ) {
                    if (this.fallbackTimer) {
                        clearTimeout(this.fallbackTimer);
                        this.fallbackTimer = null;
                    }
                    client.end(true);
                    this.connectMqtt(code, brokerIdx + 1, nonce);
                }
            });
        } catch {
            // Local BroadcastChannel continues working
        }
    }

    leave(resetToast = false) {
        this.connectionNonce++;
        if (this.cleanupWindowListeners) {
            this.cleanupWindowListeners();
            this.cleanupWindowListeners = null;
        }
        if (this.fallbackTimer) {
            clearTimeout(this.fallbackTimer);
            this.fallbackTimer = null;
        }
        if (this.mqttClient) {
            this.mqttClient.end(true);
            this.mqttClient = null;
        }
        if (this.bc) {
            this.bc.close();
            this.bc = null;
        }
        this.topic = "";
        this.seenMsgIds.clear();
        peerSeekerLocations.set({});
        pendingIncomingQuestions.set([]);
        if (resetToast) {
            savedRoomCode.set("");
        }
        roomState.set({
            connected: false,
            status: "disconnected",
            roomCode: "",
            topicHash: "",
            brokerUrl: null,
            peers: {},
            pendingRequestIds: [],
        });
        if (resetToast) {
            toast.info(getTranslations().statusDisconnected, {
                autoClose: 1500,
            });
        }
    }

    getDisplayName(): string {
        const nick = playerNickname.get().trim();
        if (nick) return nick;
        const role = playerRole.get();
        const t = getTranslations();
        if (role === "hider") return t.roleHider;
        if (role === "seeker")
            return `${t.roleSeeker} (${mySenderId.slice(0, 4)})`;
        return `Player ${mySenderId.slice(0, 4)}`;
    }

    async announcePresence(expectReply = false) {
        const cur = roomState.get();
        if (!cur.connected) return;
        const myPeer: RoomPeer = {
            id: mySenderId,
            name: this.getDisplayName(),
            role: playerRole.get(),
            teamId: myTeamId.get() || undefined,
            lastSeen: Date.now(),
        };
        roomState.set({
            ...cur,
            peers: {
                ...cur.peers,
                [mySenderId]: myPeer,
            },
        });
        await this.publish({
            type: "HELLO",
            name: myPeer.name,
            role: myPeer.role,
            teamId: myPeer.teamId,
            reply: expectReply,
        });
    }

    async requestSyncNow() {
        if (!roomState.get().connected) return;
        await this.announcePresence(true);
        await this.publish({ type: "SYNC_REQUEST" });
    }

    private async publishRetainedSnapshot() {
        const state = roomState.get();
        if (
            !state.connected ||
            !state.roomCode ||
            !this.mqttClient ||
            !this.mqttClient.connected ||
            !this.topic
        ) {
            return;
        }
        const snapshotBody: RoomMessageBody = {
            type: "SYNC_STATE",
            preset: gamePreset.get(),
            questions: sanitizeStateForBroadcast(questions.get()),
            session: sanitizeStateForBroadcast(gameSession.get()),
            cardMode: cardMode.get(),
            isRetainedSnapshot: true,
        };
        const envelope: RoomEnvelope = {
            msgId: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            senderId: mySenderId,
            ts: Date.now(),
            body: sanitizeStateForBroadcast(snapshotBody),
        };
        this.seenMsgIds.add(envelope.msgId);
        const encrypted = await encryptPayload(envelope, state.roomCode);
        this.mqttClient.publish(
            `${this.topic}/state`,
            JSON.stringify(encrypted),
            { qos: 1, retain: true },
        );
    }

    async publish(body: RoomMessageBody) {
        const state = roomState.get();
        if (!state.connected || !state.roomCode) return;

        const envelope: RoomEnvelope = {
            msgId:
                typeof globalThis.crypto?.randomUUID === "function"
                    ? globalThis.crypto.randomUUID()
                    : `${Date.now()}-${Math.random()}`,
            senderId: mySenderId,
            ts: Date.now(),
            body: sanitizeStateForBroadcast(body),
        };
        this.seenMsgIds.add(envelope.msgId);

        const encrypted = await encryptPayload(envelope, state.roomCode);

        if (this.bc) {
            try {
                this.bc.postMessage(encrypted);
            } catch {
                // Ignore closed BroadcastChannel
            }
        }
        if (this.mqttClient && this.mqttClient.connected && this.topic) {
            const qos = STATE_MUTATING_TYPES.has(body.type) ? 1 : 0;
            this.mqttClient.publish(this.topic, JSON.stringify(encrypted), {
                qos,
            });
            if (STATE_MUTATING_TYPES.has(body.type)) {
                void this.publishRetainedSnapshot();
            }
        }
    }

    private async handleRawPayload(
        encrypted: EncryptedEnvelope,
        roomCode: string,
    ) {
        let envelope: RoomEnvelope;
        try {
            envelope = await decryptPayload<RoomEnvelope>(encrypted, roomCode);
        } catch {
            return;
        }

        if (
            !envelope ||
            envelope.senderId === mySenderId ||
            this.seenMsgIds.has(envelope.msgId)
        ) {
            return;
        }
        this.seenMsgIds.add(envelope.msgId);
        if (this.seenMsgIds.size > 500) {
            const first = this.seenMsgIds.values().next().value;
            if (first) this.seenMsgIds.delete(first);
        }

        const { body, senderId } = envelope;

        switch (body.type) {
            case "HELLO": {
                const cur = roomState.get();
                roomState.set({
                    ...cur,
                    peers: {
                        ...cur.peers,
                        [senderId]: {
                            id: senderId,
                            name: body.name,
                            role: body.role,
                            teamId: body.teamId,
                            lastSeen: Date.now(),
                        },
                    },
                });
                if (body.reply) {
                    void this.announcePresence(false);
                }
                break;
            }
            case "SYNC_REQUEST": {
                const currentQuestions = questions.get();
                const curSession = gameSession.get();
                if (
                    currentQuestions.length > 0 ||
                    playerRole.get() === "hider" ||
                    curSession.phase !== "setup" ||
                    (curSession.sessionUpdatedAt ?? 0) > 0
                ) {
                    await this.publish({
                        type: "SYNC_STATE",
                        preset: gamePreset.get(),
                        questions: sanitizeStateForBroadcast(currentQuestions),
                        session: sanitizeStateForBroadcast(curSession),
                        cardMode: cardMode.get(),
                    });
                }
                break;
            }
            case "SYNC_STATE": {
                if (
                    (body.preset === "vienna" || body.preset === "austria") &&
                    gamePreset.get() !== body.preset &&
                    questions.get().length === 0
                ) {
                    applyRegionPreset(body.preset);
                }
                const localSessForSync = gameSession.get();
                const incomingSyncTs = body.session?.sessionUpdatedAt ?? 0;
                const localSyncTs = localSessForSync.sessionUpdatedAt ?? 0;
                const shouldApplySession = Boolean(
                    body.session &&
                        (incomingSyncTs > localSyncTs ||
                            (localSessForSync.phase === "setup" &&
                                body.session.phase !== "setup") ||
                            (incomingSyncTs === 0 &&
                                localSyncTs === 0 &&
                                localSessForSync.phase === "setup")),
                );
                if (Array.isArray(body.questions)) {
                    if (
                        body.questions.length === 0 &&
                        body.session &&
                        body.session.questionLog.length === 0 &&
                        shouldApplySession
                    ) {
                        questions.set([]);
                    } else if (body.questions.length > 0) {
                        try {
                            const parsed = questionsSchema.parse(body.questions);
                            questions.set(
                                mergeRemoteQuestions(questions.get(), parsed),
                            );
                        } catch {
                            // Ignore invalid remote state
                        }
                    }
                }
                if (body.session) {
                    if (shouldApplySession) {
                        const adjusted = body.isRetainedSnapshot
                            ? body.session
                            : adjustSessionTimestampsForClockOffset(
                                  body.session,
                                  envelope.ts,
                              );
                        gameSession.set(adjusted);
                        applyIncomingRegionAndSize(adjusted);
                        syncRoleFromTeamBinding(adjusted);
                        if (adjusted.activeQuestion) {
                            void hydrateHiderPendingFromActiveQuestion(
                                adjusted.activeQuestion,
                            );
                        } else {
                            pendingIncomingQuestions.set([]);
                        }
                    }
                }
                if (body.cardMode) {
                    cardMode.set(body.cardMode);
                }
                break;
            }
            case "GAME_SESSION_SYNC": {
                const localSess = gameSession.get();
                const incomingTs = body.session.sessionUpdatedAt ?? 0;
                const localTs = localSess.sessionUpdatedAt ?? 0;
                if (incomingTs > 0 && localTs > incomingTs) {
                    // Ignore stale out-of-order sync
                    break;
                }
                const prevPhase = localSess.phase;
                const prevRoundsCount = localSess.rounds.length;
                const prevHiderTeamId = localSess.currentHiderTeamId;
                const adjusted = adjustSessionTimestampsForClockOffset(
                    body.session,
                    envelope.ts,
                );
                gameSession.set(adjusted);
                applyIncomingRegionAndSize(adjusted);
                syncRoleFromTeamBinding(adjusted);

                // Detect automatic team rotation after a team was caught ("Gefunden!")
                const didRotateAfterCatch =
                    adjusted.rounds.length > prevRoundsCount &&
                    adjusted.currentHiderTeamId !== prevHiderTeamId;
                if (didRotateAfterCatch) {
                    resetMapState({ clearHiderSpot: true });
                    resetDeckForNewRound();
                    const latestScore = adjusted.rounds[0];
                    const nextTeam = getCurrentHiderTeam(adjusted);
                    triggerGameAlert({
                        kind: "phase",
                        titleDe: `${latestScore?.hiderName || "Verstecker"} gefunden! (${formatDurationMs(latestScore?.totalMs ?? 0)})`,
                        titleEn: `${latestScore?.hiderName || "Hider"} Caught! (${formatDurationMs(latestScore?.totalMs ?? 0)})`,
                        messageDe: `Rollen automatisch gewechselt → Nächster Verstecker: ${nextTeam?.name || "Nächstes Team"}!`,
                        messageEn: `Roles automatically rotated → Next Hider: ${nextTeam?.name || "Next team"}!`,
                    });
                } else {
                    if (
                        adjusted.questionLog.length === 0 &&
                        !adjusted.activeQuestion &&
                        (localSess.questionLog.length > 0 ||
                            questions.get().length > 0)
                    ) {
                        resetMapState({
                            clearHiderSpot: adjusted.phase === "setup",
                        });
                    }
                    if (prevPhase !== "setup" && adjusted.phase === "setup") {
                        resetDeckForNewRound();
                    }
                }

                if (adjusted.activeQuestion) {
                    void hydrateHiderPendingFromActiveQuestion(
                        adjusted.activeQuestion,
                    );
                } else {
                    pendingIncomingQuestions.set([]);
                }
                if (body.cardMode) cardMode.set(body.cardMode);
                if (!didRotateAfterCatch && adjusted.phase !== prevPhase) {
                    const hiderTeam = getCurrentHiderTeam(adjusted);
                    const teamLabel = hiderTeam?.name || "Hider";
                    if (adjusted.phase === "hiding_period") {
                        triggerGameAlert({
                            kind: "phase",
                            titleDe: `Versteckzeit gestartet (${teamLabel})`,
                            titleEn: `Hiding Period Started (${teamLabel})`,
                            messageDe:
                                "Sucher bleiben am Start bis der Versteck-Timer abläuft!",
                            messageEn:
                                "Seekers wait at start until the hiding countdown ends!",
                        });
                    } else if (adjusted.phase === "seeking") {
                        triggerGameAlert({
                            kind: "phase",
                            titleDe: "Suche gestartet!",
                            titleEn: "Seeking Started!",
                            messageDe: `Sucher dürfen jetzt losgehen und Fragen stellen (${teamLabel} versteckt).`,
                            messageEn: `Seekers may now move and ask questions (${teamLabel} is hiding).`,
                        });
                    } else if (adjusted.phase === "endgame") {
                        triggerGameAlert({
                            kind: "phase",
                            titleDe: "ENDGAME ausgelöst!",
                            titleEn: "ENDGAME Triggered!",
                            messageDe:
                                "Sucher sind in der Zone! Verstecker muss jetzt an einem Punkt bleiben.",
                            messageEn:
                                "Seekers entered the zone! Hider must stay put now.",
                        });
                    } else if (adjusted.phase === "caught") {
                        triggerGameAlert({
                            kind: "phase",
                            titleDe: `${teamLabel} gefunden!`,
                            titleEn: `${teamLabel} Caught!`,
                            messageDe:
                                "Runde beendet — Zeit + Zeitboni wurden gespeichert.",
                            messageEn:
                                "Round complete — hiding time + bonuses recorded.",
                        });
                    }
                }
                break;
            }
            case "SEEKER_LOCATION": {
                peerSeekerLocations.set({
                    ...peerSeekerLocations.get(),
                    [senderId]: {
                        name: body.name,
                        latitude: body.latitude,
                        longitude: body.longitude,
                        accuracy: body.accuracy,
                        updatedAt: body.updatedAt,
                    },
                });
                break;
            }
            case "QUESTION_ASK": {
                const validQuestion = questionSchema.parse(body.question);
                const category =
                    body.category ?? inferCategoryFromQuestion(validQuestion);
                const catalogId = body.catalogId ?? `custom-${validQuestion.id}`;
                const askCount = body.askCount ?? 1;
                const localNow = Date.now();
                const clockOffset =
                    Math.abs(localNow - envelope.ts) > 2000 &&
                    Math.abs(localNow - envelope.ts) < 86_400_000
                        ? localNow - envelope.ts
                        : 0;
                const deadlineAt = body.deadlineAt
                    ? body.deadlineAt + clockOffset
                    : getResponseDeadlineMs(category, gameSession.get().gameSize);

                const activeQuestionObj: ActiveQuestionState = {
                    requestId: body.requestId,
                    catalogId,
                    category,
                    titleDe: body.titleDe || validQuestion.id,
                    titleEn: body.titleEn || validQuestion.id,
                    askedBy: body.askedBy,
                    askedAt: localNow,
                    deadlineAt,
                    askCount,
                    isPhoto: false,
                    overdueForfeited: false,
                    questionPayload: validQuestion,
                };

                gameSession.set({
                    ...gameSession.get(),
                    activeQuestion: activeQuestionObj,
                    sessionUpdatedAt: localNow,
                });

                if (playerRole.get() !== "hider") return;
                triggerGameAlert({
                    kind: "question",
                    titleDe: `${askCount > 1 ? `[${askCount}×] ` : ""}${body.askedBy}: ${body.titleDe || validQuestion.id}`,
                    titleEn: `${askCount > 1 ? `[${askCount}×] ` : ""}${body.askedBy}: ${body.titleEn || validQuestion.id}`,
                    messageDe:
                        askCount > 1
                            ? `Wiederholungsfrage (${askCount}× Belohnung nach Antwort)!`
                            : "Neue Sucher-Frage eingegangen.",
                    messageEn:
                        askCount > 1
                            ? `Re-asked question (${askCount}× reward after answering)!`
                            : "New seeker question received.",
                });

                const hiderCoords = hiderMode.get();
                if (hiderCoords === false) {
                    toast.warn(getTranslations().hiderUnlocked, {
                        toastId: "hider-not-locked",
                    });
                    upsertPendingIncoming({
                        requestId: body.requestId,
                        askedBy: body.askedBy,
                        receivedAt: localNow,
                        catalogId,
                        category,
                        titleDe: body.titleDe,
                        titleEn: body.titleEn,
                        askCount,
                        isPhoto: false,
                        deadlineAt,
                        question: validQuestion,
                        answeredQuestion: validQuestion,
                        verdictDe:
                            "Standort nicht gesperrt — GPS sperren oder manuell JA / NEIN wählen",
                        verdictEn:
                            "Spot not locked — lock GPS or choose YES / NO manually",
                        needsManualAnswer: true,
                    });
                    return;
                }

                // Always add immediately so the Hider sees the question right away
                if (!autoReplyInRoom.get()) {
                    upsertPendingIncoming({
                        requestId: body.requestId,
                        askedBy: body.askedBy,
                        receivedAt: localNow,
                        catalogId,
                        category,
                        titleDe: body.titleDe,
                        titleEn: body.titleEn,
                        askCount,
                        isPhoto: false,
                        deadlineAt,
                        question: validQuestion,
                        answeredQuestion: validQuestion,
                        verdictDe: "Wird automatisch ausgewertet...",
                        verdictEn: "Auto-evaluating...",
                        needsManualAnswer: true,
                    });
                }

                try {
                    const evaluated = await evaluateQuestionAgainstHider(
                        validQuestion,
                        hiderCoords,
                    );

                    if (autoReplyInRoom.get()) {
                        await this.publish({
                            type: "QUESTION_ANSWER",
                            requestId: body.requestId,
                            catalogId,
                            category,
                            titleDe: body.titleDe,
                            titleEn: body.titleEn,
                            askedBy: body.askedBy,
                            askCount,
                            answeredQuestion: sanitizeStateForBroadcast(
                                evaluated.answeredQuestion,
                            ),
                            summaryDe: evaluated.verdictDe,
                            summaryEn: evaluated.verdictEn,
                        });
                        upsertQuestionLocally(evaluated.answeredQuestion);
                        finalizeAnsweredQuestionInSession({
                            requestId: body.requestId,
                            catalogId,
                            category,
                            titleDe: body.titleDe || validQuestion.id,
                            titleEn: body.titleEn || validQuestion.id,
                            askedBy: body.askedBy,
                            askCount,
                            summaryDe: evaluated.verdictDe,
                            summaryEn: evaluated.verdictEn,
                        });
                        toast.info(`${body.askedBy}: ${evaluated.verdictDe}`, {
                            autoClose: 3500,
                        });
                    } else {
                        upsertPendingIncoming({
                            requestId: body.requestId,
                            askedBy: body.askedBy,
                            receivedAt: localNow,
                            catalogId,
                            category,
                            titleDe: body.titleDe,
                            titleEn: body.titleEn,
                            askCount,
                            isPhoto: false,
                            deadlineAt,
                            question: validQuestion,
                            answeredQuestion: evaluated.answeredQuestion,
                            verdictDe: evaluated.verdictDe,
                            verdictEn: evaluated.verdictEn,
                            booleanResult: evaluated.booleanResult,
                            privateDetailsDe: evaluated.privateDetailsDe,
                            privateDetailsEn: evaluated.privateDetailsEn,
                            needsManualAnswer: false,
                            evalError: false,
                        });
                    }
                } catch (err) {
                    console.error("Failed to evaluate incoming question:", err);
                    upsertPendingIncoming({
                        requestId: body.requestId,
                        askedBy: body.askedBy,
                        receivedAt: localNow,
                        catalogId,
                        category,
                        titleDe: body.titleDe,
                        titleEn: body.titleEn,
                        askCount,
                        isPhoto: false,
                        deadlineAt,
                        question: validQuestion,
                        answeredQuestion: validQuestion,
                        verdictDe:
                            "Auto-Prüfung fehlgeschlagen — bitte manuell JA / NEIN senden",
                        verdictEn:
                            "Auto-evaluation failed — please answer YES / NO manually",
                        needsManualAnswer: true,
                        evalError: true,
                    });
                }
                break;
            }
            case "PHOTO_QUESTION_ASK": {
                const localNow = Date.now();
                const clockOffset =
                    Math.abs(localNow - envelope.ts) > 2000 &&
                    Math.abs(localNow - envelope.ts) < 86_400_000
                        ? localNow - envelope.ts
                        : 0;
                const deadlineAt = body.deadlineAt + clockOffset;
                gameSession.set({
                    ...gameSession.get(),
                    activeQuestion: {
                        requestId: body.requestId,
                        catalogId: body.catalogId,
                        category: "photo",
                        titleDe: body.titleDe,
                        titleEn: body.titleEn,
                        askedBy: body.askedBy,
                        askedAt: localNow,
                        deadlineAt,
                        askCount: body.askCount,
                        isPhoto: true,
                        overdueForfeited: false,
                    },
                    sessionUpdatedAt: localNow,
                });
                if (playerRole.get() === "hider") {
                    upsertPendingIncoming({
                        requestId: body.requestId,
                        askedBy: body.askedBy,
                        receivedAt: localNow,
                        catalogId: body.catalogId,
                        category: "photo",
                        titleDe: body.titleDe,
                        titleEn: body.titleEn,
                        askCount: body.askCount,
                        isPhoto: true,
                        deadlineAt,
                        verdictDe: `Foto-Frage: ${body.titleDe}`,
                        verdictEn: `Photo Question: ${body.titleEn}`,
                    });
                    toast.info(`📷 ${body.askedBy}: ${body.titleDe}`, {
                        autoClose: 4000,
                    });
                    triggerGameAlert({
                        kind: "question",
                        titleDe: `📷 Foto-Frage: ${body.titleDe}`,
                        titleEn: `📷 Photo Question: ${body.titleEn}`,
                        messageDe: `Gefragt von ${body.askedBy}${body.askCount > 1 ? ` (${body.askCount}× Preis)` : ""}.`,
                        messageEn: `Asked by ${body.askedBy}${body.askCount > 1 ? ` (${body.askCount}× cost)` : ""}.`,
                    });
                }
                break;
            }
            case "PHOTO_QUESTION_ANSWER": {
                finalizeAnsweredQuestionInSession({
                    requestId: body.requestId,
                    catalogId: body.catalogId,
                    category: "photo",
                    titleDe: body.titleDe,
                    titleEn: body.titleEn,
                    askedBy: body.askedBy,
                    askCount: body.askCount,
                    summaryDe: body.summaryDe,
                    summaryEn: body.summaryEn,
                    photoDataUrl: body.photoDataUrl,
                });
                const cur = roomState.get();
                roomState.set({
                    ...cur,
                    pendingRequestIds: cur.pendingRequestIds.filter(
                        (id) => id !== body.requestId,
                    ),
                });
                triggerGameAlert({
                    kind: "answer",
                    titleDe: `📷 Foto-Antwort: ${body.titleDe}`,
                    titleEn: `📷 Photo Reply: ${body.titleEn}`,
                    messageDe: body.summaryDe,
                    messageEn: body.summaryEn,
                });
                toast.success(
                    getTranslations().same === "Gleich"
                        ? body.summaryDe
                        : body.summaryEn,
                    { autoClose: 4000 },
                );
                break;
            }
            case "MANUAL_QUESTION_ASK": {
                const localNow = Date.now();
                const clockOffset =
                    Math.abs(localNow - envelope.ts) > 2000 &&
                    Math.abs(localNow - envelope.ts) < 86_400_000
                        ? localNow - envelope.ts
                        : 0;
                const deadlineAt = body.deadlineAt + clockOffset;
                gameSession.set({
                    ...gameSession.get(),
                    activeQuestion: {
                        requestId: body.requestId,
                        catalogId: body.catalogId,
                        category: body.category,
                        titleDe: body.titleDe,
                        titleEn: body.titleEn,
                        askedBy: body.askedBy,
                        askedAt: localNow,
                        deadlineAt,
                        askCount: body.askCount,
                        isPhoto: false,
                        overdueForfeited: false,
                    },
                    sessionUpdatedAt: localNow,
                });
                if (playerRole.get() === "hider") {
                    upsertPendingIncoming({
                        requestId: body.requestId,
                        askedBy: body.askedBy,
                        receivedAt: localNow,
                        catalogId: body.catalogId,
                        category: body.category,
                        titleDe: body.titleDe,
                        titleEn: body.titleEn,
                        askCount: body.askCount,
                        isPhoto: false,
                        deadlineAt,
                        needsManualAnswer: true,
                        verdictDe: `${body.titleDe} — bitte JA / NEIN antworten`,
                        verdictEn: `${body.titleEn} — please answer YES / NO`,
                    });
                    toast.info(`${body.askedBy}: ${body.titleDe}`, {
                        autoClose: 4000,
                    });
                    triggerGameAlert({
                        kind: "question",
                        titleDe: `${body.askCount > 1 ? `[${body.askCount}×] ` : ""}${body.askedBy}: ${body.titleDe}`,
                        titleEn: `${body.askCount > 1 ? `[${body.askCount}×] ` : ""}${body.askedBy}: ${body.titleEn}`,
                        messageDe:
                            body.askCount > 1
                                ? `Wiederholungsfrage (${body.askCount}× Belohnung nach Antwort)!`
                                : "Neue Sucher-Frage eingegangen.",
                        messageEn:
                            body.askCount > 1
                                ? `Re-asked question (${body.askCount}× reward after answering)!`
                                : "New seeker question received.",
                    });
                }
                break;
            }
            case "MANUAL_QUESTION_ANSWER": {
                finalizeAnsweredQuestionInSession({
                    requestId: body.requestId,
                    catalogId: body.catalogId,
                    category: body.category,
                    titleDe: body.titleDe,
                    titleEn: body.titleEn,
                    askedBy: body.askedBy,
                    askCount: body.askCount,
                    summaryDe: body.summaryDe,
                    summaryEn: body.summaryEn,
                });
                const cur = roomState.get();
                roomState.set({
                    ...cur,
                    pendingRequestIds: cur.pendingRequestIds.filter(
                        (id) => id !== body.requestId,
                    ),
                });
                triggerGameAlert({
                    kind: "answer",
                    titleDe: `Antwort: ${body.titleDe}`,
                    titleEn: `Answer: ${body.titleEn}`,
                    messageDe: body.summaryDe,
                    messageEn: body.summaryEn,
                });
                const t = getTranslations();
                const isDe = t.same === "Gleich";
                const summary = isDe ? body.summaryDe : body.summaryEn;
                toast.success(formatMsg(t.answerReceivedToast, { summary }), {
                    autoClose: 4000,
                });
                break;
            }
            case "QUESTION_ANSWER": {
                try {
                    const parsed = questionSchema.parse(body.answeredQuestion);
                    parsed.data.drag = false;
                    upsertQuestionLocally(parsed);

                    const category =
                        body.category ?? inferCategoryFromQuestion(parsed);
                    finalizeAnsweredQuestionInSession({
                        requestId: body.requestId,
                        catalogId: body.catalogId ?? `custom-${parsed.id}`,
                        category,
                        titleDe: body.titleDe || parsed.id,
                        titleEn: body.titleEn || parsed.id,
                        askedBy: body.askedBy || "Seeker",
                        askCount: body.askCount ?? 1,
                        summaryDe: body.summaryDe,
                        summaryEn: body.summaryEn,
                    });

                    const cur = roomState.get();
                    roomState.set({
                        ...cur,
                        pendingRequestIds: cur.pendingRequestIds.filter(
                            (id) => id !== body.requestId,
                        ),
                    });
                    triggerGameAlert({
                        kind: "answer",
                        titleDe: `Antwort: ${body.titleDe || parsed.id}`,
                        titleEn: `Answer: ${body.titleEn || parsed.id}`,
                        messageDe: body.summaryDe,
                        messageEn: body.summaryEn,
                    });
                    const t = getTranslations();
                    const isDe = t.same === "Gleich";
                    const summary = isDe ? body.summaryDe : body.summaryEn;
                    toast.success(formatMsg(t.answerReceivedToast, { summary }), {
                        autoClose: 4000,
                    });
                } catch (err) {
                    console.error("Invalid answered question:", err);
                }
                break;
            }
            case "QUESTION_VETO": {
                finalizeAnsweredQuestionInSession({
                    requestId: body.requestId,
                    catalogId: body.catalogId,
                    category: body.category,
                    titleDe: body.titleDe,
                    titleEn: body.titleEn,
                    askedBy: body.askedBy,
                    askCount: 1,
                    summaryDe: "VETO — Keine Antwort",
                    summaryEn: "VETO — No answer",
                    vetoed: true,
                });
                triggerGameAlert({
                    kind: "veto",
                    titleDe: `VETO: ${body.titleDe}`,
                    titleEn: `VETO: ${body.titleEn}`,
                    messageDe:
                        "Der Verstecker hat VETO gespielt! Keine Antwort — Frage zählt als gestellt (erneut fragen = doppelter Preis).",
                    messageEn:
                        "Hider played VETO! No answer given — counts as asked (re-asking costs double).",
                });
                toast.warn(
                    getTranslations().same === "Gleich"
                        ? "Der Verstecker hat VETO gespielt!"
                        : "Hider played VETO!",
                    { autoClose: 4000 },
                );
                break;
            }
            case "QUESTION_RANDOMIZE": {
                const cur = gameSession.get();
                gameSession.set({
                    ...cur,
                    activeQuestion: null,
                    sessionUpdatedAt: Date.now(),
                });
                const curRoom = roomState.get();
                roomState.set({
                    ...curRoom,
                    pendingRequestIds: curRoom.pendingRequestIds.filter(
                        (id) => id !== body.requestId,
                    ),
                });
                triggerGameAlert({
                    kind: "randomize",
                    titleDe: `RANDOMIZE! Neue Frage: ${body.newSpec.titleDe}`,
                    titleEn: `RANDOMIZE! New Question: ${body.newSpec.titleEn}`,
                    messageDe:
                        "Ursprüngliche Frage ersetzt (bleibt ungestellt). Bitte neue Frage jetzt im Fragenbuch/auf der Karte ausführen.",
                    messageEn:
                        "Original question replaced (remains unasked). Ask the new question now in the Question Book.",
                });
                toast.info(
                    getTranslations().same === "Gleich"
                        ? `RANDOMIZE! Neue Frage: ${body.newSpec.titleDe}`
                        : `RANDOMIZE! New question: ${body.newSpec.titleEn}`,
                    { autoClose: 4500 },
                );
                break;
            }
            case "CURSE_CAST": {
                const cur = gameSession.get();
                const localNow = Date.now();
                const clockOffset =
                    Math.abs(localNow - envelope.ts) > 2000 &&
                    Math.abs(localNow - envelope.ts) < 86_400_000
                        ? localNow - envelope.ts
                        : 0;
                const adjustedCurse: ActiveCurseState = {
                    ...body.curse,
                    playedAt: body.curse.playedAt + clockOffset,
                    expiresAt:
                        typeof body.curse.expiresAt === "number"
                            ? body.curse.expiresAt + clockOffset
                            : undefined,
                };
                gameSession.set({
                    ...cur,
                    activeCurses: cur.activeCurses.some(
                        (c) => c.id === adjustedCurse.id,
                    )
                        ? cur.activeCurses
                        : [adjustedCurse, ...cur.activeCurses],
                    bannedCatalogIds:
                        body.bannedCatalogIds ?? cur.bannedCatalogIds,
                    spottyMemoryDisabledCategory:
                        body.spottyMemoryDisabledCategory !== undefined
                            ? body.spottyMemoryDisabledCategory
                            : cur.spottyMemoryDisabledCategory,
                    sessionUpdatedAt: localNow,
                });
                triggerGameAlert({
                    kind: "curse",
                    titleDe: `☠️ FLUCH: ${adjustedCurse.titleDe}`,
                    titleEn: `☠️ CURSE: ${adjustedCurse.titleEn}`,
                    messageDe: adjustedCurse.effectDe,
                    messageEn: adjustedCurse.effectEn,
                });
                const isDe = getTranslations().same === "Gleich";
                toast.error(
                    isDe
                        ? `Fluch aktiv: ${adjustedCurse.titleDe}`
                        : `Curse active: ${adjustedCurse.titleEn}`,
                    { autoClose: 5000 },
                );
                break;
            }
            case "CURSE_CLEARED": {
                const cur = gameSession.get();
                gameSession.set({
                    ...cur,
                    activeCurses: cur.activeCurses.map((c) =>
                        c.id === body.curseEntryId
                            ? { ...c, cleared: true }
                            : c,
                    ),
                    sessionUpdatedAt: Date.now(),
                });
                triggerGameAlert({
                    kind: "info",
                    titleDe: "Fluch aufgehoben",
                    titleEn: "Curse Cleared",
                    messageDe: "Sucher haben den Fluch als erledigt markiert.",
                    messageEn: "Seekers marked the active curse as cleared.",
                });
                break;
            }
            case "MOVE_PLAYED": {
                const localNow = Date.now();
                const clockOffset =
                    Math.abs(localNow - envelope.ts) > 2000 &&
                    Math.abs(localNow - envelope.ts) < 86_400_000
                        ? localNow - envelope.ts
                        : 0;
                const paused = pauseClockState(gameSession.get(), localNow);
                gameSession.set({
                    ...paused,
                    phase: "moving",
                    moveEndsAt: body.moveEndsAt + clockOffset,
                    lastMoveStationName: body.originalStationName,
                    sessionUpdatedAt: localNow,
                });
                triggerGameAlert({
                    kind: "move",
                    titleDe: "🚆 MOVE! Sofort anhalten!",
                    titleEn: "🚆 MOVE Played! Stop Now!",
                    messageDe: `Verstecker zieht um (war bei: ${body.originalStationName}). Sucher müssen stehen bleiben und dürfen keine Fragen stellen!`,
                    messageEn: `Hider relocating (was at: ${body.originalStationName}). Seekers must freeze and cannot ask questions!`,
                });
                const isDe = getTranslations().same === "Gleich";
                toast.warn(
                    isDe
                        ? `MOVE! Verstecker wechselt Station (war bei: ${body.originalStationName}). Sucher müssen warten!`
                        : `MOVE! Hider relocating (was at: ${body.originalStationName}). Seekers must pause!`,
                    { autoClose: 6000 },
                );
                break;
            }
        }
    }
}

export const liveRoom = new LiveRoomManager();

export function mergeRemoteQuestions(
    local: Questions,
    remote: Questions,
): Questions {
    const next = [...local];
    for (const q of remote) {
        const idx = next.findIndex((item) => item.key === q.key);
        if (idx >= 0) {
            next[idx] = q;
        } else {
            next.push(q);
        }
    }
    return next;
}

export function upsertQuestionLocally(question: Question) {
    questions.set(mergeRemoteQuestions(questions.get(), [question]));
}

export async function broadcastGameSessionSync() {
    if (!roomState.get().connected) return;
    await liveRoom.publish({
        type: "GAME_SESSION_SYNC",
        session: sanitizeStateForBroadcast(gameSession.get()),
        cardMode: cardMode.get(),
    });
}

export async function askQuestionInRoom(
    partialQuestion: unknown,
    meta?: {
        catalogId?: string;
        category?: QuestionCategory;
        titleDe?: string;
        titleEn?: string;
    },
) {
    if (!ensureOnlineOrWarn()) return;
    const curSession = gameSession.get();
    const isDe = getTranslations().same === "Gleich";
    if (curSession.phase === "hiding_period") {
        toast.warn(
            isDe
                ? "Versteckzeit läuft noch! Fragen sind erst nach Start der Suche erlaubt."
                : "Hiding period is still active! Wait until seeking begins.",
        );
        return;
    }
    if (curSession.phase === "moving") {
        toast.warn(
            isDe
                ? "Move-Phase aktiv! Während der Verstecker umzieht, keine Fragen erlaubt."
                : "Move phase active! Cannot ask questions while hider relocates.",
        );
        return;
    }
    if (curSession.activeQuestion) {
        toast.warn(
            isDe
                ? "Warte erst auf die Antwort zur aktuellen Frage!"
                : "Wait for the current question to be answered first!",
        );
        return;
    }

    const parsed = questionSchema.parse(partialQuestion);
    const category = meta?.category ?? inferCategoryFromQuestion(parsed);
    const catalogId = meta?.catalogId ?? `custom-${parsed.id}`;
    const askCount = (curSession.askedCounts[catalogId] ?? 0) + 1;
    const deadlineAt = getResponseDeadlineMs(category, curSession.gameSize);
    const requestId =
        typeof globalThis.crypto?.randomUUID === "function"
            ? globalThis.crypto.randomUUID()
            : `req-${Date.now()}-${Math.random()}`;

    gameSession.set({
        ...curSession,
        activeQuestion: {
            requestId,
            catalogId,
            category,
            titleDe: meta?.titleDe || parsed.id,
            titleEn: meta?.titleEn || parsed.id,
            askedBy: liveRoom.getDisplayName(),
            askedAt: Date.now(),
            deadlineAt,
            askCount,
            isPhoto: false,
            overdueForfeited: false,
            questionPayload: parsed,
        },
        sessionUpdatedAt: Date.now(),
    });

    const cur = roomState.get();
    roomState.set({
        ...cur,
        pendingRequestIds: [...cur.pendingRequestIds, requestId],
    });
    await liveRoom.publish({
        type: "QUESTION_ASK",
        requestId,
        askedBy: liveRoom.getDisplayName(),
        catalogId,
        category,
        titleDe: meta?.titleDe,
        titleEn: meta?.titleEn,
        askCount,
        deadlineAt,
        question: sanitizeStateForBroadcast(parsed),
    });
    toast.info(getTranslations().questionSentToRoom, { autoClose: 2000 });
}

export async function askPhotoQuestionInRoom(spec: OfficialQuestionSpec) {
    if (!ensureOnlineOrWarn()) return;
    const curSession = gameSession.get();
    const isDe = getTranslations().same === "Gleich";
    if (curSession.phase === "hiding_period") {
        toast.warn(
            isDe
                ? "Versteckzeit läuft noch! Fragen sind erst nach Start der Suche erlaubt."
                : "Hiding period is still active! Wait until seeking begins.",
        );
        return;
    }
    if (curSession.phase === "moving") {
        toast.warn(
            isDe
                ? "Move-Phase aktiv! Während der Verstecker umzieht, keine Fragen erlaubt."
                : "Move phase active! Cannot ask questions while hider relocates.",
        );
        return;
    }
    if (curSession.activeQuestion) {
        toast.warn(
            isDe
                ? "Warte erst auf die Antwort zur aktuellen Frage!"
                : "Wait for the current question to be answered first!",
        );
        return;
    }
    const askCount = (curSession.askedCounts[spec.catalogId] ?? 0) + 1;
    const deadlineAt = getResponseDeadlineMs("photo", curSession.gameSize);
    const requestId =
        typeof globalThis.crypto?.randomUUID === "function"
            ? globalThis.crypto.randomUUID()
            : `photo-${Date.now()}-${Math.random()}`;
    const askedBy = liveRoom.getDisplayName();

    gameSession.set({
        ...curSession,
        activeQuestion: {
            requestId,
            catalogId: spec.catalogId,
            category: "photo",
            titleDe: spec.titleDe,
            titleEn: spec.titleEn,
            askedBy,
            askedAt: Date.now(),
            deadlineAt,
            askCount,
            isPhoto: true,
            overdueForfeited: false,
        },
        sessionUpdatedAt: Date.now(),
    });

    if (roomState.get().connected) {
        await liveRoom.publish({
            type: "PHOTO_QUESTION_ASK",
            requestId,
            askedBy,
            catalogId: spec.catalogId,
            titleDe: spec.titleDe,
            titleEn: spec.titleEn,
            askCount,
            deadlineAt,
        });
        toast.info(getTranslations().questionSentToRoom, { autoClose: 2000 });
    } else {
        // Solo / physical tracking mode: record photo prompt cleanly in log
        finalizeAnsweredQuestionInSession({
            requestId,
            catalogId: spec.catalogId,
            category: "photo",
            titleDe: spec.titleDe,
            titleEn: spec.titleEn,
            askedBy,
            askCount,
            summaryDe: "Foto angefragt (Lokal)",
            summaryEn: "Photo requested (Local)",
        });
    }
}

/**
 * Sends a non-map, non-photo official question (e.g., Station First Letter,
 * Matching Transit Line, Measure Mountain Peak) with its exact category timer
 * and YES/NO answer prompt for the Hider.
 */
export async function askManualQuestionInRoom(spec: OfficialQuestionSpec) {
    if (!ensureOnlineOrWarn()) return;
    const curSession = gameSession.get();
    const isDe = getTranslations().same === "Gleich";
    if (curSession.phase === "hiding_period") {
        toast.warn(
            isDe
                ? "Versteckzeit läuft noch! Fragen sind erst nach Start der Suche erlaubt."
                : "Hiding period is still active! Wait until seeking begins.",
        );
        return;
    }
    if (curSession.phase === "moving") {
        toast.warn(
            isDe
                ? "Move-Phase aktiv! Während der Verstecker umzieht, keine Fragen erlaubt."
                : "Move phase active! Cannot ask questions while hider relocates.",
        );
        return;
    }
    if (curSession.activeQuestion) {
        toast.warn(
            isDe
                ? "Warte erst auf die Antwort zur aktuellen Frage!"
                : "Wait for the current question to be answered first!",
        );
        return;
    }
    const askCount = (curSession.askedCounts[spec.catalogId] ?? 0) + 1;
    const deadlineAt = getResponseDeadlineMs(spec.category, curSession.gameSize);
    const requestId =
        typeof globalThis.crypto?.randomUUID === "function"
            ? globalThis.crypto.randomUUID()
            : `manual-${Date.now()}-${Math.random()}`;
    const askedBy = liveRoom.getDisplayName();

    gameSession.set({
        ...curSession,
        activeQuestion: {
            requestId,
            catalogId: spec.catalogId,
            category: spec.category,
            titleDe: spec.titleDe,
            titleEn: spec.titleEn,
            askedBy,
            askedAt: Date.now(),
            deadlineAt,
            askCount,
            isPhoto: false,
            overdueForfeited: false,
        },
        sessionUpdatedAt: Date.now(),
    });

    if (roomState.get().connected) {
        const cur = roomState.get();
        roomState.set({
            ...cur,
            pendingRequestIds: [...cur.pendingRequestIds, requestId],
        });
        await liveRoom.publish({
            type: "MANUAL_QUESTION_ASK",
            requestId,
            askedBy,
            catalogId: spec.catalogId,
            category: spec.category,
            titleDe: spec.titleDe,
            titleEn: spec.titleEn,
            askCount,
            deadlineAt,
        });
        toast.info(getTranslations().questionSentToRoom, { autoClose: 2000 });
    } else {
        finalizeAnsweredQuestionInSession({
            requestId,
            catalogId: spec.catalogId,
            category: spec.category,
            titleDe: spec.titleDe,
            titleEn: spec.titleEn,
            askedBy,
            askCount,
            summaryDe: `Lokal gestellt (${askCount}×)`,
            summaryEn: `Asked locally (${askCount}×)`,
        });
    }
}

export async function answerPhotoQuestion(
    requestId: string,
    options: {
        photoDataUrl?: string;
        cannotAnswer?: boolean;
        sentViaWhatsApp?: boolean;
    },
) {
    if (!ensureOnlineOrWarn()) return;
    const item = pendingIncomingQuestions
        .get()
        .find((q) => q.requestId === requestId);
    if (!item) return;

    const summaryDe = options.cannotAnswer
        ? "Ich kann diese Frage nicht beantworten"
        : options.sentViaWhatsApp
          ? "Foto per WhatsApp gesendet"
          : "Foto gesendet";
    const summaryEn = options.cannotAnswer
        ? "I cannot answer the question"
        : options.sentViaWhatsApp
          ? "Photo sent via WhatsApp"
          : "Photo sent";

    const catalogId = item.catalogId || "photo-custom";
    const titleDe = item.titleDe || "Foto";
    const titleEn = item.titleEn || "Photo";
    const askCount = item.askCount ?? 1;

    await liveRoom.publish({
        type: "PHOTO_QUESTION_ANSWER",
        requestId,
        catalogId,
        titleDe,
        titleEn,
        askedBy: item.askedBy,
        askCount,
        photoDataUrl: options.photoDataUrl,
        cannotAnswer: options.cannotAnswer,
        sentViaWhatsApp: options.sentViaWhatsApp,
        summaryDe,
        summaryEn,
    });

    finalizeAnsweredQuestionInSession({
        requestId,
        catalogId,
        category: "photo",
        titleDe,
        titleEn,
        askedBy: item.askedBy,
        askCount,
        summaryDe,
        summaryEn,
        photoDataUrl: options.photoDataUrl,
    });

    pendingIncomingQuestions.set(
        pendingIncomingQuestions.get().filter((q) => q.requestId !== requestId),
    );
}

export async function sendHiderAnswer(
    requestId: string,
    overrideBoolean?: boolean,
) {
    if (!ensureOnlineOrWarn()) return;
    const item = pendingIncomingQuestions
        .get()
        .find((q) => q.requestId === requestId);
    const activeFallback =
        gameSession.get().activeQuestion?.requestId === requestId
            ? gameSession.get().activeQuestion
            : null;
    const baseQuestion =
        item?.answeredQuestion ??
        item?.question ??
        activeFallback?.questionPayload;

    // Non-map text question (no map geometry to overlay)
    if (!baseQuestion) {
        if (typeof overrideBoolean !== "boolean") return;
        const category =
            item?.category ?? activeFallback?.category ?? "matching";
        const catalogId =
            item?.catalogId ?? activeFallback?.catalogId ?? "manual-question";
        const askCount = item?.askCount ?? activeFallback?.askCount ?? 1;
        const titleDe = item?.titleDe ?? activeFallback?.titleDe ?? "Frage";
        const titleEn = item?.titleEn ?? activeFallback?.titleEn ?? "Question";
        const askedBy = item?.askedBy ?? activeFallback?.askedBy ?? "Seeker";
        const summaryDe = overrideBoolean ? "JA" : "NEIN";
        const summaryEn = overrideBoolean ? "YES" : "NO";

        if (roomState.get().connected) {
            await liveRoom.publish({
                type: "MANUAL_QUESTION_ANSWER",
                requestId,
                catalogId,
                category,
                titleDe,
                titleEn,
                askedBy,
                askCount,
                booleanResult: overrideBoolean,
                summaryDe,
                summaryEn,
            });
        }
        finalizeAnsweredQuestionInSession({
            requestId,
            catalogId,
            category,
            titleDe,
            titleEn,
            askedBy,
            askCount,
            summaryDe,
            summaryEn,
        });
        pendingIncomingQuestions.set(
            pendingIncomingQuestions
                .get()
                .filter((q) => q.requestId !== requestId),
        );
        return;
    }

    const answered = structuredClone(baseQuestion);
    let summaryDe = item?.verdictDe || "Beantwortet";
    let summaryEn = item?.verdictEn || "Answered";

    if (typeof overrideBoolean === "boolean") {
        switch (answered.id) {
            case "radius":
                answered.data.within = overrideBoolean;
                break;
            case "thermometer":
                answered.data.warmer = overrideBoolean;
                break;
            case "matching":
                answered.data.same = overrideBoolean;
                break;
            case "measuring":
                answered.data.hiderCloser = overrideBoolean;
                break;
        }
        summaryDe = overrideBoolean ? "JA (Manuell)" : "NEIN (Manuell)";
        summaryEn = overrideBoolean ? "YES (Manual)" : "NO (Manual)";
    }

    answered.data.drag = false;

    const category =
        item?.category ??
        activeFallback?.category ??
        inferCategoryFromQuestion(answered);
    const catalogId =
        item?.catalogId ??
        activeFallback?.catalogId ??
        `custom-${answered.id}`;
    const askCount = item?.askCount ?? activeFallback?.askCount ?? 1;
    const titleDe = item?.titleDe ?? activeFallback?.titleDe;
    const titleEn = item?.titleEn ?? activeFallback?.titleEn;
    const askedBy = item?.askedBy ?? activeFallback?.askedBy ?? "Seeker";

    await liveRoom.publish({
        type: "QUESTION_ANSWER",
        requestId,
        catalogId,
        category,
        titleDe,
        titleEn,
        askedBy,
        askCount,
        answeredQuestion: sanitizeStateForBroadcast(answered),
        summaryDe,
        summaryEn,
    });

    upsertQuestionLocally(answered);
    finalizeAnsweredQuestionInSession({
        requestId,
        catalogId,
        category,
        titleDe: titleDe || answered.id,
        titleEn: titleEn || answered.id,
        askedBy,
        askCount,
        summaryDe,
        summaryEn,
    });
    pendingIncomingQuestions.set(
        pendingIncomingQuestions.get().filter((q) => q.requestId !== requestId),
    );
}

export async function vetoActiveQuestion(requestId: string) {
    if (!ensureOnlineOrWarn()) return;
    const item = pendingIncomingQuestions
        .get()
        .find((q) => q.requestId === requestId);
    const active = gameSession.get().activeQuestion;
    const catalogId = item?.catalogId || active?.catalogId || "custom";
    const category = item?.category || active?.category || "matching";
    const titleDe = item?.titleDe || active?.titleDe || "Frage";
    const titleEn = item?.titleEn || active?.titleEn || "Question";
    const askedBy = item?.askedBy || active?.askedBy || "Seeker";

    await liveRoom.publish({
        type: "QUESTION_VETO",
        requestId,
        catalogId,
        category,
        titleDe,
        titleEn,
        askedBy,
    });

    finalizeAnsweredQuestionInSession({
        requestId,
        catalogId,
        category,
        titleDe,
        titleEn,
        askedBy,
        askCount: 1,
        summaryDe: "VETO — Keine Antwort",
        summaryEn: "VETO — No answer",
        vetoed: true,
    });

    pendingIncomingQuestions.set(
        pendingIncomingQuestions.get().filter((q) => q.requestId !== requestId),
    );
}

export async function randomizeActiveQuestion(requestId: string) {
    if (!ensureOnlineOrWarn()) return false;
    const cur = gameSession.get();
    const item = pendingIncomingQuestions
        .get()
        .find((q) => q.requestId === requestId);
    const active = cur.activeQuestion;
    const category = item?.category || active?.category || "matching";
    const oldCatalogId = item?.catalogId || active?.catalogId || "";

    const rolled = rollRandomUnaskedQuestion(
        category,
        cur.gameSize,
        cur.askedCounts,
        cur.bannedCatalogIds,
        oldCatalogId,
    );
    if (!rolled) {
        toast.warn(
            getTranslations().same === "Gleich"
                ? "Keine ungestellte Frage in dieser Kategorie verfügbar."
                : "No unasked question left in this category.",
        );
        return false;
    }

    pendingIncomingQuestions.set(
        pendingIncomingQuestions.get().filter((q) => q.requestId !== requestId),
    );

    gameSession.set({
        ...cur,
        activeQuestion: null,
        sessionUpdatedAt: Date.now(),
    });

    await liveRoom.publish({
        type: "QUESTION_RANDOMIZE",
        requestId,
        oldCatalogId,
        newSpec: rolled,
    });

    return true;
}

export async function broadcastCurseCast(
    curse: ActiveCurseState,
    extra?: {
        bannedCatalogIds?: string[];
        spottyMemoryDisabledCategory?: QuestionCategory | null;
    },
) {
    if (!ensureOnlineOrWarn()) return;
    const cur = gameSession.get();
    const nextBanned = extra?.bannedCatalogIds ?? cur.bannedCatalogIds;
    const nextSpotty =
        extra?.spottyMemoryDisabledCategory !== undefined
            ? extra.spottyMemoryDisabledCategory
            : cur.spottyMemoryDisabledCategory;

    gameSession.set({
        ...cur,
        activeCurses: [curse, ...cur.activeCurses],
        bannedCatalogIds: nextBanned,
        spottyMemoryDisabledCategory: nextSpotty,
        sessionUpdatedAt: Date.now(),
    });

    await liveRoom.publish({
        type: "CURSE_CAST",
        curse,
        bannedCatalogIds: nextBanned,
        spottyMemoryDisabledCategory: nextSpotty,
    });
}

export async function broadcastCurseCleared(curseEntryId: string) {
    const cur = gameSession.get();
    gameSession.set({
        ...cur,
        activeCurses: cur.activeCurses.map((c) =>
            c.id === curseEntryId ? { ...c, cleared: true } : c,
        ),
        sessionUpdatedAt: Date.now(),
    });
    await liveRoom.publish({
        type: "CURSE_CLEARED",
        curseEntryId,
    });
}

export async function broadcastMovePlayed(originalStationName: string) {
    const cur = pauseClockState(gameSession.get());
    const moveMinutes = GAME_SIZE_CONFIG[cur.gameSize].moveMinutes;
    const moveEndsAt = Date.now() + moveMinutes * 60_000;
    gameSession.set({
        ...cur,
        phase: "moving",
        moveEndsAt,
        lastMoveStationName: originalStationName,
        sessionUpdatedAt: Date.now(),
    });
    await liveRoom.publish({
        type: "MOVE_PLAYED",
        originalStationName,
        moveEndsAt,
    });
}

// Keep team membership, role, and nickname synced live across peers, and auto-re-evaluate
// pending questions if the Hider locks their GPS after a question already arrived.
if (typeof window !== "undefined") {
    myTeamId.listen(() => {
        if (roomState.get().connected) void liveRoom.announcePresence(false);
    });
    playerRole.listen((nextRole) => {
        if (roomState.get().connected) void liveRoom.announcePresence(false);
        if (nextRole === "hider") {
            const active = gameSession.get().activeQuestion;
            if (active) void hydrateHiderPendingFromActiveQuestion(active);
        }
    });
    playerNickname.listen(() => {
        if (roomState.get().connected) void liveRoom.announcePresence(false);
    });
    hiderMode.listen((coords) => {
        if (coords !== false && pendingIncomingQuestions.get().length > 0) {
            void reevaluatePendingIncomingQuestions();
        }
    });
}

export function dismissIncomingQuestion(requestId: string) {
    pendingIncomingQuestions.set(
        pendingIncomingQuestions.get().filter((q) => q.requestId !== requestId),
    );
}

/**
 * Queues a Hider answer to send automatically 3 seconds before the response
 * deadline expires (or immediately if <4.5s remain), so Hiders can use their
 * full legal response window without risking overdue forfeiture.
 */
export function scheduleHiderAnswerAtDeadline(
    requestId: string,
    overrideBoolean?: boolean,
) {
    const now = Date.now();
    const list = pendingIncomingQuestions.get();
    const target = list.find((q) => q.requestId === requestId);
    if (!target) return;
    const deadlineAt = target.deadlineAt ?? now + 5 * 60_000;
    const sendAt = Math.max(now + 1000, deadlineAt - 3000);
    if (deadlineAt - now <= 4500) {
        void sendHiderAnswer(requestId, overrideBoolean);
        return;
    }
    pendingIncomingQuestions.set(
        list.map((q) =>
            q.requestId === requestId
                ? {
                      ...q,
                      scheduledSendAt: sendAt,
                      scheduledOverrideBoolean: overrideBoolean,
                  }
                : q,
        ),
    );
}

export function cancelScheduledHiderAnswer(requestId: string) {
    pendingIncomingQuestions.set(
        pendingIncomingQuestions.get().map((q) =>
            q.requestId === requestId
                ? {
                      ...q,
                      scheduledSendAt: undefined,
                      scheduledOverrideBoolean: undefined,
                  }
                : q,
        ),
    );
}

export function checkAndFlushScheduledHiderAnswers(now = Date.now()) {
    const list = pendingIncomingQuestions.get();
    const due = list.filter(
        (q) => typeof q.scheduledSendAt === "number" && now >= q.scheduledSendAt,
    );
    if (due.length === 0) return;

    const dueIds = new Set(due.map((q) => q.requestId));
    pendingIncomingQuestions.set(
        list.map((q) =>
            dueIds.has(q.requestId) ? { ...q, scheduledSendAt: undefined } : q,
        ),
    );

    for (const item of due) {
        void sendHiderAnswer(item.requestId, item.scheduledOverrideBoolean);
    }
}

export async function broadcastSeekerLocation(gps: GpsPoint) {
    if (playerRole.get() !== "seeker" || !shareSeekerGps.get()) return;
    if (!roomState.get().connected) return;
    await liveRoom.publish({
        type: "SEEKER_LOCATION",
        name: liveRoom.getDisplayName(),
        latitude: gps.latitude,
        longitude: gps.longitude,
        accuracy: gps.accuracy,
        updatedAt: gps.updatedAt,
    });
}

export function buildInviteUrl(
    code: string,
    targetRole?: "seeker" | "hider",
): string {
    if (typeof window === "undefined") return "";
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("room", normalizeRoomCode(code));
    if (targetRole) {
        url.searchParams.set("role", targetRole);
    }
    return url.toString();
}

export function buildWhatsAppInviteUrl(code: string): string {
    const link = buildInviteUrl(code);
    const isDe = getTranslations().same === "Gleich";
    const text = isDe
        ? `Komm in meinen Jet Lag: Hide & Seek Raum (${normalizeRoomCode(code)}): ${link}`
        : `Join my Jet Lag: Hide & Seek room (${normalizeRoomCode(code)}): ${link}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function compressImageToDataUrl(
    file: File,
    maxDim = 720,
    quality = 0.65,
): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("Invalid image"));
            img.onload = () => {
                const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                const w = Math.max(1, Math.round(img.width * scale));
                const h = Math.max(1, Math.round(img.height * scale));
                const canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext("2d");
                if (!ctx) {
                    resolve(String(reader.result));
                    return;
                }
                ctx.drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL("image/jpeg", quality));
            };
            img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
    });
}

export {
    hasActiveBlockingCurse,
    OFFICIAL_QUESTIONS,
    QUESTION_CATEGORIES,
};
