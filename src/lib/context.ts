import { persistentAtom } from "@nanostores/persistent";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { Map } from "leaflet";
import { atom, computed, onSet } from "nanostores";

import {
    AUSTRIA_PRESETS,
    type HiderAnchorStation,
    type RegionPresetKey,
    VIENNA_LOCATION,
} from "@/lib/austria-data";
import type {
    AdditionalMapGeoLocations,
    CustomStation,
    OpenStreetMap,
    StationCircle,
} from "@/maps/api";
import { extractStationLabel } from "@/maps/geo-utils";
import {
    type DeepPartial,
    type Question,
    type Questions,
    questionSchema,
    questionsSchema,
    type Units,
} from "@/maps/schema";

export const mapGeoLocation = persistentAtom<OpenStreetMap>(
    "mapGeoLocation",
    VIENNA_LOCATION,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);

export const additionalMapGeoLocations = persistentAtom<
    AdditionalMapGeoLocations[]
>("additionalMapGeoLocations", [], {
    encode: JSON.stringify,
    decode: JSON.parse,
});
export const permanentOverlay = persistentAtom<FeatureCollection | null>(
    "permanentOverlay",
    null,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);

export const mapGeoJSON = atom<FeatureCollection<
    Polygon | MultiPolygon
> | null>(null);
export const polyGeoJSON = persistentAtom<FeatureCollection<
    Polygon | MultiPolygon
> | null>("polyGeoJSON", null, {
    encode: JSON.stringify,
    decode: JSON.parse,
});

export const questions = persistentAtom<Questions>("questions", [], {
    encode: JSON.stringify,
    decode: (x) => questionsSchema.parse(JSON.parse(x)),
});
export const addQuestion = (question: DeepPartial<Question>) =>
    questionModified(questions.get().push(questionSchema.parse(question)));
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const questionModified = (..._: any[]) => {
    if (autoSave.get()) {
        questions.set([...questions.get()]);
    } else {
        triggerLocalRefresh.set(Math.random());
    }
};

export const leafletMapContext = atom<Map | null>(null);

export const defaultUnit = persistentAtom<Units>("defaultUnit", "kilometers");
export const hiderMode = persistentAtom<
    | false
    | {
          latitude: number;
          longitude: number;
      }
>("isHiderMode", false, {
    encode: JSON.stringify,
    decode: JSON.parse,
});
export const triggerLocalRefresh = atom<number>(0);
export const displayHidingZones = persistentAtom<boolean>(
    "displayHidingZones",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const displayHidingZonesOptions = persistentAtom<string[]>(
    "displayHidingZonesOptions",
    ["[railway=station]", "[station=subway]"],
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const displayHidingZonesStyle = persistentAtom<
    "zones" | "stations" | "no-overlap" | "no-display"
>("displayHidingZonesStyle", "zones");
export const questionFinishedMapData = atom<any>(null);

export const trainStations = atom<StationCircle[]>([]);
onSet(trainStations, ({ newValue }) => {
    newValue.sort((a, b) => {
        const aName = (extractStationLabel(a.properties) || "") as string;
        const bName = (extractStationLabel(b.properties) || "") as string;
        return aName.localeCompare(bName);
    });
});

export const useCustomStations = persistentAtom<boolean>(
    "useCustomStations",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const customStations = persistentAtom<CustomStation[]>(
    "customStations",
    [],
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const mergeDuplicates = persistentAtom<boolean>(
    "removeDuplicates",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const includeDefaultStations = persistentAtom<boolean>(
    "includeDefaultStations",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const animateMapMovements = persistentAtom<boolean>(
    "animateMapMovements",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const hidingRadius = persistentAtom<number>("hidingRadius", 0.5, {
    encode: JSON.stringify,
    decode: JSON.parse,
});
export const hidingRadiusUnits = persistentAtom<Units>(
    "hidingRadiusUnits",
    "kilometers",
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const disabledStations = persistentAtom<string[]>(
    "disabledStations",
    [],
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const autoSave = persistentAtom<boolean>("autoSave", true, {
    encode: JSON.stringify,
    decode: JSON.parse,
});
export const save = () => {
    questions.set([...questions.get()]);
    const $hiderMode = hiderMode.get();

    if ($hiderMode !== false) {
        hiderMode.set({ ...$hiderMode });
    }
};

/* Presets for custom questions (savable / sharable / editable) */
export type CustomPreset = {
    id: string;
    name: string;
    type: string;
    data: any;
    createdAt: string;
};

export const customPresets = persistentAtom<CustomPreset[]>(
    "customPresets",
    [],
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
onSet(customPresets, ({ newValue }) => {
    newValue.sort((a, b) => a.name.localeCompare(b.name));
});

export const saveCustomPreset = (
    preset: Omit<CustomPreset, "id" | "createdAt">,
) => {
    const id =
        typeof crypto !== "undefined" &&
        typeof (crypto as any).randomUUID === "function"
            ? (crypto as any).randomUUID()
            : String(Date.now());
    const p: CustomPreset = {
        ...preset,
        id,
        createdAt: new Date().toISOString(),
    };
    customPresets.set([...customPresets.get(), p]);
    return p;
};

export const updateCustomPreset = (
    id: string,
    updates: Partial<CustomPreset>,
) => {
    customPresets.set(
        customPresets
            .get()
            .map((p) => (p.id === id ? { ...p, ...updates } : p)),
    );
};

export const deleteCustomPreset = (id: string) => {
    customPresets.set(customPresets.get().filter((p) => p.id !== id));
};

export const hidingZone = computed(
    [
        questions,
        polyGeoJSON,
        mapGeoLocation,
        additionalMapGeoLocations,
        disabledStations,
        hidingRadius,
        hidingRadiusUnits,
        displayHidingZonesOptions,
        useCustomStations,
        customStations,
        includeDefaultStations,
        customPresets,
        permanentOverlay,
    ],
    (
        q,
        geo,
        loc,
        altLoc,
        disabledStations,
        radius,
        hidingRadiusUnits,
        zoneOptions,
        useCustom,
        $customStations,
        includeDefault,
        presets,
        $permanentOverlay,
    ) => {
        if (geo !== null) {
            return {
                ...geo,
                questions: q,
                disabledStations: disabledStations,
                hidingRadius: radius,
                hidingRadiusUnits,
                zoneOptions: zoneOptions,
                useCustomStations: useCustom,
                customStations: $customStations,
                includeDefaultStations: includeDefault,
                presets: structuredClone(presets),
                permanentOverlay: $permanentOverlay,
            };
        } else {
            const $loc = structuredClone(loc);
            $loc.properties.isHidingZone = true;
            $loc.properties.questions = q;
            return {
                ...$loc,
                disabledStations: disabledStations,
                hidingRadius: radius,
                hidingRadiusUnits,
                alternateLocations: structuredClone(altLoc),
                zoneOptions: zoneOptions,
                useCustomStations: useCustom,
                customStations: $customStations,
                includeDefaultStations: includeDefault,
                presets: structuredClone(presets),
                permanentOverlay: $permanentOverlay,
            };
        }
    },
);

export const drawingQuestionKey = atom<number>(-1);
export const planningModeEnabled = persistentAtom<boolean>(
    "planningModeEnabled",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const autoZoom = persistentAtom<boolean>("autoZoom", true, {
    encode: JSON.stringify,
    decode: JSON.parse,
});

export const isLoading = atom<boolean>(false);

export const baseTileLayer = persistentAtom<
    | "voyager"
    | "basemap_at"
    | "light"
    | "dark"
    | "transport"
    | "neighbourhood"
    | "osmcarto"
>("baseTileLayer", "voyager");
export const thunderforestApiKey = persistentAtom<string>(
    "thunderforestApiKey",
    "",
    {
        encode: (value: string) => value,
        decode: (value: string) => value,
    },
);
export const followMe = persistentAtom<boolean>("followMe", false, {
    encode: JSON.stringify,
    decode: JSON.parse,
});
export const defaultCustomQuestions = persistentAtom<boolean>(
    "defaultCustomQuestions",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);

export const pastebinApiKey = persistentAtom<string>("pastebinApiKey", "");
export const alwaysUsePastebin = persistentAtom<boolean>(
    "alwaysUsePastebin",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);

export const showTutorial = persistentAtom<boolean>("showTutorials", false, {
    encode: JSON.stringify,
    decode: JSON.parse,
});
export const tutorialStep = atom<number>(0);

export const gamePreset = persistentAtom<RegionPresetKey | "custom">(
    "jetlag_at_preset",
    "vienna",
);
export const showDistrictOverlay = persistentAtom<boolean>(
    "jetlag_at_districtOverlay",
    true,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const showTransitOverlay = persistentAtom<boolean>(
    "jetlag_at_transitOverlay",
    true,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const showTramOverlay = persistentAtom<boolean>(
    "jetlag_at_tramOverlay",
    true,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const showSBahnOverlay = persistentAtom<boolean>(
    "jetlag_at_sbahnOverlay",
    true,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const onboardingDone = persistentAtom<boolean>(
    "jetlag_at_onboardingDone_v1",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const hiderAnchorStation = persistentAtom<HiderAnchorStation | null>(
    "jetlag_at_hiderAnchorStation",
    null,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const quickStartDismissed = persistentAtom<boolean>(
    "jetlag_at_quickStartDismissed",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const playerRole = persistentAtom<"seeker" | "hider" | "solo">(
    "jetlag_at_role",
    "seeker",
);
export const autoReplyInRoom = persistentAtom<boolean>(
    "jetlag_at_autoReply",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const shareSeekerGps = persistentAtom<boolean>(
    "jetlag_at_shareGps",
    true,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);
export const playerNickname = persistentAtom<string>(
    "jetlag_at_nickname",
    "",
);
export const myTeamId = persistentAtom<string>("jetlag_at_myTeamId", "");
export const savedRoomCode = persistentAtom<string>(
    "jetlag_at_savedRoomCode",
    "",
);

export interface ManualSketch {
    id: string;
    kind: "line" | "zone";
    points: [number, number][]; // [lat, lng]
    color: string;
}

export const manualSketches = persistentAtom<ManualSketch[]>(
    "jetlag_at_manualSketches",
    [],
    {
        encode: JSON.stringify,
        decode: (raw) => {
            try {
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) ? parsed : [];
            } catch {
                return [];
            }
        },
    },
);

export const sketchToolMode = atom<"off" | "line" | "zone">("off");
export const activeSketchPoints = atom<[number, number][]>([]);

export interface GpsPoint {
    latitude: number;
    longitude: number;
    accuracy?: number;
    updatedAt: number;
}

export interface PeerSeekerLocation extends GpsPoint {
    name: string;
}

import type { QuestionCategory } from "@/lib/rules";

export interface PendingIncomingQuestion {
    requestId: string;
    askedBy: string;
    receivedAt: number;
    catalogId?: string;
    category?: QuestionCategory;
    titleDe?: string;
    titleEn?: string;
    askCount?: number;
    isPhoto?: boolean;
    deadlineAt?: number;
    question?: Question;
    answeredQuestion?: Question;
    verdictDe: string;
    verdictEn: string;
    booleanResult?: boolean;
    privateDetailsDe?: string;
    privateDetailsEn?: string;
    needsManualAnswer?: boolean;
    evalError?: boolean;
    scheduledSendAt?: number;
    scheduledOverrideBoolean?: boolean;
}

export const myGpsLocation = atom<GpsPoint | null>(null);
export const gpsTrackingEnabled = atom<boolean>(false);
export const peerSeekerLocations = atom<Record<string, PeerSeekerLocation>>(
    {},
);
export const pendingIncomingQuestions = atom<PendingIncomingQuestion[]>([]);
export const pickingHiderSpot = atom<boolean>(false);
export const quickThermoStart = atom<{ lat: number; lng: number } | null>(null);
export const quickThermoSpec = atom<{
    catalogId: string;
    titleDe: string;
    titleEn: string;
    distanceKm: number;
} | null>(null);
export const liveRoomModalOpen = atom<boolean>(false);
export const investigationModalOpen = atom<boolean>(false);
export const hiderDeckModalOpen = atom<boolean>(false);
export const gameControlModalOpen = atom<boolean>(false);
export const rulesDiceModalOpen = atom<boolean>(false);
export const resetMapDialogOpen = atom<boolean>(false);
export const optionsDrawerOpen = atom<boolean>(false);

export function applyRegionPreset(presetKey: RegionPresetKey) {
    const cfg = AUSTRIA_PRESETS[presetKey];
    gamePreset.set(presetKey);
    polyGeoJSON.set(null);
    mapGeoJSON.set(null);
    additionalMapGeoLocations.set([]);
    mapGeoLocation.set(cfg.location);
    defaultUnit.set(cfg.defaultUnit);
    hidingRadius.set(cfg.hidingRadius);
    hidingRadiusUnits.set(cfg.hidingRadiusUnits);
    displayHidingZonesOptions.set([...cfg.stationOptions]);
    showDistrictOverlay.set(true);
}

/**
 * Resets all elimination overlays, drawn polygons, and active map questions
 * cleanly while preserving the selected region preset and room connection.
 */
export function resetMapState(options?: { clearHiderSpot?: boolean }) {
    questions.set([]);
    polyGeoJSON.set(null);
    mapGeoJSON.set(null);
    permanentOverlay.set(null);
    questionFinishedMapData.set(null);
    quickThermoStart.set(null);
    quickThermoSpec.set(null);
    drawingQuestionKey.set(-1);
    manualSketches.set([]);
    sketchToolMode.set("off");
    activeSketchPoints.set([]);
    pendingIncomingQuestions.set([]);
    if (options?.clearHiderSpot) {
        hiderMode.set(false);
        hiderAnchorStation.set(null);
        pickingHiderSpot.set(false);
    }
    const map = leafletMapContext.get();
    if (map) {
        map.eachLayer((layer: any) => {
            if (
                layer.eliminationGeoJSON ||
                layer.questionKey ||
                layer.questionKey === 0 ||
                layer.sketchLayer
            ) {
                map.removeLayer(layer);
            }
        });
        const preset = gamePreset.get();
        if (preset === "vienna" || preset === "austria") {
            const cfg = AUSTRIA_PRESETS[preset];
            map.setView(cfg.center, cfg.zoom);
        }
    }
}

export const customInitPreference = persistentAtom<"ask" | "blank" | "prefill">(
    "customInitPreference",
    "ask",
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);

export const allowGooglePlusCodes = persistentAtom<boolean>(
    "allowGooglePlusCodes",
    false,
    {
        encode: JSON.stringify,
        decode: JSON.parse,
    },
);

export const overpassHost = persistentAtom<string>(
    "overpassHost",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
);
export const overpassCustomHost = persistentAtom<string>(
    "overpassCustomHost",
    "",
);
