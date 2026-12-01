import { afterEach, describe, expect, it } from "vitest";

import {
    loadAustriaRailStations,
    loadViennaSBahnLines,
    loadViennaTramLines,
    loadViennaUBahnLines,
    loadViennaUBahnStations,
    stationsShareTransitLine,
} from "../src/lib/austria-data";
import { hiderAnchorStation, hiderMode } from "../src/lib/context";
import { sanitizeStateForBroadcast } from "../src/lib/room";
import { evaluateQuestionAgainstHider } from "../src/maps/evaluate";
import { questionSchema } from "../src/maps/schema";

describe("Vienna U-Bahn & Austria ÖBB transit data", () => {
    afterEach(() => {
        hiderAnchorStation.set(null);
        hiderMode.set(false);
    });

    it("loads bundled Vienna U-Bahn lines U1–U6", async () => {
        const fc = await loadViennaUBahnLines();
        const lines = new Set(fc.features.map((f) => f.properties.line));
        expect(lines.has("U1")).toBe(true);
        expect(lines.has("U2")).toBe(true);
        expect(lines.has("U3")).toBe(true);
        expect(lines.has("U4")).toBe(true);
        expect(lines.has("U6")).toBe(true);
    });

    it("loads bundled Vienna Straßenbahn (Bim/WLB) and S-Bahn lines", async () => {
        const tramFc = await loadViennaTramLines();
        expect(tramFc.features.length).toBeGreaterThan(200);
        const tramLabels = tramFc.features.map((f) => f.properties.lines).join(",");
        expect(tramLabels).toContain("49");
        expect(tramLabels).toContain("WLB");

        const sbahnFc = await loadViennaSBahnLines();
        expect(sbahnFc.features.length).toBeGreaterThan(50);
        const sbahnLabels = sbahnFc.features.map((f) => f.properties.lines).join(",");
        expect(sbahnLabels).toContain("S45");
    });

    it("loads bundled Vienna U-Bahn stations with multi-line hubs", async () => {
        const fc = await loadViennaUBahnStations();
        expect(fc.features.length).toBeGreaterThan(90);

        const stephansplatz = fc.features.find(
            (f) => f.properties.name === "Stephansplatz",
        );
        expect(stephansplatz).toBeDefined();
        expect(stephansplatz?.properties.lines).toEqual(["U1", "U3"]);

        const westbahnhof = fc.features.find(
            (f) => f.properties.name === "Westbahnhof",
        );
        expect(westbahnhof).toBeDefined();
        expect(westbahnhof?.properties.lines).toEqual(["U3", "U6"]);
    });

    it("loads bundled Austrian ÖBB / rail stations across major cities", async () => {
        const fc = await loadAustriaRailStations();
        expect(fc.features.length).toBeGreaterThan(500);
        const names = fc.features.map((f) => f.properties.name);
        expect(names.some((n) => n.includes("Wien Hbf"))).toBe(true);
        expect(names.some((n) => n.includes("Graz"))).toBe(true);
        expect(names.some((n) => n.includes("Salzburg"))).toBe(true);
        expect(names.some((n) => n.includes("Innsbruck"))).toBe(true);
    });

    it("accurately checks shared U-Bahn lines via stationsShareTransitLine", async () => {
        const fc = await loadViennaUBahnStations();
        const byName = (name: string) => {
            const f = fc.features.find((x) => x.properties.name === name)!;
            return {
                name: f.properties.name,
                lines: f.properties.lines,
            };
        };

        const karlsplatz = byName("Karlsplatz");
        const stephansplatz = byName("Stephansplatz");
        const floridsdorf = byName("Floridsdorf");
        const simmering = byName("Simmering");

        const sharedRes = stationsShareTransitLine(stephansplatz, karlsplatz);
        expect(sharedRes.known).toBe(true);
        expect(sharedRes.shared).toBe(true);
        expect(sharedRes.commonLines).toContain("U1");

        const disjointRes = stationsShareTransitLine(floridsdorf, simmering);
        expect(disjointRes.known).toBe(true);
        expect(disjointRes.shared).toBe(false);
    });

    it("evaluates station questions offline and honors hiderAnchorStation over raw GPS", async () => {
        // Seeker at Stephansplatz (48.2082, 16.3738)
        const stephansplatzCoords = { lat: 48.2082, lng: 16.3738 };
        // Hider raw GPS near Westbahnhof area, but Anchor Station pinned to Karlsplatz (U1/U2/U4)
        const hiderGps = { latitude: 48.1966, longitude: 16.3379 };

        hiderAnchorStation.set({
            id: "wl-ubahn-karlsplatz",
            name: "Karlsplatz",
            lat: 48.2003,
            lng: 16.3692,
            lines: ["U1", "U2", "U4"],
            operator: "Wiener Linien",
            kind: "ubahn",
        });

        // Stephansplatz (U1, U3) vs Karlsplatz (U1, U2, U4) -> shares U1!
        const qLine = questionSchema.parse({
            id: "matching",
            data: {
                type: "same-train-line",
                lat: stephansplatzCoords.lat,
                lng: stephansplatzCoords.lng,
                same: false,
            },
        });
        const resLine = await evaluateQuestionAgainstHider(qLine, hiderGps);
        expect(resLine.booleanResult).toBe(true);
        expect(resLine.privateDetailsEn).toContain("Stephansplatz");
        expect(resLine.privateDetailsEn).toContain("Karlsplatz");

        // "Karlsplatz" (10 chars) vs "Stephansplatz" (13 chars) -> shorter!
        const qLen = questionSchema.parse({
            id: "matching",
            data: {
                type: "same-length-station",
                lat: stephansplatzCoords.lat,
                lng: stephansplatzCoords.lng,
                lengthComparison: "same",
            },
        });
        const resLen = await evaluateQuestionAgainstHider(qLen, hiderGps);
        expect(resLen.answeredQuestion.id).toBe("matching");
        if (resLen.answeredQuestion.id === "matching") {
            expect(resLen.answeredQuestion.data.lengthComparison).toBe(
                "shorter",
            );
        }

        // First letter: K vs S -> false
        const qFirst = questionSchema.parse({
            id: "matching",
            data: {
                type: "same-first-letter-station",
                lat: stephansplatzCoords.lat,
                lng: stephansplatzCoords.lng,
                same: true,
            },
        });
        const resFirst = await evaluateQuestionAgainstHider(qFirst, hiderGps);
        expect(resFirst.booleanResult).toBe(false);

        // Closer to U-Bahn Station? Hider GPS is ~200m from Westbahnhof, Seeker is at Stephansplatz
        const qUbahn = questionSchema.parse({
            id: "measuring",
            data: {
                type: "ubahn-station",
                lat: 48.23,
                lng: 16.45,
                hiderCloser: false,
            },
        });
        const resUbahn = await evaluateQuestionAgainstHider(qUbahn, hiderGps);
        expect(resUbahn.booleanResult).toBe(true);
    });

    it("strips hiderAnchorStation during room state sanitization", () => {
        const sanitized = sanitizeStateForBroadcast({
            phase: "seeking",
            hiderAnchorStation: {
                id: "wl-ubahn-karlsplatz",
                name: "Karlsplatz",
            },
            hiderMode: { latitude: 48.2, longitude: 16.3 },
        });
        expect("hiderAnchorStation" in sanitized).toBe(false);
        expect("hiderMode" in sanitized).toBe(false);
        expect(sanitized.phase).toBe("seeking");
    });
});
