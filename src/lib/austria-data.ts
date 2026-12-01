import * as turf from "@turf/turf";
import type {
    Feature,
    FeatureCollection,
    LineString,
    MultiLineString,
    MultiPolygon,
    Point,
    Polygon,
} from "geojson";

import type { OpenStreetMap } from "@/maps/api/types";
import type { Units } from "@/maps/schema";

export interface UBahnLineProps {
    line: "U1" | "U2" | "U3" | "U4" | "U6";
    color: string;
    operator: string;
}

export interface ViennaLineOverlayProps {
    lines: string;
    type: string;
    isWlb?: boolean;
}

export interface BundledStationProps {
    id: string;
    osmId?: string;
    name: string;
    lines: string[];
    operator: string;
    network?: string;
    railway?: string;
    kind: "ubahn" | "rail";
}

export interface HiderAnchorStation {
    id: string;
    name: string;
    lat: number;
    lng: number;
    lines: string[];
    operator: string;
    kind: "ubahn" | "rail";
}

export interface ViennaDistrictProps {
    number: number;
    name: string;
    fullName: string;
    adminLevel: 9;
    name_de: string;
    bez_str: string;
}

export interface AustriaRegionProps {
    iso: string;
    name: string;
    fullName: string;
    adminLevel: 4 | 6;
}

export type RegionPresetKey = "vienna" | "austria";

export interface RegionPresetConfig {
    key: RegionPresetKey;
    labelDe: string;
    labelEn: string;
    location: OpenStreetMap;
    defaultUnit: Units;
    hidingRadius: number;
    hidingRadiusUnits: Units;
    stationOptions: string[];
    defaultAdminLevel: 4 | 6 | 9;
    quickRadii: number[];
    defaultThermometerKm: number;
    center: [number, number];
    zoom: number;
}

export const VIENNA_LOCATION: OpenStreetMap = {
    type: "Feature",
    properties: {
        osm_type: "R",
        osm_id: 109166,
        osm_key: "place",
        osm_value: "city",
        type: "city",
        name: "Wien",
        state: "Wien",
        country: "Austria",
        countrycode: "AT",
        extent: [48.323, 16.182, 48.118, 16.578],
    },
    geometry: {
        type: "Point",
        coordinates: [48.2082, 16.3738],
    },
};

export const AUSTRIA_LOCATION: OpenStreetMap = {
    type: "Feature",
    properties: {
        osm_type: "R",
        osm_id: 16239,
        osm_key: "boundary",
        osm_value: "administrative",
        type: "country",
        name: "Österreich",
        country: "Austria",
        countrycode: "AT",
        extent: [49.021, 9.531, 46.372, 17.161],
    },
    geometry: {
        type: "Point",
        coordinates: [47.5162, 14.5501],
    },
};

export const AUSTRIA_PRESETS: Record<RegionPresetKey, RegionPresetConfig> = {
    vienna: {
        key: "vienna",
        labelDe: "Wien (Klein/Mittel)",
        labelEn: "Vienna (Small/Med)",
        location: VIENNA_LOCATION,
        defaultUnit: "kilometers",
        hidingRadius: 0.5,
        hidingRadiusUnits: "kilometers",
        stationOptions: ["[railway=station]", "[station=subway]"],
        defaultAdminLevel: 9,
        quickRadii: [0.25, 0.5, 1, 2, 5],
        defaultThermometerKm: 0.5,
        center: [48.2082, 16.3738],
        zoom: 12,
    },
    austria: {
        key: "austria",
        labelDe: "Österreich (Groß)",
        labelEn: "Austria (Large)",
        location: AUSTRIA_LOCATION,
        defaultUnit: "kilometers",
        hidingRadius: 1,
        hidingRadiusUnits: "kilometers",
        stationOptions: ["[railway=station]"],
        defaultAdminLevel: 4,
        quickRadii: [5, 10, 25, 50, 100],
        defaultThermometerKm: 5,
        center: [47.5162, 14.5501],
        zoom: 7,
    },
};

export function getAssetUrl(relPath: string): string {
    const cleanRel = relPath.replace(/^\/+/, "");
    let base = "/";
    try {
        base = import.meta.env?.BASE_URL || "/";
    } catch {
        base = "/";
    }
    const cleanBase = base.endsWith("/") ? base : `${base}/`;
    return `${cleanBase}${cleanRel}`;
}

let viennaCache: FeatureCollection<
    Polygon | MultiPolygon,
    ViennaDistrictProps
> | null = null;
let laenderCache: FeatureCollection<
    Polygon | MultiPolygon,
    AustriaRegionProps
> | null = null;
let bezirkeCache: FeatureCollection<
    Polygon | MultiPolygon,
    AustriaRegionProps
> | null = null;
const presetBoundaryCache: Partial<
    Record<RegionPresetKey, FeatureCollection<MultiPolygon>>
> = {};

export async function loadViennaBezirke(): Promise<
    FeatureCollection<Polygon | MultiPolygon, ViennaDistrictProps>
> {
    if (viennaCache) return viennaCache;
    const res = await fetch(getAssetUrl("data/vienna-bezirke.geojson"));
    if (!res.ok) {
        throw new Error(`Failed to load Vienna Bezirke (${res.status})`);
    }
    viennaCache = (await res.json()) as FeatureCollection<
        Polygon | MultiPolygon,
        ViennaDistrictProps
    >;
    return viennaCache;
}

export async function loadAustriaLaender(): Promise<
    FeatureCollection<Polygon | MultiPolygon, AustriaRegionProps>
> {
    if (laenderCache) return laenderCache;
    const res = await fetch(getAssetUrl("data/austria-laender.geojson"));
    if (!res.ok) {
        throw new Error(`Failed to load Austria Bundeslaender (${res.status})`);
    }
    laenderCache = (await res.json()) as FeatureCollection<
        Polygon | MultiPolygon,
        AustriaRegionProps
    >;
    return laenderCache;
}

export async function loadAustriaBezirke(): Promise<
    FeatureCollection<Polygon | MultiPolygon, AustriaRegionProps>
> {
    if (bezirkeCache) return bezirkeCache;
    const res = await fetch(getAssetUrl("data/austria-bezirke.geojson"));
    if (!res.ok) {
        throw new Error(`Failed to load Austria Bezirke (${res.status})`);
    }
    bezirkeCache = (await res.json()) as FeatureCollection<
        Polygon | MultiPolygon,
        AustriaRegionProps
    >;
    return bezirkeCache;
}

export async function loadPresetBoundary(
    preset: RegionPresetKey,
): Promise<FeatureCollection<MultiPolygon>> {
    if (presetBoundaryCache[preset]) {
        return structuredClone(presetBoundaryCache[preset]!);
    }
    const source =
        preset === "vienna"
            ? await loadViennaBezirke()
            : await loadAustriaLaender();

    const unioned =
        source.features.length === 1
            ? source.features[0]
            : turf.union(source as FeatureCollection<Polygon | MultiPolygon>);
    if (!unioned) {
        throw new Error(`Could not union boundary for preset ${preset}`);
    }
    const combined = turf.combine(
        turf.featureCollection([unioned as Feature<Polygon | MultiPolygon>]),
    ) as FeatureCollection<MultiPolygon>;
    presetBoundaryCache[preset] = combined;
    return structuredClone(combined);
}

export interface ViennaDistrictMatch {
    feature: Feature<Polygon | MultiPolygon, ViennaDistrictProps>;
    number: number;
    name: string;
    fullName: string;
}

export async function findViennaDistrictAt(
    lat: number,
    lng: number,
): Promise<ViennaDistrictMatch | null> {
    const fc = await loadViennaBezirke();
    const pt = turf.point([lng, lat]);
    for (const feature of fc.features) {
        if (turf.booleanPointInPolygon(pt, feature)) {
            return {
                feature,
                number: feature.properties.number,
                name: feature.properties.name,
                fullName: feature.properties.fullName,
            };
        }
    }
    return null;
}

export interface AustriaRegionMatch {
    feature: Feature<Polygon | MultiPolygon, AustriaRegionProps>;
    iso: string;
    name: string;
}

export async function findAustriaStateAt(
    lat: number,
    lng: number,
): Promise<AustriaRegionMatch | null> {
    const fc = await loadAustriaLaender();
    const pt = turf.point([lng, lat]);
    for (const feature of fc.features) {
        if (turf.booleanPointInPolygon(pt, feature)) {
            return {
                feature,
                iso: feature.properties.iso,
                name: feature.properties.name,
            };
        }
    }
    return null;
}

export async function findAustriaDistrictAt(
    lat: number,
    lng: number,
): Promise<AustriaRegionMatch | null> {
    const fc = await loadAustriaBezirke();
    const pt = turf.point([lng, lat]);
    for (const feature of fc.features) {
        if (turf.booleanPointInPolygon(pt, feature)) {
            return {
                feature,
                iso: feature.properties.iso,
                name: feature.properties.name,
            };
        }
    }
    return null;
}

export async function findLocalAdminBoundary(
    lat: number,
    lng: number,
    adminLevel: number,
): Promise<Feature<Polygon | MultiPolygon> | null> {
    if (adminLevel === 9) {
        const match = await findViennaDistrictAt(lat, lng);
        return match ? match.feature : null;
    }
    if (adminLevel === 4) {
        const match = await findAustriaStateAt(lat, lng);
        return match ? match.feature : null;
    }
    if (adminLevel === 6) {
        const match = await findAustriaDistrictAt(lat, lng);
        return match ? match.feature : null;
    }
    return null;
}

function extractDistrictLeadingLetter(rawName: string): string | null {
    const cleaned = rawName
        .replace(/^Wien\s*\d+\.,?\s*/i, "")
        .replace(/^\d+\.\s*/, "")
        .trim();
    if (!cleaned) return null;
    return cleaned[0].toLocaleUpperCase("de-AT");
}

export async function findLocalAdminBoundariesByLetter(
    lat: number,
    lng: number,
    adminLevel: number,
): Promise<Feature<Polygon | MultiPolygon> | null> {
    const origin = await findLocalAdminBoundary(lat, lng, adminLevel);
    if (!origin) return null;

    const originName = String(
        origin.properties?.name || origin.properties?.fullName || "",
    );
    const letter = extractDistrictLeadingLetter(originName);
    if (!letter) return null;

    const collection =
        adminLevel === 9
            ? await loadViennaBezirke()
            : adminLevel === 4
              ? await loadAustriaLaender()
              : adminLevel === 6
                ? await loadAustriaBezirke()
                : null;
    if (!collection) return null;

    const matching = collection.features.filter((f) => {
        const n = String(f.properties?.name || "");
        return extractDistrictLeadingLetter(n) === letter;
    });
    if (matching.length === 0) return null;
    if (matching.length === 1) return matching[0];

    const unioned = turf.union(
        turf.featureCollection(matching as Feature<Polygon | MultiPolygon>[]),
    );
    return unioned || matching[0];
}

export async function getLocationBadgeAt(
    lat: number,
    lng: number,
): Promise<string | null> {
    const vienna = await findViennaDistrictAt(lat, lng);
    if (vienna) return vienna.fullName;
    const bezirk = await findAustriaDistrictAt(lat, lng);
    if (bezirk) return bezirk.name;
    const state = await findAustriaStateAt(lat, lng);
    if (state) return state.name;
    return null;
}

let ubahnLinesCache: FeatureCollection<
    LineString | MultiLineString,
    UBahnLineProps
> | null = null;
let tramLinesCache: FeatureCollection<
    LineString | MultiLineString,
    ViennaLineOverlayProps
> | null = null;
let sbahnLinesCache: FeatureCollection<
    LineString | MultiLineString,
    ViennaLineOverlayProps
> | null = null;
let ubahnStationsCache: FeatureCollection<Point, BundledStationProps> | null =
    null;
let austriaRailCache: FeatureCollection<Point, BundledStationProps> | null =
    null;

export function isPointInAustriaBbox(lat: number, lng: number): boolean {
    return lat >= 46.35 && lat <= 49.05 && lng >= 9.5 && lng <= 17.2;
}

export async function loadViennaUBahnLines(): Promise<
    FeatureCollection<LineString | MultiLineString, UBahnLineProps>
> {
    if (ubahnLinesCache) return ubahnLinesCache;
    const res = await fetch(getAssetUrl("data/vienna-ubahn-lines.geojson"));
    if (!res.ok) {
        throw new Error(`Failed to load Vienna U-Bahn lines (${res.status})`);
    }
    ubahnLinesCache = (await res.json()) as FeatureCollection<
        LineString | MultiLineString,
        UBahnLineProps
    >;
    return ubahnLinesCache;
}

export async function loadViennaTramLines(): Promise<
    FeatureCollection<LineString | MultiLineString, ViennaLineOverlayProps>
> {
    if (tramLinesCache) return tramLinesCache;
    const res = await fetch(getAssetUrl("data/vienna-tram-lines.geojson"));
    if (!res.ok) {
        throw new Error(`Failed to load Vienna tram lines (${res.status})`);
    }
    tramLinesCache = (await res.json()) as FeatureCollection<
        LineString | MultiLineString,
        ViennaLineOverlayProps
    >;
    return tramLinesCache;
}

export async function loadViennaSBahnLines(): Promise<
    FeatureCollection<LineString | MultiLineString, ViennaLineOverlayProps>
> {
    if (sbahnLinesCache) return sbahnLinesCache;
    const res = await fetch(getAssetUrl("data/vienna-sbahn-lines.geojson"));
    if (!res.ok) {
        throw new Error(`Failed to load Vienna S-Bahn lines (${res.status})`);
    }
    sbahnLinesCache = (await res.json()) as FeatureCollection<
        LineString | MultiLineString,
        ViennaLineOverlayProps
    >;
    return sbahnLinesCache;
}

export async function loadViennaUBahnStations(): Promise<
    FeatureCollection<Point, BundledStationProps>
> {
    if (ubahnStationsCache) return ubahnStationsCache;
    const res = await fetch(getAssetUrl("data/vienna-ubahn-stations.geojson"));
    if (!res.ok) {
        throw new Error(`Failed to load Vienna U-Bahn stations (${res.status})`);
    }
    ubahnStationsCache = (await res.json()) as FeatureCollection<
        Point,
        BundledStationProps
    >;
    return ubahnStationsCache;
}

export async function loadAustriaRailStations(): Promise<
    FeatureCollection<Point, BundledStationProps>
> {
    if (austriaRailCache) return austriaRailCache;
    const res = await fetch(getAssetUrl("data/austria-rail-stations.geojson"));
    if (!res.ok) {
        throw new Error(
            `Failed to load Austria rail stations (${res.status})`,
        );
    }
    austriaRailCache = (await res.json()) as FeatureCollection<
        Point,
        BundledStationProps
    >;
    return austriaRailCache;
}

function featureToAnchorStation(
    f: Feature<Point, BundledStationProps>,
): HiderAnchorStation {
    return {
        id: f.properties.id,
        name: f.properties.name,
        lat: f.geometry.coordinates[1],
        lng: f.geometry.coordinates[0],
        lines: Array.isArray(f.properties.lines) ? f.properties.lines : [],
        operator: f.properties.operator || "ÖBB",
        kind: f.properties.kind,
    };
}

export async function loadBundledStationsForPreset(
    preset: RegionPresetKey | "custom",
): Promise<FeatureCollection<Point, BundledStationProps>> {
    const ubahn = await loadViennaUBahnStations().catch(
        () =>
            ({
                type: "FeatureCollection",
                features: [],
            }) as FeatureCollection<Point, BundledStationProps>,
    );
    const rail = await loadAustriaRailStations().catch(
        () =>
            ({
                type: "FeatureCollection",
                features: [],
            }) as FeatureCollection<Point, BundledStationProps>,
    );

    if (preset === "vienna") {
        const viennaRail = rail.features.filter((f) => {
            const [lng, lat] = f.geometry.coordinates;
            return lat >= 48.1 && lat <= 48.34 && lng >= 16.16 && lng <= 16.59;
        });
        return {
            type: "FeatureCollection",
            features: [...ubahn.features, ...viennaRail],
        };
    }

    return {
        type: "FeatureCollection",
        features: [...ubahn.features, ...rail.features],
    };
}

export async function findNearestBundledStation(
    lat: number,
    lng: number,
    scope: "ubahn" | "rail" | "all" = "all",
): Promise<{ station: HiderAnchorStation; distanceKm: number } | null> {
    const features: Feature<Point, BundledStationProps>[] = [];
    if (scope === "ubahn" || scope === "all") {
        const u = await loadViennaUBahnStations().catch(() => null);
        if (u) features.push(...u.features);
    }
    if (scope === "rail" || scope === "all") {
        const r = await loadAustriaRailStations().catch(() => null);
        if (r) features.push(...r.features);
    }
    if (features.length === 0) return null;

    const origin = turf.point([lng, lat]);
    const fc = turf.featureCollection(features);
    const nearest = turf.nearestPoint(origin, fc) as Feature<
        Point,
        BundledStationProps
    >;
    const distanceKm = turf.distance(origin, nearest, { units: "kilometers" });
    return {
        station: featureToAnchorStation(nearest),
        distanceKm,
    };
}

export async function searchBundledStations(
    query: string,
    preset: RegionPresetKey | "custom",
    limit = 10,
): Promise<HiderAnchorStation[]> {
    const fc = await loadBundledStationsForPreset(preset);
    const q = query.trim().toLocaleLowerCase("de-AT");
    const list = fc.features.map(featureToAnchorStation);
    const filtered = q
        ? list.filter(
              (s) =>
                  s.name.toLocaleLowerCase("de-AT").includes(q) ||
                  s.lines.some((l) => l.toLowerCase().includes(q)),
          )
        : list;
    return filtered.slice(0, limit);
}

export function stationsShareTransitLine(
    a: Pick<HiderAnchorStation, "name" | "lines">,
    b: Pick<HiderAnchorStation, "name" | "lines">,
): { shared: boolean; commonLines: string[]; known: boolean } {
    if (
        a.name.trim().toLocaleLowerCase("de-AT") ===
        b.name.trim().toLocaleLowerCase("de-AT")
    ) {
        return {
            shared: true,
            commonLines: a.lines.length > 0 ? a.lines : b.lines,
            known: true,
        };
    }
    if (a.lines.length === 0 || b.lines.length === 0) {
        return { shared: false, commonLines: [], known: false };
    }
    const setB = new Set(b.lines.map((l) => l.trim().toUpperCase()));
    const commonLines = a.lines.filter((l) => setB.has(l.trim().toUpperCase()));
    return {
        shared: commonLines.length > 0,
        commonLines,
        known: true,
    };
}
