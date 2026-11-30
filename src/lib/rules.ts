export type GameSize = "small" | "medium" | "large";

export type QuestionCategory =
    | "matching"
    | "measuring"
    | "radar"
    | "thermometer"
    | "photo"
    | "tentacles";

export interface GameSizeRuleConfig {
    size: GameSize;
    shortLabel: "S" | "M" | "L";
    labelDe: string;
    labelEn: string;
    hidingPeriodMin: number;
    hidingZoneRadiusMeters: number;
    photoTimeLimitMin: number;
    standardTimeLimitMin: number;
    tentaclesAllowed: boolean;
    moveMinutes: number;
    thermometerKm: number[];
    timeBonusMinutes: [number, number, number, number, number];
    categoriesCount: number;
    stationsHintDe: string;
    stationsHintEn: string;
}

export const GAME_SIZE_CONFIG: Record<GameSize, GameSizeRuleConfig> = {
    small: {
        size: "small",
        shortLabel: "S",
        labelDe: "Klein (S)",
        labelEn: "Small (S)",
        hidingPeriodMin: 30,
        hidingZoneRadiusMeters: 500,
        photoTimeLimitMin: 10,
        standardTimeLimitMin: 5,
        tentaclesAllowed: false,
        moveMinutes: 10,
        thermometerKm: [1, 5],
        timeBonusMinutes: [2, 4, 6, 8, 12],
        categoriesCount: 5,
        stationsHintDe: "30–100 Stationen · 25–250 km² · 4–8 Std.",
        stationsHintEn: "30–100 stations · 25–250 km² · 4–8 hrs",
    },
    medium: {
        size: "medium",
        shortLabel: "M",
        labelDe: "Mittel (M)",
        labelEn: "Medium (M)",
        hidingPeriodMin: 60,
        hidingZoneRadiusMeters: 500,
        photoTimeLimitMin: 10,
        standardTimeLimitMin: 5,
        tentaclesAllowed: true,
        moveMinutes: 20,
        thermometerKm: [1, 5, 15],
        timeBonusMinutes: [3, 6, 9, 12, 18],
        categoriesCount: 6,
        stationsHintDe: "100–500 Stationen · 250–2.500 km² · ~1 Tag",
        stationsHintEn: "100–500 stations · 250–2,500 km² · ~1 day",
    },
    large: {
        size: "large",
        shortLabel: "L",
        labelDe: "Groß (L)",
        labelEn: "Large (L)",
        hidingPeriodMin: 180,
        hidingZoneRadiusMeters: 1000,
        photoTimeLimitMin: 20,
        standardTimeLimitMin: 5,
        tentaclesAllowed: true,
        moveMinutes: 60,
        thermometerKm: [1, 5, 15, 75],
        timeBonusMinutes: [5, 10, 15, 20, 30],
        categoriesCount: 6,
        stationsHintDe: "500+ Stationen · 2.500+ km² · 2–4 Tage",
        stationsHintEn: "500+ stations · 2,500+ km² · 2–4 days",
    },
};

export interface CategoryRuleConfig {
    id: QuestionCategory;
    labelDe: string;
    labelEn: string;
    draw: number;
    keep: number;
    timeLimitMinSmallMed: number;
    timeLimitMinLarge: number;
    minSize: GameSize;
    colorClass: string;
    badgeBg: string;
    formatDe: string;
    formatEn: string;
}

export const QUESTION_CATEGORIES: Record<
    QuestionCategory,
    CategoryRuleConfig
> = {
    matching: {
        id: "matching",
        labelDe: "Matching",
        labelEn: "Matching",
        draw: 3,
        keep: 1,
        timeLimitMinSmallMed: 5,
        timeLimitMinLarge: 5,
        minSize: "small",
        colorClass: "text-blue-400",
        badgeBg: "bg-blue-600",
        formatDe: "„Ist dein nächstes ____ dasselbe wie meines?“ (Ja / Nein)",
        formatEn: '"Is your nearest ____ the same as mine?" (Yes / No)',
    },
    measuring: {
        id: "measuring",
        labelDe: "Measuring",
        labelEn: "Measuring",
        draw: 3,
        keep: 1,
        timeLimitMinSmallMed: 5,
        timeLimitMinLarge: 5,
        minSize: "small",
        colorClass: "text-emerald-400",
        badgeBg: "bg-emerald-600",
        formatDe:
            "„Bist du im Vergleich zu mir näher an oder weiter weg von ____?“",
        formatEn:
            '"Compared to me, are you closer to or further from ____?"',
    },
    radar: {
        id: "radar",
        labelDe: "Radar",
        labelEn: "Radar",
        draw: 2,
        keep: 1,
        timeLimitMinSmallMed: 5,
        timeLimitMinLarge: 5,
        minSize: "small",
        colorClass: "text-rose-400",
        badgeBg: "bg-rose-600",
        formatDe: "„Bist du innerhalb von ____ von mir?“ (Ja / Nein)",
        formatEn: '"Are you within ____ of me?" (Yes / No)',
    },
    thermometer: {
        id: "thermometer",
        labelDe: "Thermometer",
        labelEn: "Thermometer",
        draw: 2,
        keep: 1,
        timeLimitMinSmallMed: 5,
        timeLimitMinLarge: 5,
        minSize: "small",
        colorClass: "text-amber-400",
        badgeBg: "bg-amber-600",
        formatDe:
            "„Nach ____ Luftlinie: Bin ich wärmer oder kälter?“ (Wärmer / Kälter)",
        formatEn:
            '"After traveling ____, am I hotter or colder?" (Hotter / Colder)',
    },
    photo: {
        id: "photo",
        labelDe: "Foto",
        labelEn: "Photo",
        draw: 1,
        keep: 1,
        timeLimitMinSmallMed: 10,
        timeLimitMinLarge: 20,
        minSize: "small",
        colorClass: "text-purple-400",
        badgeBg: "bg-purple-600",
        formatDe:
            "„Schick mir ein Foto von ____.“ (Normales Seitenverhältnis, kein Street View)",
        formatEn:
            '"Send me a photo of ____." (Normal aspect ratio, no Street View)',
    },
    tentacles: {
        id: "tentacles",
        labelDe: "Tentakel",
        labelEn: "Tentacles",
        draw: 4,
        keep: 2,
        timeLimitMinSmallMed: 5,
        timeLimitMinLarge: 5,
        minSize: "medium",
        colorClass: "text-cyan-400",
        badgeBg: "bg-cyan-600",
        formatDe:
            "„Welchem ____ innerhalb von ____ km bist du am nächsten?“",
        formatEn:
            '"Within ____ km of me, which ____ are you nearest to?"',
    },
};

export interface OfficialQuestionSpec {
    catalogId: string;
    category: QuestionCategory;
    minSize: GameSize;
    titleDe: string;
    titleEn: string;
    subGroupDe: string;
    subGroupEn: string;
    ruleNoteDe?: string;
    ruleNoteEn?: string;
    /** Map engine auto-wiring info when supported automatically on the map */
    mapKind?:
        | { id: "matching"; type: string; adminLevel?: 4 | 6 | 8 | 9 }
        | { id: "measuring"; type: string; adminLevel?: 4 | 6 }
        | { id: "radar"; radiusKm: number; custom?: boolean }
        | { id: "thermometer"; distanceKm: number }
        | { id: "tentacles"; locationType: string; radiusKm: number }
        | { id: "photo"; photoKey: string };
    /** Non-official local Austria/Vienna extra */
    austriaExtra?: boolean;
}

const SIZE_RANK: Record<GameSize, number> = {
    small: 0,
    medium: 1,
    large: 2,
};

export function isQuestionAvailableForSize(
    q: OfficialQuestionSpec,
    size: GameSize,
): boolean {
    return SIZE_RANK[size] >= SIZE_RANK[q.minSize];
}

export const OFFICIAL_QUESTIONS: OfficialQuestionSpec[] = [
    // ======================== MATCHING (20 Official) ========================
    {
        catalogId: "match-airport",
        category: "matching",
        minSize: "small",
        titleDe: "Nächster Verkehrsflughafen",
        titleEn: "Commercial Airport",
        subGroupDe: "Verkehr",
        subGroupEn: "Transit",
        ruleNoteDe:
            "Zählt als Verkehrsflughafen, wenn Flüge auf Google Flights buchbar sind. Flughäfen außerhalb der Kartengrenzen werden ignoriert (Null-Antwort zählt trotzdem).",
        ruleNoteEn:
            "Commercial if flights appear on Google Flights. Airports outside map borders don't exist (null answers still draw cards).",
        mapKind: { id: "matching", type: "airport" },
    },
    {
        catalogId: "match-transit-line",
        category: "matching",
        minSize: "small",
        titleDe: "Selbe Öffi-Linie (Sucher müssen fahren!)",
        titleEn: "Transit Line (Seekers must be moving)",
        subGroupDe: "Verkehr",
        subGroupEn: "Transit",
        ruleNoteDe:
            "Sucher müssen während der Frage in einem fahrenden Öffi sitzen. Ja nur, wenn diese Linie auch an der Station des Versteckers hält (Expresszüge ohne Halt = Nein).",
        ruleNoteEn:
            "Seekers must be riding moving transit. Yes only if this vehicle will stop at the hider's station (express skipping it = No).",
        mapKind: { id: "matching", type: "same-train-line" },
    },
    {
        catalogId: "match-station-length",
        category: "matching",
        minSize: "small",
        titleDe: "Länge des Stationsnamens",
        titleEn: "Station Name's Length",
        subGroupDe: "Verkehr",
        subGroupEn: "Transit",
        ruleNoteDe:
            "Anzahl aller Zeichen inkl. Leerzeichen und Bindestriche wie in der Karten-App angezeigt.",
        ruleNoteEn:
            "Total characters including hyphens and spaces as shown in your mapping app.",
        mapKind: { id: "matching", type: "same-length-station" },
    },
    {
        catalogId: "match-street-path",
        category: "matching",
        minSize: "small",
        titleDe: "Selbe Straße / Weg",
        titleEn: "Street or Path",
        subGroupDe: "Verkehr",
        subGroupEn: "Transit",
        ruleNoteDe:
            "Eine Straße endet, sobald sie einen anderen Namen bekommt (inkl. Ost/West). Namenlose Wege enden an Kreuzungen.",
        ruleNoteEn:
            "Ends when the name changes (even East/West). Unnamed paths end at intersections.",
    },
    {
        catalogId: "match-admin-1",
        category: "matching",
        minSize: "small",
        titleDe: "1. Verwaltungsebene (Bundesland)",
        titleEn: "1st Admin Division (Bundesland / State)",
        subGroupDe: "Verwaltung",
        subGroupEn: "Admin Divisions",
        ruleNoteDe: "In Österreich: Bundesland (OSM Level 4).",
        ruleNoteEn: "In Austria: Bundesland / State (OSM Level 4).",
        mapKind: { id: "matching", type: "zone", adminLevel: 4 },
    },
    {
        catalogId: "match-admin-2",
        category: "matching",
        minSize: "small",
        titleDe: "2. Verwaltungsebene (Politischer Bezirk)",
        titleEn: "2nd Admin Division (Politischer Bezirk)",
        subGroupDe: "Verwaltung",
        subGroupEn: "Admin Divisions",
        ruleNoteDe: "In Österreich: Politischer Bezirk / Statutarstadt (OSM Level 6).",
        ruleNoteEn: "In Austria: Political District (OSM Level 6).",
        mapKind: { id: "matching", type: "zone", adminLevel: 6 },
    },
    {
        catalogId: "match-admin-3",
        category: "matching",
        minSize: "small",
        titleDe: "3. Verwaltungsebene (Gemeinde)",
        titleEn: "3rd Admin Division (Municipality / Gemeinde)",
        subGroupDe: "Verwaltung",
        subGroupEn: "Admin Divisions",
        ruleNoteDe: "In Österreich: Gemeinde (OSM Level 8).",
        ruleNoteEn: "In Austria: Municipality / Gemeinde (OSM Level 8).",
        mapKind: { id: "matching", type: "zone", adminLevel: 8 },
    },
    {
        catalogId: "match-admin-4",
        category: "matching",
        minSize: "small",
        titleDe: "4. Verwaltungsebene (Wiener Gemeindebezirk)",
        titleEn: "4th Admin Division (Vienna District / Bezirk)",
        subGroupDe: "Verwaltung",
        subGroupEn: "Admin Divisions",
        ruleNoteDe:
            "In Wien: 1.–23. Gemeindebezirk (offline gebündelt via Stadt Wien OGD).",
        ruleNoteEn:
            "In Vienna: 1st–23rd Gemeindebezirk (bundled offline from Stadt Wien OGD).",
        mapKind: { id: "matching", type: "vienna-district" },
    },
    {
        catalogId: "match-mountain",
        category: "matching",
        minSize: "small",
        titleDe: "Nächster Berg",
        titleEn: "Nearest Mountain",
        subGroupDe: "Natur",
        subGroupEn: "Natural",
        ruleNoteDe: "Gemessen zum Karten-Symbol; in Google Maps mind. 5 Bewertungen.",
        ruleNoteEn: "Measure to map icon; 5+ Google reviews if using Google Maps.",
        mapKind: { id: "matching", type: "peak-full" },
    },
    {
        catalogId: "match-landmass",
        category: "matching",
        minSize: "small",
        titleDe: "Selbe Landmasse (nicht durch Wasser getrennt)",
        titleEn: "Same Landmass",
        subGroupDe: "Natur",
        subGroupEn: "Natural",
        ruleNoteDe:
            "Zusammenhängendes Land ohne trennenden Wasserweg (z.B. Donauinsel vs. Festland vorab klären).",
        ruleNoteEn:
            "Contiguous land unbroken by waterway. Agree on local edge cases (e.g., Donauinsel) beforehand.",
    },
    {
        catalogId: "match-park",
        category: "matching",
        minSize: "small",
        titleDe: "Nächster Park",
        titleEn: "Nearest Park",
        subGroupDe: "Natur",
        subGroupEn: "Natural",
        ruleNoteDe:
            "Entfernung zählt immer zum Karten-Pin des Parks, auch wenn man in einem großen Park steht.",
        ruleNoteEn:
            "Always measure to the park's map icon, even if inside a large park.",
        mapKind: { id: "matching", type: "park-full" },
    },
    {
        catalogId: "match-amusement-park",
        category: "matching",
        minSize: "small",
        titleDe: "Nächster Freizeitpark",
        titleEn: "Nearest Amusement Park",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        mapKind: { id: "matching", type: "theme_park-full" },
    },
    {
        catalogId: "match-zoo",
        category: "matching",
        minSize: "small",
        titleDe: "Nächster Zoo",
        titleEn: "Nearest Zoo",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        mapKind: { id: "matching", type: "zoo-full" },
    },
    {
        catalogId: "match-aquarium",
        category: "matching",
        minSize: "small",
        titleDe: "Nächstes Aquarium",
        titleEn: "Nearest Aquarium",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        mapKind: { id: "matching", type: "aquarium-full" },
    },
    {
        catalogId: "match-golf",
        category: "matching",
        minSize: "small",
        titleDe: "Nächster Golfplatz",
        titleEn: "Nearest Golf Course",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        ruleNoteDe: "Nur Outdoor-Golfplätze (kein Minigolf, keine Driving Range).",
        ruleNoteEn: "Outdoor golf courses only (no minigolf or driving ranges).",
        mapKind: { id: "matching", type: "golf_course-full" },
    },
    {
        catalogId: "match-museum",
        category: "matching",
        minSize: "small",
        titleDe: "Nächstes Museum",
        titleEn: "Nearest Museum",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        mapKind: { id: "matching", type: "museum-full" },
    },
    {
        catalogId: "match-cinema",
        category: "matching",
        minSize: "small",
        titleDe: "Nächstes Kino",
        titleEn: "Nearest Movie Theater",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        mapKind: { id: "matching", type: "cinema-full" },
    },
    {
        catalogId: "match-hospital",
        category: "matching",
        minSize: "small",
        titleDe: "Nächstes Krankenhaus",
        titleEn: "Nearest Hospital",
        subGroupDe: "Öffentlich",
        subGroupEn: "Public Utilities",
        mapKind: { id: "matching", type: "hospital-full" },
    },
    {
        catalogId: "match-library",
        category: "matching",
        minSize: "small",
        titleDe: "Nächste Bibliothek",
        titleEn: "Nearest Library",
        subGroupDe: "Öffentlich",
        subGroupEn: "Public Utilities",
        mapKind: { id: "matching", type: "library-full" },
    },
    {
        catalogId: "match-consulate",
        category: "matching",
        minSize: "small",
        titleDe: "Nächstes Konsulat",
        titleEn: "Nearest Foreign Consulate",
        subGroupDe: "Öffentlich",
        subGroupEn: "Public Utilities",
        ruleNoteDe: "Ohne Honorarkonsulate.",
        ruleNoteEn: "Exclude honorary consulates.",
        mapKind: { id: "matching", type: "consulate-full" },
    },

    // ======================== MEASURING (20 Official) ========================
    {
        catalogId: "meas-airport",
        category: "measuring",
        minSize: "small",
        titleDe: "Verkehrsflughafen",
        titleEn: "Commercial Airport",
        subGroupDe: "Verkehr",
        subGroupEn: "Transit",
        mapKind: { id: "measuring", type: "airport" },
    },
    {
        catalogId: "meas-highspeed",
        category: "measuring",
        minSize: "small",
        titleDe: "Hochgeschwindigkeitsstrecke (200/250 km/h)",
        titleEn: "High-Speed Train Line (200/250 km/h)",
        subGroupDe: "Verkehr",
        subGroupEn: "Transit",
        ruleNoteDe:
            "EU-Definition: mind. 250 km/h auf Neubaustrecken bzw. ~200 km/h auf ausgebauten Strecken (z.B. Westbahn).",
        ruleNoteEn:
            "EU definition: ≥250 km/h on new high-speed lines or ~200 km/h on upgraded lines.",
        mapKind: { id: "measuring", type: "highspeed-measure-shinkansen" },
    },
    {
        catalogId: "meas-rail",
        category: "measuring",
        minSize: "small",
        titleDe: "Bahnstation (inkl. U-Bahn/S-Bahn)",
        titleEn: "Rail Station (incl. Metro/S-Bahn)",
        subGroupDe: "Verkehr",
        subGroupEn: "Transit",
        mapKind: { id: "measuring", type: "rail-measure" },
    },
    {
        catalogId: "meas-intl-border",
        category: "measuring",
        minSize: "small",
        titleDe: "Staatsgrenze",
        titleEn: "International Border",
        subGroupDe: "Grenzen",
        subGroupEn: "Borders",
        ruleNoteDe: "Enklaven zählen!",
        ruleNoteEn: "Enclaves count!",
    },
    {
        catalogId: "meas-admin1-border",
        category: "measuring",
        minSize: "small",
        titleDe: "Grenze 1. Verwaltungsebene (Bundesland)",
        titleEn: "1st Admin Division Border (State)",
        subGroupDe: "Grenzen",
        subGroupEn: "Borders",
        mapKind: { id: "measuring", type: "admin-measure", adminLevel: 4 },
    },
    {
        catalogId: "meas-admin2-border",
        category: "measuring",
        minSize: "small",
        titleDe: "Grenze 2. Verwaltungsebene (Bezirk)",
        titleEn: "2nd Admin Division Border (District)",
        subGroupDe: "Grenzen",
        subGroupEn: "Borders",
        mapKind: { id: "measuring", type: "admin-measure", adminLevel: 6 },
    },
    {
        catalogId: "meas-sea-level",
        category: "measuring",
        minSize: "small",
        titleDe: "Seehöhe (Höhenmeter)",
        titleEn: "Sea Level (Altitude)",
        subGroupDe: "Natur",
        subGroupEn: "Natural",
        ruleNoteDe: "Gemessen per Handy-Kompass / Höhenmesser.",
        ruleNoteEn: "Measured via phone compass/altimeter app.",
    },
    {
        catalogId: "meas-water",
        category: "measuring",
        minSize: "small",
        titleDe: "Benanntes Gewässer (kein Pool)",
        titleEn: "Body of Water (excl. pools)",
        subGroupDe: "Natur",
        subGroupEn: "Natural",
        ruleNoteDe: "Jedes benannte Gewässer auf der Karte (z.B. Donau, Alte Donau, Wienfluss), keine Pools.",
        ruleNoteEn: "Any named body of water on the map, excluding pools.",
    },
    {
        catalogId: "meas-coastline",
        category: "measuring",
        minSize: "small",
        titleDe: "Küstenlinie (≥2 km breiter Zugang)",
        titleEn: "Coastline (≥2 km waterway)",
        subGroupDe: "Natur",
        subGroupEn: "Natural",
        ruleNoteDe:
            "In Binnenländern wie Österreich meist ohne Treffer (Null-Antwort zählt!).",
        ruleNoteEn:
            "In landlocked Austria, usually outside map borders (null answer still counts).",
        mapKind: { id: "measuring", type: "coastline" },
    },
    {
        catalogId: "meas-mountain",
        category: "measuring",
        minSize: "small",
        titleDe: "Berg",
        titleEn: "Mountain",
        subGroupDe: "Natur",
        subGroupEn: "Natural",
        mapKind: { id: "measuring", type: "peak-full" },
    },
    {
        catalogId: "meas-park",
        category: "measuring",
        minSize: "small",
        titleDe: "Park",
        titleEn: "Park",
        subGroupDe: "Natur",
        subGroupEn: "Natural",
        mapKind: { id: "measuring", type: "park-full" },
    },
    {
        catalogId: "meas-amusement-park",
        category: "measuring",
        minSize: "small",
        titleDe: "Freizeitpark",
        titleEn: "Amusement Park",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        mapKind: { id: "measuring", type: "theme_park-full" },
    },
    {
        catalogId: "meas-zoo",
        category: "measuring",
        minSize: "small",
        titleDe: "Zoo",
        titleEn: "Zoo",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        mapKind: { id: "measuring", type: "zoo-full" },
    },
    {
        catalogId: "meas-aquarium",
        category: "measuring",
        minSize: "small",
        titleDe: "Aquarium",
        titleEn: "Aquarium",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        mapKind: { id: "measuring", type: "aquarium-full" },
    },
    {
        catalogId: "meas-golf",
        category: "measuring",
        minSize: "small",
        titleDe: "Golfplatz",
        titleEn: "Golf Course",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        mapKind: { id: "measuring", type: "golf_course-full" },
    },
    {
        catalogId: "meas-museum",
        category: "measuring",
        minSize: "small",
        titleDe: "Museum",
        titleEn: "Museum",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        mapKind: { id: "measuring", type: "museum-full" },
    },
    {
        catalogId: "meas-cinema",
        category: "measuring",
        minSize: "small",
        titleDe: "Kino",
        titleEn: "Movie Theater",
        subGroupDe: "POIs",
        subGroupEn: "Places of Interest",
        mapKind: { id: "measuring", type: "cinema-full" },
    },
    {
        catalogId: "meas-hospital",
        category: "measuring",
        minSize: "small",
        titleDe: "Krankenhaus",
        titleEn: "Hospital",
        subGroupDe: "Öffentlich",
        subGroupEn: "Public Utilities",
        mapKind: { id: "measuring", type: "hospital-full" },
    },
    {
        catalogId: "meas-library",
        category: "measuring",
        minSize: "small",
        titleDe: "Bibliothek",
        titleEn: "Library",
        subGroupDe: "Öffentlich",
        subGroupEn: "Public Utilities",
        mapKind: { id: "measuring", type: "library-full" },
    },
    {
        catalogId: "meas-consulate",
        category: "measuring",
        minSize: "small",
        titleDe: "Konsulat",
        titleEn: "Foreign Consulate",
        subGroupDe: "Öffentlich",
        subGroupEn: "Public Utilities",
        mapKind: { id: "measuring", type: "consulate-full" },
    },

    // ======================== RADARS (10 Official Metric) ========================
    ...[0.5, 1, 2, 5, 10, 15, 40, 80, 160].map(
        (km): OfficialQuestionSpec => ({
            catalogId: `radar-${km === 0.5 ? "500m" : `${km}km`}`,
            category: "radar",
            minSize: "small",
            titleDe: km < 1 ? `Radar ${km * 1000} m` : `Radar ${km} km`,
            titleEn: km < 1 ? `Radar ${km * 1000} m` : `Radar ${km} km`,
            subGroupDe: "Metrisch",
            subGroupEn: "Metric",
            ruleNoteDe:
                "Fragt nach der aktuellen Position des Versteckers (nicht nach seiner Hiding-Zone).",
            ruleNoteEn:
                "Checks the hider's current location, not whether their hiding zone overlaps.",
            mapKind: { id: "radar", radiusKm: km },
        }),
    ),
    {
        catalogId: "radar-choose",
        category: "radar",
        minSize: "small",
        titleDe: "Radar (Freie Distanz wählen)",
        titleEn: "Radar (Choose any distance)",
        subGroupDe: "Metrisch",
        subGroupEn: "Metric",
        mapKind: { id: "radar", radiusKm: 3, custom: true },
    },

    // ======================== THERMOMETERS (4 Official Metric) ========================
    {
        catalogId: "thermo-1km",
        category: "thermometer",
        minSize: "small",
        titleDe: "Thermometer 1 km",
        titleEn: "Thermometer 1 km",
        subGroupDe: "Klein / Mittel / Groß",
        subGroupEn: "Small / Medium / Large",
        ruleNoteDe:
            "Startpunkt senden, mind. 1 km Luftlinie reisen, Endpunkt senden.",
        ruleNoteEn:
            "Send start point, travel ≥1 km crow-flies, send end point.",
        mapKind: { id: "thermometer", distanceKm: 1 },
    },
    {
        catalogId: "thermo-5km",
        category: "thermometer",
        minSize: "small",
        titleDe: "Thermometer 5 km",
        titleEn: "Thermometer 5 km",
        subGroupDe: "Klein / Mittel / Groß",
        subGroupEn: "Small / Medium / Large",
        mapKind: { id: "thermometer", distanceKm: 5 },
    },
    {
        catalogId: "thermo-15km",
        category: "thermometer",
        minSize: "medium",
        titleDe: "Thermometer 15 km",
        titleEn: "Thermometer 15 km",
        subGroupDe: "Mittel / Groß",
        subGroupEn: "Medium / Large",
        mapKind: { id: "thermometer", distanceKm: 15 },
    },
    {
        catalogId: "thermo-75km",
        category: "thermometer",
        minSize: "large",
        titleDe: "Thermometer 75 km",
        titleEn: "Thermometer 75 km",
        subGroupDe: "Groß",
        subGroupEn: "Large",
        mapKind: { id: "thermometer", distanceKm: 75 },
    },

    // ======================== PHOTOS (18 Official Metric) ========================
    {
        catalogId: "photo-station-building",
        category: "photo",
        minSize: "small",
        titleDe: "Beliebiges Gebäude von Station sichtbar",
        titleEn: "Any Building Visible from Transit Station",
        subGroupDe: "Klein (S)",
        subGroupEn: "Small (S)",
        ruleNoteDe:
            "Direkt vor einem Stationseingang stehen; Dach & beide Seiten sichtbar, Spitze im oberen Drittel.",
        ruleNoteEn:
            "Stand directly outside a station entrance; include roof & both sides, top in top 1/3 of frame.",
        mapKind: { id: "photo", photoKey: "station-building" },
    },
    {
        catalogId: "photo-widest-street",
        category: "photo",
        minSize: "small",
        titleDe: "Breiteste Straße",
        titleEn: "Widest Street",
        subGroupDe: "Klein (S)",
        subGroupEn: "Small (S)",
        ruleNoteDe: "Beide Straßenseiten müssen sichtbar sein.",
        ruleNoteEn: "Must include both sides of the street.",
        mapKind: { id: "photo", photoKey: "widest-street" },
    },
    {
        catalogId: "photo-tree",
        category: "photo",
        minSize: "small",
        titleDe: "Ein Baum",
        titleEn: "Tree",
        subGroupDe: "Klein (S)",
        subGroupEn: "Small (S)",
        ruleNoteDe: "Muss den gesamten Baum zeigen.",
        ruleNoteEn: "Must include the entire tree.",
        mapKind: { id: "photo", photoKey: "tree" },
    },
    {
        catalogId: "photo-tallest-sightline",
        category: "photo",
        minSize: "small",
        titleDe: "Höchstes Bauwerk in Sichtlinie",
        titleEn: "Tallest Structure In Current Sightline",
        subGroupDe: "Klein (S)",
        subGroupEn: "Small (S)",
        ruleNoteDe:
            "Aus deiner Perspektive am höchsten; Spitze & beide Seiten sichtbar, Spitze im oberen Drittel.",
        ruleNoteEn:
            "Tallest from your perspective; include top & both sides, top in top 1/3.",
        mapKind: { id: "photo", photoKey: "tallest-sightline" },
    },
    {
        catalogId: "photo-you",
        category: "photo",
        minSize: "small",
        titleDe: "Du (Selfie)",
        titleEn: "You (Selfie)",
        subGroupDe: "Klein (S)",
        subGroupEn: "Small (S)",
        ruleNoteDe: "Selfie, Handy senkrecht, Arm ausgestreckt, Standardlinse, kein Zoom.",
        ruleNoteEn: "Selfie mode, perpendicular to ground, arm extended, default lens, no zoom.",
        mapKind: { id: "photo", photoKey: "you" },
    },
    {
        catalogId: "photo-sky",
        category: "photo",
        minSize: "small",
        titleDe: "Der Himmel",
        titleEn: "The Sky",
        subGroupDe: "Klein (S)",
        subGroupEn: "Small (S)",
        ruleNoteDe: "Handy auf den Boden legen, direkt nach oben fotografieren, kein Zoom.",
        ruleNoteEn: "Place phone on ground, shoot directly up, default lens, no zoom.",
        mapKind: { id: "photo", photoKey: "sky" },
    },
    {
        catalogId: "photo-tallest-from-station",
        category: "photo",
        minSize: "medium",
        titleDe: "Höchstes Gebäude von Station sichtbar",
        titleEn: "Tallest Building Visible from Station",
        subGroupDe: "Mittel (M)",
        subGroupEn: "Medium (M)",
        ruleNoteDe:
            "Direkt vor einem Stationseingang; die Station selbst zählt i.d.R. nicht. Dach im oberen Drittel.",
        ruleNoteEn:
            "Directly outside station entrance; transit station itself doesn't count unless topped by unrelated building.",
        mapKind: { id: "photo", photoKey: "tallest-from-station" },
    },
    {
        catalogId: "photo-trace-street",
        category: "photo",
        minSize: "medium",
        titleDe: "Nächste Straße/Weg nachzeichnen",
        titleEn: "Trace Nearest Street/Path",
        subGroupDe: "Mittel (M)",
        subGroupEn: "Medium (M)",
        ruleNoteDe: "Von Kreuzung zu Kreuzung auf der Karten-App nachzeichnen (Rest schwärzen).",
        ruleNoteEn: "Trace intersection to intersection as shown on mapping app.",
        mapKind: { id: "photo", photoKey: "trace-street" },
    },
    {
        catalogId: "photo-2-buildings",
        category: "photo",
        minSize: "medium",
        titleDe: "2 Gebäude",
        titleEn: "2 Buildings",
        subGroupDe: "Mittel (M)",
        subGroupEn: "Medium (M)",
        ruleNoteDe: "Erdgeschoss bis max. 4 Stockwerke.",
        ruleNoteEn: "Include bottom and up to 4 stories.",
        mapKind: { id: "photo", photoKey: "2-buildings" },
    },
    {
        catalogId: "photo-restaurant",
        category: "photo",
        minSize: "medium",
        titleDe: "Restaurant-Innenraum",
        titleEn: "Restaurant Interior",
        subGroupDe: "Mittel (M)",
        subGroupEn: "Medium (M)",
        ruleNoteDe: "Kein Zoom. Von außen durch das Fenster fotografieren.",
        ruleNoteEn: "No zoom. Shoot through the window from outside.",
        mapKind: { id: "photo", photoKey: "restaurant" },
    },
    {
        catalogId: "photo-park",
        category: "photo",
        minSize: "medium",
        titleDe: "Park",
        titleEn: "Park",
        subGroupDe: "Mittel (M)",
        subGroupEn: "Medium (M)",
        ruleNoteDe: "Kein Zoom, Handy senkrecht, mind. 2 m Abstand zu jedem Hindernis.",
        ruleNoteEn: "No zoom, perpendicular to ground, stand ≥2 m from any obstruction.",
        mapKind: { id: "photo", photoKey: "park" },
    },
    {
        catalogId: "photo-grocery",
        category: "photo",
        minSize: "medium",
        titleDe: "Supermarkt-Gang",
        titleEn: "Grocery Store Aisle",
        subGroupDe: "Mittel (M)",
        subGroupEn: "Medium (M)",
        ruleNoteDe: "Kein Zoom. Am Ende des Gangs stehen und geradeaus entlang fotografieren.",
        ruleNoteEn: "No zoom. Stand at the end of the aisle, shoot directly down.",
        mapKind: { id: "photo", photoKey: "grocery" },
    },
    {
        catalogId: "photo-worship",
        category: "photo",
        minSize: "medium",
        titleDe: "Gebetsstätte (2m × 2m Ausschnitt)",
        titleEn: "Place of Worship (2m × 2m)",
        subGroupDe: "Mittel (M)",
        subGroupEn: "Medium (M)",
        ruleNoteDe: "2 m × 2 m Ausschnitt mit 3 eindeutig erkennbaren Elementen.",
        ruleNoteEn: "2 m × 2 m section with 3 distinct elements.",
        mapKind: { id: "photo", photoKey: "worship" },
    },
    {
        catalogId: "photo-platform",
        category: "photo",
        minSize: "medium",
        titleDe: "Bahnsteig (2m × 2m Ausschnitt)",
        titleEn: "Train Platform (2m × 2m)",
        subGroupDe: "Mittel (M)",
        subGroupEn: "Medium (M)",
        ruleNoteDe: "2 m × 2 m Ausschnitt mit 3 eindeutig erkennbaren Elementen.",
        ruleNoteEn: "2 m × 2 m section with 3 distinct elements.",
        mapKind: { id: "photo", photoKey: "platform" },
    },
    {
        catalogId: "photo-1km-streets",
        category: "photo",
        minSize: "large",
        titleDe: "1 km Straßen nachgezeichnet",
        titleEn: "1 km of Streets Traced",
        subGroupDe: "Groß (L)",
        subGroupEn: "Large (L)",
        ruleNoteDe: "Durchgehend, 5 Abbiegungen, kein Zurücklaufen, Nord-Süd ausgerichtet.",
        ruleNoteEn: "Continuous, 5 turns, no doubling back, north-south oriented.",
        mapKind: { id: "photo", photoKey: "1km-streets" },
    },
    {
        catalogId: "photo-tallest-mountain",
        category: "photo",
        minSize: "large",
        titleDe: "Höchster Berg von Station sichtbar",
        titleEn: "Tallest Mountain Visible from Station",
        subGroupDe: "Groß (L)",
        subGroupEn: "Large (L)",
        ruleNoteDe: "Max. 3x Zoom; Gipfel im oberen Drittel.",
        ruleNoteEn: "Max 3x zoom; top of mountain in top 1/3 of frame.",
        mapKind: { id: "photo", photoKey: "tallest-mountain" },
    },
    {
        catalogId: "photo-biggest-water",
        category: "photo",
        minSize: "large",
        titleDe: "Größtes Gewässer in deiner Zone",
        titleEn: "Biggest Body of Water in Your Zone",
        subGroupDe: "Groß (L)",
        subGroupEn: "Large (L)",
        ruleNoteDe: "Max. 3x Zoom; beide Ufer oder Horizont sichtbar.",
        ruleNoteEn: "Max 3x zoom; include both sides or horizon.",
        mapKind: { id: "photo", photoKey: "biggest-water" },
    },
    {
        catalogId: "photo-5-buildings",
        category: "photo",
        minSize: "large",
        titleDe: "5 Gebäude",
        titleEn: "5 Buildings",
        subGroupDe: "Groß (L)",
        subGroupEn: "Large (L)",
        ruleNoteDe: "Erdgeschoss bis max. 4 Stockwerke.",
        ruleNoteEn: "Include bottom and up to 4 stories.",
        mapKind: { id: "photo", photoKey: "5-buildings" },
    },

    // ======================== TENTACLES (8 Official Metric) ========================
    {
        catalogId: "tent-museum-2km",
        category: "tentacles",
        minSize: "medium",
        titleDe: "Museen innerhalb von 2 km",
        titleEn: "Museums within 2 km",
        subGroupDe: "Mittel (2 km)",
        subGroupEn: "Medium (2 km)",
        mapKind: { id: "tentacles", locationType: "museum", radiusKm: 2 },
    },
    {
        catalogId: "tent-library-2km",
        category: "tentacles",
        minSize: "medium",
        titleDe: "Bibliotheken innerhalb von 2 km",
        titleEn: "Libraries within 2 km",
        subGroupDe: "Mittel (2 km)",
        subGroupEn: "Medium (2 km)",
        mapKind: { id: "tentacles", locationType: "library", radiusKm: 2 },
    },
    {
        catalogId: "tent-cinema-2km",
        category: "tentacles",
        minSize: "medium",
        titleDe: "Kinos innerhalb von 2 km",
        titleEn: "Movie Theaters within 2 km",
        subGroupDe: "Mittel (2 km)",
        subGroupEn: "Medium (2 km)",
        mapKind: { id: "tentacles", locationType: "cinema", radiusKm: 2 },
    },
    {
        catalogId: "tent-hospital-2km",
        category: "tentacles",
        minSize: "medium",
        titleDe: "Krankenhäuser innerhalb von 2 km",
        titleEn: "Hospitals within 2 km",
        subGroupDe: "Mittel (2 km)",
        subGroupEn: "Medium (2 km)",
        mapKind: { id: "tentacles", locationType: "hospital", radiusKm: 2 },
    },
    {
        catalogId: "tent-metro-25km",
        category: "tentacles",
        minSize: "large",
        titleDe: "U-Bahn-/Metro-Linien innerhalb von 25 km",
        titleEn: "Metro Lines within 25 km",
        subGroupDe: "Groß (25 km)",
        subGroupEn: "Large (25 km)",
        ruleNoteDe: "Benutzerdefinierte Punkte entlang der Linien in 25 km Umkreis.",
        ruleNoteEn: "Custom points along metro lines within 25 km.",
    },
    {
        catalogId: "tent-zoo-25km",
        category: "tentacles",
        minSize: "large",
        titleDe: "Zoos innerhalb von 25 km",
        titleEn: "Zoos within 25 km",
        subGroupDe: "Groß (25 km)",
        subGroupEn: "Large (25 km)",
        mapKind: { id: "tentacles", locationType: "zoo", radiusKm: 25 },
    },
    {
        catalogId: "tent-aquarium-25km",
        category: "tentacles",
        minSize: "large",
        titleDe: "Aquarien innerhalb von 25 km",
        titleEn: "Aquariums within 25 km",
        subGroupDe: "Groß (25 km)",
        subGroupEn: "Large (25 km)",
        mapKind: { id: "tentacles", locationType: "aquarium", radiusKm: 25 },
    },
    {
        catalogId: "tent-amusement-25km",
        category: "tentacles",
        minSize: "large",
        titleDe: "Freizeitparks innerhalb von 25 km",
        titleEn: "Amusement Parks within 25 km",
        subGroupDe: "Groß (25 km)",
        subGroupEn: "Large (25 km)",
        mapKind: { id: "tentacles", locationType: "theme_park", radiusKm: 25 },
    },

    // ======================== OPTIONAL AUSTRIA EXTRAS ========================
    {
        catalogId: "meas-ubahn-at",
        category: "measuring",
        minSize: "small",
        titleDe: "U-Bahn Station (Wien-Extra)",
        titleEn: "U-Bahn Station (Vienna Extra)",
        subGroupDe: "Österreich-Extra",
        subGroupEn: "Austria Extra",
        austriaExtra: true,
        mapKind: { id: "measuring", type: "ubahn-station" },
    },
    {
        catalogId: "meas-supermarket-at",
        category: "measuring",
        minSize: "small",
        titleDe: "Supermarkt Billa/Spar/Hofer (AT-Extra)",
        titleEn: "Supermarket Billa/Spar/Hofer (AT Extra)",
        subGroupDe: "Österreich-Extra",
        subGroupEn: "Austria Extra",
        austriaExtra: true,
        mapKind: { id: "measuring", type: "supermarket-at" },
    },
];

export interface DrawBatchSpec {
    draw: number;
    keep: number;
}

/**
 * Official Rulebook:
 * - Re-asking a question multiplies the draw-and-keep process separately
 *   (e.g., 2nd ask of Matching = two separate "Draw 3, Keep 1" batches, NEVER "Draw 6, Keep 2").
 * - Overflowing Chalice adds +1 to draw (not keep) for the next 3 questions.
 */
export function getDrawPlan(
    category: QuestionCategory,
    askCount: number,
    overflowingChaliceActive = false,
): DrawBatchSpec[] {
    const cat = QUESTION_CATEGORIES[category];
    const repeats = Math.max(1, Math.floor(askCount));
    const drawCount = cat.draw + (overflowingChaliceActive ? 1 : 0);
    return Array.from({ length: repeats }, () => ({
        draw: drawCount,
        keep: cat.keep,
    }));
}

export function rollRandomUnaskedQuestion(
    category: QuestionCategory,
    size: GameSize,
    askedCounts: Record<string, number>,
    bannedCatalogIds: string[] = [],
    excludeCatalogId?: string,
): OfficialQuestionSpec | null {
    const bannedSet = new Set(bannedCatalogIds);
    const pool = OFFICIAL_QUESTIONS.filter(
        (q) =>
            !q.austriaExtra &&
            q.category === category &&
            isQuestionAvailableForSize(q, size) &&
            (askedCounts[q.catalogId] ?? 0) === 0 &&
            !bannedSet.has(q.catalogId) &&
            q.catalogId !== excludeCatalogId,
    );
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
}

export function rollDice(count: 1 | 2 = 2): {
    rolls: number[];
    total: number;
} {
    const rolls = Array.from(
        { length: count },
        () => Math.floor(Math.random() * 6) + 1,
    );
    return {
        rolls,
        total: rolls.reduce((a, b) => a + b, 0),
    };
}
