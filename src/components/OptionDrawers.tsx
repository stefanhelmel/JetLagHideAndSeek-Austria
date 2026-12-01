import { useStore } from "@nanostores/react";
import { RotateCcw, Settings } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

import {
    Drawer,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
    DrawerTrigger,
} from "@/components/ui/drawer";
import { getAssetUrl } from "@/lib/austria-data";
import {
    additionalMapGeoLocations,
    alwaysUsePastebin,
    animateMapMovements,
    autoSave,
    autoZoom,
    baseTileLayer,
    customInitPreference,
    customPresets,
    customStations,
    defaultCustomQuestions,
    defaultUnit,
    disabledStations,
    displayHidingZonesOptions,
    followMe,
    hidingRadius,
    hidingZone,
    includeDefaultStations,
    leafletMapContext,
    mapGeoJSON,
    mapGeoLocation,
    overpassCustomHost,
    overpassHost,
    pastebinApiKey,
    permanentOverlay,
    planningModeEnabled,
    polyGeoJSON,
    questions,
    resetMapState,
    showTutorial,
    thunderforestApiKey,
    useCustomStations,
} from "@/lib/context";
import {
    cn,
    compress,
    decompress,
    fetchFromPastebin,
    shareOrFallback,
    uploadToPastebin,
} from "@/lib/utils";
import { OVERPASS_HOSTS } from "@/maps/api/constants";
import { questionsSchema } from "@/maps/schema";

import { PlacePicker } from "./PlacePicker";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select } from "./ui/select";
import { Separator } from "./ui/separator";
import { UnitSelect } from "./UnitSelect";

const HIDING_ZONE_URL_PARAM = "hz";
const HIDING_ZONE_COMPRESSED_URL_PARAM = "hzc";
const PASTEBIN_URL_PARAM = "pb";
const FETCH_URL_PARAM = "url";

export const OptionDrawers = ({ className }: { className?: string }) => {
    const $defaultCustomQuestions = useStore(defaultCustomQuestions);
    const $defaultUnit = useStore(defaultUnit);
    const $animateMapMovements = useStore(animateMapMovements);
    const $autoZoom = useStore(autoZoom);
    const $autoSave = useStore(autoSave);
    const $hidingZone = useStore(hidingZone);
    const $planningMode = useStore(planningModeEnabled);
    const $baseTileLayer = useStore(baseTileLayer);
    const $thunderforestApiKey = useStore(thunderforestApiKey);
    const $pastebinApiKey = useStore(pastebinApiKey);
    const $alwaysUsePastebin = useStore(alwaysUsePastebin);
    const $followMe = useStore(followMe);
    const $customInitPref = useStore(customInitPreference);
    const $overpassHost = useStore(overpassHost);
    const $overpassCustomHost = useStore(overpassCustomHost);
    const [isOptionsOpen, setOptionsOpen] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const params = new URL(window.location.toString()).searchParams;
        const hidingZoneOld = params.get(HIDING_ZONE_URL_PARAM);
        const hidingZoneCompressed = params.get(
            HIDING_ZONE_COMPRESSED_URL_PARAM,
        );
        const pastebinId = params.get(PASTEBIN_URL_PARAM);
        const fetchUrl = params.get(FETCH_URL_PARAM);

        if (hidingZoneOld !== null) {
            // Legacy base64 encoding
            try {
                loadHidingZone(atob(hidingZoneOld));
                // Remove hiding zone parameter after initial load
                window.history.replaceState({}, "", window.location.pathname);
            } catch (e) {
                toast.error(`Invalid hiding zone settings: ${e}`);
            }
        } else if (hidingZoneCompressed !== null) {
            // Modern compressed format
            decompress(hidingZoneCompressed).then((data) => {
                try {
                    loadHidingZone(data);
                    // Remove hiding zone parameter after initial load
                    window.history.replaceState(
                        {},
                        "",
                        window.location.pathname,
                    );
                } catch (e) {
                    toast.error(`Invalid hiding zone settings: ${e}`);
                }
            });
        } else if (pastebinId !== null) {
            fetchFromPastebin(pastebinId)
                .then((data) => {
                    try {
                        loadHidingZone(data);
                        // Remove pb parameter after initial load
                        window.history.replaceState(
                            {},
                            "",
                            window.location.pathname,
                        );
                        toast.success(
                            "Successfully loaded data from Pastebin link!",
                        );
                    } catch (e) {
                        toast.error(`Invalid data from Pastebin: ${e}`);
                    }
                })
                .catch((error) => {
                    console.error("Failed to fetch from Pastebin:", error);
                    toast.error(
                        `Failed to load from Pastebin: ${error.message}`,
                    );
                });
        } else if (fetchUrl !== null) {
            fetch(fetchUrl)
                .then((response) => {
                    if (!response.ok)
                        throw `${response.status} ${response.statusText}`;
                    return response.text();
                })
                .then((data) => {
                    try {
                        loadHidingZone(data);
                        // Remove url parameter after initial load
                        window.history.replaceState(
                            {},
                            "",
                            window.location.pathname,
                        );
                        toast.success(
                            `Successfully loaded data from ${fetchUrl}`,
                        );
                    } catch (e) {
                        toast.error(`Invalid data from ${fetchUrl}: ${e}`);
                    }
                })
                .catch((error) => {
                    console.error(`Failed to fetch from ${fetchUrl}:`, error);
                    toast.error(
                        `Failed to load from ${fetchUrl}: ${error.message}`,
                    );
                });
        }
    }, []);

    const loadHidingZone = (hidingZone: string) => {
        try {
            const geojson = JSON.parse(hidingZone);

            if (
                geojson.properties &&
                geojson.properties.isHidingZone === true
            ) {
                questions.set(
                    questionsSchema.parse(geojson.properties.questions ?? []),
                );
                mapGeoLocation.set(geojson);
                mapGeoJSON.set(null);
                polyGeoJSON.set(null);

                if (geojson.alternateLocations) {
                    additionalMapGeoLocations.set(geojson.alternateLocations);
                } else {
                    additionalMapGeoLocations.set([]);
                }
            } else {
                if (geojson.questions) {
                    questions.set(questionsSchema.parse(geojson.questions));
                    delete geojson.questions;

                    mapGeoJSON.set(geojson);
                    polyGeoJSON.set(geojson);
                } else {
                    questions.set([]);
                    mapGeoJSON.set(geojson);
                    polyGeoJSON.set(geojson);
                }
            }

            const incomingPresets =
                geojson.presets ?? geojson.properties?.presets;
            if (incomingPresets && Array.isArray(incomingPresets)) {
                try {
                    const normalized = (incomingPresets as any[])
                        .filter((p) => p && p.data)
                        .map((p) => {
                            return {
                                id:
                                    p.id ??
                                    (typeof crypto !== "undefined" &&
                                    typeof (crypto as any).randomUUID ===
                                        "function"
                                        ? (crypto as any).randomUUID()
                                        : String(Date.now()) + Math.random()),
                                name: p.name ?? "Imported preset",
                                type: p.type ?? "custom",
                                data: p.data,
                                createdAt:
                                    p.createdAt ?? new Date().toISOString(),
                            };
                        });
                    if (normalized.length > 0) {
                        customPresets.set(normalized);
                        toast.info(`Imported ${normalized.length} preset(s)`);
                    }
                } catch (err) {
                    console.warn("Failed to import presets", err);
                }
            }

            if (
                geojson.disabledStations !== null &&
                geojson.disabledStations.constructor === Array
            ) {
                disabledStations.set(geojson.disabledStations);
            }

            if (geojson.hidingRadius !== null) {
                hidingRadius.set(geojson.hidingRadius);
            }

            if (geojson.zoneOptions) {
                displayHidingZonesOptions.set(geojson.zoneOptions ?? []);
            }

            if (typeof geojson.useCustomStations === "boolean") {
                useCustomStations.set(geojson.useCustomStations);
            }

            if (
                geojson.customStations &&
                geojson.customStations.constructor === Array
            ) {
                customStations.set(geojson.customStations);
            }

            if (typeof geojson.includeDefaultStations === "boolean") {
                includeDefaultStations.set(geojson.includeDefaultStations);
            }

            if (geojson.permanentOverlay) {
                permanentOverlay.set(geojson.permanentOverlay);
            } else {
                permanentOverlay.set(null);
            }

            toast.success("Hiding zone loaded successfully", {
                autoClose: 2000,
            });
        } catch (e) {
            toast.error(`Invalid hiding zone settings: ${e}`);
        }
    };

    const saveToFile = () => {
        try {
            const data = JSON.stringify($hidingZone, null, 2);
            const blob = new Blob([data], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            const timestamp = new Date()
                .toISOString()
                .replace(/[:.]/g, "-")
                .slice(0, 19);
            a.download = `jetlag-hiding-zone-${timestamp}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            toast.success("Hiding zone saved to file", { autoClose: 2000 });
        } catch (e) {
            console.error("Failed to save file:", e);
            toast.error(`Failed to save file: ${e}`);
        }
    };

    const loadFromFile = (file: File) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            const result = event.target?.result;
            if (typeof result === "string") {
                loadHidingZone(result);
            } else {
                toast.error("Failed to read file");
            }
        };
        reader.onerror = () => {
            toast.error("Failed to read file");
        };
        reader.readAsText(file);
    };

    const shareSnapshotUrl = async () => {
        const hidingZoneString = JSON.stringify($hidingZone);
        let compressedData;
        try {
            compressedData = await compress(hidingZoneString);
        } catch (error) {
            console.error("Compression failed:", error);
            toast.error(`Failed to prepare data for sharing`);
            return;
        }

        const baseUrl = `${window.location.protocol}//${window.location.host}${window.location.pathname}`;
        let shareUrl = `${baseUrl}?${HIDING_ZONE_COMPRESSED_URL_PARAM}=${compressedData}`;

        if ($alwaysUsePastebin || shareUrl.length > 2000) {
            if ($pastebinApiKey) {
                try {
                    toast.info("Data is being shared via Pastebin...");
                    const pastebinUrl = await uploadToPastebin(
                        $pastebinApiKey,
                        hidingZoneString,
                    );
                    const pasteId = pastebinUrl.substring(
                        pastebinUrl.lastIndexOf("/") + 1,
                    );
                    shareUrl = `${baseUrl}?${PASTEBIN_URL_PARAM}=${pasteId}`;
                    toast.success(
                        "Successfully uploaded to Pastebin! URL is ready to be shared.",
                    );
                } catch (error) {
                    console.error("Pastebin upload failed:", error);
                    toast.warning(
                        "Pastebin upload failed, falling back to file download.",
                    );
                    saveToFile();
                    return;
                }
            } else {
                toast.info(
                    "Data is too large for a URL — saving to file instead.",
                );
                saveToFile();
                return;
            }
        }

        await shareOrFallback(shareUrl).then((result) => {
            if (result === false) {
                return toast.error(
                    `Clipboard not supported. Try manually copying/pasting: ${shareUrl}`,
                    { className: "p-0 w-[1000px]" },
                );
            }

            if (result === "clipboard") {
                toast.success("Hiding zone URL copied to clipboard", {
                    autoClose: 2000,
                });
            }
        });
    };

    const shareWhatsApp = async () => {
        try {
            const compressed = await compress(JSON.stringify($hidingZone));
            const baseUrl = `${window.location.protocol}//${window.location.host}${window.location.pathname}`;
            const shareUrl = `${baseUrl}?${HIDING_ZONE_COMPRESSED_URL_PARAM}=${compressed}`;
            if (shareUrl.length > 2000) {
                toast.info(
                    "Snapshot too large for URL — use Live Room or Save File.",
                );
                return;
            }
            window.open(
                `https://wa.me/?text=${encodeURIComponent(shareUrl)}`,
                "_blank",
                "noopener,noreferrer",
            );
        } catch {
            toast.error("Failed to create WhatsApp link");
        }
    };

    return (
        <div className={cn("flex justify-end", className)}>
            <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) loadFromFile(file);
                    e.target.value = "";
                }}
            />
            <Drawer open={isOptionsOpen} onOpenChange={setOptionsOpen}>
                <DrawerTrigger asChild>
                    <Button
                        size="icon"
                        variant="secondary"
                        className="h-10 w-10 rounded-full border border-slate-700 bg-slate-900/90 text-white shadow-lg hover:bg-slate-800"
                        data-tutorial-id="option-questions-button"
                        title="Options, Export & Custom Region"
                    >
                        <Settings className="h-4 w-4" />
                    </Button>
                </DrawerTrigger>
                <DrawerContent>
                    <div className="flex flex-col items-center gap-4 mb-4">
                        <DrawerHeader>
                            <DrawerTitle className="text-2xl font-semibold font-poppins">
                                Optionen &amp; Karte
                            </DrawerTitle>
                        </DrawerHeader>
                        <div className="overflow-y-auto max-h-[65vh] w-full max-w-[680px] flex flex-col items-center gap-4 px-5 pb-4">
                            <div className="flex flex-wrap justify-center gap-2">
                                <Button
                                    size="sm"
                                    className="bg-blue-600 hover:bg-blue-700"
                                    onClick={() => {
                                        setOptionsOpen(false);
                                        showTutorial.set(true);
                                    }}
                                >
                                    Guide (Sucher / Verstecker)
                                </Button>
                                <a
                                    href={getAssetUrl("manual")}
                                    className="inline-flex items-center rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent"
                                >
                                    📘 Handbuch
                                </a>
                                <a
                                    href={getAssetUrl("rules")}
                                    className="inline-flex items-center rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent"
                                >
                                    📖 Regelbuch
                                </a>
                                <Button
                                    size="sm"
                                    variant="destructive"
                                    className="gap-1"
                                    onClick={() => {
                                        if (
                                            window.confirm(
                                                "Alle Fragen & Markierungen von der Karte löschen? / Clear all questions & overlays from the map?",
                                            )
                                        ) {
                                            resetMapState();
                                            setOptionsOpen(false);
                                            toast.info(
                                                "Karte zurückgesetzt / Map cleared",
                                                { autoClose: 2000 },
                                            );
                                        }
                                    }}
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Karte zurücksetzen
                                </Button>
                            </div>

                            <div className="flex flex-col items-center gap-1.5 w-full max-w-xs">
                                <Label>Kartenstil / Base Map Style</Label>
                                <Select
                                    trigger="Base map style"
                                    options={{
                                        voyager: "CARTO Voyager",
                                        basemap_at: "basemap.at (Österreich)",
                                        light: "CARTO Light",
                                        dark: "CARTO Dark",
                                        transport: "Thunderforest Transport",
                                        neighbourhood:
                                            "Thunderforest Neighbourhood",
                                        osmcarto: "OpenStreetMap Carto",
                                    }}
                                    value={$baseTileLayer}
                                    onValueChange={(v) =>
                                        baseTileLayer.set(v as any)
                                    }
                                />
                            </div>

                            <div className="flex flex-wrap justify-center gap-2">
                                <Button size="sm" variant="secondary" onClick={saveToFile}>
                                    Save File
                                </Button>
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() =>
                                        fileInputRef.current?.click()
                                    }
                                >
                                    Load File
                                </Button>
                                <Button size="sm" variant="secondary" onClick={shareSnapshotUrl}>
                                    Share URL
                                </Button>
                                <Button
                                    size="sm"
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                    onClick={shareWhatsApp}
                                >
                                    WhatsApp
                                </Button>
                            </div>

                            <div className="flex flex-wrap justify-center gap-4 text-sm">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <Checkbox
                                        checked={$autoZoom}
                                        onCheckedChange={() =>
                                            autoZoom.set(!$autoZoom)
                                        }
                                    />
                                    <span>Auto Zoom</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <Checkbox
                                        checked={$followMe}
                                        onCheckedChange={() =>
                                            followMe.set(!$followMe)
                                        }
                                    />
                                    <span>Follow Me (GPS)</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <Checkbox
                                        checked={$animateMapMovements}
                                        onCheckedChange={() =>
                                            animateMapMovements.set(
                                                !$animateMapMovements,
                                            )
                                        }
                                    />
                                    <span>Animate Map</span>
                                </label>
                            </div>

                            <Separator className="bg-slate-700 w-full max-w-sm" />

                            <details className="w-full rounded-xl border border-slate-700/80 bg-slate-900/40 p-3 text-xs">
                                <summary className="cursor-pointer font-semibold text-sm text-slate-200 select-none">
                                    Erweiterte Optionen / Advanced Settings
                                </summary>
                                <div className="mt-4 flex flex-col items-center gap-4">
                                    <div className="w-full max-w-md flex flex-col items-center gap-2">
                                        <Label>Custom Region / Place Search</Label>
                                        <PlacePicker className="w-full" />
                                    </div>
                                    <div className="flex flex-wrap justify-center gap-2">
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                                if (!navigator || !navigator.clipboard)
                                                    return toast.error(
                                                        "Clipboard not supported",
                                                    );
                                                navigator.clipboard.writeText(
                                                    JSON.stringify($hidingZone),
                                                );
                                                toast.success(
                                                    "Hiding zone copied successfully",
                                                    { autoClose: 2000 },
                                                );
                                            }}
                                        >
                                            Copy Hiding Zone
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                                if (!navigator || !navigator.clipboard)
                                                    return toast.error(
                                                        "Clipboard not supported",
                                                    );
                                                navigator.clipboard
                                                    .readText()
                                                    .then(loadHidingZone);
                                            }}
                                        >
                                            Paste Hiding Zone
                                        </Button>
                                    </div>
                                    <div className="flex flex-col items-center gap-1.5">
                                        <Label>Default Unit</Label>
                                        <UnitSelect
                                            unit={$defaultUnit}
                                            onChange={defaultUnit.set}
                                        />
                                    </div>
                                    <div className="flex flex-col items-center gap-1.5">
                                        <Label>New Custom Question Defaults</Label>
                                        <Select
                                            trigger="New custom default"
                                            options={{
                                                ask: "Ask each time",
                                                blank: "Start blank",
                                                prefill: "Copy from current",
                                            }}
                                            value={$customInitPref}
                                            onValueChange={(v) =>
                                                customInitPreference.set(v as any)
                                            }
                                        />
                                    </div>
                                    <div className="flex flex-col items-center gap-1.5">
                                        <Label>Overpass API Host</Label>
                                        <Select
                                            trigger="Overpass API host"
                                            options={{
                                                ...Object.fromEntries(
                                                    Object.entries(OVERPASS_HOSTS).map(
                                                        ([label, url]) => [url, label],
                                                    ),
                                                ),
                                                custom: "Custom URL",
                                            }}
                                            value={$overpassHost}
                                            onValueChange={(v) =>
                                                overpassHost.set(v as any)
                                            }
                                        />
                                        {$overpassHost === "custom" && (
                                            <Input
                                                type="text"
                                                value={$overpassCustomHost}
                                                onChange={(e) =>
                                                    overpassCustomHost.set(
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="https://your-overpass-instance/api/interpreter"
                                            />
                                        )}
                                    </div>
                                    <div className="flex flex-col items-center gap-1.5 w-full max-w-xs">
                                        <Label>Thunderforest API Key</Label>
                                        <Input
                                            type="text"
                                            value={$thunderforestApiKey}
                                            id="thunderforestApiKey"
                                            onChange={(e) =>
                                                thunderforestApiKey.set(e.target.value)
                                            }
                                            placeholder="Optional API key"
                                        />
                                    </div>
                                    <div className="flex flex-col items-center gap-1.5 w-full max-w-xs">
                                        <Label>Pastebin API Key</Label>
                                        <Input
                                            type="text"
                                            value={$pastebinApiKey}
                                            id="pastebinApiKey"
                                            onChange={(e) =>
                                                pastebinApiKey.set(e.target.value)
                                            }
                                            placeholder="Optional API key"
                                        />
                                    </div>
                                    <div className="flex flex-wrap justify-center gap-2">
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => permanentOverlay.set(null)}
                                        >
                                            Clear Permanent Overlay
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={async () => {
                                                if (!navigator || !navigator.clipboard)
                                                    return toast.error(
                                                        "Clipboard not supported",
                                                    );
                                                try {
                                                    const clipboard =
                                                        await navigator.clipboard.readText();
                                                    const geojson =
                                                        JSON.parse(clipboard);
                                                    permanentOverlay.set(geojson);
                                                } catch (e) {
                                                    toast.error(
                                                        `Invalid GeoJSON overlay: ${e}`,
                                                    );
                                                }
                                            }}
                                        >
                                            Paste Overlay GeoJSON
                                        </Button>
                                    </div>
                                    <div className="flex flex-wrap justify-center gap-4">
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <Checkbox
                                                checked={$planningMode}
                                                onCheckedChange={() => {
                                                    if ($planningMode === true) {
                                                        const map = leafletMapContext.get();
                                                        if (map) {
                                                            map.eachLayer((layer: any) => {
                                                                if (
                                                                    layer.questionKey ||
                                                                    layer.questionKey === 0
                                                                ) {
                                                                    map.removeLayer(layer);
                                                                }
                                                            });
                                                        }
                                                    } else {
                                                        questions.set([...questions.get()]);
                                                    }
                                                    planningModeEnabled.set(!$planningMode);
                                                }}
                                            />
                                            <span>Planning mode</span>
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <Checkbox
                                                checked={$autoSave}
                                                onCheckedChange={() =>
                                                    autoSave.set(!$autoSave)
                                                }
                                            />
                                            <span>Auto save</span>
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <Checkbox
                                                checked={$alwaysUsePastebin}
                                                onCheckedChange={() =>
                                                    alwaysUsePastebin.set(
                                                        !$alwaysUsePastebin,
                                                    )
                                                }
                                            />
                                            <span>Force Pastebin</span>
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <Checkbox
                                                checked={$defaultCustomQuestions}
                                                onCheckedChange={() =>
                                                    defaultCustomQuestions.set(
                                                        !$defaultCustomQuestions,
                                                    )
                                                }
                                            />
                                            <span>Default custom questions</span>
                                        </label>
                                    </div>
                                </div>
                            </details>
                        </div>
                    </div>
                </DrawerContent>
            </Drawer>
        </div>
    );
};
