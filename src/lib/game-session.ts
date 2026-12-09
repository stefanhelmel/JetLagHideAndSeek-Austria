import { persistentAtom } from "@nanostores/persistent";
import { useEffect, useState } from "react";

import { triggerGameAlert } from "@/lib/alerts";
import {
    hidingRadius,
    hidingRadiusUnits,
    myTeamId,
    playerRole,
} from "@/lib/context";
import {
    calculateHandTimeBonusMinutes,
    cardMode,
    hiderDeckState,
} from "@/lib/deck";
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

export interface TeamEntry {
    id: string;
    name: string;
}

export interface RoundScoreEntry {
    id: string;
    teamId?: string;
    hiderName: string;
    gameSize: GameSize;
    runMs: number;
    bonusMinutes: number;
    totalMs: number;
    completedAt: number;
}

export interface GameSessionState {
    gameSize: GameSize;
    regionPreset: "vienna" | "austria";
    phase: GamePhase;
    phaseBeforePause: GamePhase | null;
    teams: TeamEntry[];
    hiderOrderTeamIds: string[];
    currentHiderTeamId: string | null;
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
    sessionUpdatedAt: number;
}

const DEFAULT_TEAMS: TeamEntry[] = [
    { id: "team-1", name: "Team 1" },
    { id: "team-2", name: "Team 2" },
    { id: "team-3", name: "Team 3" },
];

export function createInitialGameSession(
    gameSize: GameSize = "medium",
    regionPreset: "vienna" | "austria" = "vienna",
): GameSessionState {
    const teams = DEFAULT_TEAMS.map((t) => ({ ...t }));
    return {
        gameSize,
        regionPreset,
        phase: "setup",
        phaseBeforePause: null,
        teams,
        hiderOrderTeamIds: teams.map((t) => t.id),
        currentHiderTeamId: teams[0].id,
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
        sessionUpdatedAt: 0,
    };
}

export const gameSession = persistentAtom<GameSessionState>(
    "jetlag_at_gameSession_v1",
    createInitialGameSession("medium"),
    {
        encode: JSON.stringify,
        decode: (raw) => {
            try {
                const parsed = JSON.parse(raw) as Partial<GameSessionState>;
                if (!parsed || !parsed.gameSize) {
                    return createInitialGameSession("medium");
                }
                const base = createInitialGameSession(
                    parsed.gameSize,
                    parsed.regionPreset === "austria" ? "austria" : "vienna",
                );
                const teams =
                    Array.isArray(parsed.teams) && parsed.teams.length > 0
                        ? parsed.teams
                        : base.teams;
                const hiderOrderTeamIds =
                    Array.isArray(parsed.hiderOrderTeamIds) &&
                    parsed.hiderOrderTeamIds.length > 0
                        ? parsed.hiderOrderTeamIds
                        : teams.map((t) => t.id);
                const currentHiderTeamId =
                    parsed.currentHiderTeamId &&
                    teams.some((t) => t.id === parsed.currentHiderTeamId)
                        ? parsed.currentHiderTeamId
                        : teams[0].id;
                return {
                    ...base,
                    ...parsed,
                    teams,
                    hiderOrderTeamIds,
                    currentHiderTeamId,
                };
            } catch {
                return createInitialGameSession("medium");
            }
        },
    },
);

export function getCurrentHiderTeam(
    session: GameSessionState = gameSession.get(),
): TeamEntry | null {
    if (!session.teams || session.teams.length === 0) return null;
    return (
        session.teams.find((t) => t.id === session.currentHiderTeamId) ??
        session.teams[0]
    );
}

export function syncRoleFromTeamBinding(
    session: GameSessionState = gameSession.get(),
): void {
    const bound = myTeamId.get();
    if (!bound) return;
    if (!session.teams.some((t) => t.id === bound)) return;
    const expectedRole =
        session.currentHiderTeamId === bound ? "hider" : "seeker";
    if (playerRole.get() !== expectedRole) {
        playerRole.set(expectedRole);
    }
}

export function setCurrentHiderTeam(teamId: string): GameSessionState {
    const cur = gameSession.get();
    if (!cur.teams.some((t) => t.id === teamId)) return cur;
    const next = {
        ...cur,
        currentHiderTeamId: teamId,
        sessionUpdatedAt: Date.now(),
    };
    gameSession.set(next);
    syncRoleFromTeamBinding(next);
    return next;
}

export function updateTeamName(teamId: string, name: string): GameSessionState {
    const cur = gameSession.get();
    const cleaned = name.trim() || "Team";
    const next: GameSessionState = {
        ...cur,
        teams: cur.teams.map((t) =>
            t.id === teamId ? { ...t, name: cleaned } : t,
        ),
        sessionUpdatedAt: Date.now(),
    };
    gameSession.set(next);
    return next;
}

export function addTeam(name?: string): GameSessionState {
    const cur = gameSession.get();
    if (cur.teams.length >= 6) return cur;
    const num = cur.teams.length + 1;
    const newId = `team-${Date.now().toString(36)}-${num}`;
    const newTeam: TeamEntry = {
        id: newId,
        name: name?.trim() || `Team ${num}`,
    };
    const next: GameSessionState = {
        ...cur,
        teams: [...cur.teams, newTeam],
        hiderOrderTeamIds: [...cur.hiderOrderTeamIds, newId],
        sessionUpdatedAt: Date.now(),
    };
    gameSession.set(next);
    return next;
}

export function removeTeam(teamId: string): GameSessionState {
    const cur = gameSession.get();
    if (cur.teams.length <= 2) return cur;
    const nextTeams = cur.teams.filter((t) => t.id !== teamId);
    const nextOrder = cur.hiderOrderTeamIds.filter((id) => id !== teamId);
    const nextCurrent =
        cur.currentHiderTeamId === teamId
            ? nextOrder[0] || nextTeams[0]?.id || null
            : cur.currentHiderTeamId;
    const next: GameSessionState = {
        ...cur,
        teams: nextTeams,
        hiderOrderTeamIds: nextOrder,
        currentHiderTeamId: nextCurrent,
        sessionUpdatedAt: Date.now(),
    };
    gameSession.set(next);
    syncRoleFromTeamBinding(next);
    return next;
}

export function randomizeHiderOrder(): GameSessionState {
    const cur = gameSession.get();
    const ids = cur.teams.map((t) => t.id);
    for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    const next: GameSessionState = {
        ...cur,
        hiderOrderTeamIds: ids,
        currentHiderTeamId: ids[0] ?? null,
        sessionUpdatedAt: Date.now(),
    };
    gameSession.set(next);
    syncRoleFromTeamBinding(next);
    return next;
}

export function advanceToNextHiderTeam(): GameSessionState {
    const cur = gameSession.get();
    const order =
        cur.hiderOrderTeamIds.length > 0
            ? cur.hiderOrderTeamIds.filter((id) =>
                  cur.teams.some((t) => t.id === id),
              )
            : cur.teams.map((t) => t.id);
    const curIdx = cur.currentHiderTeamId
        ? order.indexOf(cur.currentHiderTeamId)
        : -1;
    const nextHiderId =
        order.length > 0 ? order[(curIdx + 1) % order.length] : null;
    const fresh = createInitialGameSession(cur.gameSize);
    const next: GameSessionState = {
        ...fresh,
        teams: cur.teams,
        hiderOrderTeamIds: order,
        currentHiderTeamId: nextHiderId,
        rounds: cur.rounds,
        sessionUpdatedAt: Date.now(),
    };
    gameSession.set(next);
    syncRoleFromTeamBinding(next);
    return next;
}

export function getBestRunsByTeam(
    session: GameSessionState = gameSession.get(),
): RoundScoreEntry[] {
    const bestByKey = new Map<string, RoundScoreEntry>();
    for (const r of session.rounds) {
        const key = r.teamId || r.hiderName;
        const existing = bestByKey.get(key);
        if (!existing || r.totalMs > existing.totalMs) {
            bestByKey.set(key, r);
        }
    }
    return Array.from(bestByKey.values()).sort((a, b) => b.totalMs - a.totalMs);
}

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
        sessionUpdatedAt: Date.now(),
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
        sessionUpdatedAt: now,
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
        sessionUpdatedAt: now,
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
        sessionUpdatedAt: now,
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
        sessionUpdatedAt: now,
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
        sessionUpdatedAt: now,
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
            sessionUpdatedAt: now,
        };
        gameSession.set(next);
        return next;
    }
    const paused = pauseClockState(cur, now);
    const next: GameSessionState = {
        ...paused,
        phase: "paused",
        phaseBeforePause: cur.phase,
        sessionUpdatedAt: now,
    };
    gameSession.set(next);
    return next;
}

export function markHiderCaught(
    hiderName?: string,
    now = Date.now(),
): { session: GameSessionState; score: RoundScoreEntry } {
    const cur = pauseClockState(gameSession.get(), now);
    const activeTeam = getCurrentHiderTeam(cur);
    const resolvedName =
        hiderName?.trim() || activeTeam?.name || "Verstecker / Hider";
    const bonusMinutes =
        cardMode.get() === "digital" && playerRole.get() === "hider"
            ? calculateHandTimeBonusMinutes(
                  hiderDeckState.get().hand,
                  cur.gameSize,
              )
            : cur.manualBonusMinutes;

    const totalMs = cur.runAccumulatedMs + bonusMinutes * 60_000;
    const score: RoundScoreEntry = {
        id: `round-${now}`,
        teamId: activeTeam?.id,
        hiderName: resolvedName,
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
        sessionUpdatedAt: now,
    };
    gameSession.set(next);
    return { session: next, score };
}

/**
 * Records the finished run in `rounds`, resets round-specific timers/questions/curses/logs,
 * and automatically rotates `currentHiderTeamId` to the next team in `hiderOrderTeamIds`.
 */
export function markHiderCaughtAndRotate(
    hiderName?: string,
    now = Date.now(),
): {
    session: GameSessionState;
    score: RoundScoreEntry;
    nextHiderTeam: TeamEntry | null;
} {
    const { session: afterCatch, score } = markHiderCaught(hiderName, now);
    const order =
        afterCatch.hiderOrderTeamIds.length > 0
            ? afterCatch.hiderOrderTeamIds.filter((id) =>
                  afterCatch.teams.some((t) => t.id === id),
              )
            : afterCatch.teams.map((t) => t.id);
    const curIdx = afterCatch.currentHiderTeamId
        ? order.indexOf(afterCatch.currentHiderTeamId)
        : -1;
    const nextHiderId =
        order.length > 0 ? order[(curIdx + 1) % order.length] : null;
    const fresh = createInitialGameSession(
        afterCatch.gameSize,
        afterCatch.regionPreset,
    );
    const next: GameSessionState = {
        ...fresh,
        teams: afterCatch.teams,
        hiderOrderTeamIds: order,
        currentHiderTeamId: nextHiderId,
        rounds: afterCatch.rounds,
        sessionUpdatedAt: now,
    };
    gameSession.set(next);
    syncRoleFromTeamBinding(next);
    return {
        session: next,
        score,
        nextHiderTeam: getCurrentHiderTeam(next),
    };
}

/**
 * Clears active question, question log, and asked counts while preserving team setup & timers.
 */
export function clearQuestionLogAndActive(now = Date.now()): GameSessionState {
    const cur = gameSession.get();
    const next: GameSessionState = {
        ...cur,
        activeQuestion: null,
        askedCounts: {},
        questionLog: [],
        sessionUpdatedAt: now,
    };
    gameSession.set(next);
    return next;
}

/**
 * Resets the game session cleanly (optionally keeping configured teams and round history).
 */
export function resetEntireGameSession(options?: {
    keepTeams?: boolean;
    keepRounds?: boolean;
    gameSize?: GameSize;
    regionPreset?: "vienna" | "austria";
}): GameSessionState {
    const cur = gameSession.get();
    const size = options?.gameSize ?? cur.gameSize;
    const region = options?.regionPreset ?? cur.regionPreset ?? "vienna";
    const cfg = GAME_SIZE_CONFIG[size];
    hidingRadius.set(cfg.hidingZoneRadiusMeters / 1000);
    hidingRadiusUnits.set("kilometers");
    const fresh = createInitialGameSession(size, region);
    const next: GameSessionState = {
        ...fresh,
        teams: options?.keepTeams ? cur.teams : fresh.teams,
        hiderOrderTeamIds: options?.keepTeams
            ? cur.hiderOrderTeamIds
            : fresh.hiderOrderTeamIds,
        currentHiderTeamId: options?.keepTeams
            ? cur.currentHiderTeamId
            : fresh.currentHiderTeamId,
        rounds: options?.keepRounds ? cur.rounds : [],
        sessionUpdatedAt: Date.now(),
    };
    gameSession.set(next);
    syncRoleFromTeamBinding(next);
    return next;
}

export function setSessionRegionPreset(
    preset: "vienna" | "austria",
): GameSessionState {
    const cur = gameSession.get();
    const next: GameSessionState = {
        ...cur,
        regionPreset: preset,
        sessionUpdatedAt: Date.now(),
    };
    gameSession.set(next);
    return next;
}

export function recordLocalQuestionAsked(params: {
    catalogId: string;
    category: QuestionCategory;
    titleDe: string;
    titleEn: string;
    summaryDe?: string;
    summaryEn?: string;
}): { askCount: number } {
    const cur = gameSession.get();
    const askCount = (cur.askedCounts[params.catalogId] ?? 0) + 1;
    const now = Date.now();
    gameSession.set({
        ...cur,
        askedCounts: {
            ...cur.askedCounts,
            [params.catalogId]: askCount,
        },
        questionLog: [
            {
                id: `local-${now}-${Math.random().toString(36).slice(2, 6)}`,
                catalogId: params.catalogId,
                category: params.category,
                titleDe: params.titleDe,
                titleEn: params.titleEn,
                askedBy: "Local",
                answerSummaryDe:
                    params.summaryDe || `Lokal gestellt (${askCount}×)`,
                answerSummaryEn:
                    params.summaryEn || `Asked locally (${askCount}×)`,
                timestamp: now,
            },
            ...cur.questionLog,
        ],
    });
    return { askCount };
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
    triggerGameAlert({
        kind: "phase",
        titleDe: "Antwortfrist abgelaufen!",
        titleEn: "Response Deadline Missed!",
        messageDe:
            "Die Versteck-Uhr wurde pausiert und es gibt keine Karten für diese Frage.",
        messageEn:
            "Hiding clock paused and card reward forfeited for this question.",
    });
    return true;
}

export function checkAndApplyTimerTransitions(
    now = Date.now(),
): "hiding_ended" | "move_ended" | null {
    const cur = gameSession.get();
    if (
        cur.phase === "hiding_period" &&
        cur.hidingPeriodEndsAt !== null &&
        now >= cur.hidingPeriodEndsAt
    ) {
        startSeekingPhase(cur.hidingPeriodEndsAt);
        triggerGameAlert({
            kind: "phase",
            titleDe: "Versteckzeit abgelaufen!",
            titleEn: "Hiding Period Over!",
            messageDe:
                "Sucher dürfen jetzt losgehen und Fragen stellen! Die Versteck-Uhr läuft.",
            messageEn:
                "Seekers may now move and ask questions! Hiding clock is running.",
        });
        return "hiding_ended";
    }
    if (
        cur.phase === "moving" &&
        cur.moveEndsAt !== null &&
        now >= cur.moveEndsAt
    ) {
        startSeekingPhase(now);
        triggerGameAlert({
            kind: "phase",
            titleDe: "Move-Timer abgelaufen!",
            titleEn: "Move Timer Ended!",
            messageDe:
                "Der Verstecker muss jetzt an der neuen Station sein. Suche läuft weiter!",
            messageEn:
                "Hider must now be at their new station. Seeking resumes!",
        });
        return "move_ended";
    }
    return null;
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

/**
 * Automatically marks timed curses whose countdown reached 00:00 as cleared
 * and notifies players.
 */
export function checkAndExpireTimedCurses(now = Date.now()): boolean {
    const cur = gameSession.get();
    const expired = cur.activeCurses.filter(
        (c) => !c.cleared && typeof c.expiresAt === "number" && now >= c.expiresAt,
    );
    if (expired.length === 0) return false;
    const expiredIds = new Set(expired.map((c) => c.id));
    gameSession.set({
        ...cur,
        activeCurses: cur.activeCurses.map((c) =>
            expiredIds.has(c.id) ? { ...c, cleared: true } : c,
        ),
    });
    const first = expired[0];
    triggerGameAlert({
        kind: "info",
        titleDe: `Fluch abgelaufen: ${first.titleDe}`,
        titleEn: `Curse Expired: ${first.titleEn}`,
        messageDe:
            "Der Fluch-Timer ist abgelaufen — Sucher sind von diesem Fluch befreit!",
        messageEn: "The curse countdown finished — seekers are free of this curse!",
    });
    return true;
}

/**
 * Normalizes incoming remote timestamps when two phones have clock skew (>1.5s),
 * so countdowns and running timers stay synchronized across devices.
 */
export function adjustSessionTimestampsForClockOffset(
    session: GameSessionState,
    senderTs: number,
    localNow = Date.now(),
): GameSessionState {
    if (!Number.isFinite(senderTs)) return session;
    const offset = localNow - senderTs;
    // Only adjust for genuine clock skew (> 2s) and ignore absurd values (> 24h)
    if (Math.abs(offset) <= 2000 || Math.abs(offset) > 86_400_000) {
        return session;
    }
    const shift = (v: number | null | undefined) =>
        typeof v === "number" ? v + offset : v;

    return {
        ...session,
        hidingPeriodEndsAt: shift(session.hidingPeriodEndsAt) ?? null,
        runSegmentStartedAt: shift(session.runSegmentStartedAt) ?? null,
        moveEndsAt: shift(session.moveEndsAt) ?? null,
        activeQuestion: session.activeQuestion
            ? {
                  ...session.activeQuestion,
                  askedAt: session.activeQuestion.askedAt + offset,
                  deadlineAt: session.activeQuestion.deadlineAt + offset,
              }
            : null,
        activeCurses: session.activeCurses.map((c) => ({
            ...c,
            playedAt: c.playedAt + offset,
            expiresAt:
                typeof c.expiresAt === "number"
                    ? c.expiresAt + offset
                    : undefined,
        })),
    };
}

export function useGameTimers() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => {
            const t = Date.now();
            setNow(t);
            checkAndApplyTimerTransitions(t);
            checkAndApplyOverdueQuestion(t);
            checkAndExpireTimedCurses(t);
        }, 1000);
        return () => clearInterval(id);
    }, []);
    return now;
}
