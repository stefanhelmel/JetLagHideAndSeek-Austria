import { describe, expect, it } from "vitest";

import {
    findAustriaStateAt,
    findViennaDistrictAt,
    loadAustriaLaender,
    loadPresetBoundary,
    loadViennaBezirke,
} from "@/lib/austria-data";
import { hiderMode } from "@/lib/context";
import {
    decryptPayload,
    encryptPayload,
    sanitizeStateForBroadcast,
} from "@/lib/room";
import { evaluateQuestionAgainstHider } from "@/maps/evaluate";
import { hiderifyMatching } from "@/maps/questions/matching";
import { matchingQuestionSchema, questionSchema } from "@/maps/schema";

describe("Vienna & Austria GeoJSON datasets", () => {
    it("loads all 23 Vienna districts (1-23) and resolves landmarks accurately", async () => {
        const fc = await loadViennaBezirke();
        expect(fc.features).toHaveLength(23);
        const numbers = fc.features.map((f) => f.properties.number);
        expect(numbers).toEqual(Array.from({ length: 23 }, (_, i) => i + 1));

        const stephansplatz = await findViennaDistrictAt(48.2085, 16.3731);
        expect(stephansplatz?.number).toBe(1);
        expect(stephansplatz?.fullName).toBe("1. Innere Stadt");

        const neubau = await findViennaDistrictAt(48.203, 16.351);
        expect(neubau?.number).toBe(7);

        const praterstern = await findViennaDistrictAt(48.2186, 16.3924);
        expect(praterstern?.number).toBe(2);

        const schoenbrunn = await findViennaDistrictAt(48.1849, 16.3122);
        expect(schoenbrunn?.number).toBe(13);

        const floridsdorf = await findViennaDistrictAt(48.2564, 16.4005);
        expect(floridsdorf?.number).toBe(21);
    });

    it("loads all 9 Austrian Bundeslaender and resolves cities accurately", async () => {
        const fc = await loadAustriaLaender();
        expect(fc.features).toHaveLength(9);

        expect((await findAustriaStateAt(48.2085, 16.3731))?.name).toBe("Wien");
        expect((await findAustriaStateAt(47.0707, 15.4386))?.name).toBe(
            "Steiermark",
        );
        expect((await findAustriaStateAt(47.2686, 11.3933))?.name).toBe(
            "Tirol",
        );
        expect((await findAustriaStateAt(47.8001, 13.0445))?.name).toBe(
            "Salzburg",
        );
    });

    it("builds preset boundaries offline for Vienna and Austria", async () => {
        const vienna = await loadPresetBoundary("vienna");
        expect(vienna.type).toBe("FeatureCollection");
        expect(vienna.features.length).toBeGreaterThan(0);

        const austria = await loadPresetBoundary("austria");
        expect(austria.type).toBe("FeatureCollection");
        expect(austria.features.length).toBeGreaterThan(0);
    });
});

describe("Question auto-evaluation (True/False)", () => {
    it("evaluates vienna-district matching questions for same and different districts", async () => {
        hiderMode.set({ latitude: 48.2085, longitude: 16.3731 }); // 1. Innere Stadt

        const sameDistrictQ = matchingQuestionSchema.parse({
            type: "vienna-district",
            lat: 48.2104,
            lng: 16.3635, // Rathaus (also 1. Innere Stadt)
            same: false,
        });
        const resSame = await hiderifyMatching(sameDistrictQ);
        expect(resSame.same).toBe(true);

        const diffDistrictQ = matchingQuestionSchema.parse({
            type: "vienna-district",
            lat: 48.2186,
            lng: 16.3924, // Praterstern (2. Leopoldstadt)
            same: true,
        });
        const resDiff = await hiderifyMatching(diffDistrictQ);
        expect(resDiff.same).toBe(false);

        hiderMode.set(false);
    });

    it("evaluates radius, thermometer, and vienna-district without mutating hiderMode", async () => {
        const hiderCoords = { latitude: 48.2085, longitude: 16.3731 }; // Stephansplatz

        const radiusInside = questionSchema.parse({
            id: "radius",
            data: {
                lat: 48.204,
                lng: 16.369, // ~580m away
                radius: 1,
                unit: "kilometers",
                within: false,
            },
        });
        const evalRadius = await evaluateQuestionAgainstHider(
            radiusInside,
            hiderCoords,
        );
        expect(evalRadius.booleanResult).toBe(true);
        expect(evalRadius.answeredQuestion.id).toBe("radius");
        if (evalRadius.answeredQuestion.id === "radius") {
            expect(evalRadius.answeredQuestion.data.within).toBe(true);
            expect(evalRadius.answeredQuestion.data.drag).toBe(false);
        }

        const thermo = questionSchema.parse({
            id: "thermometer",
            data: {
                latA: 48.1849, // Schoenbrunn (farther)
                lngA: 16.3122,
                latB: 48.2104, // Rathaus (closer to Stephansplatz)
                lngB: 16.3635,
                warmer: false,
            },
        });
        const evalThermo = await evaluateQuestionAgainstHider(
            thermo,
            hiderCoords,
        );
        expect(evalThermo.booleanResult).toBe(true);
        if (evalThermo.answeredQuestion.id === "thermometer") {
            expect(evalThermo.answeredQuestion.data.warmer).toBe(true);
        }

        const district = questionSchema.parse({
            id: "matching",
            data: {
                type: "vienna-district",
                lat: 48.203,
                lng: 16.351, // 7. Neubau
                same: true,
            },
        });
        const evalDistrict = await evaluateQuestionAgainstHider(
            district,
            hiderCoords,
        );
        expect(evalDistrict.booleanResult).toBe(false);
        expect(evalDistrict.privateDetailsDe).toContain("7. Neubau");
        expect(evalDistrict.privateDetailsDe).toContain("1. Innere Stadt");
        expect(hiderMode.get()).toBe(false);
    });
});

describe("Live Room encryption & Hider privacy", () => {
    it("encrypts and decrypts room payloads with AES-256-GCM", async () => {
        const payload = {
            type: "QUESTION_ANSWER",
            requestId: "abc-123",
            summaryDe: "JA — Gleicher Wiener Bezirk",
        };
        const envelope = await encryptPayload(payload, "WIEN-4829");
        expect(envelope.v).toBe(1);
        expect(envelope.ct).not.toContain("WIEN-4829");

        const decrypted = await decryptPayload<typeof payload>(
            envelope,
            "wien-4829",
        );
        expect(decrypted).toEqual(payload);

        await expect(
            decryptPayload(envelope, "WRONG-0000"),
        ).rejects.toThrow();
    });

    it("strips any private hider coordinates before broadcast", () => {
        const dirty = {
            questions: [],
            hiderMode: { latitude: 48.2085, longitude: 16.3731 },
            isHiderMode: { latitude: 48.2085, longitude: 16.3731 },
            nested: {
                privateDetailsDe: "Verstecker: 1. Innere Stadt",
                safeValue: 42,
            },
        };
        const sanitized = sanitizeStateForBroadcast(dirty) as Record<
            string,
            any
        >;
        expect(sanitized.hiderMode).toBeUndefined();
        expect(sanitized.isHiderMode).toBeUndefined();
        expect(sanitized.nested.privateDetailsDe).toBeUndefined();
        expect(sanitized.nested.safeValue).toBe(42);
    });
});
