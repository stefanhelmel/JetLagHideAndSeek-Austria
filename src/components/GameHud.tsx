import { useStore } from "@nanostores/react";
import * as turf from "@turf/turf";
import {
    AlertTriangle,
    BellRing,
    BookOpen,
    Camera,
    Check,
    Clock,
    Compass,
    Crosshair,
    Dices,
    Filter,
    Inbox,
    Layers,
    Lock,
    MapPin,
    MoreHorizontal,
    Pencil,
    Play,
    Radio,
    Search,
    Send,
    Settings,
    ShieldAlert,
    Shuffle,
    ShieldBan,
    Timer,
    TrainFront,
    Trash2,
    Undo2,
    Unlock,
    Volume2,
    VolumeX,
    X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
    activeGameAlert,
    alertSoundEnabled,
    dismissGameAlert,
    triggerGameAlert,
} from "@/lib/alerts";
import {
    AUSTRIA_PRESETS,
    findNearestBundledStation,
    getLocationBadgeAt,
    type HiderAnchorStation,
    isPointInAustriaBbox,
    searchBundledStations,
} from "@/lib/austria-data";
import { SidebarContext } from "@/components/ui/sidebar-l";
import {
    activeSketchPoints,
    addQuestion,
    applyRegionPreset,
    followMe,
    gameControlModalOpen,
    gamePreset,
    gpsTrackingEnabled,
    hiderAnchorStation,
    hiderDeckModalOpen,
    hiderMode,
    investigationModalOpen,
    leafletMapContext,
    liveRoomModalOpen,
    manualSketches,
    myGpsLocation,
    optionsDrawerOpen,
    pendingIncomingQuestions,
    pickingHiderSpot,
    playerRole,
    questions,
    quickThermoSpec,
    quickThermoStart,
    resetMapDialogOpen,
    resetMapState,
    rulesDiceModalOpen,
    showDistrictOverlay,
    showSBahnOverlay,
    showTramOverlay,
    showTransitOverlay,
    showTutorial,
    sketchToolMode,
} from "@/lib/context";
import {
    cardMode,
    hiderDeckState,
    playPowerupCard,
    resetDeckForNewRound,
} from "@/lib/deck";
import {
    clearQuestionLogAndActive,
    formatDurationMs,
    gameSession,
    getCurrentHiderTeam,
    getCurrentRunMs,
    recordLocalQuestionAsked,
    resetEntireGameSession,
    setGameSizeRule,
    startHidingPeriod,
    useGameTimers,
} from "@/lib/game-session";
import { useI18n } from "@/lib/i18n";
import {
    answerPhotoQuestion,
    askQuestionInRoom,
    broadcastCurseCleared,
    broadcastGameSessionSync,
    cancelScheduledHiderAnswer,
    checkAndFlushScheduledHiderAnswers,
    compressImageToDataUrl,
    dismissIncomingQuestion,
    hydrateHiderPendingFromActiveQuestion,
    randomizeActiveQuestion,
    roomState,
    scheduleHiderAnswerAtDeadline,
    sendHiderAnswer,
    vetoActiveQuestion,
} from "@/lib/room";
import {
    GAME_SIZE_CONFIG,
    type GameSize,
    isQuestionAvailableForSize,
    OFFICIAL_QUESTIONS,
} from "@/lib/rules";

function describeQuestionShort(q: any, isDe: boolean): string {
    if (!q) return isDe ? "Frage" : "Question";
    switch (q.id) {
        case "radius":
            return `Radar ${q.data.radius} ${q.data.unit}`;
        case "thermometer":
            return isDe
                ? "Thermometer (Start → Ziel)"
                : "Thermometer (Start → End)";
        case "matching":
            if (q.data.type === "vienna-district") {
                return isDe
                    ? "Gleicher Wiener Bezirk?"
                    : "Same Vienna District?";
            }
            if (q.data.type === "zone") {
                return isDe
                    ? `Gleiche Zone (OSM ${q.data.cat?.adminLevel ?? 9})?`
                    : `Same Zone (OSM ${q.data.cat?.adminLevel ?? 9})?`;
            }
            return `Matching: ${q.data.type}`;
        case "measuring":
            return `Measuring: ${q.data.type}`;
        case "tentacles":
            return `Tentacles: ${q.data.locationType} (${q.data.radius} ${q.data.unit})`;
        default:
            return "Question";
    }
}

export const GameHud = () => {
    const $preset = useStore(gamePreset);
    const $role = useStore(playerRole);
    const $room = useStore(roomState);
    const $districtOverlay = useStore(showDistrictOverlay);
    const $transitOverlay = useStore(showTransitOverlay);
    const $sbahnOverlay = useStore(showSBahnOverlay);
    const $tramOverlay = useStore(showTramOverlay);
    const $gps = useStore(myGpsLocation);
    const $gpsOn = useStore(gpsTrackingEnabled);
    const $hider = useStore(hiderMode);
    const $anchorStation = useStore(hiderAnchorStation);
    const $pickingHider = useStore(pickingHiderSpot);
    const $thermoStart = useStore(quickThermoStart);
    const $pending = useStore(pendingIncomingQuestions);
    const $session = useStore(gameSession);
    const $deckState = useStore(hiderDeckState);
    const $cardMode = useStore(cardMode);
    const $activeAlert = useStore(activeGameAlert);
    const $soundOn = useStore(alertSoundEnabled);
    const $resetDialogOpen = useStore(resetMapDialogOpen);
    const $questions = useStore(questions);
    const $manualSketches = useStore(manualSketches);
    const $activeSketchPoints = useStore(activeSketchPoints);
    const $sketchMode = useStore(sketchToolMode);
    const $thermoSpec = useStore(quickThermoSpec);
    const map = useStore(leafletMapContext);
    const now = useGameTimers();
    const { lang, toggleLang, t, fmt } = useI18n();
    const isDe = lang === "de";

    useEffect(() => {
        checkAndFlushScheduledHiderAnswers(now);
    }, [now]);

    const currentHiderTeam = getCurrentHiderTeam($session);
    const availableQuestionCount = OFFICIAL_QUESTIONS.filter(
        (q) =>
            (q.category !== "tentacles" ||
                GAME_SIZE_CONFIG[$session.gameSize].tentaclesAllowed) &&
            isQuestionAvailableForSize(q, $session.gameSize),
    ).length;

    const [layersPopoverOpen, setLayersPopoverOpen] = useState(false);
    const [toolsPopoverOpen, setToolsPopoverOpen] = useState(false);
    const [stationPickerOpen, setStationPickerOpen] = useState(false);
    const [stationQuery, setStationQuery] = useState("");
    const [stationResults, setStationResults] = useState<HiderAnchorStation[]>(
        [],
    );
    const [gpsDistrictBadge, setGpsDistrictBadge] = useState<string | null>(
        null,
    );
    const [hiderDistrictBadge, setHiderDistrictBadge] = useState<string | null>(
        null,
    );

    const sizeCfg = GAME_SIZE_CONFIG[$session.gameSize];
    const runMs = getCurrentRunMs($session, now);
    const activeQ = $session.activeQuestion;
    const activeCurses = $session.activeCurses.filter((c) => !c.cleared);
    const hasPendingDraws =
        Boolean($deckState.activeBatch) || $deckState.pendingQueue.length > 0;

    const vetoCard = $deckState.hand.find((c) => c.defId === "veto");
    const randomizeCard = $deckState.hand.find((c) => c.defId === "randomize");

    useEffect(() => {
        if (!$gps) {
            setGpsDistrictBadge(null);
            return;
        }
        let cancelled = false;
        getLocationBadgeAt($gps.latitude, $gps.longitude)
            .then((badge) => {
                if (!cancelled) setGpsDistrictBadge(badge);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [$gps?.latitude, $gps?.longitude]);

    useEffect(() => {
        if ($hider === false) {
            setHiderDistrictBadge(null);
            return;
        }
        let cancelled = false;
        getLocationBadgeAt($hider.latitude, $hider.longitude)
            .then((badge) => {
                if (!cancelled) {
                    setHiderDistrictBadge(
                        badge ||
                            `${$hider.latitude.toFixed(4)}, ${$hider.longitude.toFixed(4)}`,
                    );
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [$hider]);

    useEffect(() => {
        if (!stationPickerOpen) return;
        let cancelled = false;
        searchBundledStations(stationQuery, $preset, 10)
            .then((list) => {
                if (!cancelled) setStationResults(list);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [stationPickerOpen, stationQuery, $preset]);

    const handleSwitchGameSize = (sz: GameSize) => {
        setGameSizeRule(sz);
        void broadcastGameSessionSync();
        const cfg = GAME_SIZE_CONFIG[sz];
        toast.info(
            isDe
                ? `${cfg.labelDe}: ${cfg.hidingPeriodMin}m Versteck · ${cfg.hidingZoneRadiusMeters}m Zone · Bonus ${cfg.timeBonusMinutes[0]}–${cfg.timeBonusMinutes[4]}m · ${cfg.tentaclesAllowed ? "Tentakel aktiv" : "Keine Tentakel"}`
                : `${cfg.labelEn}: ${cfg.hidingPeriodMin}m hide · ${cfg.hidingZoneRadiusMeters}m zone · Bonus ${cfg.timeBonusMinutes[0]}–${cfg.timeBonusMinutes[4]}m · ${cfg.tentaclesAllowed ? "Tentacles ON" : "No Tentacles"}`,
            { autoClose: 3000 },
        );
    };

    const autoSelectNearestAnchorStation = async (
        lat: number,
        lng: number,
        maxKm = 2,
    ) => {
        if (!isPointInAustriaBbox(lat, lng)) return null;
        const match = await findNearestBundledStation(lat, lng, "all");
        if (match && match.distanceKm <= maxKm) {
            hiderAnchorStation.set(match.station);
            return match;
        }
        return null;
    };

    const hiderDistanceFromAnchorMeters = (() => {
        if (!$anchorStation || $hider === false) return null;
        const km = turf.distance(
            turf.point([$anchorStation.lng, $anchorStation.lat]),
            turf.point([$hider.longitude, $hider.latitude]),
            { units: "kilometers" },
        );
        return Math.round(km * 1000);
    })();
    const hiderOutsideZone =
        hiderDistanceFromAnchorMeters !== null &&
        hiderDistanceFromAnchorMeters > sizeCfg.hidingZoneRadiusMeters;

    const getQueryCoords = (): { lat: number; lng: number } | null => {
        if ($gps) {
            return { lat: $gps.latitude, lng: $gps.longitude };
        }
        if (map) {
            const c = map.getCenter();
            return { lat: c.lat, lng: c.lng };
        }
        return null;
    };

    const toggleGps = () => {
        const next = !$gpsOn && !followMe.get();
        gpsTrackingEnabled.set(next);
        followMe.set(next);
    };

    const handleSwitchPreset = (key: "vienna" | "austria") => {
        applyRegionPreset(key);
        setGameSizeRule(key === "austria" ? "large" : "medium");
        const cfg = AUSTRIA_PRESETS[key];
        if (map) {
            map.setView(cfg.center, cfg.zoom);
        }
        void broadcastGameSessionSync();
    };

    const handleLockHiderGps = () => {
        if ($gps) {
            hiderMode.set({
                latitude: $gps.latitude,
                longitude: $gps.longitude,
            });
            pickingHiderSpot.set(false);
            if (!hiderAnchorStation.get()) {
                void autoSelectNearestAnchorStation(
                    $gps.latitude,
                    $gps.longitude,
                    1,
                ).then((m) => {
                    if (m) {
                        toast.info(
                            isDe
                                ? `Anchor-Station: ${m.station.name}`
                                : `Anchor station: ${m.station.name}`,
                        );
                    }
                });
            }
            getLocationBadgeAt($gps.latitude, $gps.longitude).then((place) => {
                toast.success(
                    fmt(t.hiderSpotLockedToast, {
                        place:
                            place ||
                            `${$gps.latitude.toFixed(4)}, ${$gps.longitude.toFixed(4)}`,
                    }),
                );
            });
            return;
        }
        if (typeof navigator !== "undefined" && navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    const { latitude, longitude, accuracy } = pos.coords;
                    myGpsLocation.set({
                        latitude,
                        longitude,
                        accuracy,
                        updatedAt: Date.now(),
                    });
                    gpsTrackingEnabled.set(true);
                    followMe.set(true);
                    hiderMode.set({ latitude, longitude });
                    if (!hiderAnchorStation.get()) {
                        void autoSelectNearestAnchorStation(
                            latitude,
                            longitude,
                            1,
                        ).then((m) => {
                            if (m) {
                                toast.info(
                                    isDe
                                        ? `Anchor-Station: ${m.station.name}`
                                        : `Anchor station: ${m.station.name}`,
                                );
                            }
                        });
                    }
                    getLocationBadgeAt(latitude, longitude).then((place) => {
                        toast.success(
                            fmt(t.hiderSpotLockedToast, {
                                place:
                                    place ||
                                    `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
                            }),
                        );
                    });
                },
                () => {
                    pickingHiderSpot.set(true);
                    toast.info(t.pickHiderHint);
                },
                { enableHighAccuracy: true, timeout: 10000 },
            );
        }
    };

    const handlePhotoUpload = async (
        requestId: string,
        file: File | undefined,
    ) => {
        if (!file) return;
        try {
            const dataUrl = await compressImageToDataUrl(file);
            await answerPhotoQuestion(requestId, { photoDataUrl: dataUrl });
        } catch {
            toast.error(isDe ? "Foto-Upload fehlgeschlagen" : "Photo upload failed");
        }
    };

    const timerPillText = (() => {
        if ($session.phase === "hiding_period" && $session.hidingPeriodEndsAt) {
            return `HIDE ${formatDurationMs(Math.max(0, $session.hidingPeriodEndsAt - now))}`;
        }
        if ($session.phase === "moving" && $session.moveEndsAt) {
            return `MOVE ${formatDurationMs(Math.max(0, $session.moveEndsAt - now))}`;
        }
        if ($session.phase === "endgame") {
            return `ENDGAME ${formatDurationMs(runMs)}`;
        }
        if ($session.phase === "paused") {
            return `PAUSE ${formatDurationMs(runMs)}`;
        }
        return formatDurationMs(runMs);
    })();

    return (
        <div className="pointer-events-none fixed inset-0 z-[1025] flex flex-col justify-between p-2 sm:p-3">
            {/* Single Clean Top Game Bar */}
            <div className="flex flex-col items-center gap-1.5 px-2 pt-1">
                <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-full border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-white shadow-lg backdrop-blur">
                    <div
                        data-tutorial-id="region-size-bar"
                        className="flex items-center gap-1"
                    >
                        {$room.connected ? (
                            <div
                                className="flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-200"
                                title={
                                    isDe
                                        ? "Region & Spielgröße sind für diesen Raum fixiert (beim Erstellen eines neuen Raums wählbar)"
                                        : "Region & game size are locked for this room (chosen on room creation)"
                                }
                            >
                                <Lock className="h-3 w-3 text-amber-400" />
                                <span>
                                    {$preset === "austria"
                                        ? "AT"
                                        : t.presetVienna}
                                </span>
                                <span className="text-amber-400 font-bold">
                                    · {sizeCfg.shortLabel}
                                </span>
                            </div>
                        ) : (
                            <>
                                <div className="flex items-center rounded-full bg-slate-800 p-0.5">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            handleSwitchPreset("vienna")
                                        }
                                        className={`rounded-full px-2 py-0.5 text-xs font-medium transition ${
                                            $preset === "vienna"
                                                ? "bg-blue-600 text-white"
                                                : "text-slate-300 hover:text-white"
                                        }`}
                                    >
                                        {t.presetVienna}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            handleSwitchPreset("austria")
                                        }
                                        className={`rounded-full px-2 py-0.5 text-xs font-medium transition ${
                                            $preset === "austria"
                                                ? "bg-blue-600 text-white"
                                                : "text-slate-300 hover:text-white"
                                        }`}
                                    >
                                        {t.presetAustria}
                                    </button>
                                </div>

                                {/* Direct 1-Tap S | M | L Game Size Switcher (Solo/Offline) */}
                                <div
                                    className="flex items-center rounded-full bg-slate-800 p-0.5"
                                    title={
                                        isDe
                                            ? "Spielgröße wählen (Klein / Mittel / Groß)"
                                            : "Select game size (Small / Medium / Large)"
                                    }
                                >
                                    {(
                                        [
                                            "small",
                                            "medium",
                                            "large",
                                        ] as GameSize[]
                                    ).map((sz) => {
                                        const c = GAME_SIZE_CONFIG[sz];
                                        const active = $session.gameSize === sz;
                                        return (
                                            <button
                                                key={sz}
                                                type="button"
                                                onClick={() =>
                                                    handleSwitchGameSize(sz)
                                                }
                                                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold transition ${
                                                    active
                                                        ? "bg-amber-500 text-slate-950"
                                                        : "text-slate-300 hover:text-white"
                                                }`}
                                            >
                                                {c.shortLabel}
                                            </button>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </div>

                    <button
                        type="button"
                        data-tutorial-id="timer-teams-btn"
                        onClick={() => gameControlModalOpen.set(true)}
                        className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-mono font-semibold transition ${
                            $session.phase === "endgame"
                                ? "bg-rose-600 text-white"
                                : $session.phase === "moving"
                                  ? "bg-amber-600 text-white"
                                  : $session.phase === "hiding_period"
                                    ? "bg-indigo-600 text-white"
                                    : "bg-slate-800 text-emerald-300 hover:bg-slate-700"
                        }`}
                        title={
                            isDe
                                ? `Teams & Timer · Verstecker: ${currentHiderTeam?.name || "Team 1"}`
                                : `Teams & Timers · Hider: ${currentHiderTeam?.name || "Team 1"}`
                        }
                    >
                        <Timer className="h-3.5 w-3.5" />
                        <span>{timerPillText}</span>
                    </button>

                    <button
                        type="button"
                        data-tutorial-id="live-room-btn"
                        onClick={() => liveRoomModalOpen.set(true)}
                        className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition ${
                            $room.status === "reconnecting"
                                ? "bg-amber-600 text-white animate-pulse"
                                : $room.connected
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                        }`}
                        title={
                            $room.status === "reconnecting"
                                ? isDe
                                    ? "Verbindung unterbrochen — verbindet neu..."
                                    : "Offline — reconnecting..."
                                : undefined
                        }
                    >
                        <Radio className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">
                            {$room.status === "reconnecting"
                                ? "Offline..."
                                : $room.connected
                                  ? $room.roomCode
                                  : t.liveRoom}
                        </span>
                        <span className="opacity-85">
                            {$room.status === "reconnecting"
                                ? "↻"
                                : $role === "hider"
                                  ? t.roleHider
                                  : $role === "seeker"
                                    ? t.roleSeeker
                                    : "Solo"}
                        </span>
                    </button>

                    <button
                        type="button"
                        data-tutorial-id="map-layers-btn"
                        onClick={() => setLayersPopoverOpen(!layersPopoverOpen)}
                        className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition ${
                            layersPopoverOpen ||
                            $districtOverlay ||
                            $transitOverlay ||
                            $sbahnOverlay ||
                            $tramOverlay
                                ? "bg-indigo-600 text-white"
                                : "bg-slate-800 text-slate-300"
                        }`}
                        title={
                            isDe
                                ? "Karten-Ebenen (Bezirke, U-Bahn, S-Bahn, Bim)"
                                : "Map Layers (Districts, U-Bahn, S-Bahn, Tram)"
                        }
                    >
                        <Layers className="h-3.5 w-3.5" />
                    </button>

                    <button
                        type="button"
                        data-tutorial-id="gps-btn"
                        onClick={toggleGps}
                        className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition ${
                            $gpsOn
                                ? "bg-sky-600 text-white"
                                : "bg-slate-800 text-slate-300 hover:text-white"
                        }`}
                        title={$gpsOn ? t.gpsActive : t.gpsEnable}
                    >
                        <Crosshair className="h-3.5 w-3.5" />
                    </button>

                    <button
                        type="button"
                        onClick={toggleLang}
                        className="rounded-full bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                        {lang.toUpperCase()}
                    </button>

                    <button
                        type="button"
                        data-tutorial-id="option-questions-button"
                        onClick={() => optionsDrawerOpen.set(true)}
                        className="rounded-full bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
                        title={
                            isDe
                                ? "Optionen, Handbuch & Regelbuch"
                                : "Options, Manual & Rulebook"
                        }
                    >
                        <Settings className="h-3.5 w-3.5" />
                    </button>
                </div>

                {/* Consolidated Map Layers Popover */}
                {layersPopoverOpen && (
                    <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/95 px-2.5 py-1.5 text-xs text-white shadow-xl backdrop-blur">
                        <button
                            type="button"
                            onClick={() =>
                                showDistrictOverlay.set(!$districtOverlay)
                            }
                            className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                                $districtOverlay
                                    ? "bg-indigo-600 text-white"
                                    : "bg-slate-800 text-slate-300"
                            }`}
                        >
                            {$preset === "austria"
                                ? isDe
                                    ? "Bundesländer"
                                    : "States"
                                : isDe
                                  ? "Bezirke (1.–23.)"
                                  : "Districts (1–23)"}
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                showTransitOverlay.set(!$transitOverlay)
                            }
                            className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                                $transitOverlay
                                    ? "bg-red-600 text-white"
                                    : "bg-slate-800 text-slate-300"
                            }`}
                        >
                            U-Bahn (U1–U6)
                        </button>
                        <button
                            type="button"
                            onClick={() => showSBahnOverlay.set(!$sbahnOverlay)}
                            className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                                $sbahnOverlay
                                    ? "bg-sky-600 text-white"
                                    : "bg-slate-800 text-slate-300"
                            }`}
                        >
                            S-Bahn
                        </button>
                        <button
                            type="button"
                            onClick={() => showTramOverlay.set(!$tramOverlay)}
                            className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                                $tramOverlay
                                    ? "bg-rose-600 text-white"
                                    : "bg-slate-800 text-slate-300"
                            }`}
                        >
                            {isDe ? "Straßenbahn (Bim)" : "Tram (Bim)"}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                sketchToolMode.set(
                                    $sketchMode === "off" ? "line" : "off",
                                );
                                setLayersPopoverOpen(false);
                            }}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium transition ${
                                $sketchMode !== "off" ||
                                $manualSketches.length > 0
                                    ? "bg-orange-600 text-white"
                                    : "bg-slate-800 text-slate-300"
                            }`}
                        >
                            <Pencil className="h-3 w-3" />
                            {isDe ? "Skizze / Zeichnen" : "Sketch"}
                        </button>
                        <button
                            type="button"
                            onClick={() => setLayersPopoverOpen(false)}
                            className="rounded-full p-0.5 text-slate-400 hover:text-white"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                )}

                {/* Easy Backup Sketch Toolbar (Tap points on map -> Finish Line or Zone) */}
                {$sketchMode !== "off" && (
                    <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-orange-500/80 bg-slate-900/95 px-3 py-2 text-xs text-white shadow-xl backdrop-blur">
                        <div className="flex items-center rounded-full bg-slate-800 p-0.5">
                            <button
                                type="button"
                                onClick={() => {
                                    sketchToolMode.set("line");
                                    activeSketchPoints.set([]);
                                }}
                                className={`rounded-full px-2 py-0.5 font-medium ${
                                    $sketchMode === "line"
                                        ? "bg-orange-600 text-white"
                                        : "text-slate-300"
                                }`}
                            >
                                {isDe ? "Linie" : "Line"}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    sketchToolMode.set("zone");
                                    activeSketchPoints.set([]);
                                }}
                                className={`rounded-full px-2 py-0.5 font-medium ${
                                    $sketchMode === "zone"
                                        ? "bg-orange-600 text-white"
                                        : "text-slate-300"
                                }`}
                            >
                                {isDe ? "Fläche / Box" : "Zone / Box"}
                            </button>
                        </div>
                        <span className="text-orange-200">
                            {isDe
                                ? `Karte antippen (${$activeSketchPoints.length} Pkt.)`
                                : `Tap map (${$activeSketchPoints.length} pts)`}
                        </span>
                        <Button
                            size="sm"
                            className="h-6 bg-emerald-600 hover:bg-emerald-700 px-2 text-[11px] gap-1"
                            disabled={
                                $sketchMode === "line"
                                    ? $activeSketchPoints.length < 2
                                    : $activeSketchPoints.length < 3
                            }
                            onClick={() => {
                                const pts = activeSketchPoints.get();
                                manualSketches.set([
                                    ...manualSketches.get(),
                                    {
                                        id: `sk-${Date.now()}`,
                                        kind: $sketchMode,
                                        points: pts,
                                        color:
                                            $sketchMode === "line"
                                                ? "#f97316"
                                                : "#e11d48",
                                    },
                                ]);
                                activeSketchPoints.set([]);
                            }}
                        >
                            <Check className="h-3 w-3" />
                            {isDe ? "Speichern" : "Save"}
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[11px] gap-1"
                            disabled={
                                $activeSketchPoints.length === 0 &&
                                $manualSketches.length === 0
                            }
                            onClick={() => {
                                const pts = activeSketchPoints.get();
                                if (pts.length > 0) {
                                    activeSketchPoints.set(pts.slice(0, -1));
                                } else {
                                    manualSketches.set(
                                        manualSketches.get().slice(0, -1),
                                    );
                                }
                            }}
                            title={isDe ? "Rückgängig" : "Undo"}
                        >
                            <Undo2 className="h-3 w-3" />
                        </Button>
                        {$manualSketches.length > 0 && (
                            <Button
                                size="sm"
                                variant="destructive"
                                className="h-6 px-2 text-[11px]"
                                onClick={() => {
                                    manualSketches.set([]);
                                    activeSketchPoints.set([]);
                                }}
                            >
                                {isDe ? "Alle löschen" : "Clear"}
                            </Button>
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                activeSketchPoints.set([]);
                                sketchToolMode.set("off");
                            }}
                            className="rounded-full p-0.5 text-slate-400 hover:text-white"
                            title={isDe ? "Zeichnen beenden" : "Close sketch"}
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                )}

                {/* 1-Tap Setup Start Pill while connected in Setup phase */}
                {$room.connected &&
                    $session.phase === "setup" &&
                    $sketchMode === "off" && (
                        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-full border border-emerald-500/70 bg-slate-900/95 px-3 py-1 text-xs text-white shadow-lg backdrop-blur">
                            <span>
                                {isDe ? "Verstecker:" : "Hider:"}{" "}
                                <b className="text-emerald-400">
                                    {currentHiderTeam?.name || "Team 1"}
                                </b>
                            </span>
                            <Button
                                size="sm"
                                className="h-6 gap-1 rounded-full bg-emerald-600 px-2.5 text-[11px] font-semibold hover:bg-emerald-700"
                                onClick={async () => {
                                    resetDeckForNewRound();
                                    startHidingPeriod();
                                    await broadcastGameSessionSync();
                                    const teamLabel =
                                        currentHiderTeam?.name || "Hider";
                                    triggerGameAlert({
                                        kind: "phase",
                                        titleDe: `Versteckzeit gestartet (${teamLabel})`,
                                        titleEn: `Hiding Period Started (${teamLabel})`,
                                        messageDe: `${sizeCfg.hidingPeriodMin} Min. Countdown — Sucher warten bis Ablauf!`,
                                        messageEn: `${sizeCfg.hidingPeriodMin} min countdown — Seekers wait until timer ends!`,
                                    });
                                }}
                            >
                                <Play className="h-3 w-3" />
                                {isDe
                                    ? `Versteckzeit starten (${sizeCfg.hidingPeriodMin}m)`
                                    : `Start Hiding (${sizeCfg.hidingPeriodMin}m)`}
                            </Button>
                        </div>
                    )}

                {/* Hiding Period / Move Phase Persistent Countdown Banner */}
                {$session.phase === "hiding_period" &&
                    $session.hidingPeriodEndsAt && (
                        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-xl border border-indigo-500/80 bg-indigo-950/95 px-3 py-1.5 text-xs text-indigo-100 shadow-lg backdrop-blur">
                            <Clock className="h-4 w-4 text-indigo-300 animate-pulse" />
                            <span>
                                {$role === "hider"
                                    ? isDe
                                        ? `Versteckzeit (${currentHiderTeam?.name || "Hider"}): ${formatDurationMs(Math.max(0, $session.hidingPeriodEndsAt - now))} — Zu deiner Station fahren & GPS sperren!`
                                        : `Hiding Period (${currentHiderTeam?.name || "Hider"}): ${formatDurationMs(Math.max(0, $session.hidingPeriodEndsAt - now))} — Head to station & lock GPS!`
                                    : isDe
                                      ? `Versteckzeit: ${formatDurationMs(Math.max(0, $session.hidingPeriodEndsAt - now))} — Am Start warten! Fragen gesperrt.`
                                      : `Hiding Period: ${formatDurationMs(Math.max(0, $session.hidingPeriodEndsAt - now))} — Wait at start! Questions locked.`}
                            </span>
                        </div>
                    )}

                {$session.phase === "moving" && $session.moveEndsAt && (
                    <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-xl border border-amber-500/80 bg-amber-950/95 px-3 py-1.5 text-xs text-amber-100 shadow-lg backdrop-blur">
                        <TrainFront className="h-4 w-4 text-amber-300 animate-pulse" />
                        <span>
                            {isDe
                                ? `MOVE (${formatDurationMs(Math.max(0, $session.moveEndsAt - now))}): Verstecker wechselt Station (war bei ${$session.lastMoveStationName || "?"}) — Sucher anhalten!`
                                : `MOVE (${formatDurationMs(Math.max(0, $session.moveEndsAt - now))}): Hider relocating (was at ${$session.lastMoveStationName || "?"}) — Seekers pause!`}
                        </span>
                    </div>
                )}

                {/* Live Active Curses Strip (Always visible to Seekers & Hider with auto-running countdown timers!) */}
                {activeCurses.length > 0 && (
                    <div className="pointer-events-auto w-full max-w-md space-y-1.5">
                        {activeCurses.map((curse) => {
                            const leftMs =
                                typeof curse.expiresAt === "number"
                                    ? Math.max(0, curse.expiresAt - now)
                                    : null;
                            return (
                                <div
                                    key={curse.id}
                                    className="rounded-xl border border-rose-500/80 bg-rose-950/95 px-3 py-2 text-xs text-rose-100 shadow-lg backdrop-blur space-y-1"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-bold flex items-center gap-1.5 text-rose-200 min-w-0">
                                            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-400 animate-pulse" />
                                            <span className="truncate">
                                                {isDe
                                                    ? curse.titleDe
                                                    : curse.titleEn}
                                            </span>
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {leftMs !== null && (
                                                <Badge
                                                    variant="destructive"
                                                    className="font-mono text-[11px] px-1.5 py-0"
                                                >
                                                    ⏱ {formatDurationMs(leftMs)}
                                                </Badge>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void broadcastCurseCleared(
                                                        curse.id,
                                                    )
                                                }
                                                className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-semibold hover:bg-white/25"
                                            >
                                                {isDe ? "Erfüllt" : "Clear"}
                                            </button>
                                        </div>
                                    </div>
                                    <p className="text-[11px] leading-snug text-rose-200/90">
                                        {isDe ? curse.effectDe : curse.effectEn}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Live Event Alert Banner (Curse, Veto, Randomize, Move, Phase, Question) */}
                {$activeAlert && (
                    <div
                        className={`pointer-events-auto w-full max-w-md rounded-xl border-2 p-2.5 text-xs shadow-2xl backdrop-blur ${
                            $activeAlert.kind === "curse"
                                ? "border-rose-500 bg-rose-950/95 text-rose-100"
                                : $activeAlert.kind === "veto" ||
                                    $activeAlert.kind === "randomize"
                                  ? "border-amber-500 bg-amber-950/95 text-amber-100"
                                  : $activeAlert.kind === "move"
                                    ? "border-orange-500 bg-orange-950/95 text-orange-100"
                                    : $activeAlert.kind === "phase"
                                      ? "border-emerald-500 bg-emerald-950/95 text-emerald-100"
                                      : "border-sky-500 bg-slate-900/95 text-sky-100"
                        }`}
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2">
                                <BellRing className="h-4 w-4 shrink-0 mt-0.5 animate-bounce" />
                                <div className="space-y-0.5">
                                    <div className="font-bold text-sm">
                                        {isDe
                                            ? $activeAlert.titleDe
                                            : $activeAlert.titleEn}
                                    </div>
                                    <p className="opacity-90 leading-snug">
                                        {isDe
                                            ? $activeAlert.messageDe
                                            : $activeAlert.messageEn}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                                <button
                                    type="button"
                                    onClick={() =>
                                        alertSoundEnabled.set(!$soundOn)
                                    }
                                    className="rounded p-1 hover:bg-white/10"
                                    title={isDe ? "Ton an/aus" : "Mute/Unmute"}
                                >
                                    {$soundOn ? (
                                        <Volume2 className="h-3.5 w-3.5" />
                                    ) : (
                                        <VolumeX className="h-3.5 w-3.5" />
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => dismissGameAlert()}
                                    className="rounded bg-white/15 px-2 py-0.5 font-semibold hover:bg-white/25"
                                >
                                    OK
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Bottom HUD */}
            <div className="flex flex-col items-center gap-2 pb-1">
                {/* Active Question Countdown Banner for Seekers */}
                {$role === "seeker" && activeQ && (
                    <button
                        type="button"
                        onClick={() => investigationModalOpen.set(true)}
                        className="pointer-events-auto flex items-center gap-2 rounded-full border border-amber-500/70 bg-slate-900/95 px-3 py-1 text-xs text-amber-200 shadow-lg hover:bg-slate-800"
                    >
                        <Clock className="h-3.5 w-3.5 text-amber-400" />
                        <span>
                            {isDe ? activeQ.titleDe : activeQ.titleEn} ·{" "}
                            {activeQ.overdueForfeited
                                ? isDe
                                    ? "Zeit abgelaufen (Uhr pausiert)"
                                    : "Overdue (Clock paused)"
                                : formatDurationMs(
                                      Math.max(0, activeQ.deadlineAt - now),
                                  )}
                        </span>
                    </button>
                )}

                {/* Minimized Active Question Pill for Hider (if floating card was dismissed) */}
                {$role === "hider" && $pending.length === 0 && activeQ && (
                    <button
                        type="button"
                        onClick={() => {
                            void hydrateHiderPendingFromActiveQuestion(activeQ);
                            investigationModalOpen.set(true);
                        }}
                        className="pointer-events-auto flex items-center gap-2 rounded-full border-2 border-amber-500 bg-amber-950/95 px-3 py-1.5 text-xs font-semibold text-amber-100 shadow-lg animate-pulse"
                    >
                        <Inbox className="h-3.5 w-3.5 text-amber-300" />
                        <span>
                            {isDe ? "Offene Frage:" : "Pending Question:"}{" "}
                            {isDe ? activeQ.titleDe : activeQ.titleEn} ·{" "}
                            {formatDurationMs(
                                Math.max(0, activeQ.deadlineAt - now),
                            )}
                        </span>
                    </button>
                )}

                {/* Hider Incoming Questions Card */}
                {$role === "hider" && $pending.length > 0 && (
                    <div className="pointer-events-auto w-full max-w-md space-y-2">
                        {$pending.map((item) => {
                            const verdict = isDe
                                ? item.verdictDe
                                : item.verdictEn;
                            const details = isDe
                                ? item.privateDetailsDe
                                : item.privateDetailsEn;
                            const deadlineLeft = item.deadlineAt
                                ? Math.max(0, item.deadlineAt - now)
                                : null;
                            const canVeto =
                                $cardMode === "physical" || Boolean(vetoCard);
                            const canRandomize =
                                $cardMode === "physical" ||
                                Boolean(randomizeCard);
                            return (
                                <div
                                    key={item.requestId}
                                    className="rounded-xl border border-amber-500/70 bg-slate-900/95 p-3 text-white shadow-xl backdrop-blur space-y-2"
                                >
                                    <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                                        <span>
                                            {fmt(t.askedBy, {
                                                name: item.askedBy,
                                            })}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            {deadlineLeft !== null && (
                                                <Badge
                                                    variant={
                                                        deadlineLeft === 0
                                                            ? "destructive"
                                                            : "outline"
                                                    }
                                                    className="font-mono text-[10px]"
                                                >
                                                    {formatDurationMs(
                                                        deadlineLeft,
                                                    )}
                                                </Badge>
                                            )}
                                            {(item.askCount ?? 1) > 1 && (
                                                <Badge
                                                    variant="outline"
                                                    className="border-amber-400 text-amber-300 text-[10px]"
                                                >
                                                    {item.askCount}× Preis
                                                </Badge>
                                            )}
                                            <Badge
                                                variant="secondary"
                                                className="text-[11px]"
                                            >
                                                {item.isPhoto
                                                    ? isDe
                                                        ? item.titleDe
                                                        : item.titleEn
                                                    : describeQuestionShort(
                                                          item.question,
                                                          isDe,
                                                      )}
                                            </Badge>
                                        </div>
                                    </div>

                                    {item.isPhoto ? (
                                        <div className="space-y-2">
                                            <div className="text-sm font-semibold text-purple-300">
                                                📷{" "}
                                                {isDe
                                                    ? item.titleDe
                                                    : item.titleEn}
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                <label className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700">
                                                    <Camera className="h-3.5 w-3.5" />
                                                    {isDe
                                                        ? "Foto wählen / aufnehmen"
                                                        : "Take / Upload Photo"}
                                                    <input
                                                        type="file"
                                                        accept="image/*"
                                                        capture="environment"
                                                        className="hidden"
                                                        onChange={(e) =>
                                                            void handlePhotoUpload(
                                                                item.requestId,
                                                                e.target
                                                                    .files?.[0],
                                                            )
                                                        }
                                                    />
                                                </label>
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    className="h-8 text-xs"
                                                    onClick={() =>
                                                        void answerPhotoQuestion(
                                                            item.requestId,
                                                            {
                                                                sentViaWhatsApp:
                                                                    true,
                                                            },
                                                        )
                                                    }
                                                >
                                                    WhatsApp
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-8 text-xs"
                                                    onClick={() =>
                                                        void answerPhotoQuestion(
                                                            item.requestId,
                                                            {
                                                                cannotAnswer:
                                                                    true,
                                                            },
                                                        )
                                                    }
                                                >
                                                    {isDe
                                                        ? "Nicht möglich"
                                                        : "Cannot Answer"}
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            <div
                                                className={`text-sm font-semibold ${
                                                    item.needsManualAnswer
                                                        ? "text-amber-300"
                                                        : "text-emerald-400"
                                                }`}
                                            >
                                                {item.needsManualAnswer
                                                    ? verdict
                                                    : `${t.autoVerdictLabel} ${verdict}`}
                                            </div>
                                            {details && (
                                                <div className="text-xs text-slate-400">
                                                    {details}
                                                </div>
                                            )}
                                            {item.scheduledSendAt ? (
                                                <div className="rounded-lg border border-indigo-400/70 bg-indigo-950/60 p-2.5 space-y-2">
                                                    <div className="flex items-center justify-between text-xs font-semibold text-indigo-200">
                                                        <span>
                                                            ⏱{" "}
                                                            {isDe
                                                                ? "Antwort vorgemerkt"
                                                                : "Answer Queued"}
                                                        </span>
                                                        <span className="font-mono">
                                                            {formatDurationMs(
                                                                Math.max(
                                                                    0,
                                                                    item.scheduledSendAt -
                                                                        now,
                                                                ),
                                                            )}
                                                        </span>
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-1.5">
                                                        <Button
                                                            size="sm"
                                                            className="h-7 bg-emerald-600 hover:bg-emerald-700 text-xs"
                                                            onClick={() =>
                                                                void sendHiderAnswer(
                                                                    item.requestId,
                                                                    item.scheduledOverrideBoolean,
                                                                )
                                                            }
                                                        >
                                                            {isDe
                                                                ? "Jetzt senden"
                                                                : "Send Now"}
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-7 text-xs"
                                                            onClick={() =>
                                                                cancelScheduledHiderAnswer(
                                                                    item.requestId,
                                                                )
                                                            }
                                                        >
                                                            {isDe
                                                                ? "Abbrechen"
                                                                : "Cancel"}
                                                        </Button>
                                                    </div>
                                                </div>
                                            ) : item.needsManualAnswer ? (
                                                <div className="space-y-1.5">
                                                    {$hider === false && (
                                                        <Button
                                                            size="sm"
                                                            variant="secondary"
                                                            className="w-full h-8 text-xs gap-1"
                                                            onClick={
                                                                handleLockHiderGps
                                                            }
                                                        >
                                                            <Lock className="h-3.5 w-3.5 text-amber-400" />
                                                            {isDe
                                                                ? "GPS sperren & automatisch prüfen"
                                                                : "Lock GPS & Auto-Evaluate"}
                                                        </Button>
                                                    )}
                                                    <div className="grid grid-cols-2 gap-1.5">
                                                        <Button
                                                            size="sm"
                                                            className="bg-emerald-600 hover:bg-emerald-700"
                                                            onClick={() =>
                                                                void sendHiderAnswer(
                                                                    item.requestId,
                                                                    true,
                                                                )
                                                            }
                                                        >
                                                            ✓{" "}
                                                            {isDe
                                                                ? "JA sofort"
                                                                : "YES Now"}
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            className="bg-rose-600 hover:bg-rose-700"
                                                            onClick={() =>
                                                                void sendHiderAnswer(
                                                                    item.requestId,
                                                                    false,
                                                                )
                                                            }
                                                        >
                                                            ✕{" "}
                                                            {isDe
                                                                ? "NEIN sofort"
                                                                : "NO Now"}
                                                        </Button>
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-1.5">
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-7 text-[11px] border-indigo-400/60 text-indigo-200"
                                                            onClick={() =>
                                                                scheduleHiderAnswerAtDeadline(
                                                                    item.requestId,
                                                                    true,
                                                                )
                                                            }
                                                        >
                                                            ⏱{" "}
                                                            {isDe
                                                                ? "JA bei Ende"
                                                                : "YES at End"}
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-7 text-[11px] border-indigo-400/60 text-indigo-200"
                                                            onClick={() =>
                                                                scheduleHiderAnswerAtDeadline(
                                                                    item.requestId,
                                                                    false,
                                                                )
                                                            }
                                                        >
                                                            ⏱{" "}
                                                            {isDe
                                                                ? "NEIN bei Ende"
                                                                : "NO at End"}
                                                        </Button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                                    <Button
                                                        size="sm"
                                                        className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                                                        onClick={() =>
                                                            void sendHiderAnswer(
                                                                item.requestId,
                                                            )
                                                        }
                                                    >
                                                        <Send className="h-3.5 w-3.5" />
                                                        {t.sendAnswer}
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="gap-1.5 border-indigo-400/70 text-indigo-200 hover:bg-indigo-950/60"
                                                        onClick={() =>
                                                            scheduleHiderAnswerAtDeadline(
                                                                item.requestId,
                                                            )
                                                        }
                                                    >
                                                        <Clock className="h-3.5 w-3.5" />
                                                        {isDe
                                                            ? "Bei Timer-Ende"
                                                            : "At Timer End"}
                                                    </Button>
                                                </div>
                                            )}
                                        </>
                                    )}

                                    <div className="flex items-center gap-1.5 pt-0.5">
                                        {canVeto && (
                                            <Button
                                                size="sm"
                                                variant="destructive"
                                                className="h-7 flex-1 gap-1 text-xs"
                                                onClick={async () => {
                                                    if (
                                                        $cardMode ===
                                                            "digital" &&
                                                        vetoCard
                                                    ) {
                                                        playPowerupCard(
                                                            vetoCard.instanceId,
                                                        );
                                                    }
                                                    await vetoActiveQuestion(
                                                        item.requestId,
                                                    );
                                                }}
                                            >
                                                <ShieldBan className="h-3 w-3" />
                                                Veto
                                            </Button>
                                        )}
                                        {canRandomize && (
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                className="h-7 flex-1 gap-1 text-xs"
                                                onClick={async () => {
                                                    const ok =
                                                        await randomizeActiveQuestion(
                                                            item.requestId,
                                                        );
                                                    if (
                                                        ok &&
                                                        $cardMode ===
                                                            "digital" &&
                                                        randomizeCard
                                                    ) {
                                                        playPowerupCard(
                                                            randomizeCard.instanceId,
                                                        );
                                                    }
                                                }}
                                            >
                                                <Shuffle className="h-3 w-3" />
                                                Randomize
                                            </Button>
                                        )}
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 px-2"
                                            onClick={() =>
                                                dismissIncomingQuestion(
                                                    item.requestId,
                                                )
                                            }
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Thermometer 2-step Bar (Live traveled distance + 1-tap GPS Endpoint) */}
                {$thermoStart && $role !== "hider" && (
                    <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-orange-500/70 bg-slate-900/95 px-3 py-1.5 text-xs text-white shadow-lg backdrop-blur">
                        <span>
                            {(() => {
                                if (!$gps) return t.thermoPickEnd;
                                const traveledKm = turf.distance(
                                    turf.point([
                                        $thermoStart.lng,
                                        $thermoStart.lat,
                                    ]),
                                    turf.point([
                                        $gps.longitude,
                                        $gps.latitude,
                                    ]),
                                    { units: "kilometers" },
                                );
                                return isDe
                                    ? `🌡️ ${traveledKm.toFixed(2)} km${$thermoSpec ? ` / ${$thermoSpec.distanceKm} km` : ""} gereist`
                                    : `🌡️ ${traveledKm.toFixed(2)} km${$thermoSpec ? ` / ${$thermoSpec.distanceKm} km` : ""} traveled`;
                            })()}
                        </span>
                        {$gps && (
                            <Button
                                size="sm"
                                className="h-6 bg-orange-600 hover:bg-orange-700 px-2 text-[11px] gap-1"
                                onClick={async () => {
                                    const start = quickThermoStart.get();
                                    const spec = quickThermoSpec.get();
                                    if (!start) return;
                                    quickThermoStart.set(null);
                                    quickThermoSpec.set(null);
                                    const payload = {
                                        id: "thermometer" as const,
                                        data: {
                                            latA: start.lat,
                                            lngA: start.lng,
                                            latB: $gps.latitude,
                                            lngB: $gps.longitude,
                                            warmer: true,
                                        },
                                    };
                                    if (
                                        $room.connected &&
                                        $role === "seeker"
                                    ) {
                                        await askQuestionInRoom(
                                            payload,
                                            spec
                                                ? {
                                                      catalogId: spec.catalogId,
                                                      category: "thermometer",
                                                      titleDe: spec.titleDe,
                                                      titleEn: spec.titleEn,
                                                  }
                                                : undefined,
                                        );
                                    } else {
                                        addQuestion(payload);
                                        if (spec) {
                                            recordLocalQuestionAsked({
                                                catalogId: spec.catalogId,
                                                category: "thermometer",
                                                titleDe: spec.titleDe,
                                                titleEn: spec.titleEn,
                                            });
                                        }
                                    }
                                }}
                            >
                                <MapPin className="h-3 w-3" />
                                {isDe ? "Ziel = Mein GPS" : "End = My GPS"}
                            </Button>
                        )}
                        <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5"
                            onClick={() => {
                                quickThermoStart.set(null);
                                quickThermoSpec.set(null);
                            }}
                        >
                            <X className="h-3.5 w-3.5" />
                        </Button>
                    </div>
                )}

                {/* Hider Anchor Transit Station Picker Popover */}
                {stationPickerOpen && $role === "hider" && (
                    <div className="pointer-events-auto w-full max-w-sm rounded-xl border border-slate-700 bg-slate-900/95 p-3 text-white shadow-xl backdrop-blur space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="flex items-center gap-1.5">
                                <TrainFront className="h-4 w-4 text-amber-400" />
                                {isDe
                                    ? "Anchor-Station (Zentrum der Hiding Zone)"
                                    : "Anchor Station (Hiding Zone Center)"}
                            </span>
                            <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-1.5"
                                onClick={() => setStationPickerOpen(false)}
                            >
                                <X className="h-3.5 w-3.5" />
                            </Button>
                        </div>

                        <div className="flex gap-1.5">
                            <div className="relative flex-1">
                                <Search className="h-3.5 w-3.5 absolute left-2 top-2.5 text-slate-400" />
                                <Input
                                    value={stationQuery}
                                    onChange={(e) =>
                                        setStationQuery(e.target.value)
                                    }
                                    placeholder={
                                        isDe
                                            ? "Station suchen (z.B. Karlsplatz, Hbf)..."
                                            : "Search station..."
                                    }
                                    className="h-8 pl-7 text-xs bg-slate-800 border-slate-700"
                                />
                            </div>
                            <Button
                                size="sm"
                                variant="secondary"
                                className="h-8 text-xs shrink-0"
                                onClick={async () => {
                                    const coords =
                                        $hider !== false
                                            ? {
                                                  lat: $hider.latitude,
                                                  lng: $hider.longitude,
                                              }
                                            : getQueryCoords();
                                    if (!coords) return;
                                    const m =
                                        await autoSelectNearestAnchorStation(
                                            coords.lat,
                                            coords.lng,
                                            50,
                                        );
                                    if (m) {
                                        toast.success(
                                            `${m.station.name} (${Math.round(m.distanceKm * 1000)} m)`,
                                        );
                                        setStationPickerOpen(false);
                                    }
                                }}
                            >
                                {isDe ? "Nächste" : "Nearest"}
                            </Button>
                        </div>

                        <div className="max-h-44 overflow-y-auto space-y-1">
                            {stationResults.map((st) => {
                                const selected = $anchorStation?.id === st.id;
                                return (
                                    <button
                                        key={st.id}
                                        type="button"
                                        onClick={() => {
                                            hiderAnchorStation.set(st);
                                            setStationPickerOpen(false);
                                            toast.success(
                                                isDe
                                                    ? `Anchor-Station: ${st.name}`
                                                    : `Anchor station: ${st.name}`,
                                            );
                                        }}
                                        className={`w-full flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                                            selected
                                                ? "border-amber-400 bg-amber-950/50"
                                                : "border-slate-800 bg-slate-800/60 hover:bg-slate-800"
                                        }`}
                                    >
                                        <span className="font-medium truncate">
                                            {st.name}
                                        </span>
                                        <span className="flex items-center gap-1 shrink-0 ml-2">
                                            {st.lines.length > 0 ? (
                                                st.lines.map((ln) => (
                                                    <Badge
                                                        key={ln}
                                                        variant="secondary"
                                                        className="text-[10px] px-1 py-0"
                                                    >
                                                        {ln}
                                                    </Badge>
                                                ))
                                            ) : (
                                                <Badge
                                                    variant="outline"
                                                    className="text-[10px] px-1 py-0"
                                                >
                                                    {st.operator}
                                                </Badge>
                                            )}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Out-of-Zone Warning for Hider */}
                {$role === "hider" && hiderOutsideZone && $anchorStation && (
                    <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-rose-500 bg-rose-950/90 px-3 py-1 text-xs text-rose-200 shadow-lg">
                        <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                        <span>
                            {isDe
                                ? `Achtung: ${hiderDistanceFromAnchorMeters} m von ${$anchorStation.name} (Limit: ${sizeCfg.hidingZoneRadiusMeters} m)!`
                                : `Warning: ${hiderDistanceFromAnchorMeters} m from ${$anchorStation.name} (limit ${sizeCfg.hidingZoneRadiusMeters} m)!`}
                        </span>
                    </div>
                )}

                {/* Hider 2-Step Readiness Strip during setup / hiding_period */}
                {$role === "hider" &&
                    ($session.phase === "hiding_period" ||
                        ($room.connected && $session.phase === "setup")) &&
                    !hiderOutsideZone && (
                        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-200 shadow-lg backdrop-blur">
                            {$anchorStation && $hider !== false ? (
                                <span className="font-semibold text-emerald-400 px-1">
                                    ✓{" "}
                                    {isDe
                                        ? `Versteck bereit (${hiderDistanceFromAnchorMeters ?? 0} m / ${sizeCfg.hidingZoneRadiusMeters} m)`
                                        : `Spot Ready (${hiderDistanceFromAnchorMeters ?? 0} m / ${sizeCfg.hidingZoneRadiusMeters} m)`}
                                </span>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setStationPickerOpen(true)
                                        }
                                        className={`rounded-full px-2 py-0.5 font-medium transition ${
                                            $anchorStation
                                                ? "bg-emerald-900/70 text-emerald-300"
                                                : "bg-amber-600/80 text-white"
                                        }`}
                                    >
                                        {$anchorStation
                                            ? `✓ ${$anchorStation.name}`
                                            : isDe
                                              ? "1. Station wählen"
                                              : "1. Pick Station"}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleLockHiderGps}
                                        className={`rounded-full px-2 py-0.5 font-medium transition ${
                                            $hider !== false
                                                ? "bg-emerald-900/70 text-emerald-300"
                                                : "bg-blue-600/80 text-white"
                                        }`}
                                    >
                                        {$hider !== false
                                            ? isDe
                                                ? "✓ GPS gesperrt"
                                                : "✓ Spot Locked"
                                            : isDe
                                              ? "2. GPS sperren"
                                              : "2. Lock GPS"}
                                    </button>
                                </>
                            )}
                        </div>
                    )}

                {/* Secondary Tools Popover (Dice/Rules for Hider, Pin Spot, Guide, Reset Map) */}
                {toolsPopoverOpen && (
                    <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/95 px-2.5 py-1.5 text-xs text-white shadow-xl backdrop-blur">
                        {$role === "hider" && (
                            <Button
                                size="sm"
                                variant="secondary"
                                className="h-7 gap-1 px-2 text-xs"
                                onClick={() => {
                                    setToolsPopoverOpen(false);
                                    rulesDiceModalOpen.set(true);
                                }}
                            >
                                <Dices className="h-3.5 w-3.5" />
                                <span>
                                    {isDe ? "Regeln & Würfel" : "Rules & Dice"}
                                </span>
                            </Button>
                        )}
                        {$role === "hider" && (
                            <Button
                                size="sm"
                                variant={$pickingHider ? "default" : "secondary"}
                                className="h-7 gap-1 px-2 text-xs"
                                onClick={() => {
                                    const next = !$pickingHider;
                                    pickingHiderSpot.set(next);
                                    setToolsPopoverOpen(false);
                                    if (next) toast.info(t.pickHiderHint);
                                }}
                            >
                                <MapPin className="h-3.5 w-3.5" />
                                <span>
                                    {isDe ? "Pin auf Karte" : "Pin on Map"}
                                </span>
                            </Button>
                        )}
                        <Button
                            size="sm"
                            variant="secondary"
                            className="h-7 gap-1 px-2 text-xs"
                            onClick={() => {
                                setToolsPopoverOpen(false);
                                showTutorial.set(true);
                            }}
                        >
                            <Compass className="h-3.5 w-3.5" />
                            <span>Guide</span>
                        </Button>
                        <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 gap-1 px-2 text-xs"
                            onClick={() => {
                                setToolsPopoverOpen(false);
                                resetMapDialogOpen.set(true);
                            }}
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{isDe ? "Reset" : "Reset"}</span>
                        </Button>
                        <button
                            type="button"
                            onClick={() => setToolsPopoverOpen(false)}
                            className="rounded-full p-0.5 text-slate-400 hover:text-white"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                )}

                {/* Clean Single-Row Bottom Bar */}
                {$role === "hider" ? (
                    <div className="pointer-events-auto flex items-center justify-center gap-1 rounded-2xl border border-slate-700/80 bg-slate-900/90 px-2 py-1.5 text-white shadow-xl backdrop-blur">
                        <Button
                            size="sm"
                            data-tutorial-id="hider-deck-btn"
                            className={`relative h-8 gap-1 px-2.5 text-xs font-semibold ${
                                hasPendingDraws
                                    ? "bg-amber-500 text-slate-950 hover:bg-amber-400 animate-pulse font-bold"
                                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                            }`}
                            onClick={() => hiderDeckModalOpen.set(true)}
                        >
                            <Layers className="h-3.5 w-3.5" />
                            <span>
                                {hasPendingDraws
                                    ? isDe
                                        ? "🎴 Ziehen!"
                                        : "🎴 Draw!"
                                    : `Deck (${$deckState.hand.length}/${$deckState.maxHandSize})`}
                            </span>
                        </Button>
                        <Button
                            size="sm"
                            variant={activeQ ? "default" : "secondary"}
                            className={`relative h-8 gap-1 px-2 text-xs ${
                                activeQ
                                    ? "bg-amber-600 hover:bg-amber-700 text-white"
                                    : ""
                            }`}
                            onClick={() => investigationModalOpen.set(true)}
                            title={
                                isDe
                                    ? "Fragen-Posteingang & Verlauf"
                                    : "Question Inbox & Log"
                            }
                        >
                            <Inbox className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">
                                {isDe ? "Fragen" : "Inbox"}
                            </span>
                            {activeQ ? (
                                <span className="ml-0.5 rounded-full bg-white/25 px-1 text-[10px] font-bold">
                                    1
                                </span>
                            ) : (
                                $session.questionLog.length > 0 && (
                                    <span className="text-[10px] opacity-80">
                                        {$session.questionLog.length}
                                    </span>
                                )
                            )}
                        </Button>
                        <Button
                            size="sm"
                            data-tutorial-id="hider-station-btn"
                            variant={$anchorStation ? "secondary" : "outline"}
                            className={`h-8 gap-1 px-2 text-xs ${
                                $anchorStation
                                    ? "border-amber-500/70 text-amber-300"
                                    : ""
                            }`}
                            onClick={() =>
                                setStationPickerOpen(!stationPickerOpen)
                            }
                            title={
                                isDe
                                    ? "Hiding-Zone Transit-Station wählen"
                                    : "Select Hiding Zone Transit Station"
                            }
                        >
                            <TrainFront className="h-3.5 w-3.5" />
                            <span className="max-w-[78px] sm:max-w-[110px] truncate">
                                {$anchorStation ? $anchorStation.name : "Station"}
                            </span>
                        </Button>
                        <Button
                            size="sm"
                            data-tutorial-id="hider-lock-btn"
                            variant={$hider !== false ? "secondary" : "default"}
                            className="h-8 gap-1 px-2 text-xs"
                            onClick={handleLockHiderGps}
                            title={
                                $hider !== false
                                    ? fmt(t.hiderLockedAt, {
                                          place: hiderDistrictBadge || "...",
                                      })
                                    : t.hiderUnlocked
                            }
                        >
                            {$hider !== false ? (
                                <Lock className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                                <Unlock className="h-3.5 w-3.5 text-amber-400" />
                            )}
                            <span className="max-w-[72px] sm:max-w-none truncate">
                                {$hider !== false
                                    ? hiderDistrictBadge || "Locked"
                                    : "GPS"}
                            </span>
                        </Button>
                        <Button
                            size="sm"
                            variant={toolsPopoverOpen ? "default" : "secondary"}
                            className="h-8 px-2 text-xs"
                            onClick={() =>
                                setToolsPopoverOpen(!toolsPopoverOpen)
                            }
                            title={
                                isDe
                                    ? "Regeln, Würfel, Pin & Reset"
                                    : "Rules, Dice, Pin & Reset"
                            }
                        >
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </div>
                ) : (
                    <div className="pointer-events-auto flex items-center justify-center gap-1.5 rounded-2xl border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-white shadow-xl backdrop-blur">
                        {gpsDistrictBadge && (
                            <Badge
                                variant="secondary"
                                className="gap-1 bg-sky-900/80 text-sky-100 hidden sm:inline-flex"
                            >
                                <MapPin className="h-3 w-3" />
                                {gpsDistrictBadge}
                            </Badge>
                        )}
                        <Button
                            size="sm"
                            data-tutorial-id="ask-question-btn"
                            className="h-8 gap-1.5 bg-blue-600 px-3 text-xs font-semibold hover:bg-blue-700"
                            onClick={() => investigationModalOpen.set(true)}
                        >
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>
                                {isDe
                                    ? `Frage stellen (${availableQuestionCount})`
                                    : `Ask Question (${availableQuestionCount})`}
                            </span>
                        </Button>
                        {$questions.length > 0 && (
                            <Button
                                size="sm"
                                variant="secondary"
                                className="h-8 gap-1 px-2 text-xs font-medium"
                                onClick={() =>
                                    SidebarContext.get().toggleSidebar()
                                }
                                title={
                                    isDe
                                        ? "Aktive Karten-Filter bearbeiten"
                                        : "Edit active map filters"
                                }
                            >
                                <Filter className="h-3.5 w-3.5 text-sky-400" />
                                <span>{$questions.length}</span>
                            </Button>
                        )}
                        <Button
                            size="sm"
                            variant="secondary"
                            className="h-8 gap-1 px-2 text-xs font-medium"
                            onClick={() => rulesDiceModalOpen.set(true)}
                            title={isDe ? "Regeln & Würfel" : "Rules & Dice"}
                        >
                            <Dices className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">
                                {isDe ? "Regeln" : "Rules"}
                            </span>
                        </Button>
                        <Button
                            size="sm"
                            variant={toolsPopoverOpen ? "default" : "secondary"}
                            className="h-8 px-2 text-xs"
                            onClick={() =>
                                setToolsPopoverOpen(!toolsPopoverOpen)
                            }
                            title={
                                isDe ? "Guide & Reset" : "Guide & Reset Map"
                            }
                        >
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </div>
                )}
            </div>

            {/* Confirmation Dialog for Resetting Map / Starting Clean Round */}
            <Dialog
                open={$resetDialogOpen}
                onOpenChange={(v) => resetMapDialogOpen.set(v)}
            >
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-rose-400">
                            <Trash2 className="h-5 w-5" />
                            {isDe ? "Karte zurücksetzen?" : "Reset Map?"}
                        </DialogTitle>
                        <DialogDescription>
                            {isDe
                                ? "Wähle, ob du nur deine Karten-Markierungen löschen oder eine komplett neue Runde für alle starten möchtest."
                                : "Choose whether to clear only your map overlays/questions or reset the entire round for everyone."}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2.5 pt-1">
                        <Button
                            type="button"
                            className="w-full justify-start gap-2 bg-rose-600 hover:bg-rose-700 text-white"
                            onClick={async () => {
                                resetMapState({ clearHiderSpot: true });
                                clearQuestionLogAndActive();
                                await broadcastGameSessionSync();
                                resetMapDialogOpen.set(false);
                                toast.success(
                                    isDe
                                        ? "Karte, Fragen-Verlauf & Versteck geleert!"
                                        : "Map, Question Log & Spot cleared!",
                                    { autoClose: 2200 },
                                );
                            }}
                        >
                            <Trash2 className="h-4 w-4 shrink-0" />
                            <span className="text-left">
                                {isDe
                                    ? "Karte, Verlauf & Versteck leeren"
                                    : "Clear Map, Question Log & Spot"}
                            </span>
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full justify-start gap-2 border-rose-500/60 text-rose-300 hover:bg-rose-950/60"
                            onClick={async () => {
                                resetMapState({ clearHiderSpot: true });
                                resetDeckForNewRound();
                                resetEntireGameSession({
                                    keepTeams: true,
                                    keepRounds: true,
                                });
                                await broadcastGameSessionSync();
                                resetMapDialogOpen.set(false);
                                toast.info(
                                    isDe
                                        ? "Komplette Runde, Timer & Verlauf zurückgesetzt!"
                                        : "Full round, timers & log reset!",
                                    { autoClose: 2500 },
                                );
                            }}
                        >
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span className="text-left">
                                {isDe
                                    ? "Komplette Runde & Timer zurücksetzen"
                                    : "Reset Full Round & Timers"}
                            </span>
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            className="w-full"
                            onClick={() => resetMapDialogOpen.set(false)}
                        >
                            {isDe ? "Abbrechen" : "Cancel"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
};
