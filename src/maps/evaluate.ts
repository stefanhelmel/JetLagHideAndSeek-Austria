import * as turf from "@turf/turf";

import {
    findLocalAdminBoundary,
    findNearestBundledStation,
    findViennaDistrictAt,
    isPointInAustriaBbox,
} from "@/lib/austria-data";
import { hiderAnchorStation, hiderMode } from "@/lib/context";
import { hiderifyQuestion } from "@/maps";
import { arcDistance } from "@/maps/geo-utils";
import type { Question } from "@/maps/schema";

export interface EvaluatedQuestionResult {
    answeredQuestion: Question;
    verdictDe: string;
    verdictEn: string;
    booleanResult?: boolean;
    privateDetailsDe?: string;
    privateDetailsEn?: string;
}

function formatDistanceMetric(km: number): string {
    if (km < 1) {
        return `${Math.round(km * 1000)} m`;
    }
    return `${km.toFixed(2)} km`;
}

export async function evaluateQuestionAgainstHider(
    question: Question,
    hiderCoords: { latitude: number; longitude: number },
): Promise<EvaluatedQuestionResult> {
    const prevHiderMode = hiderMode.get();
    const needsSwap =
        prevHiderMode === false ||
        prevHiderMode.latitude !== hiderCoords.latitude ||
        prevHiderMode.longitude !== hiderCoords.longitude;

    if (needsSwap) {
        hiderMode.set({
            latitude: hiderCoords.latitude,
            longitude: hiderCoords.longitude,
        });
    }

    try {
        const cloned = structuredClone(question);
        cloned.data.drag = true;

        const answered = await hiderifyQuestion(cloned);
        answered.data.drag = false;

        switch (answered.id) {
            case "radius": {
                const distInUnit = await arcDistance(
                    turf.point([answered.data.lng, answered.data.lat]),
                    turf.point([hiderCoords.longitude, hiderCoords.latitude]),
                    answered.data.unit,
                );
                const distKm = await arcDistance(
                    turf.point([answered.data.lng, answered.data.lat]),
                    turf.point([hiderCoords.longitude, hiderCoords.latitude]),
                    "kilometers",
                );
                const within = answered.data.within;
                const radiusStr = `${answered.data.radius} ${answered.data.unit}`;
                const distStr = formatDistanceMetric(distKm);
                const detailDe = `Distanz zum Versteck: ${distStr} (${distInUnit.toFixed(2)} ${answered.data.unit})`;
                const detailEn = `Distance to hiding spot: ${distStr} (${distInUnit.toFixed(2)} ${answered.data.unit})`;

                return {
                    answeredQuestion: answered,
                    booleanResult: within,
                    verdictDe: within
                        ? `JA — Innerhalb von ${radiusStr}`
                        : `NEIN — Außerhalb von ${radiusStr}`,
                    verdictEn: within
                        ? `YES — Within ${radiusStr}`
                        : `NO — Outside ${radiusStr}`,
                    privateDetailsDe: detailDe,
                    privateDetailsEn: detailEn,
                };
            }
            case "thermometer": {
                const dStart = await arcDistance(
                    turf.point([answered.data.lngA, answered.data.latA]),
                    turf.point([hiderCoords.longitude, hiderCoords.latitude]),
                    "kilometers",
                );
                const dEnd = await arcDistance(
                    turf.point([answered.data.lngB, answered.data.latB]),
                    turf.point([hiderCoords.longitude, hiderCoords.latitude]),
                    "kilometers",
                );
                const warmer = answered.data.warmer;
                return {
                    answeredQuestion: answered,
                    booleanResult: warmer,
                    verdictDe: warmer
                        ? "WÄRMER (näher am Zielpunkt)"
                        : "KÄLTER (weiter weg vom Zielpunkt)",
                    verdictEn: warmer
                        ? "WARMER (closer to end point)"
                        : "COLDER (further from end point)",
                    privateDetailsDe: `Start: ${formatDistanceMetric(dStart)} · Ziel: ${formatDistanceMetric(dEnd)}`,
                    privateDetailsEn: `Start: ${formatDistanceMetric(dStart)} · End: ${formatDistanceMetric(dEnd)}`,
                };
            }
            case "matching": {
                if (answered.data.type === "vienna-district") {
                    const seekerD = await findViennaDistrictAt(
                        answered.data.lat,
                        answered.data.lng,
                    );
                    const hiderD = await findViennaDistrictAt(
                        hiderCoords.latitude,
                        hiderCoords.longitude,
                    );
                    const same = answered.data.same;
                    return {
                        answeredQuestion: answered,
                        booleanResult: same,
                        verdictDe: same
                            ? "JA — Gleicher Wiener Bezirk"
                            : "NEIN — Anderer Wiener Bezirk",
                        verdictEn: same
                            ? "YES — Same Vienna District"
                            : "NO — Different Vienna District",
                        privateDetailsDe: `Sucher: ${seekerD?.fullName ?? "Außerhalb"} · Verstecker: ${hiderD?.fullName ?? "Außerhalb"}`,
                        privateDetailsEn: `Seeker: ${seekerD?.fullName ?? "Outside"} · Hider: ${hiderD?.fullName ?? "Outside"}`,
                    };
                }

                if (answered.data.type === "zone") {
                    const seekerZ = await findLocalAdminBoundary(
                        answered.data.lat,
                        answered.data.lng,
                        answered.data.cat.adminLevel,
                    );
                    const hiderZ = await findLocalAdminBoundary(
                        hiderCoords.latitude,
                        hiderCoords.longitude,
                        answered.data.cat.adminLevel,
                    );
                    const same = answered.data.same;
                    const sName =
                        seekerZ?.properties?.fullName ||
                        seekerZ?.properties?.name ||
                        "?";
                    const hName =
                        hiderZ?.properties?.fullName ||
                        hiderZ?.properties?.name ||
                        "?";
                    return {
                        answeredQuestion: answered,
                        booleanResult: same,
                        verdictDe: same
                            ? "JA — Gleiche Zone"
                            : "NEIN — Andere Zone",
                        verdictEn: same
                            ? "YES — Same Zone"
                            : "NO — Different Zone",
                        privateDetailsDe: `Sucher: ${sName} · Verstecker: ${hName}`,
                        privateDetailsEn: `Seeker: ${sName} · Hider: ${hName}`,
                    };
                }

                if (answered.data.type === "same-length-station") {
                    const cmp = answered.data.lengthComparison || "same";
                    let detailDe: string | undefined;
                    let detailEn: string | undefined;
                    if (
                        isPointInAustriaBbox(answered.data.lat, answered.data.lng) &&
                        isPointInAustriaBbox(
                            hiderCoords.latitude,
                            hiderCoords.longitude,
                        )
                    ) {
                        const sSt = (
                            await findNearestBundledStation(
                                answered.data.lat,
                                answered.data.lng,
                                "all",
                            )
                        )?.station;
                        const hSt =
                            hiderAnchorStation.get() ??
                            (
                                await findNearestBundledStation(
                                    hiderCoords.latitude,
                                    hiderCoords.longitude,
                                    "all",
                                )
                            )?.station;
                        if (sSt && hSt) {
                            detailDe = `Sucher: ${sSt.name} (${sSt.name.length} Z.) · Verstecker: ${hSt.name} (${hSt.name.length} Z.)`;
                            detailEn = `Seeker: ${sSt.name} (${sSt.name.length} ch) · Hider: ${hSt.name} (${hSt.name.length} ch)`;
                        }
                    }
                    return {
                        answeredQuestion: answered,
                        booleanResult: cmp === "same",
                        verdictDe:
                            cmp === "same"
                                ? "GLEICH lang"
                                : cmp === "shorter"
                                  ? "KÜRZER"
                                  : "LÄNGER",
                        verdictEn:
                            cmp === "same"
                                ? "SAME length"
                                : cmp === "shorter"
                                  ? "SHORTER"
                                  : "LONGER",
                        privateDetailsDe: detailDe,
                        privateDetailsEn: detailEn,
                    };
                }

                if (
                    answered.data.type === "same-train-line" ||
                    answered.data.type === "same-first-letter-station"
                ) {
                    const same = answered.data.same;
                    let detailDe: string | undefined;
                    let detailEn: string | undefined;
                    if (
                        isPointInAustriaBbox(answered.data.lat, answered.data.lng) &&
                        isPointInAustriaBbox(
                            hiderCoords.latitude,
                            hiderCoords.longitude,
                        )
                    ) {
                        const sSt = (
                            await findNearestBundledStation(
                                answered.data.lat,
                                answered.data.lng,
                                "all",
                            )
                        )?.station;
                        const hSt =
                            hiderAnchorStation.get() ??
                            (
                                await findNearestBundledStation(
                                    hiderCoords.latitude,
                                    hiderCoords.longitude,
                                    "all",
                                )
                            )?.station;
                        if (sSt && hSt) {
                            const sLines =
                                sSt.lines.length > 0
                                    ? ` [${sSt.lines.join(", ")}]`
                                    : "";
                            const hLines =
                                hSt.lines.length > 0
                                    ? ` [${hSt.lines.join(", ")}]`
                                    : "";
                            detailDe = `Sucher: ${sSt.name}${sLines} · Verstecker: ${hSt.name}${hLines}`;
                            detailEn = `Seeker: ${sSt.name}${sLines} · Hider: ${hSt.name}${hLines}`;
                        }
                    }
                    return {
                        answeredQuestion: answered,
                        booleanResult: same,
                        verdictDe: same ? "JA — Gleich" : "NEIN — Anders",
                        verdictEn: same ? "YES — Same" : "NO — Different",
                        privateDetailsDe: detailDe,
                        privateDetailsEn: detailEn,
                    };
                }

                const same = answered.data.same;
                return {
                    answeredQuestion: answered,
                    booleanResult: same,
                    verdictDe: same ? "JA — Gleich" : "NEIN — Anders",
                    verdictEn: same ? "YES — Same" : "NO — Different",
                };
            }
            case "measuring": {
                const closer = answered.data.hiderCloser;
                return {
                    answeredQuestion: answered,
                    booleanResult: closer,
                    verdictDe: closer
                        ? "JA — Verstecker ist näher"
                        : "NEIN — Sucher ist näher",
                    verdictEn: closer
                        ? "YES — Hider is closer"
                        : "NO — Seeker is closer",
                };
            }
            case "tentacles": {
                const loc = answered.data.location;
                if (loc === false) {
                    return {
                        answeredQuestion: answered,
                        booleanResult: false,
                        verdictDe: `NEIN — Außerhalb (${answered.data.radius} ${answered.data.unit})`,
                        verdictEn: `NO — Outside (${answered.data.radius} ${answered.data.unit})`,
                    };
                }
                const placeName = String(loc.properties?.name || "POI");
                return {
                    answeredQuestion: answered,
                    booleanResult: true,
                    verdictDe: `JA — Am nächsten: ${placeName}`,
                    verdictEn: `YES — Nearest: ${placeName}`,
                };
            }
            default:
                return {
                    answeredQuestion: answered,
                    verdictDe: "Ausgewertet",
                    verdictEn: "Evaluated",
                };
        }
    } finally {
        if (needsSwap) {
            hiderMode.set(prevHiderMode);
        }
    }
}
