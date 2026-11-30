import { persistentAtom } from "@nanostores/persistent";
import { useEffect, useState } from "react";

import { hidingRadius, hidingRadiusUnits } from "@/lib/context";
import { calculateHandTimeBonusMinutes, cardMode, hiderDeckState } from "@/lib/deck";
import {
    GAME_SIZE_CONFIG,
    type GameSize,
    QUESTION_CATEGORIES,
    type QuestionCategory,
} from "@/lib/rules";
import type { Question } from "@/maps/schema";

export type GamePhase =
    | "setup"
    | "hiding_period"
    | "seeking"
    | "moving"
    | "endgame"
    | "paused"
    | "caught";

export interface ActiveQuestionState {
    requestId: string;
    catalogId: string;
    category: QuestionCategory;
    titleDe: string;
    titleEn: string;
    askedBy: string;
    askedAt: number;
    deadlineAt: number;
    askCount: number;
    isPhoto: boolean;
    overdueForfeited: boolean;
    questionPayload?: Question;
}

export interface ActiveCurseState {
    id: string;
    curseId: string;
    titleDe: string;
    titleEn: string;
    effectDe: string;
    effectEn: string;
    playedAt: number;
    expiresAt?: number;
    blocksQuestionsOrTransit: boolean;
    cleared: boolean;
}

export interface QuestionLogEntry {
    id: string;
    catalogId: string;
    category: QuestionCategory;
    titleDe: string;
    titleEn: string;
    askedBy: string;
    answerSummaryDe: string;
    answerSummaryEn: string;
    photoDataUrl?: string;
    vetoed?: boolean;
    timestamp: number;
}

export interface RoundScoreEntry {
    id: string;
    hiderName: string;
    gameSize: GameSize;
    runMs: number;
    bonusMinutes: number;
    totalMs: number;
    completedAt: number;
}

export interface GameSessionState {
    gameSize: GameSize;
    phase: GamePhase;
    phaseBeforePause: GamePhase | null;
    hidingPeriodEndsAt: number | null;
    runAccumulatedMs: number;
    runSegmentStartedAt: number | null;
    moveEndsAt: number | null;
    activeQuestion: ActiveQuestionState | null;
    askedCounts: Record<string, number>;
    bannedCatalogIds: string[];
    spottyMemoryDisabledCategory: QuestionCategory | null;
    activeCurses: ActiveCurseState[];
    questionLog: QuestionLogEntry[];
    rounds: RoundScoreEntry[];
    manualBonusMinutes: number;
    lastMoveStationName: string | null;
}

export function createInitialGameSession(
    gameSize: GameSize = "medium",
): GameSessionState {
    return {
        gameSize,
        phase: "setup",
        phaseBeforePause: null,
        hidingPeriodEndsAt: null,
        runAccumulatedMs: 0,
        runSegmentStartedAt: null,
        moveEndsAt: null,
        activeQuestion: null,
        askedCounts: {},
        bannedCatalogIds: [],
        spottyMemoryDisabledCategory: null,
        activeCurses: [],
        questionLog: [],
        rounds: [],
        manualBonusMinutes: 0,
        lastMoveStationName: null,
    };
}

export const gameSession = persistentAtom<GameSessionState>(
    "jetlag_at_gameSession_v1",
    createInitialGameSession("medium"),
    {
        encode: JSON.stringify,
        decode: (raw) => {
            try {
                const parsed = JSON.parse(raw) as GameSessionState;
                if (!parsed || !parsed.gameSize) {
                    return createInitialGameSession("medium");
                }
                return parsed;
            } catch {
                return createInitialGameSession("medium");
            }
        },
    },
);

export function getCurrentRunMs(
    session: GameSessionState,
    now = Date.now(),
): number {
    const extra = session.runSegmentStartedAt
        ? Math.max(0, now - session.runSegmentStartedAt)
        : 0;
    return session.runAccumulatedMs + extra;
}

export function formatDurationMs(ms: number): string {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
        return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function setGameSizeRule(size: GameSize) {
    const cfg = GAME_SIZE_CONFIG[size];
    hidingRadius.set(cfg.hidingZoneRadiusMeters / 1000);
    hidingRadiusUnits.set("kilometers");
    gameSession.set({
        ...gameSession.get(),
        gameSize: size,
    });
}

export function pauseClockState(
    session: GameSessionState,
    now = Date.now(),
): GameSessionState {
    return {
        ...session,
        runAccumulatedMs: getCurrentRunMs(session, now),
        runSegmentStartedAt: null,
    };
}

export function resumeClockState(
    session: GameSessionState,
    now = Date.now(),
): GameSessionState {
    if (session.runSegmentStartedAt !== null) return session;
    return {
        ...session,
        runSegmentStartedAt: now,
    };
}

export function startHidingPeriod(now = Date.now()): GameSessionState {
    const cur = gameSession.get();
    const cfg = GAME_SIZE_CONFIG[cur.gameSize];
    const next: GameSessionState = {
        ...cur,
        phase: "hiding_period",
        phaseBeforePause: null,
        hidingPeriodEndsAt: now + cfg.hidingPeriodMin * 60_000,
        runAccumulatedMs: 0,
        runSegmentStartedAt: null,
        moveEndsAt: null,
        activeQuestion: null,
        askedCounts: {},
        bannedCatalogIds: [],
        spottyMemoryDisabledCategory: null,
        activeCurses: [],
        questionLog: [],
        manualBonusMinutes: 0,
        lastMoveStationName: null,
    };
    gameSession.set(next);
    return next;
}

export function startSeekingPhase(now = Date.now()): GameSessionState {
    const cur = gameSession.get();
    const next: GameSessionState = {
        ...cur,
        phase: "seeking",
        phaseBeforePause: null,
        hidingPeriodEndsAt: null,
        moveEndsAt: null,
        runSegmentStartedAt: cur.runSegmentStartedAt ?? now,
    };
    gameSession.set(next);
    return next;
}

export function triggerEndgamePhase(now = Date.now()): GameSessionState {
    const cur = gameSession.get();
    const next: GameSessionState = {
        ...cur,
        phase: "endgame",
        phaseBeforePause: null,
        runSegmentStartedAt: cur.runSegmentStartedAt ?? now,
    };
    gameSession.set(next);
    return next;
}

export function togglePauseRound(now = Date.now()): GameSessionState {
    const cur = gameSession.get();
    if (cur.phase === "paused") {
        const restored = cur.phaseBeforePause || "seeking";
        const shouldRun = restored === "seeking" || restored === "endgame";
        const next: GameSessionState = {
            ...cur,
            phase: restored,
            phaseBeforePause: null,
            runSegmentStartedAt: shouldRun ? now : null,
        };
        gameSession.set(next);
        return next;
    }
    const paused = pauseClockState(cur, now);
    const next: GameSessionState = {
        ...paused,
        phase: "paused",
        phaseBeforePause: cur.phase,
    };
    gameSession.set(next);
    return next;
}

export function markHiderCaught(
    hiderName: string,
    now = Date.now(),
): { session: GameSessionState; score: RoundScoreEntry } {
    const cur = pauseClockState(gameSession.get(), now);
    const bonusMinutes =
        cardMode.get() === "digital"
            ? calculateHandTimeBonusMinutes(
                  hiderDeckState.get().hand,
                  cur.gameSize,
              )
            : cur.manualBonusMinutes;

    const totalMs = cur.runAccumulatedMs + bonusMinutes * 60_000;
    const score: RoundScoreEntry = {
        id: `round-${now}`,
        hiderName,
        gameSize: cur.gameSize,
        runMs: cur.runAccumulatedMs,
        bonusMinutes,
        totalMs,
        completedAt: now,
    };
    const next: GameSessionState = {
        ...cur,
        phase: "caught",
        activeQuestion: null,
        rounds: [score, ...cur.rounds],
    };
    gameSession.set(next);
    return { session: next, score };
}

export function getResponseDeadlineMs(
    category: QuestionCategory,
    size: GameSize,
    askedAt = Date.now(),
): number {
    const cat = QUESTION_CATEGORIES[category];
    const limitMin =
        size === "large" ? cat.timeLimitMinLarge : cat.timeLimitMinSmallMed;
    return askedAt + limitMin * 60_000;
}

export function checkAndApplyOverdueQuestion(now = Date.now()): boolean {
    const cur = gameSession.get();
    if (
        !cur.activeQuestion ||
        cur.activeQuestion.overdueForfeited ||
        now <= cur.activeQuestion.deadlineAt
    ) {
        return false;
    }
    const paused = pauseClockState(cur, cur.activeQuestion.deadlineAt);
    gameSession.set({
        ...paused,
        activeQuestion: {
            ...cur.activeQuestion,
            overdueForfeited: true,
        },
    });
    return true;
}

export function hasActiveBlockingCurse(session = gameSession.get()): boolean {
    const now = Date.now();
    return session.activeCurses.some(
        (c) =>
            !c.cleared &&
            c.blocksQuestionsOrTransit &&
            (!c.expiresAt || c.expiresAt > now),
    );
}

export function useGameTimers() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => {
            const t = Date.now();
            setNow(t);
            checkAndApplyOverdueQuestion(t);
        }, 1000);
        return () => clearInterval(id);
    }, []);
    return now;
}
