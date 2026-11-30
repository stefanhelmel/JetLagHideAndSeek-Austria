import { useStore } from "@nanostores/react";
import {
    CheckCircle2,
    Flag,
    Pause,
    Play,
    RotateCcw,
    ShieldAlert,
    Trophy,
} from "lucide-react";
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
import {
    applyRegionPreset,
    gameControlModalOpen,
    gamePreset,
    hiderAnchorStation,
    hiderMode,
    leafletMapContext,
    liveRoomModalOpen,
    playerNickname,
    playerRole,
    questions,
} from "@/lib/context";
import { cardMode, resetDeckForNewRound } from "@/lib/deck";
import {
    createInitialGameSession,
    formatDurationMs,
    gameSession,
    getCurrentRunMs,
    markHiderCaught,
    setGameSizeRule,
    startHidingPeriod,
    startSeekingPhase,
    togglePauseRound,
    triggerEndgamePhase,
    useGameTimers,
} from "@/lib/game-session";
import { useI18n } from "@/lib/i18n";
import {
    broadcastCurseCleared,
    broadcastGameSessionSync,
    liveRoom,
} from "@/lib/room";
import { GAME_SIZE_CONFIG, type GameSize } from "@/lib/rules";

export const GameControlModal = () => {
    const open = useStore(gameControlModalOpen);
    const $session = useStore(gameSession);
    const $preset = useStore(gamePreset);
    const $role = useStore(playerRole);
    const $cardMode = useStore(cardMode);
    const $nickname = useStore(playerNickname);
    const map = useStore(leafletMapContext);
    const now = useGameTimers();
    const { lang } = useI18n();
    const isDe = lang === "de";

    const cfg = GAME_SIZE_CONFIG[$session.gameSize];
    const runMs = getCurrentRunMs($session, now);
    const activeCurses = $session.activeCurses.filter((c) => !c.cleared);

    const handleSizeSelect = (size: GameSize) => {
        setGameSizeRule(size);
        void broadcastGameSessionSync();
    };

    const handleStartHiding = async () => {
        resetDeckForNewRound();
        startHidingPeriod();
        await broadcastGameSessionSync();
        toast.info(
            isDe
                ? `Versteckzeit gestartet (${cfg.hidingPeriodMin} Min.)!`
                : `Hiding period started (${cfg.hidingPeriodMin} min)!`,
        );
    };

    const handleStartSeeking = async () => {
        startSeekingPhase();
        await broadcastGameSessionSync();
    };

    const handleEndgame = async () => {
        triggerEndgamePhase();
        await broadcastGameSessionSync();
        toast.warn(
            isDe
                ? "ENDGAME! Verstecker darf sich nicht mehr bewegen."
                : "ENDGAME! Hider must stay put until found.",
        );
    };

    const handleCaught = async () => {
        const hiderName = $nickname.trim() || (isDe ? "Verstecker" : "Hider");
        const { score } = markHiderCaught(hiderName);
        await broadcastGameSessionSync();
        toast.success(
            isDe
                ? `Gefunden! Zeit: ${formatDurationMs(score.runMs)} + ${score.bonusMinutes} Min. Bonus = ${formatDurationMs(score.totalMs)}`
                : `Caught! Run: ${formatDurationMs(score.runMs)} + ${score.bonusMinutes} min bonus = ${formatDurationMs(score.totalMs)}`,
            { autoClose: 5000 },
        );
    };

    const handleRotateNextRound = async () => {
        questions.set([]);
        hiderMode.set(false);
        hiderAnchorStation.set(null);
        resetDeckForNewRound();
        const prevRounds = $session.rounds;
        gameSession.set({
            ...createInitialGameSession($session.gameSize),
            rounds: prevRounds,
        });
        await broadcastGameSessionSync();
        toast.info(
            isDe
                ? "Bereit für den nächsten Verstecker (10 Min. Planung laut Regelbuch)!"
                : "Ready for next Hider (up to 10 min planning per rulebook)!",
        );
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(v) => gameControlModalOpen.set(v)}
        >
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center justify-between">
                        <span>
                            {isDe
                                ? "Spielrunde & Einstellungen"
                                : "Game Round & Setup"}
                        </span>
                        <Badge>{$session.phase.toUpperCase()}</Badge>
                    </DialogTitle>
                    <DialogDescription>
                        {isDe
                            ? `${cfg.labelDe} · ${cfg.stationsHintDe}`
                            : `${cfg.labelEn} · ${cfg.stationsHintEn}`}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 text-xs">
                    {/* Quick Region + Size + Role */}
                    <div className="rounded-lg border p-3 space-y-2.5">
                        <div className="font-semibold">
                            {isDe ? "Region & Spielgröße" : "Region & Game Size"}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                            <Button
                                size="sm"
                                variant={
                                    $preset === "vienna" ? "default" : "outline"
                                }
                                onClick={() => {
                                    applyRegionPreset("vienna");
                                    setGameSizeRule("medium");
                                    if (map) map.setView([48.2082, 16.3738], 12);
                                    void broadcastGameSessionSync();
                                }}
                            >
                                🏙️ {isDe ? "Wien" : "Vienna"}
                            </Button>
                            <Button
                                size="sm"
                                variant={
                                    $preset === "austria"
                                        ? "default"
                                        : "outline"
                                }
                                onClick={() => {
                                    applyRegionPreset("austria");
                                    setGameSizeRule("large");
                                    if (map) map.setView([47.5162, 14.5501], 7);
                                    void broadcastGameSessionSync();
                                }}
                            >
                                🇦🇹 {isDe ? "Österreich" : "Austria"}
                            </Button>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                            {(["small", "medium", "large"] as GameSize[]).map(
                                (sz) => {
                                    const c = GAME_SIZE_CONFIG[sz];
                                    return (
                                        <Button
                                            key={sz}
                                            size="sm"
                                            variant={
                                                $session.gameSize === sz
                                                    ? "default"
                                                    : "outline"
                                            }
                                            className="flex flex-col h-auto py-1.5"
                                            onClick={() => handleSizeSelect(sz)}
                                        >
                                            <span className="font-bold">
                                                {isDe ? c.labelDe : c.labelEn}
                                            </span>
                                            <span className="text-[10px] opacity-75">
                                                {c.hidingPeriodMin}m ·{" "}
                                                {c.hidingZoneRadiusMeters}m
                                            </span>
                                        </Button>
                                    );
                                },
                            )}
                        </div>

                        <div className="rounded-md border border-border/70 bg-muted/40 p-2 text-[11px] space-y-1">
                            <div className="font-semibold text-foreground">
                                {isDe
                                    ? `Aktive Regeln für ${cfg.labelDe}:`
                                    : `Active rules for ${cfg.labelEn}:`}
                            </div>
                            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-muted-foreground">
                                <span>
                                    {isDe ? "Versteckzeit:" : "Hiding:"}{" "}
                                    <b className="text-foreground">
                                        {cfg.hidingPeriodMin} min
                                    </b>
                                </span>
                                <span>
                                    Hiding Zone:{" "}
                                    <b className="text-foreground">
                                        {cfg.hidingZoneRadiusMeters} m
                                    </b>
                                </span>
                                <span>
                                    {isDe ? "Zeitbonus:" : "Time Bonus:"}{" "}
                                    <b className="text-foreground">
                                        {cfg.timeBonusMinutes[0]}–
                                        {cfg.timeBonusMinutes[4]} min
                                    </b>
                                </span>
                                <span>
                                    {isDe ? "Foto / Move:" : "Photo / Move:"}{" "}
                                    <b className="text-foreground">
                                        {cfg.photoTimeLimitMin}m /{" "}
                                        {cfg.moveMinutes}m
                                    </b>
                                </span>
                                <span>
                                    Thermometer:{" "}
                                    <b className="text-foreground">
                                        {cfg.thermometerKm.join(", ")} km
                                    </b>
                                </span>
                                <span>
                                    {isDe ? "Tentakel:" : "Tentacles:"}{" "}
                                    <b
                                        className={
                                            cfg.tentaclesAllowed
                                                ? "text-emerald-400"
                                                : "text-rose-400"
                                        }
                                    >
                                        {cfg.tentaclesAllowed
                                            ? isDe
                                                ? "Aktiv (2 / 25 km)"
                                                : "Active (2 / 25 km)"
                                            : isDe
                                              ? "Gesperrt in S"
                                              : "Disabled in S"}
                                    </b>
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                            <Button
                                size="sm"
                                variant={
                                    $role === "seeker" ? "default" : "outline"
                                }
                                onClick={() => playerRole.set("seeker")}
                            >
                                {isDe ? "Sucher" : "Seeker"}
                            </Button>
                            <Button
                                size="sm"
                                variant={
                                    $role === "hider" ? "default" : "outline"
                                }
                                onClick={() => playerRole.set("hider")}
                            >
                                {isDe ? "Verstecker" : "Hider"}
                            </Button>
                            <Button
                                size="sm"
                                variant={
                                    $role === "solo" ? "default" : "outline"
                                }
                                onClick={() => playerRole.set("solo")}
                            >
                                Solo
                            </Button>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                            <span>
                                {isDe ? "Kartenmodus:" : "Card Mode:"}{" "}
                                <b>
                                    {$cardMode === "digital"
                                        ? "Digital (100)"
                                        : isDe
                                          ? "Echte Karten"
                                          : "Physical"}
                                </b>
                            </span>
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                onClick={() => {
                                    gameControlModalOpen.set(false);
                                    liveRoomModalOpen.set(true);
                                }}
                            >
                                {isDe ? "Live-Raum öffnen" : "Open Live Room"}
                            </Button>
                        </div>
                    </div>

                    {/* Phase & Timer Controls */}
                    <div className="rounded-lg border p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="font-semibold">
                                {isDe ? "Runden-Timer" : "Round Timers"}
                            </span>
                            <span className="font-mono text-base font-bold text-emerald-400">
                                {formatDurationMs(runMs)}
                            </span>
                        </div>

                        {$session.phase === "hiding_period" &&
                            $session.hidingPeriodEndsAt && (
                                <div className="rounded bg-blue-950/60 border border-blue-600/50 p-2 text-blue-200 flex justify-between items-center">
                                    <span>
                                        {isDe
                                            ? "Versteckzeit endet in:"
                                            : "Hiding period ends in:"}
                                    </span>
                                    <span className="font-mono font-bold">
                                        {formatDurationMs(
                                            Math.max(
                                                0,
                                                $session.hidingPeriodEndsAt -
                                                    now,
                                            ),
                                        )}
                                    </span>
                                </div>
                            )}

                        {$session.phase === "moving" && $session.moveEndsAt && (
                            <div className="rounded bg-amber-950/60 border border-amber-600/50 p-2 text-amber-200 flex justify-between items-center">
                                <span>
                                    Move ({$session.lastMoveStationName || "?"}
                                    ):
                                </span>
                                <span className="font-mono font-bold">
                                    {formatDurationMs(
                                        Math.max(0, $session.moveEndsAt - now),
                                    )}
                                </span>
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-1.5">
                            <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void handleStartHiding()}
                            >
                                <Play className="h-3.5 w-3.5 mr-1" />
                                {isDe
                                    ? `Versteckzeit (${cfg.hidingPeriodMin}m)`
                                    : `Start Hiding (${cfg.hidingPeriodMin}m)`}
                            </Button>
                            <Button
                                size="sm"
                                className="bg-emerald-600 hover:bg-emerald-700"
                                onClick={() => void handleStartSeeking()}
                            >
                                <Play className="h-3.5 w-3.5 mr-1" />
                                {isDe ? "Suche starten" : "Start Seeking"}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                    togglePauseRound();
                                    void broadcastGameSessionSync();
                                }}
                            >
                                <Pause className="h-3.5 w-3.5 mr-1" />
                                {$session.phase === "paused"
                                    ? isDe
                                        ? "Fortsetzen"
                                        : "Resume"
                                    : isDe
                                      ? "Pausieren"
                                      : "Pause"}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                className="border-amber-500/60 text-amber-300"
                                onClick={() => void handleEndgame()}
                            >
                                <Flag className="h-3.5 w-3.5 mr-1" />
                                Endgame
                            </Button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                            <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => void handleCaught()}
                            >
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                {isDe ? "Gefunden!" : "Hider Caught!"}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void handleRotateNextRound()}
                            >
                                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                                {isDe ? "Nächste Runde" : "Next Hider"}
                            </Button>
                        </div>
                    </div>

                    {/* Active Curses */}
                    {activeCurses.length > 0 && (
                        <div className="rounded-lg border border-rose-500/60 bg-rose-950/20 p-3 space-y-2">
                            <div className="font-semibold flex items-center gap-1.5 text-rose-300">
                                <ShieldAlert className="h-4 w-4" />
                                {isDe
                                    ? `Aktive Flüche (${activeCurses.length})`
                                    : `Active Curses (${activeCurses.length})`}
                            </div>
                            {activeCurses.map((c) => (
                                <div
                                    key={c.id}
                                    className="rounded border border-rose-500/40 p-2 space-y-1"
                                >
                                    <div className="flex items-center justify-between gap-2 font-semibold">
                                        <span>
                                            {isDe ? c.titleDe : c.titleEn}
                                        </span>
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            className="h-6 text-[11px]"
                                            onClick={() =>
                                                void broadcastCurseCleared(c.id)
                                            }
                                        >
                                            {isDe ? "Erfüllt" : "Clear"}
                                        </Button>
                                    </div>
                                    <p className="text-muted-foreground">
                                        {isDe ? c.effectDe : c.effectEn}
                                    </p>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Leaderboard */}
                    {$session.rounds.length > 0 && (
                        <div className="rounded-lg border p-3 space-y-2">
                            <div className="font-semibold flex items-center gap-1.5 text-amber-400">
                                <Trophy className="h-4 w-4" />
                                {isDe ? "Bestenliste" : "Leaderboard"}
                            </div>
                            {[...$session.rounds]
                                .sort((a, b) => b.totalMs - a.totalMs)
                                .map((r, idx) => (
                                    <div
                                        key={r.id}
                                        className="flex items-center justify-between border-b border-border/50 pb-1 last:border-0"
                                    >
                                        <span>
                                            #{idx + 1} <b>{r.hiderName}</b> (
                                            {GAME_SIZE_CONFIG[r.gameSize].shortLabel}
                                            )
                                        </span>
                                        <span className="font-mono">
                                            {formatDurationMs(r.runMs)} +{" "}
                                            {r.bonusMinutes}m ={" "}
                                            <b className="text-emerald-400">
                                                {formatDurationMs(r.totalMs)}
                                            </b>
                                        </span>
                                    </div>
                                ))}
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
};
