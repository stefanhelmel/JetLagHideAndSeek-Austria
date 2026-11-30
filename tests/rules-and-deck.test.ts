import { beforeEach, describe, expect, it } from "vitest";

import {
    calculateHandTimeBonusMinutes,
    CARD_DEFINITIONS,
    confirmKeepFromDraw,
    createOfficialDeck,
    type DeckCard,
    enqueueQuestionDraw,
    hiderDeckState,
    playCurseCard,
    playPowerupCard,
    resetDeckForNewRound,
} from "@/lib/deck";
import { sanitizeStateForBroadcast } from "@/lib/room";
import {
    GAME_SIZE_CONFIG,
    getDrawPlan,
    isQuestionAvailableForSize,
    OFFICIAL_QUESTIONS,
    QUESTION_CATEGORIES,
    rollRandomUnaskedQuestion,
} from "@/lib/rules";

describe("Official Metric Edition rules catalog", () => {
    it("matches exact Official Metric Edition game sizes and scales", () => {
        expect(GAME_SIZE_CONFIG.small.hidingPeriodMin).toBe(30);
        expect(GAME_SIZE_CONFIG.small.hidingZoneRadiusMeters).toBe(500);
        expect(GAME_SIZE_CONFIG.small.photoTimeLimitMin).toBe(10);
        expect(GAME_SIZE_CONFIG.small.tentaclesAllowed).toBe(false);
        expect(GAME_SIZE_CONFIG.small.moveMinutes).toBe(10);
        expect(GAME_SIZE_CONFIG.small.thermometerKm).toEqual([1, 5]);
        expect(GAME_SIZE_CONFIG.small.timeBonusMinutes).toEqual([
            2, 4, 6, 8, 12,
        ]);

        expect(GAME_SIZE_CONFIG.medium.hidingPeriodMin).toBe(60);
        expect(GAME_SIZE_CONFIG.medium.hidingZoneRadiusMeters).toBe(500);
        expect(GAME_SIZE_CONFIG.medium.photoTimeLimitMin).toBe(10);
        expect(GAME_SIZE_CONFIG.medium.tentaclesAllowed).toBe(true);
        expect(GAME_SIZE_CONFIG.medium.moveMinutes).toBe(20);
        expect(GAME_SIZE_CONFIG.medium.thermometerKm).toEqual([1, 5, 15]);
        expect(GAME_SIZE_CONFIG.medium.timeBonusMinutes).toEqual([
            3, 6, 9, 12, 18,
        ]);

        expect(GAME_SIZE_CONFIG.large.hidingPeriodMin).toBe(180);
        expect(GAME_SIZE_CONFIG.large.hidingZoneRadiusMeters).toBe(1000);
        expect(GAME_SIZE_CONFIG.large.photoTimeLimitMin).toBe(20);
        expect(GAME_SIZE_CONFIG.large.tentaclesAllowed).toBe(true);
        expect(GAME_SIZE_CONFIG.large.moveMinutes).toBe(60);
        expect(GAME_SIZE_CONFIG.large.thermometerKm).toEqual([1, 5, 15, 75]);
        expect(GAME_SIZE_CONFIG.large.timeBonusMinutes).toEqual([
            5, 10, 15, 20, 30,
        ]);
    });

    it("contains all 80 official questions across 6 categories", () => {
        const official = OFFICIAL_QUESTIONS.filter((q) => !q.austriaExtra);
        expect(official).toHaveLength(80);
        expect(official.filter((q) => q.category === "matching")).toHaveLength(
            20,
        );
        expect(official.filter((q) => q.category === "measuring")).toHaveLength(
            20,
        );
        expect(official.filter((q) => q.category === "radar")).toHaveLength(10);
        expect(
            official.filter((q) => q.category === "thermometer"),
        ).toHaveLength(4);
        expect(official.filter((q) => q.category === "photo")).toHaveLength(18);
        expect(official.filter((q) => q.category === "tentacles")).toHaveLength(
            8,
        );

        // Tentacles must not be available in small games
        const tent = official.find((q) => q.category === "tentacles")!;
        expect(isQuestionAvailableForSize(tent, "small")).toBe(false);
        expect(isQuestionAvailableForSize(tent, "medium")).toBe(true);
    });

    it("computes separate draw batches on re-asks and +1 draw for Overflowing Chalice", () => {
        expect(QUESTION_CATEGORIES.matching.draw).toBe(3);
        expect(QUESTION_CATEGORIES.matching.keep).toBe(1);
        expect(QUESTION_CATEGORIES.tentacles.draw).toBe(4);
        expect(QUESTION_CATEGORIES.tentacles.keep).toBe(2);

        // 2nd ask of Matching = two separate "Draw 3, Keep 1" batches, NEVER "Draw 6, Keep 2"
        expect(getDrawPlan("matching", 2, false)).toEqual([
            { draw: 3, keep: 1 },
            { draw: 3, keep: 1 },
        ]);

        // Overflowing Chalice adds +1 draw (not keep)
        expect(getDrawPlan("radar", 1, true)).toEqual([{ draw: 3, keep: 1 }]);
        expect(getDrawPlan("tentacles", 1, true)).toEqual([
            { draw: 5, keep: 2 },
        ]);
    });

    it("rolls unasked non-banned questions for Randomize powerup", () => {
        const askedCounts: Record<string, number> = {
            "thermo-1km": 1,
        };
        const rolled = rollRandomUnaskedQuestion(
            "thermometer",
            "small",
            askedCounts,
            [],
            "thermo-1km",
        );
        expect(rolled?.catalogId).toBe("thermo-5km");

        // If 5km is banned by Drained Brain, no thermometer left in small
        const none = rollRandomUnaskedQuestion(
            "thermometer",
            "small",
            askedCounts,
            ["thermo-5km"],
        );
        expect(none).toBeNull();
    });
});

describe("Official 100-card Hider Deck & Curse enforcement", () => {
    beforeEach(() => {
        resetDeckForNewRound([]);
    });

    it("creates exact 100-card official split (55 time + 21 powerup + 24 curses)", () => {
        const deck = createOfficialDeck([]);
        expect(deck).toHaveLength(100);
        expect(deck.filter((c) => c.type === "time")).toHaveLength(55);
        expect(deck.filter((c) => c.type === "powerup")).toHaveLength(21);
        expect(deck.filter((c) => c.type === "curse")).toHaveLength(24);

        const countsByDef: Record<string, number> = {};
        for (const c of deck) {
            countsByDef[c.defId] = (countsByDef[c.defId] ?? 0) + 1;
        }
        for (const def of CARD_DEFINITIONS) {
            expect(countsByDef[def.id]).toBe(def.count);
        }
    });

    it("processes multi-batch draws sequentially and calculates Duplicate Time Bonus", () => {
        enqueueQuestionDraw("matching", 2);
        const s1 = hiderDeckState.get();
        expect(s1.activeBatch?.draw).toBe(3);
        expect(s1.activeBatch?.keep).toBe(1);
        expect(s1.pendingQueue).toHaveLength(1);

        const pick1 = s1.activeBatch!.drawnCards[0].instanceId;
        const r1 = confirmKeepFromDraw([pick1]);
        expect(r1.ok).toBe(true);

        // Second batch starts automatically
        const s2 = hiderDeckState.get();
        expect(s2.activeBatch?.draw).toBe(3);
        expect(s2.pendingQueue).toHaveLength(0);
        const pick2 = s2.activeBatch!.drawnCards[0].instanceId;
        confirmKeepFromDraw([pick2]);
        expect(hiderDeckState.get().hand).toHaveLength(2);

        // Duplicate doubles highest Time Bonus in hand at round end
        const sampleHand: DeckCard[] = [
            { instanceId: "a", defId: "time-1", type: "time" }, // +3m (medium)
            { instanceId: "b", defId: "time-5", type: "time" }, // +18m (medium)
            { instanceId: "c", defId: "duplicate", type: "powerup" },
        ];
        expect(calculateHandTimeBonusMinutes(sampleHand, "medium")).toBe(
            3 + 18 + 18,
        );
        expect(calculateHandTimeBonusMinutes(sampleHand, "large")).toBe(
            5 + 30 + 30,
        );
    });

    it("enforces blocking curse mutual exclusion, Endgame restrictions, and hand-card privacy", () => {
        const curseCard: DeckCard = {
            instanceId: "c-u-turn",
            defId: "u-turn",
            type: "curse",
        };
        const eggCard: DeckCard = {
            instanceId: "c-egg",
            defId: "egg-partner",
            type: "curse",
        };
        const moveCard: DeckCard = {
            instanceId: "p-move",
            defId: "move",
            type: "powerup",
        };
        hiderDeckState.set({
            ...hiderDeckState.get(),
            hand: [curseCard, eggCard, moveCard],
        });

        // Cannot play a second blocking curse while one is active
        const blocked = playCurseCard("c-u-turn", {
            hasActiveBlockingCurse: true,
        });
        expect(blocked.ok).toBe(false);

        // Egg Partner and Move cannot be played during Endgame
        const eggInEndgame = playCurseCard("c-egg", { isEndgame: true });
        expect(eggInEndgame.ok).toBe(false);
        const moveInEndgame = playPowerupCard("p-move", { isEndgame: true });
        expect(moveInEndgame.ok).toBe(false);

        // Expand hand size increases maxHandSize by 1
        const expandCard: DeckCard = {
            instanceId: "p-expand",
            defId: "expand-1",
            type: "powerup",
        };
        hiderDeckState.set({
            ...hiderDeckState.get(),
            hand: [expandCard],
        });
        const expanded = playPowerupCard("p-expand");
        expect(expanded.ok).toBe(true);
        expect(hiderDeckState.get().maxHandSize).toBe(7);

        // Room sanitization strips any accidental hand/deck fields
        const sanitized = sanitizeStateForBroadcast({
            phase: "seeking",
            hand: [curseCard],
            deck: [moveCard],
            hiderMode: { latitude: 48.2, longitude: 16.3 },
        }) as Record<string, unknown>;
        expect(sanitized.phase).toBe("seeking");
        expect(sanitized.hand).toBeUndefined();
        expect(sanitized.deck).toBeUndefined();
        expect(sanitized.hiderMode).toBeUndefined();
    });
});
