import { useStore } from "@nanostores/react";
import {
    ChevronLeft,
    ChevronRight,
    Compass,
    Shield,
    X,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { onboardingDone, playerRole, showTutorial } from "@/lib/context";
import { useI18n } from "@/lib/i18n";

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
            "Wähle zuerst Region und Spielgröße (meist M in Wien oder L für ganz Österreich). Alle Zeitlimits, Boni und erlaubte Fragen passen sich sofort an — unpassende Fragen werden komplett ausgeblendet.",
        bodyEn:
            "Pick Vienna or Austria and the game size (typically M for Vienna, L for Austria). Time limits, bonuses, and the question book filter automatically.",
    },
    {
        targetSelector: '[data-tutorial-id="live-room-btn"]',
        titleDe: "2. Live-Raum verbinden",
        titleEn: "2. Join or Create Live Room",
        bodyDe:
            "Tippe hier, um einen verschlüsselten Raum zu erstellen oder dem Code/QR-Link deiner Freunde als Sucher beizutreten. Dein Live-GPS kann für andere Sucher geteilt werden.",
        bodyEn:
            "Tap here to create an encrypted Live Room or join via room code / QR link as Seeker. Optional seeker GPS sharing keeps your team synced.",
    },
    {
        targetSelector: '[data-tutorial-id="timer-teams-btn"]',
        titleDe: "3. Teams & Versteck-Timer starten",
        titleEn: "3. Teams & Start Hiding Timer",
        bodyDe:
            "Hier stellt ihr eure Teams (z. B. 3 Teams) ein und startet den Versteck-Countdown. Solange die Versteckzeit läuft, wartet ihr am Startpunkt und Fragen sind automatisch gesperrt.",
        bodyEn:
            "Configure your 3 teams and start the hiding countdown here. While hiding is active, Seekers wait at start and questions remain locked until 00:00.",
    },
    {
        targetSelector: '[data-tutorial-id="ask-question-btn"]',
        titleDe: "4. Frage stellen (2-Schritt-Assistent)",
        titleEn: "4. Ask Question (2-Step Wizard)",
        bodyDe:
            "Sobald die Suche läuft: Erst Kategorie wählen (Matching, Measuring, Radar, Thermometer, Foto, Tentakel), dann exakte Frage antippen. Zweites Fragen desselben Typs kostet 2× Karten!",
        bodyEn:
            "Once seeking starts: Step 1 picks the category, Step 2 picks the exact question or radar distance. Re-asking the exact same question costs double!",
    },
    {
        targetSelector: '[data-tutorial-id="map-layers-btn"]',
        titleDe: "5. Wiener Öffi- & Bezirksebenen",
        titleEn: "5. Vienna Transit & District Layers",
        bodyDe:
            "Über dieses Menü blendest du alle 23 Wiener Gemeindebezirke (1.–23.), U-Bahn-Linien (U1–U6), S-Bahn sowie Straßenbahn/Bim (inkl. Badner Bahn) jederzeit ein oder aus.",
        bodyEn:
            "Toggle all 23 Vienna districts (1–23), U-Bahn lines (U1–U6), S-Bahn, and Trams/Bim here anytime.",
    },
];

const HIDER_STEPS: GuideStep[] = [
    {
        targetSelector: '[data-tutorial-id="live-room-btn"]',
        titleDe: "1. Live-Raum & voller Datenschutz",
        titleEn: "1. Live Room & Zero-Trust Privacy",
        bodyDe:
            "Verbinde dich im Live-Raum als Verstecker. Deine exakte Position, deine Anchor-Station und deine Kartenhand bleiben zu 100 % geheim auf deinem eigenen Handy.",
        bodyEn:
            "Join the encrypted Live Room as Hider. Your exact GPS spot, Anchor Station, and deck hand never leave your device.",
    },
    {
        targetSelector: '[data-tutorial-id="hider-station-btn"]',
        titleDe: "2. Anchor-Station wählen (Wien U-Bahn / ÖBB)",
        titleEn: "2. Pick Anchor Station (U-Bahn / ÖBB)",
        bodyDe:
            "Wähle während der Versteckzeit deine offizielle Ziel-Station (U-Bahn, S-Bahn oder ÖBB). Darum erscheint dein grüner 500 m / 1 km Kreis — du wirst gewarnt, falls du die Zone verlässt.",
        bodyEn:
            "Pick your anchor transit station during the hiding period. Your green 500 m / 1 km zone circle centers there and warns you if you step outside.",
    },
    {
        targetSelector: '[data-tutorial-id="hider-lock-btn"]',
        titleDe: "3. Standort sperren (GPS oder Karten-Pin)",
        titleEn: "3. Lock Your Location (GPS or Map Pin)",
        bodyDe:
            "Sobald du in deiner Versteck-Zone bist, sperre deinen Standort per GPS (oder Karten-Pin). Die App berechnet ab jetzt Wahr/Falsch-Antworten auf Sucher-Fragen automatisch vor!",
        bodyEn:
            "Lock your spot via GPS (or tap Map Pin). Incoming seeker questions will now auto-evaluate True/False privately for you to confirm.",
    },
    {
        targetSelector: '[data-tutorial-id="hider-deck-btn"]',
        titleDe: "4. 100-Karten-Deck oder Echte Karten",
        titleEn: "4. Digital 100-Card Deck or Physical Cards",
        bodyDe:
            "Nach jeder beantworteten Frage ziehst du hier (oder physisch mit echten Karten). Sammle Zeitboni bis 6 Handkarten oder spiele Powerups (Veto, Randomize, Move) und 24 Flüche.",
        bodyEn:
            "Draw rewards after each answer here (or toggle Physical Cards Mode). Keep Time Bonuses or play Veto, Randomize, Move, and Curses.",
    },
    {
        targetSelector: '[data-tutorial-id="timer-teams-btn"]',
        titleDe: "5. Timer, Fluch-Alarme & Gefunden",
        titleEn: "5. Timers, Alerts & Capture",
        bodyDe:
            "Wenn die Sucher deine Zone ohne Öffi betreten → Endgame. Wirst du innerhalb 2 m entdeckt → auf Gefunden! tippen und per 'Nächstes Team' rotieren.",
        bodyEn:
            "Trigger Endgame when Seekers enter your zone off-transit. When caught within 2 m, tap Caught! and rotate to the next Hider team.",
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

    // Show interactive chooser automatically on first visit
    useEffect(() => {
        if (!$onboardingDone) {
            showTutorial.set(true);
        }
    }, [$onboardingDone]);

    // Reset to role chooser whenever reopened
    useEffect(() => {
        if (open) {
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
                                    ? "Live-Raum, Versteck-Timer, 2-Schritt-Fragen & Wiener Öffi-Ebenen."
                                    : "Live room, hiding lockout, 2-step question book & Vienna transit layers."}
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
                                    ? "Anchor-Station, 500 m Zone, GPS sperren, 100-Karten-Deck & Alarme."
                                    : "Anchor Station, 500 m zone, lock GPS, 100-card deck & alerts."}
                            </p>
                        </button>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-800 text-xs">
                        <span className="text-slate-400">
                            {isDe
                                ? "Du kannst den Guide jederzeit über „Guide“ unten neu starten."
                                : "Replay anytime via the Guide button at the bottom."}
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
