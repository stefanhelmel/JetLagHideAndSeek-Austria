import { useStore } from "@nanostores/react";
import * as turf from "@turf/turf";
import {
    AlertTriangle,
    ArrowLeft,
    Ban,
    BookOpen,
    Camera,
    Check,
    Clock,
    Compass,
    Crosshair,
    HelpCircle,
    History,
    Inbox,
    Lock,
    MapPin,
    Radar,
    Ruler,
    Search,
    Send,
    ShieldBan,
    Shuffle,
    Thermometer,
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
import { getLocationBadgeAt } from "@/lib/austria-data";
import {
    addQuestion,
    followMe,
    gamePreset,
    gpsTrackingEnabled,
    hiderMode,
    investigationModalOpen,
    leafletMapContext,
    myGpsLocation,
    pendingIncomingQuestions,
    playerRole,
    quickThermoSpec,
    quickThermoStart,
} from "@/lib/context";
import { cardMode, hiderDeckState, playPowerupCard } from "@/lib/deck";
import {
    formatDurationMs,
    gameSession,
    hasActiveBlockingCurse,
    recordLocalQuestionAsked,
    useGameTimers,
} from "@/lib/game-session";
import { useI18n } from "@/lib/i18n";
import {
    answerPhotoQuestion,
    askManualQuestionInRoom,
    askPhotoQuestionInRoom,
    askQuestionInRoom,
    cancelScheduledHiderAnswer,
    compressImageToDataUrl,
    hydrateHiderPendingFromActiveQuestion,
    randomizeActiveQuestion,
    roomState,
    scheduleHiderAnswerAtDeadline,
    sendHiderAnswer,
    vetoActiveQuestion,
} from "@/lib/room";
import {
    GAME_SIZE_CONFIG,
    isQuestionAvailableForSize,
    OFFICIAL_QUESTIONS,
    type OfficialQuestionSpec,
    QUESTION_CATEGORIES,
    type QuestionCategory,
} from "@/lib/rules";

const CATEGORY_ORDER: QuestionCategory[] = [
    "matching",
    "measuring",
    "radar",
    "thermometer",
    "photo",
    "tentacles",
];

function CategoryIcon({ cat, className }: { cat: QuestionCategory; className?: string }) {
    switch (cat) {
        case "matching":
            return <Compass className={className} />;
        case "measuring":
            return <Ruler className={className} />;
        case "radar":
            return <Crosshair className={className} />;
        case "thermometer":
            return <Thermometer className={className} />;
        case "photo":
            return <Camera className={className} />;
        case "tentacles":
            return <Radar className={className} />;
    }
}

export const InvestigationBookModal = () => {
    const open = useStore(investigationModalOpen);
    const $session = useStore(gameSession);
    const $preset = useStore(gamePreset);
    const $room = useStore(roomState);
    const $role = useStore(playerRole);
    const $gps = useStore(myGpsLocation);
    const $hider = useStore(hiderMode);
    const $pending = useStore(pendingIncomingQuestions);
    const $deckState = useStore(hiderDeckState);
    const $cardMode = useStore(cardMode);
    const $thermoStart = useStore(quickThermoStart);
    const map = useStore(leafletMapContext);
    const now = useGameTimers();
    const { lang } = useI18n();
    const isDe = lang === "de";
    const isHider = $role === "hider";

    const [step, setStep] = useState<"categories" | "pick" | "log">("categories");
    const [selectedCat, setSelectedCat] = useState<QuestionCategory | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);
    const [customRadarKm, setCustomRadarKm] = useState("3");
    const [anchorBadge, setAnchorBadge] = useState<string | null>(null);

    useEffect(() => {
        if (open) {
            setStep(isHider ? "log" : "categories");
            setSelectedCat(null);
            setSearchQuery("");
            setExpandedNoteId(null);
            if (isHider && $session.activeQuestion) {
                void hydrateHiderPendingFromActiveQuestion($session.activeQuestion);
            }
        }
    }, [open, isHider]);

    useEffect(() => {
        if (!open || isHider) return;
        const c = $gps
            ? { lat: $gps.latitude, lng: $gps.longitude }
            : map
              ? { lat: map.getCenter().lat, lng: map.getCenter().lng }
              : { lat: 48.2082, lng: 16.3738 };
        let cancelled = false;
        getLocationBadgeAt(c.lat, c.lng)
            .then((b) => {
                if (!cancelled) setAnchorBadge(b);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [open, isHider, $gps?.latitude, $gps?.longitude]);

    const sizeCfg = GAME_SIZE_CONFIG[$session.gameSize];
    const blockingCurseActive = hasActiveBlockingCurse($session);
    const activeQ = $session.activeQuestion;
    const spottyCategory = $session.spottyMemoryDisabledCategory;
    const phaseBlocksQuestions =
        $session.phase === "hiding_period" || $session.phase === "moving";

    // Filter categories and questions strictly for the active Game Size (S / M / L)
    const availableCategories = CATEGORY_ORDER.filter((cat) => {
        if (cat === "tentacles" && !sizeCfg.tentaclesAllowed) return false;
        return OFFICIAL_QUESTIONS.some(
            (q) =>
                q.category === cat &&
                isQuestionAvailableForSize(q, $session.gameSize),
        );
    });

    const getAvailableForCat = (cat: QuestionCategory): OfficialQuestionSpec[] =>
        OFFICIAL_QUESTIONS.filter(
            (q) =>
                q.category === cat &&
                isQuestionAvailableForSize(q, $session.gameSize),
        );

    const totalAvailableCount = availableCategories.reduce(
        (sum, cat) => sum + getAvailableForCat(cat).length,
        0,
    );

    const getAnchorCoords = (): { lat: number; lng: number } | null => {
        if ($gps) return { lat: $gps.latitude, lng: $gps.longitude };
        if (map) {
            const c = map.getCenter();
            return { lat: c.lat, lng: c.lng };
        }
        return { lat: 48.2082, lng: 16.3738 };
    };

    const handleAskSpec = async (spec: OfficialQuestionSpec) => {
        if ($session.phase === "hiding_period") {
            toast.warn(
                isDe
                    ? "Versteckzeit läuft noch! Fragen sind erst nach Start der Suche erlaubt."
                    : "Hiding period is still active! Wait until seeking begins.",
            );
            return;
        }
        if ($session.phase === "moving") {
            toast.warn(
                isDe
                    ? "Move-Phase aktiv! Während der Verstecker umzieht, keine Fragen erlaubt."
                    : "Move phase active! Cannot ask questions while hider relocates.",
            );
            return;
        }
        if (activeQ) {
            toast.warn(
                isDe
                    ? "Es läuft bereits eine unbeantwortete Frage!"
                    : "Wait for the current question to be answered first!",
            );
            return;
        }
        if (blockingCurseActive) {
            toast.warn(
                isDe
                    ? "Ein aktiver Fluch blockiert Fragen — erst im Runden-Menü als erledigt markieren."
                    : "An active curse is blocking questions — clear it in Round Controls first.",
            );
            return;
        }
        if ($session.bannedCatalogIds.includes(spec.catalogId)) return;
        if (!isQuestionAvailableForSize(spec, $session.gameSize)) return;
        if (spottyCategory === spec.category) return;

        const coords = getAnchorCoords();
        if (!coords) return;

        if (spec.category === "photo") {
            investigationModalOpen.set(false);
            await askPhotoQuestionInRoom(spec);
            return;
        }

        if (spec.mapKind?.id === "thermometer") {
            if (!$thermoStart) {
                quickThermoStart.set(coords);
                quickThermoSpec.set({
                    catalogId: spec.catalogId,
                    titleDe: spec.titleDe,
                    titleEn: spec.titleEn,
                    distanceKm: spec.mapKind.distanceKm,
                });
                investigationModalOpen.set(false);
                toast.info(
                    isDe
                        ? `Thermometer (${spec.mapKind.distanceKm} km) gestartet! Tippe am Ziel auf der Karte oder nutze GPS.`
                        : `Thermometer (${spec.mapKind.distanceKm} km) started! Tap map or use GPS at your end point.`,
                    { autoClose: 3500 },
                );
                return;
            }
            const start = $thermoStart;
            quickThermoStart.set(null);
            quickThermoSpec.set(null);
            const payload = {
                id: "thermometer" as const,
                data: {
                    latA: start.lat,
                    lngA: start.lng,
                    latB: coords.lat,
                    lngB: coords.lng,
                    warmer: true,
                },
            };
            investigationModalOpen.set(false);
            if ($room.connected && $role === "seeker") {
                await askQuestionInRoom(payload, {
                    catalogId: spec.catalogId,
                    category: "thermometer",
                    titleDe: spec.titleDe,
                    titleEn: spec.titleEn,
                });
            } else {
                addQuestion(payload);
                recordLocalQuestionAsked({
                    catalogId: spec.catalogId,
                    category: "thermometer",
                    titleDe: spec.titleDe,
                    titleEn: spec.titleEn,
                });
            }
            return;
        }

        let payload: any = null;
        if (spec.mapKind?.id === "radar") {
            const radiusKm = spec.mapKind.custom
                ? Math.max(0.05, parseFloat(customRadarKm) || 3)
                : spec.mapKind.radiusKm;
            payload = {
                id: "radius",
                data: {
                    lat: coords.lat,
                    lng: coords.lng,
                    radius: radiusKm,
                    unit: "kilometers",
                    within: true,
                },
            };
        } else if (spec.mapKind?.id === "matching") {
            payload = {
                id: "matching",
                data: {
                    type: spec.mapKind.type,
                    lat: coords.lat,
                    lng: coords.lng,
                    same: true,
                    ...(spec.mapKind.adminLevel
                        ? { cat: { adminLevel: spec.mapKind.adminLevel } }
                        : {}),
                },
            };
        } else if (spec.mapKind?.id === "measuring") {
            payload = {
                id: "measuring",
                data: {
                    type: spec.mapKind.type,
                    lat: coords.lat,
                    lng: coords.lng,
                    hiderCloser: true,
                    ...(spec.mapKind.adminLevel
                        ? { cat: { adminLevel: spec.mapKind.adminLevel } }
                        : {}),
                },
            };
        } else if (spec.mapKind?.id === "tentacles") {
            payload = {
                id: "tentacles",
                data: {
                    lat: coords.lat,
                    lng: coords.lng,
                    radius: spec.mapKind.radiusKm,
                    unit: "kilometers",
                    locationType: spec.mapKind.locationType,
                    location: false,
                },
            };
        } else {
            investigationModalOpen.set(false);
            if ($room.connected && $role === "seeker") {
                await askManualQuestionInRoom(spec);
            } else {
                const { askCount } = recordLocalQuestionAsked({
                    catalogId: spec.catalogId,
                    category: spec.category,
                    titleDe: spec.titleDe,
                    titleEn: spec.titleEn,
                });
                toast.info(
                    `${isDe ? spec.titleDe : spec.titleEn}${askCount > 1 ? ` (${askCount}×)` : ""}`,
                );
            }
            return;
        }

        investigationModalOpen.set(false);
        if ($room.connected && $role === "seeker") {
            await askQuestionInRoom(payload, {
                catalogId: spec.catalogId,
                category: spec.category,
                titleDe: spec.titleDe,
                titleEn: spec.titleEn,
            });
        } else {
            recordLocalQuestionAsked({
                catalogId: spec.catalogId,
                category: spec.category,
                titleDe: spec.titleDe,
                titleEn: spec.titleEn,
            });
            addQuestion(payload);
        }
    };

    const currentThermoDistKm =
        $thermoStart && $gps
            ? turf.distance(
                  turf.point([$thermoStart.lng, $thermoStart.lat]),
                  turf.point([$gps.longitude, $gps.latitude]),
                  { units: "kilometers" },
              )
            : null;

    const renderQuestionRow = (spec: OfficialQuestionSpec) => {
        const banned = $session.bannedCatalogIds.includes(spec.catalogId);
        const askCount = $session.askedCounts[spec.catalogId] ?? 0;
        const nextMultiplier = askCount + 1;
        const catInfo = QUESTION_CATEGORIES[spec.category];
        const disabled =
            banned ||
            Boolean(activeQ) ||
            phaseBlocksQuestions ||
            blockingCurseActive;
        const note = isDe ? spec.ruleNoteDe : spec.ruleNoteEn;

        return (
            <div
                key={spec.catalogId}
                className="rounded-lg border border-border/80 bg-card/60 p-2.5 flex flex-col gap-1.5"
            >
                <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-sm">
                                {isDe ? spec.titleDe : spec.titleEn}
                            </span>
                            {spec.austriaExtra && (
                                <Badge variant="outline" className="text-[10px]">
                                    AT
                                </Badge>
                            )}
                            {banned && (
                                <Badge
                                    variant="destructive"
                                    className="text-[10px] gap-1"
                                >
                                    <Ban className="h-2.5 w-2.5" />
                                    Drained Brain
                                </Badge>
                            )}
                            {askCount > 0 && !banned && (
                                <Badge
                                    variant="outline"
                                    className="text-[10px] text-amber-400 border-amber-500/60"
                                >
                                    {nextMultiplier}×{" "}
                                    {isDe
                                        ? `(${nextMultiplier}× ${catInfo.draw}z/${catInfo.keep}b)`
                                        : `(${nextMultiplier}× Draw ${catInfo.draw}/Keep ${catInfo.keep})`}
                                </Badge>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        {note && (
                            <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() =>
                                    setExpandedNoteId(
                                        expandedNoteId === spec.catalogId
                                            ? null
                                            : spec.catalogId,
                                    )
                                }
                            >
                                <HelpCircle className="h-4 w-4" />
                            </Button>
                        )}
                        <Button
                            size="sm"
                            disabled={disabled}
                            className={`h-8 gap-1 text-xs ${
                                askCount > 0
                                    ? "bg-amber-600 hover:bg-amber-700 text-white"
                                    : ""
                            }`}
                            onClick={() => void handleAskSpec(spec)}
                        >
                            {spec.category === "photo" ? (
                                <Camera className="h-3.5 w-3.5" />
                            ) : (
                                <Send className="h-3.5 w-3.5" />
                            )}
                            {askCount > 0
                                ? `${nextMultiplier}× ${isDe ? "Fragen" : "Ask"}`
                                : isDe
                                  ? "Fragen"
                                  : "Ask"}
                        </Button>
                    </div>
                </div>
                {expandedNoteId === spec.catalogId && note && (
                    <p className="text-xs text-muted-foreground bg-muted/50 rounded p-2">
                        {note}
                    </p>
                )}
            </div>
        );
    };

    const renderCategoryPicker = () => (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto pr-1">
            {availableCategories.map((cat) => {
                const info = QUESTION_CATEGORIES[cat];
                const items = getAvailableForCat(cat);
                const limitMin =
                    $session.gameSize === "large"
                        ? info.timeLimitMinLarge
                        : info.timeLimitMinSmallMed;
                const lockedBySpotty = spottyCategory === cat;

                return (
                    <button
                        key={cat}
                        type="button"
                        disabled={lockedBySpotty}
                        onClick={() => {
                            setSelectedCat(cat);
                            setSearchQuery("");
                            setStep("pick");
                        }}
                        className={`rounded-xl border p-3.5 text-left transition flex flex-col gap-2 ${
                            lockedBySpotty
                                ? "border-rose-600/50 bg-rose-950/20 opacity-60 cursor-not-allowed"
                                : "border-border bg-muted/30 hover:border-blue-500/70 hover:bg-muted/60"
                        }`}
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-bold text-sm">
                                <span
                                    className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-white ${info.badgeBg}`}
                                >
                                    <CategoryIcon
                                        cat={cat}
                                        className="h-4 w-4"
                                    />
                                </span>
                                {isDe ? info.labelDe : info.labelEn}
                            </span>
                            {lockedBySpotty ? (
                                <Badge
                                    variant="destructive"
                                    className="text-[10px] gap-1"
                                >
                                    <Lock className="h-3 w-3" />
                                    Spotty Memory
                                </Badge>
                            ) : (
                                <Badge variant="secondary" className="text-[11px]">
                                    {items.length}
                                </Badge>
                            )}
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-2">
                            {isDe ? info.formatDe : info.formatEn}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <span>
                                {isDe
                                    ? `${info.draw} ziehen / ${info.keep} behalten`
                                    : `Draw ${info.draw}, Keep ${info.keep}`}
                            </span>
                            <span>·</span>
                            <span>{limitMin} min</span>
                        </div>
                    </button>
                );
            })}
        </div>
    );

    const renderStep2Pick = () => {
        if (!selectedCat) return null;
        const catInfo = QUESTION_CATEGORIES[selectedCat];
        const limitMin =
            $session.gameSize === "large"
                ? catInfo.timeLimitMinLarge
                : catInfo.timeLimitMinSmallMed;
        const items = getAvailableForCat(selectedCat);

        if (selectedCat === "radar") {
            const fixed = items.filter((q) => !q.mapKind || !("custom" in q.mapKind && q.mapKind.custom));
            const customSpec = items.find(
                (q) => q.mapKind?.id === "radar" && q.mapKind.custom,
            );
            const customAskCount = customSpec
                ? ($session.askedCounts[customSpec.catalogId] ?? 0)
                : 0;
            return (
                <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                    <div className="grid grid-cols-3 gap-2">
                        {fixed.map((spec) => {
                            const askCount =
                                $session.askedCounts[spec.catalogId] ?? 0;
                            const banned =
                                $session.bannedCatalogIds.includes(
                                    spec.catalogId,
                                );
                            const disabled =
                                banned ||
                                Boolean(activeQ) ||
                                phaseBlocksQuestions ||
                                blockingCurseActive;
                            const shortLabel = spec.titleEn.replace(
                                /^Radar\s+/i,
                                "",
                            );
                            return (
                                <Button
                                    key={spec.catalogId}
                                    variant={
                                        askCount > 0 ? "outline" : "secondary"
                                    }
                                    disabled={disabled}
                                    className={`h-12 flex flex-col items-center justify-center gap-0.5 text-sm font-bold ${
                                        askCount > 0
                                            ? "border-amber-500/80 text-amber-300"
                                            : ""
                                    }`}
                                    onClick={() => void handleAskSpec(spec)}
                                >
                                    <span>{shortLabel}</span>
                                    {askCount > 0 && (
                                        <span className="text-[10px] font-semibold">
                                            {askCount + 1}× Preis
                                        </span>
                                    )}
                                </Button>
                            );
                        })}
                    </div>

                    {customSpec && (
                        <div className="rounded-xl border border-border p-3 space-y-2 bg-muted/30">
                            <div className="flex items-center justify-between text-xs font-semibold">
                                <span>
                                    {isDe
                                        ? "Freie Distanz wählen (km)"
                                        : "Choose custom distance (km)"}
                                </span>
                                {customAskCount > 0 && (
                                    <Badge
                                        variant="outline"
                                        className="border-amber-500 text-amber-300 text-[10px]"
                                    >
                                        {customAskCount + 1}× Preis
                                    </Badge>
                                )}
                            </div>
                            <div className="flex items-center gap-2">
                                <Input
                                    type="number"
                                    min={0.1}
                                    step={0.5}
                                    value={customRadarKm}
                                    onChange={(e) =>
                                        setCustomRadarKm(e.target.value)
                                    }
                                    className="h-9 w-28 text-sm"
                                />
                                <span className="text-xs text-muted-foreground">
                                    km
                                </span>
                                <Button
                                    size="sm"
                                    className={`ml-auto gap-1 ${
                                        customAskCount > 0
                                            ? "bg-amber-600 hover:bg-amber-700"
                                            : ""
                                    }`}
                                    disabled={
                                        Boolean(activeQ) ||
                                        phaseBlocksQuestions ||
                                        blockingCurseActive ||
                                        $session.bannedCatalogIds.includes(
                                            customSpec.catalogId,
                                        )
                                    }
                                    onClick={() =>
                                        void handleAskSpec(customSpec)
                                    }
                                >
                                    <Send className="h-3.5 w-3.5" />
                                    {customAskCount > 0
                                        ? `${customAskCount + 1}× ${isDe ? "Fragen" : "Ask"}`
                                        : isDe
                                          ? "Fragen"
                                          : "Ask"}
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            );
        }

        const qLower = searchQuery.trim().toLowerCase();
        const filtered = qLower
            ? items.filter(
                  (q) =>
                      q.titleDe.toLowerCase().includes(qLower) ||
                      q.titleEn.toLowerCase().includes(qLower) ||
                      q.subGroupDe.toLowerCase().includes(qLower),
              )
            : items;

        // Group cleanly by subGroupDe (putting Admin/Transit first in Vienna preset)
        const groups = new Map<string, OfficialQuestionSpec[]>();
        for (const item of filtered) {
            const key = isDe ? item.subGroupDe : item.subGroupEn;
            const list = groups.get(key) || [];
            list.push(item);
            groups.set(key, list);
        }
        const priorityGroups =
            $preset === "vienna"
                ? ["Verwaltung", "Administration", "Verkehr", "Transit", "Transit-Related"]
                : [];
        const sortedEntries = Array.from(groups.entries()).sort((a, b) => {
            const ia = priorityGroups.indexOf(a[0]);
            const ib = priorityGroups.indexOf(b[0]);
            if (ia !== -1 || ib !== -1) {
                return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
            }
            return 0;
        });

        return (
            <div className="flex-1 flex flex-col gap-2 overflow-hidden">
                <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className={catInfo.colorClass}>
                        {isDe ? catInfo.formatDe : catInfo.formatEn}
                    </span>
                    <Badge variant="secondary">
                        {isDe
                            ? `${catInfo.draw}z / ${catInfo.keep}b · ${limitMin} Min.`
                            : `Draw ${catInfo.draw}, Keep ${catInfo.keep} · ${limitMin}m`}
                    </Badge>
                </div>

                {selectedCat === "thermometer" && $thermoStart && (
                    <div className="flex items-center justify-between rounded-lg bg-amber-950/50 border border-amber-600/50 px-3 py-1.5 text-xs text-amber-200">
                        <span className="flex items-center gap-1.5">
                            <Thermometer className="h-3.5 w-3.5" />
                            {currentThermoDistKm !== null
                                ? isDe
                                    ? `Bisher gereist: ${currentThermoDistKm.toFixed(2)} km Luftlinie`
                                    : `Traveled: ${currentThermoDistKm.toFixed(2)} km`
                                : isDe
                                  ? "Startpunkt gesetzt"
                                  : "Start point set"}
                        </span>
                        <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 text-xs"
                            onClick={() => quickThermoStart.set(null)}
                        >
                            Reset
                        </Button>
                    </div>
                )}

                {items.length >= 8 && (
                    <div className="relative">
                        <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={
                                isDe ? "Frage filtern..." : "Filter questions..."
                            }
                            className="h-8 pl-8 text-xs"
                        />
                    </div>
                )}

                <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                    {sortedEntries.map(([groupName, groupItems]) => (
                        <div key={groupName} className="space-y-1.5">
                            {sortedEntries.length > 1 && (
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
                                    {groupName}
                                </div>
                            )}
                            <div className="space-y-1.5">
                                {groupItems.map(renderQuestionRow)}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    const effectiveStep = isHider ? "log" : step;
    const pendingForActive = activeQ
        ? $pending.find((p) => p.requestId === activeQ.requestId)
        : undefined;
    const vetoCard = $deckState.hand.find((c) => c.defId === "veto");
    const randomizeCard = $deckState.hand.find((c) => c.defId === "randomize");

    const handleInboxPhotoUpload = async (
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

    return (
        <Dialog
            open={open}
            onOpenChange={(v) => investigationModalOpen.set(v)}
        >
            <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                            {!isHider && effectiveStep !== "categories" ? (
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2 -ml-1 gap-1"
                                    onClick={() => {
                                        setStep("categories");
                                        setSelectedCat(null);
                                    }}
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                </Button>
                            ) : isHider ? (
                                <Inbox className="h-5 w-5 text-amber-400" />
                            ) : (
                                <BookOpen className="h-5 w-5 text-blue-400" />
                            )}
                            {isHider
                                ? isDe
                                    ? "Fragen-Posteingang & Verlauf"
                                    : "Question Inbox & Log"
                                : effectiveStep === "pick" && selectedCat
                                  ? isDe
                                      ? QUESTION_CATEGORIES[selectedCat].labelDe
                                      : QUESTION_CATEGORIES[selectedCat].labelEn
                                  : effectiveStep === "log"
                                    ? isDe
                                        ? "Fragen-Verlauf"
                                        : "Question Log"
                                    : isDe
                                      ? `Frage stellen (${totalAvailableCount} für ${sizeCfg.shortLabel})`
                                      : `Ask Question (${totalAvailableCount} for ${sizeCfg.shortLabel})`}
                        </span>

                        <div className="flex items-center gap-1.5">
                            <Badge variant="outline">
                                {sizeCfg.shortLabel} ·{" "}
                                {isDe ? sizeCfg.labelDe : sizeCfg.labelEn}
                            </Badge>
                            {!isHider && effectiveStep !== "log" && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs gap-1"
                                    onClick={() => setStep("log")}
                                >
                                    <History className="h-3.5 w-3.5" />
                                    {$session.questionLog.length +
                                        (activeQ ? 1 : 0)}
                                </Button>
                            )}
                        </div>
                    </DialogTitle>
                    <DialogDescription>
                        {isHider
                            ? isDe
                                ? "Offene Sucher-Fragen direkt beantworten + Verlauf dieser Runde"
                                : "Answer pending Seeker questions & review this round's log"
                            : effectiveStep === "categories"
                              ? isDe
                                  ? `Schritt 1: Kategorie wählen · Nur für ${sizeCfg.labelDe} erlaubte Fragen sichtbar`
                                  : `Step 1: Pick category · Filtered strictly for ${sizeCfg.labelEn}`
                              : effectiveStep === "pick"
                                ? isDe
                                    ? "Schritt 2: Exakte Frage auswählen · Wiederholungen kosten 2×"
                                    : "Step 2: Pick exact question · Re-asks cost 2×"
                                : isDe
                                  ? "Aktive & bisherige Fragen dieser Runde"
                                  : "Active & past questions from this round"}
                    </DialogDescription>
                </DialogHeader>

                {!isHider && effectiveStep !== "log" && (
                    <div
                        className={`rounded-lg border px-3 py-1.5 text-xs flex items-center justify-between gap-2 ${
                            $gps
                                ? "border-emerald-500/40 bg-emerald-950/25 text-emerald-200"
                                : "border-amber-500/50 bg-amber-950/30 text-amber-200"
                        }`}
                    >
                        <span className="flex items-center gap-1.5 truncate">
                            {$gps ? (
                                <MapPin className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                            ) : (
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                            )}
                            <span className="truncate">
                                {$gps
                                    ? isDe
                                        ? `Ab deinem GPS (${anchorBadge || "Aktiv"})`
                                        : `From your GPS (${anchorBadge || "Active"})`
                                    : isDe
                                      ? `GPS aus — nutzt Kartenmitte (${anchorBadge || "Karte"})`
                                      : `GPS off — uses map center (${anchorBadge || "Map"})`}
                            </span>
                        </span>
                        {!$gps && (
                            <Button
                                size="sm"
                                variant="secondary"
                                className="h-6 px-2 text-[11px] shrink-0"
                                onClick={() => {
                                    gpsTrackingEnabled.set(true);
                                    followMe.set(true);
                                }}
                            >
                                {isDe ? "GPS an" : "Enable GPS"}
                            </Button>
                        )}
                    </div>
                )}

                {!isHider &&
                    (activeQ || blockingCurseActive || phaseBlocksQuestions) && (
                        <div className="rounded-lg border border-amber-500/60 bg-amber-950/40 px-3 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
                            <span>
                                {phaseBlocksQuestions
                                    ? $session.phase === "hiding_period"
                                        ? isDe
                                            ? "⏳ Versteckzeit läuft noch — Fragen erst freigeschaltet, sobald die Suche startet!"
                                            : "⏳ Hiding period active — questions unlock once seeking begins!"
                                        : isDe
                                          ? "🚆 Move-Phase aktiv — Sucher dürfen erst nach Ablauf wieder fragen!"
                                          : "🚆 Move phase active — wait until relocate timer ends!"
                                    : blockingCurseActive
                                      ? isDe
                                          ? "⚠️ Aktiver Fluch blockiert weitere Fragen!"
                                          : "⚠️ Active curse is blocking questions!"
                                      : isDe
                                        ? `⏳ Warte auf Antwort: ${activeQ?.titleDe} (${formatDurationMs(Math.max(0, (activeQ?.deadlineAt ?? now) - now))})`
                                        : `⏳ Waiting for answer: ${activeQ?.titleEn} (${formatDurationMs(Math.max(0, (activeQ?.deadlineAt ?? now) - now))})`}
                            </span>
                        </div>
                    )}

                {effectiveStep === "categories" && renderCategoryPicker()}
                {effectiveStep === "pick" && renderStep2Pick()}
                {effectiveStep === "log" && (
                    <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                        {/* Active Unanswered Question Card (Always visible to both Hider & Seeker!) */}
                        {activeQ && (
                            <div className="rounded-xl border-2 border-amber-500/80 bg-amber-950/25 p-3 space-y-2.5">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-bold text-amber-300 flex items-center gap-1.5">
                                        <Clock className="h-3.5 w-3.5 animate-pulse" />
                                        {isDe ? "Offene Frage" : "Active Question"}
                                        {" · "}
                                        {activeQ.askedBy}
                                    </span>
                                    <Badge
                                        variant={
                                            activeQ.overdueForfeited ||
                                            activeQ.deadlineAt <= now
                                                ? "destructive"
                                                : "secondary"
                                        }
                                        className="font-mono text-xs"
                                    >
                                        {activeQ.overdueForfeited ||
                                        activeQ.deadlineAt <= now
                                            ? isDe
                                                ? "ABGELAUFEN"
                                                : "OVERDUE"
                                            : formatDurationMs(
                                                  Math.max(
                                                      0,
                                                      activeQ.deadlineAt - now,
                                                  ),
                                              )}
                                    </Badge>
                                </div>
                                <div className="text-sm font-semibold">
                                    {isDe ? activeQ.titleDe : activeQ.titleEn}
                                    {activeQ.askCount > 1 && (
                                        <Badge
                                            variant="outline"
                                            className="ml-2 border-amber-400 text-amber-300 text-[10px]"
                                        >
                                            {activeQ.askCount}× Preis
                                        </Badge>
                                    )}
                                </div>

                                {isHider ? (
                                    <div className="space-y-2">
                                        {activeQ.isPhoto ? (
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
                                                            void handleInboxPhotoUpload(
                                                                activeQ.requestId,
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
                                                            activeQ.requestId,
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
                                                            activeQ.requestId,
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
                                        ) : (
                                            <>
                                                {pendingForActive?.scheduledSendAt ? (
                                                    <div className="rounded-lg border border-indigo-400/70 bg-indigo-950/60 p-2.5 space-y-2">
                                                        <div className="text-xs font-semibold text-indigo-200 flex items-center justify-between gap-2">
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
                                                                        pendingForActive.scheduledSendAt -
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
                                                                        activeQ.requestId,
                                                                        pendingForActive.scheduledOverrideBoolean,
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
                                                                        activeQ.requestId,
                                                                    )
                                                                }
                                                            >
                                                                {isDe
                                                                    ? "Abbrechen"
                                                                    : "Cancel"}
                                                            </Button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <>
                                                        {pendingForActive && (
                                                            <div className="text-xs font-medium text-emerald-300">
                                                                {isDe
                                                                    ? pendingForActive.verdictDe
                                                                    : pendingForActive.verdictEn}
                                                            </div>
                                                        )}
                                                        {pendingForActive &&
                                                            !pendingForActive.needsManualAnswer && (
                                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                                                    <Button
                                                                        size="sm"
                                                                        className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                                                                        onClick={() =>
                                                                            void sendHiderAnswer(
                                                                                activeQ.requestId,
                                                                            )
                                                                        }
                                                                    >
                                                                        <Send className="h-3.5 w-3.5" />
                                                                        {isDe
                                                                            ? "Sofort senden"
                                                                            : "Send Now"}
                                                                    </Button>
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        className="gap-1.5 border-indigo-400/70 text-indigo-200 hover:bg-indigo-950/60"
                                                                        onClick={() =>
                                                                            scheduleHiderAnswerAtDeadline(
                                                                                activeQ.requestId,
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
                                                        <div className="grid grid-cols-2 gap-1.5">
                                                            <Button
                                                                size="sm"
                                                                variant={
                                                                    !pendingForActive ||
                                                                    pendingForActive.needsManualAnswer
                                                                        ? "default"
                                                                        : "outline"
                                                                }
                                                                className={
                                                                    !pendingForActive ||
                                                                    pendingForActive.needsManualAnswer
                                                                        ? "bg-emerald-600 hover:bg-emerald-700"
                                                                        : ""
                                                                }
                                                                onClick={() =>
                                                                    void sendHiderAnswer(
                                                                        activeQ.requestId,
                                                                        true,
                                                                    )
                                                                }
                                                            >
                                                                ✓{" "}
                                                                {isDe
                                                                    ? "JA senden"
                                                                    : "Send YES"}
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant={
                                                                    !pendingForActive ||
                                                                    pendingForActive.needsManualAnswer
                                                                        ? "default"
                                                                        : "outline"
                                                                }
                                                                className={
                                                                    !pendingForActive ||
                                                                    pendingForActive.needsManualAnswer
                                                                        ? "bg-rose-600 hover:bg-rose-700"
                                                                        : ""
                                                                }
                                                                onClick={() =>
                                                                    void sendHiderAnswer(
                                                                        activeQ.requestId,
                                                                        false,
                                                                    )
                                                                }
                                                            >
                                                                ✕{" "}
                                                                {isDe
                                                                    ? "NEIN senden"
                                                                    : "Send NO"}
                                                            </Button>
                                                        </div>
                                                        {(!pendingForActive ||
                                                            pendingForActive.needsManualAnswer) &&
                                                            pendingForActive && (
                                                                <div className="grid grid-cols-2 gap-1.5">
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        className="h-7 text-[11px] border-indigo-400/60 text-indigo-200"
                                                                        onClick={() =>
                                                                            scheduleHiderAnswerAtDeadline(
                                                                                activeQ.requestId,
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
                                                                                activeQ.requestId,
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
                                                            )}
                                                    </>
                                                )}
                                                {$hider === false && (
                                                    <p className="text-[11px] text-amber-300/90">
                                                        {isDe
                                                            ? "Tipp: Sperre dein Versteck-GPS in der unteren Leiste für automatische Ja/Nein-Auswertung."
                                                            : "Tip: Lock your Hider GPS on the bottom bar for automatic Yes/No evaluation."}
                                                    </p>
                                                )}
                                            </>
                                        )}

                                        <div className="flex items-center gap-1.5 pt-1">
                                            {($cardMode === "physical" ||
                                                Boolean(vetoCard)) && (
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
                                                            activeQ.requestId,
                                                        );
                                                    }}
                                                >
                                                    <ShieldBan className="h-3 w-3" />
                                                    Veto
                                                </Button>
                                            )}
                                            {($cardMode === "physical" ||
                                                Boolean(randomizeCard)) && (
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    className="h-7 flex-1 gap-1 text-xs"
                                                    onClick={async () => {
                                                        const ok =
                                                            await randomizeActiveQuestion(
                                                                activeQ.requestId,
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
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-xs text-muted-foreground">
                                        {isDe
                                            ? "Warte auf Antwort des Versteckers. Bei Ablauf der Zeit pausiert die Versteck-Uhr automatisch."
                                            : "Waiting for Hider reply. If the deadline expires, the hiding clock pauses automatically."}
                                    </p>
                                )}
                            </div>
                        )}

                        {$session.questionLog.length === 0 && !activeQ ? (
                            <p className="text-sm text-muted-foreground text-center py-6">
                                {isDe
                                    ? "Noch keine Fragen in dieser Runde."
                                    : "No questions asked in this round yet."}
                            </p>
                        ) : (
                            $session.questionLog.map((entry) => (
                                <div
                                    key={entry.id}
                                    className="rounded-lg border p-2.5 space-y-1.5"
                                >
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                        <span className="font-semibold">
                                            {isDe
                                                ? entry.titleDe
                                                : entry.titleEn}
                                        </span>
                                        <Badge
                                            variant={
                                                entry.vetoed
                                                    ? "destructive"
                                                    : "secondary"
                                            }
                                            className="text-[10px]"
                                        >
                                            {entry.askedBy}
                                        </Badge>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-xs text-emerald-400">
                                        <Check className="h-3.5 w-3.5" />
                                        {isDe
                                            ? entry.answerSummaryDe
                                            : entry.answerSummaryEn}
                                    </div>
                                    {entry.photoDataUrl && (
                                        <img
                                            src={entry.photoDataUrl}
                                            alt={entry.titleEn}
                                            className="max-h-56 rounded border object-contain bg-black"
                                        />
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
};
