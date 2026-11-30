import { afterEach, describe, expect, it } from "vitest";

import {
    activeGameAlert,
    alertHistory,
    dismissGameAlert,
    triggerGameAlert,
} from "../src/lib/alerts";
import { myTeamId, playerRole } from "../src/lib/context";
import {
    advanceToNextHiderTeam,
    checkAndApplyTimerTransitions,
    createInitialGameSession,
    gameSession,
    getBestRunsByTeam,
    getCurrentHiderTeam,
    markHiderCaught,
    randomizeHiderOrder,
    recordLocalQuestionAsked,
    setCurrentHiderTeam,
    startHidingPeriod,
    startSeekingPhase,
    updateTeamName,
} from "../src/lib/game-session";
import { getDrawPlan } from "../src/lib/rules";

describe("3-Team Roster, Hiding Timers, Live Alerts & Re-Ask Rules", () => {
    afterEach(() => {
        gameSession.set(createInitialGameSession("medium"));
        activeGameAlert.set(null);
        alertHistory.set([]);
        myTeamId.set("");
        playerRole.set("seeker");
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
});
