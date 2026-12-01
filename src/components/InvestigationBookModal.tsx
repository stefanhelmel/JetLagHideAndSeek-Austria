import { useStore } from "@nanostores/react";
import * as turf from "@turf/turf";
import {
    ArrowLeft,
    Ban,
    BookOpen,
    Camera,
    Check,
    Compass,
    Crosshair,
    HelpCircle,
    History,
    Lock,
    Radar,
    Ruler,
    Search,
    Send,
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
import {
    addQuestion,
    gamePreset,
    investigationModalOpen,
    leafletMapContext,
    myGpsLocation,
    playerRole,
    quickThermoStart,
} from "@/lib/context";
import {
    gameSession,
    hasActiveBlockingCurse,
    recordLocalQuestionAsked,
} from "@/lib/game-session";
import { useI18n } from "@/lib/i18n";
import {
    askPhotoQuestionInRoom,
    askQuestionInRoom,
    roomState,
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
    const $thermoStart = useStore(quickThermoStart);
    const map = useStore(leafletMapContext);
    const { lang } = useI18n();
    const isDe = lang === "de";

    const [step, setStep] = useState<"categories" | "pick" | "log">("categories");
    const [selectedCat, setSelectedCat] = useState<QuestionCategory | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);
    const [customRadarKm, setCustomRadarKm] = useState("3");

    useEffect(() => {
        if (open) {
            setStep("categories");
            setSelectedCat(null);
            setSearchQuery("");
            setExpandedNoteId(null);
        }
    }, [open]);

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
                investigationModalOpen.set(false);
                toast.info(
                    isDe
                        ? `Thermometer (${spec.mapKind.distanceKm} km) gestartet! Tippe am Zielpunkt auf die Karte.`
                        : `Thermometer (${spec.mapKind.distanceKm} km) started! Tap the map at your end point.`,
                    { autoClose: 3500 },
                );
                return;
            }
            const start = $thermoStart;
            quickThermoStart.set(null);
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
                await askPhotoQuestionInRoom({
                    ...spec,
                    category: spec.category,
                });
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

    return (
        <Dialog
            open={open}
            onOpenChange={(v) => investigationModalOpen.set(v)}
        >
            <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                            {step !== "categories" ? (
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
                            ) : (
                                <BookOpen className="h-5 w-5 text-blue-400" />
                            )}
                            {step === "pick" && selectedCat
                                ? isDe
                                    ? QUESTION_CATEGORIES[selectedCat].labelDe
                                    : QUESTION_CATEGORIES[selectedCat].labelEn
                                : step === "log"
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
                            {step !== "log" && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs gap-1"
                                    onClick={() => setStep("log")}
                                >
                                    <History className="h-3.5 w-3.5" />
                                    {$session.questionLog.length}
                                </Button>
                            )}
                        </div>
                    </DialogTitle>
                    <DialogDescription>
                        {step === "categories"
                            ? isDe
                                ? `Schritt 1: Kategorie wählen · Nur für ${sizeCfg.labelDe} erlaubte Fragen sichtbar`
                                : `Step 1: Pick category · Filtered strictly for ${sizeCfg.labelEn}`
                            : step === "pick"
                              ? isDe
                                  ? "Schritt 2: Exakte Frage auswählen · Wiederholungen kosten 2×"
                                  : "Step 2: Pick exact question · Re-asks cost 2×"
                              : isDe
                                ? "Bisherige Fragen & Foto-Antworten dieser Runde"
                                : "Questions & photo answers from this round"}
                    </DialogDescription>
                </DialogHeader>

                {(activeQ || blockingCurseActive || phaseBlocksQuestions) && (
                    <div className="rounded-lg border border-amber-500/60 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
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
                                ? `⏳ Warte auf Antwort: ${activeQ?.titleDe}`
                                : `⏳ Waiting for answer: ${activeQ?.titleEn}`}
                    </div>
                )}

                {step === "categories" && renderCategoryPicker()}
                {step === "pick" && renderStep2Pick()}
                {step === "log" && (
                    <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                        {$session.questionLog.length === 0 ? (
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
