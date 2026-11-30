import { useStore } from "@nanostores/react";
import * as turf from "@turf/turf";
import {
    Ban,
    BookOpen,
    Camera,
    Check,
    HelpCircle,
    History,
    Lock,
    Send,
    Thermometer,
} from "lucide-react";
import { useState } from "react";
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

export const InvestigationBookModal = () => {
    const open = useStore(investigationModalOpen);
    const $session = useStore(gameSession);
    const $room = useStore(roomState);
    const $role = useStore(playerRole);
    const $gps = useStore(myGpsLocation);
    const $thermoStart = useStore(quickThermoStart);
    const map = useStore(leafletMapContext);
    const { lang } = useI18n();
    const isDe = lang === "de";

    const [activeTab, setActiveTab] = useState<QuestionCategory | "log">(
        "matching",
    );
    const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);
    const [customRadarKm, setCustomRadarKm] = useState("3");

    const sizeCfg = GAME_SIZE_CONFIG[$session.gameSize];
    const blockingCurseActive = hasActiveBlockingCurse($session);
    const activeQ = $session.activeQuestion;
    const spottyCategory = $session.spottyMemoryDisabledCategory;
    const phaseBlocksQuestions =
        $session.phase === "hiding_period" || $session.phase === "moving";

    const getAnchorCoords = (): { lat: number; lng: number } | null => {
        if ($gps) return { lat: $gps.latitude, lng: $gps.longitude };
        if (map) {
            const c = map.getCenter();
            return { lat: c.lat, lng: c.lng };
        }
        return { lat: 48.2082, lng: 16.3738 };
    };

    const canAskCategory = (cat: QuestionCategory) => {
        if (cat === "tentacles" && !sizeCfg.tentaclesAllowed) return false;
        if (spottyCategory === cat) return false;
        return true;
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
            // Manual IRL question (e.g. Sea Level, Street/Path, Landmass, Intl Border, Metro Lines)
            // Record in log / notify room as a manual question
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

    return (
        <Dialog
            open={open}
            onOpenChange={(v) => investigationModalOpen.set(v)}
        >
            <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                            <BookOpen className="h-5 w-5 text-blue-400" />
                            {isDe
                                ? "Ermittlungsbuch (80 Fragen)"
                                : "Investigation Book (80 Questions)"}
                        </span>
                        <Badge variant="outline">
                            {sizeCfg.shortLabel} ·{" "}
                            {isDe ? sizeCfg.labelDe : sizeCfg.labelEn}
                        </Badge>
                    </DialogTitle>
                    <DialogDescription>
                        {isDe
                            ? "Offizielle Metrische Regeln · Immer nur 1 aktive Frage gleichzeitig · Kein Google Street View"
                            : "Official Metric Rules · Max 1 pending question at a time · No Google Street View"}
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

                {/* Category Tabs */}
                <div className="flex flex-wrap gap-1">
                    {CATEGORY_ORDER.map((cat) => {
                        const info = QUESTION_CATEGORIES[cat];
                        const lockedBySize =
                            cat === "tentacles" && !sizeCfg.tentaclesAllowed;
                        const lockedBySpotty = spottyCategory === cat;
                        return (
                            <Button
                                key={cat}
                                size="sm"
                                variant={
                                    activeTab === cat ? "default" : "outline"
                                }
                                className="h-8 text-xs gap-1"
                                onClick={() => setActiveTab(cat)}
                            >
                                {(lockedBySize || lockedBySpotty) && (
                                    <Lock className="h-3 w-3 text-amber-400" />
                                )}
                                {isDe ? info.labelDe : info.labelEn}
                            </Button>
                        );
                    })}
                    <Button
                        size="sm"
                        variant={activeTab === "log" ? "default" : "outline"}
                        className="h-8 text-xs gap-1"
                        onClick={() => setActiveTab("log")}
                    >
                        <History className="h-3 w-3" />
                        {isDe ? "Verlauf" : "Log"} ({$session.questionLog.length}
                        )
                    </Button>
                </div>

                {activeTab !== "log" ? (
                    <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                        {(() => {
                            const catInfo = QUESTION_CATEGORIES[activeTab];
                            const limitMin =
                                $session.gameSize === "large"
                                    ? catInfo.timeLimitMinLarge
                                    : catInfo.timeLimitMinSmallMed;
                            return (
                                <div className="rounded-lg bg-muted/60 p-2.5 text-xs space-y-1">
                                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                                        <span className={catInfo.colorClass}>
                                            {isDe
                                                ? catInfo.formatDe
                                                : catInfo.formatEn}
                                        </span>
                                        <Badge variant="secondary">
                                            {isDe
                                                ? `${catInfo.draw} ziehen / ${catInfo.keep} behalten · ${limitMin} Min.`
                                                : `Draw ${catInfo.draw}, Keep ${catInfo.keep} · ${limitMin} min`}
                                        </Badge>
                                    </div>
                                    {activeTab === "tentacles" &&
                                        !sizeCfg.tentaclesAllowed && (
                                            <div className="text-amber-400 font-medium">
                                                {isDe
                                                    ? "Tentakel-Fragen sind in kleinen Spielen (S) laut Regelbuch gesperrt."
                                                    : "Tentacle questions cannot be used in Small (S) games."}
                                            </div>
                                        )}
                                    {spottyCategory === activeTab && (
                                        <div className="text-rose-400 font-medium">
                                            {isDe
                                                ? "Gesperrt durch „Fluch des löchrigen Gedächtnisses“!"
                                                : "Disabled by Curse of Spotty Memory!"}
                                        </div>
                                    )}
                                    {activeTab === "thermometer" &&
                                        $thermoStart && (
                                            <div className="flex items-center justify-between rounded bg-amber-950/50 px-2 py-1 text-amber-200">
                                                <span className="flex items-center gap-1">
                                                    <Thermometer className="h-3.5 w-3.5" />
                                                    {currentThermoDistKm !==
                                                    null
                                                        ? isDe
                                                            ? `Bisher gereist: ${currentThermoDistKm.toFixed(2)} km Luftlinie`
                                                            : `Traveled so far: ${currentThermoDistKm.toFixed(2)} km crow-flies`
                                                        : isDe
                                                          ? "Startpunkt gesetzt"
                                                          : "Start point set"}
                                                </span>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-6 text-xs"
                                                    onClick={() =>
                                                        quickThermoStart.set(
                                                            null,
                                                        )
                                                    }
                                                >
                                                    Reset
                                                </Button>
                                            </div>
                                        )}
                                </div>
                            );
                        })()}

                        {OFFICIAL_QUESTIONS.filter(
                            (q) => q.category === activeTab,
                        ).map((spec) => {
                            const availableSize = isQuestionAvailableForSize(
                                spec,
                                $session.gameSize,
                            );
                            const banned = $session.bannedCatalogIds.includes(
                                spec.catalogId,
                            );
                            const askCount =
                                $session.askedCounts[spec.catalogId] ?? 0;
                            const nextMultiplier = askCount + 1;
                            const catInfo = QUESTION_CATEGORIES[spec.category];
                            const disabled =
                                !availableSize ||
                                banned ||
                                !canAskCategory(spec.category) ||
                                Boolean(activeQ) ||
                                phaseBlocksQuestions ||
                                blockingCurseActive;

                            const note = isDe
                                ? spec.ruleNoteDe
                                : spec.ruleNoteEn;

                            return (
                                <div
                                    key={spec.catalogId}
                                    className="rounded-lg border p-2.5 flex flex-col gap-1.5"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-medium text-sm">
                                                    {isDe
                                                        ? spec.titleDe
                                                        : spec.titleEn}
                                                </span>
                                                {spec.austriaExtra && (
                                                    <Badge
                                                        variant="outline"
                                                        className="text-[10px]"
                                                    >
                                                        AT Extra
                                                    </Badge>
                                                )}
                                                {!availableSize && (
                                                    <Badge
                                                        variant="secondary"
                                                        className="text-[10px]"
                                                    >
                                                        Min:{" "}
                                                        {
                                                            GAME_SIZE_CONFIG[
                                                                spec.minSize
                                                            ].shortLabel
                                                        }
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
                                            <div className="text-[11px] text-muted-foreground">
                                                {isDe
                                                    ? spec.subGroupDe
                                                    : spec.subGroupEn}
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
                                                            expandedNoteId ===
                                                                spec.catalogId
                                                                ? null
                                                                : spec.catalogId,
                                                        )
                                                    }
                                                >
                                                    <HelpCircle className="h-4 w-4" />
                                                </Button>
                                            )}
                                            {spec.mapKind?.id === "radar" &&
                                                spec.mapKind.custom && (
                                                    <Input
                                                        type="number"
                                                        min={0.1}
                                                        step={0.5}
                                                        value={customRadarKm}
                                                        onChange={(e) =>
                                                            setCustomRadarKm(
                                                                e.target.value,
                                                            )
                                                        }
                                                        className="h-8 w-16 text-xs"
                                                    />
                                                )}
                                            <Button
                                                size="sm"
                                                disabled={disabled}
                                                className={`h-8 gap-1 text-xs ${
                                                    askCount > 0
                                                        ? "bg-amber-600 hover:bg-amber-700 text-white"
                                                        : ""
                                                }`}
                                                onClick={() =>
                                                    void handleAskSpec(spec)
                                                }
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
                                    {expandedNoteId === spec.catalogId &&
                                        note && (
                                            <p className="text-xs text-muted-foreground bg-muted/50 rounded p-2">
                                                {note}
                                            </p>
                                        )}
                                </div>
                            );
                        })}
                    </div>
                ) : (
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
