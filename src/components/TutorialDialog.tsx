import { useStore } from "@nanostores/react";
import {
    ChevronLeft,
    ChevronRight,
    Compass,
    Shield,
    X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    myTeamId,
    onboardingDone,
    playerRole,
    showTutorial,
} from "@/lib/context";
import { syncRoleFromTeamBinding } from "@/lib/game-session";
import { useI18n } from "@/lib/i18n";
import { roomState } from "@/lib/room";

interface GuideStep {
    targetSelector: string;
    titleDe: string;
    titleEn: string;
    bodyDe: string;
    bodyEn: string;
}

const SEEKER_STEPS: GuideStep[] = [
    {
        targetSelector: '[data-tutorial-id="region-size-bar"]',
        titleDe: "1. Wien / Österreich & Größe S / M / L",
        titleEn: "1. Region & Game Size (S / M / L)",
        bodyDe:
            "Region (Wien/AT) und Spielgröße (S/M/L) werden beim Erstellen des Raums fixiert und hier angezeigt (🔒). Zeitlimits, Boni und sichtbare Fragen passen sich automatisch exakt an.",
        bodyEn:
            "Region (Vienna/AT) and game size (S/M/L) are locked on room creation and shown here (🔒). Time limits, bonuses, and visible questions adapt automatically.",
    },
    {
        targetSelector: '[data-tutorial-id="live-room-btn"]',
        titleDe: "2. Live-Raum & Team-Lobby",
        titleEn: "2. Live Room & Team Lobby",
        bodyDe:
            "Code/QR scannen, Namen eingeben und in der Team-Lobby dein Team wählen — deine Rolle (Sucher/Verstecker) steuert sich automatisch. Bleibt bei Page-Reload aktiv; bei U-Bahn-Funkloch erscheint gelb „Offline... ↻“.",
        bodyEn:
            "Join via QR/code, pick your name & team in the Lobby — your role syncs automatically. Survives page reload and shows amber 'Offline... ↻' in subway tunnels.",
    },
    {
        targetSelector: '[data-tutorial-id="timer-teams-btn"]',
        titleDe: "3. Versteckzeit, Flüche & Gefunden!",
        titleEn: "3. Hiding Timer, Curses & Caught!",
        bodyDe:
            "Starte per 1-Tap die Versteckzeit (Countdown läuft für alle synchron!). Aktive Flüche mit Timer erscheinen live am Screen. Mit „Gefunden! (Rotieren)“ wird der Run gezählt und direkt zum nächsten Team gewechselt.",
        bodyEn:
            "Start the synced hiding countdown in 1 tap. Active curse timers appear live on screen. 'Caught! (Next Team)' logs score + bonus and automatically rotates roles.",
    },
    {
        targetSelector: '[data-tutorial-id="ask-question-btn"]',
        titleDe: "4. Frage stellen & Thermometer",
        titleEn: "4. Ask Questions & Thermometer",
        bodyDe:
            "2-Schritt-Assistent (Kategorie → exakte Frage) mit GPS-/Karten-Check. Bei Thermometer misst ein Banner live deine Distanz + Button „Ziel = Mein GPS“. Nicht-Karten-Fragen beantwortet der Verstecker direkt mit JA/NEIN. 2× gleiche Frage = doppelte Karten!",
        bodyEn:
            "2-step wizard with GPS/map indicator. Thermometer shows live distance + 1-tap 'End = My GPS'. Non-map questions get YES/NO answers. Re-asking costs 2×!",
    },
    {
        targetSelector: '[data-tutorial-id="map-layers-btn"]',
        titleDe: "5. Öffi-Ebenen & Backup-Skizze",
        titleEn: "5. Transit Layers & Sketch Tool",
        bodyDe:
            "Schalte alle 23 Wiener Bezirke, U1–U6, S-Bahn und Bim (inkl. Badner Bahn) ein/aus — plus das einfache ✏️ Skizze-Tool (Linie oder Fläche), falls du selbst etwas einzeichnen willst.",
        bodyEn:
            "Toggle all 23 Vienna districts, U1–U6, S-Bahn, Trams (incl. Badner Bahn), plus the quick ✏️ Sketch tool (Line or Box) anytime.",
    },
];

const HIDER_STEPS: GuideStep[] = [
    {
        targetSelector: '[data-tutorial-id="live-room-btn"]',
        titleDe: "1. Team-Lobby & 100 % Datenschutz",
        titleEn: "1. Team Lobby & 100% Privacy",
        bodyDe:
            "Tritt über die QR Team-Lobby deinem Team bei — deine Rolle wechselt automatisch auf Verstecker. Deine GPS-Position, Anchor-Station und Kartenhand bleiben zu 100 % geheim auf deinem Handy!",
        bodyEn:
            "Join your team in the QR Lobby — your role switches to Hider automatically. GPS spot, Anchor Station, and cards never leave your device!",
    },
    {
        targetSelector: '[data-tutorial-id="hider-station-btn"]',
        titleDe: "2. 2-Schritt-Checkliste: Anchor-Station",
        titleEn: "2. 2-Step Checklist: Anchor Station",
        bodyDe:
            "Wähle während der Versteckzeit deine Ziel-Station (U-Bahn, S-Bahn oder ÖBB) über den Picker oder die Checkliste („1. Station wählen“). Dein grüner Hiding-Kreis erscheint und warnt dich bei Verlassen!",
        bodyEn:
            "Pick your target U-Bahn/S-Bahn/ÖBB station during hiding via the station button or checklist. Your green hiding circle alerts you if you step outside.",
    },
    {
        targetSelector: '[data-tutorial-id="hider-lock-btn"]',
        titleDe: "3. GPS sperren & Timer-Antworten",
        titleEn: "3. Lock GPS & Delayed Answers",
        bodyDe:
            "Im Versteck „GPS sperren“ (oder „Pin auf Karte“ im ⋯ Menü) drücken. Eingehende Fragen im Posteingang werden privat vorgeprüft — antworte sofort oder mit „⏱ Bei Timer-Ende“ genau zum Ablauf!",
        bodyEn:
            "Lock your spot via GPS (or 'Pin on Map' in ⋯). Incoming questions auto-evaluate privately — reply immediately or queue 'At Timer End'!",
    },
    {
        targetSelector: '[data-tutorial-id="hider-deck-btn"]',
        titleDe: "4. 🎴 Ziehen! Deck & Echte Karten",
        titleEn: "4. 🎴 Draw! Deck & Physical Cards",
        bodyDe:
            "Nach jeder Antwort blinkt hier „🎴 Ziehen!“ — oder spiele mit echten Karten. Sammle Zeitboni bis 6 Karten oder nutze Veto, Randomize, Move und 24 Flüche (starten bei Suchern direkt den Fluch-Timer!).",
        bodyEn:
            "After answering, '🎴 Draw!' pulses here (or toggle Physical Cards). Keep Time Bonuses or play Veto, Randomize, Move, and Curses (auto-starts seeker timers!).",
    },
    {
        targetSelector: '[data-tutorial-id="timer-teams-btn"]',
        titleDe: "5. Endgame & Gefunden! (Auto-Rotation)",
        titleEn: "5. Endgame & Caught! (Auto-Rotate)",
        bodyDe:
            "Betreten Sucher deine Zone zu Fuß → Endgame drücken. Gefunden (≤ 2 m)? „Gefunden! (Rotieren)“ zählt Laufzeit + Bonus und übergibt Karte, Deck und Rollen automatisch ans nächste Team!",
        bodyEn:
            "Tap Endgame when Seekers enter your zone off-transit. Caught (≤ 2 m)? 'Caught! (Next Team)' logs run + bonus and auto-rotates roles, map & deck!",
    },
];

interface RectBox {
    top: number;
    left: number;
    width: number;
    height: number;
}

export const TutorialDialog = () => {
    const open = useStore(showTutorial);
    const $onboardingDone = useStore(onboardingDone);
    const { lang } = useI18n();
    const isDe = lang === "de";

    const [guideRole, setGuideRole] = useState<"seeker" | "hider" | null>(null);
    const [stepIdx, setStepIdx] = useState(0);
    const [highlightRect, setHighlightRect] = useState<RectBox | null>(null);
    const prevRoleRef = useRef<"seeker" | "hider" | "solo" | null>(null);

    // Show interactive chooser automatically on first visit
    useEffect(() => {
        if (!$onboardingDone) {
            showTutorial.set(true);
        }
    }, [$onboardingDone]);

    // Reset to role chooser whenever reopened and remember previous role
    useEffect(() => {
        if (open) {
            prevRoleRef.current = playerRole.get();
            setGuideRole(null);
            setStepIdx(0);
            setHighlightRect(null);
        }
    }, [open]);

    const steps = guideRole === "hider" ? HIDER_STEPS : SEEKER_STEPS;
    const currentStep = guideRole ? steps[stepIdx] : null;

    useEffect(() => {
        if (!open || !currentStep || typeof document === "undefined") {
            setHighlightRect(null);
            return;
        }
        const updateRect = () => {
            const el = document.querySelector(currentStep.targetSelector);
            if (!el) {
                setHighlightRect(null);
                return;
            }
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) {
                setHighlightRect(null);
                return;
            }
            setHighlightRect({
                top: Math.max(0, r.top - 6),
                left: Math.max(0, r.left - 6),
                width: r.width + 12,
                height: r.height + 12,
            });
        };

        const timer = setTimeout(updateRect, 80);
        window.addEventListener("resize", updateRect);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("resize", updateRect);
        };
    }, [open, guideRole, stepIdx, currentStep?.targetSelector]);

    if (!open) return null;

    const finishTutorial = () => {
        if (myTeamId.get()) {
            syncRoleFromTeamBinding();
        } else if (roomState.get().connected && prevRoleRef.current) {
            playerRole.set(prevRoleRef.current);
        }
        onboardingDone.set(true);
        showTutorial.set(false);
    };

    const startRoleTour = (role: "seeker" | "hider") => {
        playerRole.set(role);
        setGuideRole(role);
        setStepIdx(0);
    };

    return (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4 pointer-events-auto">
            {/* Dimmed backdrop */}
            <div
                className="fixed inset-0 bg-slate-950/70 backdrop-blur-[1px]"
                onClick={finishTutorial}
            />

            {/* Spotlight Highlight Ring around active target button */}
            {highlightRect && (
                <div
                    className="pointer-events-none fixed z-[1205] rounded-xl border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.45),0_0_24px_rgba(251,191,36,0.75)] transition-all duration-200"
                    style={{
                        top: highlightRect.top,
                        left: highlightRect.left,
                        width: highlightRect.width,
                        height: highlightRect.height,
                    }}
                />
            )}

            {/* Main Role Chooser OR Active Spotlight Card */}
            {guideRole === null ? (
                <div className="relative z-[1210] w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl space-y-4">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <Badge variant="outline" className="mb-1.5 text-emerald-300 border-emerald-500/60">
                                Wien &amp; Österreich Edition
                            </Badge>
                            <h2 className="text-lg font-bold">
                                {isDe
                                    ? "Willkommen bei Jet Lag: Hide & Seek!"
                                    : "Welcome to Jet Lag: Hide & Seek!"}
                            </h2>
                            <p className="text-xs text-slate-300 mt-1">
                                {isDe
                                    ? "Wähle deine Rolle für eine kurze 5-Schritte-Tour durch die wichtigsten Buttons:"
                                    : "Pick your role for a quick 5-step interactive walkthrough:"}
                            </p>
                        </div>
                        <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 shrink-0"
                            onClick={finishTutorial}
                        >
                            <X className="h-4 w-4" />
                        </Button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={() => startRoleTour("seeker")}
                            className="rounded-xl border-2 border-blue-500/60 bg-blue-950/40 p-4 text-left hover:bg-blue-900/40 transition space-y-1.5"
                        >
                            <div className="flex items-center gap-2 font-bold text-blue-300">
                                <Compass className="h-5 w-5" />
                                {isDe ? "Guide: Sucher (Seeker)" : "Guide: Seeker"}
                            </div>
                            <p className="text-xs text-slate-300">
                                {isDe
                                    ? "Team-Lobby, Versteck-Timer, 2-Schritt-Fragen, Thermometer & Öffi-Ebenen."
                                    : "Team lobby, hiding countdown, 2-step wizard, thermometer & transit layers."}
                            </p>
                        </button>

                        <button
                            type="button"
                            onClick={() => startRoleTour("hider")}
                            className="rounded-xl border-2 border-emerald-500/60 bg-emerald-950/40 p-4 text-left hover:bg-emerald-900/40 transition space-y-1.5"
                        >
                            <div className="flex items-center gap-2 font-bold text-emerald-300">
                                <Shield className="h-5 w-5" />
                                {isDe ? "Guide: Verstecker (Hider)" : "Guide: Hider"}
                            </div>
                            <p className="text-xs text-slate-300">
                                {isDe
                                    ? "2-Schritt-Versteck, Timer-Antworten, 🎴 Ziehen! Deck & Auto-Rotation."
                                    : "2-step hiding check, delayed answers, 🎴 Draw! deck & auto-rotate."}
                            </p>
                        </button>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-800 text-xs">
                        <span className="text-slate-400">
                            {isDe
                                ? "Du kannst den Guide jederzeit über „⋯“ unten oder „⚙️“ oben rechts neu starten."
                                : "Replay anytime via the '⋯' bottom menu or '⚙️' top-right."}
                        </span>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={finishTutorial}
                        >
                            {isDe ? "Überspringen" : "Skip"}
                        </Button>
                    </div>
                </div>
            ) : (
                <div
                    className={`fixed left-1/2 -translate-x-1/2 z-[1210] w-[calc(100%-2rem)] max-w-md rounded-2xl border border-amber-400/70 bg-slate-900 p-4 text-white shadow-2xl space-y-3 ${
                        highlightRect && highlightRect.top < 240
                            ? "bottom-16"
                            : "top-16 sm:top-20"
                    }`}
                >
                    <div className="flex items-center justify-between gap-2">
                        <Badge
                            variant="secondary"
                            className={
                                guideRole === "hider"
                                    ? "bg-emerald-600 text-white"
                                    : "bg-blue-600 text-white"
                            }
                        >
                            {guideRole === "hider"
                                ? isDe
                                    ? "Verstecker-Guide"
                                    : "Hider Guide"
                                : isDe
                                  ? "Sucher-Guide"
                                  : "Seeker Guide"}{" "}
                            · {stepIdx + 1}/{steps.length}
                        </Badge>
                        <div className="flex items-center gap-1">
                            <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                onClick={() => setGuideRole(null)}
                            >
                                {isDe ? "Rolle wechseln" : "Switch"}
                            </Button>
                            <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                onClick={finishTutorial}
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <h3 className="text-sm font-bold text-amber-300">
                            {isDe ? currentStep?.titleDe : currentStep?.titleEn}
                        </h3>
                        <p className="text-xs text-slate-200 leading-relaxed">
                            {isDe ? currentStep?.bodyDe : currentStep?.bodyEn}
                        </p>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={stepIdx === 0}
                            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                            className="h-8 text-xs gap-1"
                        >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            {isDe ? "Zurück" : "Back"}
                        </Button>
                        {stepIdx < steps.length - 1 ? (
                            <Button
                                size="sm"
                                className="h-8 text-xs gap-1 bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold"
                                onClick={() => setStepIdx((i) => i + 1)}
                            >
                                {isDe ? "Weiter" : "Next"}
                                <ChevronRight className="h-3.5 w-3.5" />
                            </Button>
                        ) : (
                            <Button
                                size="sm"
                                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 font-semibold"
                                onClick={finishTutorial}
                            >
                                {isDe ? "Verstanden, los geht's!" : "Got it, let's play!"}
                            </Button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
