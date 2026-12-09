import { afterEach, describe, expect, it } from "vitest";

import {
    activeGameAlert,
    alertHistory,
    dismissGameAlert,
    triggerGameAlert,
} from "../src/lib/alerts";
import {
    hiderAnchorStation,
    hiderMode,
    manualSketches,
    myTeamId,
    pendingIncomingQuestions,
    playerRole,
    questions,
    quickThermoStart,
    resetMapState,
} from "../src/lib/context";
import {
    cardMode,
    hiderDeckState,
    resetDeckForNewRound,
} from "../src/lib/deck";
import {
    adjustSessionTimestampsForClockOffset,
    advanceToNextHiderTeam,
    checkAndApplyTimerTransitions,
    checkAndExpireTimedCurses,
    clearQuestionLogAndActive,
    createInitialGameSession,
    gameSession,
    getBestRunsByTeam,
    getCurrentHiderTeam,
    markHiderCaught,
    markHiderCaughtAndRotate,
    randomizeHiderOrder,
    recordLocalQuestionAsked,
    resetEntireGameSession,
    setCurrentHiderTeam,
    startHidingPeriod,
    startSeekingPhase,
    updateTeamName,
} from "../src/lib/game-session";
import {
    cancelScheduledHiderAnswer,
    hydrateHiderPendingFromActiveQuestion,
    mergeRemoteQuestions,
    randomizeActiveQuestion,
    roomState,
    scheduleHiderAnswerAtDeadline,
    sendHiderAnswer,
} from "../src/lib/room";
import { getDrawPlan } from "../src/lib/rules";
import { questionSchema } from "../src/maps/schema";

describe("3-Team Roster, Hiding Timers, Live Alerts & Re-Ask Rules", () => {
    afterEach(() => {
        gameSession.set(createInitialGameSession("medium"));
        activeGameAlert.set(null);
        alertHistory.set([]);
        myTeamId.set("");
        playerRole.set("seeker");
        hiderMode.set(false);
        pendingIncomingQuestions.set([]);
        questions.set([]);
        quickThermoStart.set(null);
    });

    it("initializes 3 teams, supports shuffling, team binding & rotating next Hider", () => {
        const initial = gameSession.get();
        expect(initial.teams).toHaveLength(3);
        expect(getCurrentHiderTeam(initial)?.id).toBe("team-1");

        updateTeamName("team-1", "Team Stefan");
        updateTeamName("team-2", "Team Anna");
        updateTeamName("team-3", "Team Lukas");

        myTeamId.set("team-2");
        setCurrentHiderTeam("team-2");
        expect(playerRole.get()).toBe("hider");

        const shuffled = randomizeHiderOrder();
        expect(shuffled.hiderOrderTeamIds).toHaveLength(3);
        expect(new Set(shuffled.hiderOrderTeamIds).size).toBe(3);

        const firstHider = shuffled.currentHiderTeamId;
        const rotated = advanceToNextHiderTeam();
        expect(rotated.currentHiderTeamId).not.toBe(firstHider);
        expect(rotated.phase).toBe("setup");
    });

    it("ranks team leaderboard by each team's single best run, not cumulative time", () => {
        const base = createInitialGameSession("medium");
        base.rounds = [
            {
                id: "r1",
                teamId: "team-1",
                hiderName: "Team 1",
                gameSize: "medium",
                runMs: 20 * 60_000,
                bonusMinutes: 5,
                totalMs: 25 * 60_000,
                completedAt: 1000,
            },
            {
                id: "r2",
                teamId: "team-1",
                hiderName: "Team 1",
                gameSize: "medium",
                runMs: 30 * 60_000,
                bonusMinutes: 3,
                totalMs: 33 * 60_000,
                completedAt: 2000,
            },
            {
                id: "r3",
                teamId: "team-2",
                hiderName: "Team 2",
                gameSize: "medium",
                runMs: 40 * 60_000,
                bonusMinutes: 0,
                totalMs: 40 * 60_000,
                completedAt: 3000,
            },
        ];

        const best = getBestRunsByTeam(base);
        expect(best).toHaveLength(2);
        // Team 2 (40m) beats Team 1 (best single run 33m, NOT cumulative 25+33=58m)
        expect(best[0].teamId).toBe("team-2");
        expect(best[0].totalMs).toBe(40 * 60_000);
        expect(best[1].teamId).toBe("team-1");
        expect(best[1].totalMs).toBe(33 * 60_000);
    });

    it("auto-transitions hiding_period -> seeking on countdown expiry and triggers phase alert", () => {
        const t0 = 1_000_000;
        const started = startHidingPeriod(t0);
        expect(started.phase).toBe("hiding_period");
        expect(started.hidingPeriodEndsAt).toBe(t0 + 60 * 60_000);

        // Before deadline -> stays in hiding_period
        expect(checkAndApplyTimerTransitions(t0 + 30 * 60_000)).toBeNull();
        expect(gameSession.get().phase).toBe("hiding_period");

        // At/after deadline -> auto transitions to seeking + starts seeking clock + fires alert
        const end = started.hidingPeriodEndsAt!;
        expect(checkAndApplyTimerTransitions(end + 1000)).toBe("hiding_ended");
        const after = gameSession.get();
        expect(after.phase).toBe("seeking");
        expect(after.runSegmentStartedAt).toBe(end);
        expect(activeGameAlert.get()?.kind).toBe("phase");

        // Catching credits current hider team
        const { score } = markHiderCaught(undefined, end + 120_000);
        expect(score.hiderName).toBe("Team 1");
        expect(score.runMs).toBe(120_000);
    });

    it("tracks re-ask multiplier per specific question (radar-choose then radar-1km then radar-choose = 2x separate draws)", () => {
        startSeekingPhase(10_000);

        const r1 = recordLocalQuestionAsked({
            catalogId: "radar-choose",
            category: "radar",
            titleDe: "Radar (Freie Distanz wählen)",
            titleEn: "Radar (Choose any distance)",
        });
        expect(r1.askCount).toBe(1);

        const rOther = recordLocalQuestionAsked({
            catalogId: "radar-1km",
            category: "radar",
            titleDe: "Radar 1 km",
            titleEn: "Radar 1 km",
        });
        expect(rOther.askCount).toBe(1);

        const r2 = recordLocalQuestionAsked({
            catalogId: "radar-choose",
            category: "radar",
            titleDe: "Radar (Freie Distanz wählen)",
            titleEn: "Radar (Choose any distance)",
        });
        expect(r2.askCount).toBe(2);

        const plan = getDrawPlan("radar", r2.askCount);
        expect(plan).toEqual([
            { draw: 2, keep: 1 },
            { draw: 2, keep: 1 },
        ]);
    });

    it("records and dismisses live curse/veto alerts cleanly", () => {
        triggerGameAlert({
            kind: "curse",
            titleDe: "☠️ FLUCH: Brückentroll",
            titleEn: "☠️ CURSE: Bridge Troll",
            messageDe: "Sucher müssen unter einer Brücke stehen.",
            messageEn: "Seekers must be under a bridge.",
        });
        expect(activeGameAlert.get()?.kind).toBe("curse");
        expect(alertHistory.get()).toHaveLength(1);

        dismissGameAlert();
        expect(activeGameAlert.get()).toBeNull();
        expect(alertHistory.get()).toHaveLength(1);
    });

    it("adjusts synchronized timers and curse deadlines for cross-phone clock skew", () => {
        const senderNow = 10_000_000;
        const localNow = senderNow + 15_000; // Local phone is 15s ahead
        const sess = startHidingPeriod(senderNow);
        sess.activeCurses = [
            {
                id: "c1",
                curseId: "jammed-door",
                titleDe: "Fluch der klemmenden Tür",
                titleEn: "Curse of the Jammed Door",
                effectDe: "...",
                effectEn: "...",
                playedAt: senderNow,
                expiresAt: senderNow + 30 * 60_000,
                blocksQuestionsOrTransit: true,
                cleared: false,
            },
        ];

        const adjusted = adjustSessionTimestampsForClockOffset(
            sess,
            senderNow,
            localNow,
        );
        expect(adjusted.hidingPeriodEndsAt! - localNow).toBe(60 * 60_000);
        expect(adjusted.activeCurses[0].expiresAt! - localNow).toBe(30 * 60_000);

        // Normal < 2s jitter is untouched
        const noShift = adjustSessionTimestampsForClockOffset(
            sess,
            senderNow,
            senderNow + 800,
        );
        expect(noShift.hidingPeriodEndsAt).toBe(sess.hidingPeriodEndsAt);
    });

    it("auto-expires timed curses when their countdown reaches 00:00", () => {
        const now = 5_000_000;
        const cur = gameSession.get();
        gameSession.set({
            ...cur,
            activeCurses: [
                {
                    id: "c-timer",
                    curseId: "gamblers-feet",
                    titleDe: "Fluch der Spielerfüße",
                    titleEn: "Curse of the Gambler's Feet",
                    effectDe: "...",
                    effectEn: "...",
                    playedAt: now - 20 * 60_000,
                    expiresAt: now - 1000,
                    blocksQuestionsOrTransit: false,
                    cleared: false,
                },
            ],
        });

        expect(checkAndExpireTimedCurses(now)).toBe(true);
        expect(gameSession.get().activeCurses[0].cleared).toBe(true);
        expect(activeGameAlert.get()?.titleDe).toContain("Fluch abgelaufen");
    });

    it("keeps incoming questions visible in Hider inbox even if Hider GPS is not locked", async () => {
        playerRole.set("hider");
        hiderMode.set(false);
        await hydrateHiderPendingFromActiveQuestion({
            requestId: "req-123",
            catalogId: "radar-1km",
            category: "radar",
            titleDe: "Radar 1 km",
            titleEn: "Radar 1 km",
            askedBy: "Max",
            askedAt: 1000,
            deadlineAt: 301_000,
            askCount: 1,
            isPhoto: false,
            overdueForfeited: false,
            questionPayload: {
                id: "radius",
                key: 1,
                data: {
                    lat: 48.2082,
                    lng: 16.3738,
                    radius: 1,
                    unit: "kilometers",
                    within: true,
                    color: "#000000",
                    collapsed: false,
                    drag: false,
                },
            },
        });

        const pending = pendingIncomingQuestions.get();
        expect(pending).toHaveLength(1);
        expect(pending[0].requestId).toBe("req-123");
        expect(pending[0].needsManualAnswer).toBe(true);
    });

    it("resets map questions, sketches, hider spot, and thermo state cleanly via resetMapState({ clearHiderSpot: true })", () => {
        quickThermoStart.set({ lat: 48.2, lng: 16.37 });
        hiderMode.set({ latitude: 48.21, longitude: 16.38 });
        manualSketches.set([
            {
                id: "sk1",
                kind: "line",
                points: [
                    [48.2, 16.3],
                    [48.22, 16.35],
                ],
                color: "#f97316",
            },
        ]);
        resetMapState({ clearHiderSpot: true });
        expect(questions.get()).toEqual([]);
        expect(quickThermoStart.get()).toBeNull();
        expect(hiderMode.get()).toBe(false);
        expect(hiderAnchorStation.get()).toBeNull();
        expect(manualSketches.get()).toEqual([]);
    });

    it("rotates Hider team automatically on markHiderCaughtAndRotate and resets round state", () => {
        myTeamId.set("team-2");
        setCurrentHiderTeam("team-1");
        expect(playerRole.get()).toBe("seeker");

        startSeekingPhase(10_000);
        recordLocalQuestionAsked({
            catalogId: "radar-1km",
            category: "radar",
            titleDe: "Radar 1 km",
            titleEn: "Radar 1 km",
        });

        const { score, nextHiderTeam } = markHiderCaughtAndRotate(
            "Team 1",
            130_000,
        );
        expect(score.runMs).toBe(120_000);
        expect(nextHiderTeam?.id).toBe("team-2");
        // Since myTeamId is team-2, playerRole automatically flips to hider!
        expect(playerRole.get()).toBe("hider");
        const cur = gameSession.get();
        expect(cur.phase).toBe("setup");
        expect(cur.questionLog).toEqual([]);
        expect(cur.rounds).toHaveLength(1);
    });

    it("clears question log & active question cleanly and supports full session reset", () => {
        startSeekingPhase(1000);
        recordLocalQuestionAsked({
            catalogId: "radar-1km",
            category: "radar",
            titleDe: "Radar 1 km",
            titleEn: "Radar 1 km",
        });
        expect(gameSession.get().questionLog).toHaveLength(1);

        clearQuestionLogAndActive();
        expect(gameSession.get().questionLog).toEqual([]);
        expect(gameSession.get().askedCounts).toEqual({});

        const reset = resetEntireGameSession({
            keepTeams: false,
            keepRounds: false,
            gameSize: "small",
            regionPreset: "austria",
        });
        expect(reset.phase).toBe("setup");
        expect(reset.rounds).toEqual([]);
        expect(reset.gameSize).toBe("small");
        expect(reset.regionPreset).toBe("austria");
    });

    it("schedules and cancels delayed Hider answers right before deadlineAt", () => {
        const now = Date.now();
        pendingIncomingQuestions.set([
            {
                requestId: "req-delay",
                askedBy: "Max",
                receivedAt: now,
                deadlineAt: now + 300_000,
                verdictDe: "JA",
                verdictEn: "YES",
            },
        ]);
        scheduleHiderAnswerAtDeadline("req-delay", true);
        const queued = pendingIncomingQuestions.get()[0];
        expect(queued.scheduledSendAt).toBe(now + 300_000 - 3000);
        expect(queued.scheduledOverrideBoolean).toBe(true);

        cancelScheduledHiderAnswer("req-delay");
        expect(pendingIncomingQuestions.get()[0].scheduledSendAt).toBeUndefined();
    });

    it("handles non-map manual questions via sendHiderAnswer with JA/NEIN and category card reward", async () => {
        resetDeckForNewRound();
        playerRole.set("hider");
        const now = Date.now();
        gameSession.set({
            ...gameSession.get(),
            phase: "seeking",
            activeQuestion: {
                requestId: "manual-1",
                catalogId: "match-first-letter",
                category: "matching",
                titleDe: "Gleicher Anfangsbuchstabe der Station?",
                titleEn: "Same station first letter?",
                askedBy: "Max",
                askedAt: now,
                deadlineAt: now + 300_000,
                askCount: 1,
                isPhoto: false,
                overdueForfeited: false,
            },
        });
        pendingIncomingQuestions.set([
            {
                requestId: "manual-1",
                askedBy: "Max",
                receivedAt: now,
                catalogId: "match-first-letter",
                category: "matching",
                titleDe: "Gleicher Anfangsbuchstabe der Station?",
                titleEn: "Same station first letter?",
                askCount: 1,
                isPhoto: false,
                deadlineAt: now + 300_000,
                needsManualAnswer: true,
                verdictDe: "Bitte JA / NEIN antworten",
                verdictEn: "Please answer YES / NO",
            },
        ]);

        await sendHiderAnswer("manual-1", true);

        const after = gameSession.get();
        expect(after.activeQuestion).toBeNull();
        expect(after.askedCounts["match-first-letter"]).toBe(1);
        expect(after.questionLog[0].answerSummaryDe).toBe("JA");
        expect(pendingIncomingQuestions.get()).toHaveLength(0);
        // Matching grants Draw 3, Keep 1 (not Photo's Draw 1)
        const activeBatch = hiderDeckState.get().activeBatch;
        expect(activeBatch?.draw).toBe(3);
        expect(activeBatch?.keep).toBe(1);
    });

    it("guards sends when MQTT room status is reconnecting", async () => {
        roomState.set({
            ...roomState.get(),
            connected: true,
            status: "reconnecting",
            roomCode: "WIEN-1234",
        });
        pendingIncomingQuestions.set([
            {
                requestId: "manual-offline",
                askedBy: "Max",
                receivedAt: Date.now(),
                catalogId: "match-first-letter",
                category: "matching",
                verdictDe: "Test",
                verdictEn: "Test",
            },
        ]);

        await sendHiderAnswer("manual-offline", true);
        // Should NOT consume/clear the pending answer while offline/reconnecting
        expect(pendingIncomingQuestions.get()).toHaveLength(1);
        roomState.set({
            ...roomState.get(),
            connected: false,
            status: "disconnected",
            roomCode: "",
        });
    });

    it("merges remote map questions by key without dropping existing local filters", () => {
        const q1 = questionSchema.parse({
            id: "radius",
            key: 101,
            data: { lat: 48.2, lng: 16.37, radius: 1, unit: "kilometers", within: true },
        });
        const q2 = questionSchema.parse({
            id: "radius",
            key: 102,
            data: { lat: 48.21, lng: 16.38, radius: 2, unit: "kilometers", within: false },
        });
        const q1Updated = questionSchema.parse({
            id: "radius",
            key: 101,
            data: { lat: 48.2, lng: 16.37, radius: 1, unit: "kilometers", within: false },
        });

        const merged = mergeRemoteQuestions([q1], [q1Updated, q2]);
        expect(merged).toHaveLength(2);
        expect(merged[0].key).toBe(101);
        if (merged[0].id === "radius") {
            expect(merged[0].data.within).toBe(false);
        }
        expect(merged[1].key).toBe(102);
    });

    it("clears activeQuestion and bumps sessionUpdatedAt on randomizeActiveQuestion to avoid Seeker deadlock", async () => {
        playerRole.set("hider");
        const now = Date.now();
        gameSession.set({
            ...gameSession.get(),
            phase: "seeking",
            sessionUpdatedAt: 1000,
            activeQuestion: {
                requestId: "req-rand",
                catalogId: "match-bezirk",
                category: "matching",
                titleDe: "Gleicher Bezirk?",
                titleEn: "Same District?",
                askedBy: "Max",
                askedAt: now,
                deadlineAt: now + 300_000,
                askCount: 1,
                isPhoto: false,
                overdueForfeited: false,
            },
        });
        pendingIncomingQuestions.set([
            {
                requestId: "req-rand",
                askedBy: "Max",
                receivedAt: now,
                catalogId: "match-bezirk",
                category: "matching",
                titleDe: "Gleicher Bezirk?",
                titleEn: "Same District?",
                verdictDe: "JA",
                verdictEn: "YES",
            },
        ]);

        const ok = await randomizeActiveQuestion("req-rand");
        expect(ok).toBe(true);
        expect(gameSession.get().activeQuestion).toBeNull();
        expect(gameSession.get().sessionUpdatedAt).toBeGreaterThan(1000);
        expect(pendingIncomingQuestions.get()).toHaveLength(0);
    });

    it("uses manualBonusMinutes when a Seeker triggers caught in digital card mode, and hand bonus when Hider does", () => {
        resetDeckForNewRound();
        const prevMode = cardMode.get();
        cardMode.set("digital");
        hiderDeckState.set({
            ...hiderDeckState.get(),
            hand: [
                {
                    instanceId: "tb-1",
                    defId: "time-2",
                    type: "time",
                },
            ],
        });

        playerRole.set("seeker");
        gameSession.set({
            ...createInitialGameSession("medium"),
            phase: "seeking",
            manualBonusMinutes: 14,
            runAccumulatedMs: 600_000,
        });
        const bySeeker = markHiderCaught("Team 1");
        expect(bySeeker.score.bonusMinutes).toBe(14);
        expect(bySeeker.score.totalMs).toBe(600_000 + 14 * 60_000);

        playerRole.set("hider");
        gameSession.set({
            ...createInitialGameSession("medium"),
            phase: "seeking",
            manualBonusMinutes: 0,
            runAccumulatedMs: 600_000,
        });
        const byHider = markHiderCaught("Team 1");
        // Medium game tb_m = 6 min
        expect(byHider.score.bonusMinutes).toBe(6);
        expect(byHider.score.totalMs).toBe(600_000 + 6 * 60_000);

        cardMode.set(prevMode);
    });
});
