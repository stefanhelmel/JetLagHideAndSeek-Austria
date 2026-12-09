import { useStore } from "@nanostores/react";
import {
    Bell,
    CheckCircle2,
    Flag,
    Lock,
    Pause,
    Play,
    Plus,
    RotateCcw,
    ShieldAlert,
    Shuffle,
    Trash2,
    Trophy,
    Users,
    Volume2,
    VolumeX,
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
    alertSoundEnabled,
    requestBrowserNotificationPermission,
    triggerGameAlert,
} from "@/lib/alerts";
import {
    applyRegionPreset,
    gameControlModalOpen,
    gamePreset,
    hiderAnchorStation,
    hiderMode,
    leafletMapContext,
    liveRoomModalOpen,
    myTeamId,
    playerNickname,
    playerRole,
    questions,
    resetMapDialogOpen,
    resetMapState,
} from "@/lib/context";
import {
    calculateHandTimeBonusMinutes,
    cardMode,
    hiderDeckState,
    resetDeckForNewRound,
} from "@/lib/deck";
import {
    addTeam,
    advanceToNextHiderTeam,
    formatDurationMs,
    gameSession,
    getBestRunsByTeam,
    getCurrentHiderTeam,
    getCurrentRunMs,
    markHiderCaughtAndRotate,
    randomizeHiderOrder,
    removeTeam,
    setCurrentHiderTeam,
    setGameSizeRule,
    setSessionRegionPreset,
    startHidingPeriod,
    startSeekingPhase,
    syncRoleFromTeamBinding,
    togglePauseRound,
    triggerEndgamePhase,
    updateTeamName,
    useGameTimers,
} from "@/lib/game-session";
import { useI18n } from "@/lib/i18n";
import {
    broadcastCurseCleared,
    broadcastGameSessionSync,
    liveRoom,
    roomState,
} from "@/lib/room";
import { GAME_SIZE_CONFIG, type GameSize } from "@/lib/rules";

export const GameControlModal = () => {
    const open = useStore(gameControlModalOpen);
    const $session = useStore(gameSession);
    const $preset = useStore(gamePreset);
    const $role = useStore(playerRole);
    const $cardMode = useStore(cardMode);
    const $nickname = useStore(playerNickname);
    const $myTeamId = useStore(myTeamId);
    const $soundOn = useStore(alertSoundEnabled);
    const $room = useStore(roomState);
    const $deckState = useStore(hiderDeckState);
    const map = useStore(leafletMapContext);
    const now = useGameTimers();
    const { lang } = useI18n();
    const isDe = lang === "de";
    const [confirmAction, setConfirmAction] = useState<
        null | "caught" | "restart_hiding"
    >(null);

    const cfg = GAME_SIZE_CONFIG[$session.gameSize];
    const runMs = getCurrentRunMs($session, now);
    const previewBonusMin =
        $cardMode === "digital" && $role === "hider"
            ? calculateHandTimeBonusMinutes($deckState.hand, $session.gameSize)
            : $session.manualBonusMinutes;
    const previewTotalMs = runMs + previewBonusMin * 60_000;
    const activeCurses = $session.activeCurses.filter((c) => !c.cleared);
    const currentHiderTeam = getCurrentHiderTeam($session);
    const bestByTeam = getBestRunsByTeam($session);
    const connectedPeers = Object.values($room.peers);
    const unassignedPeers = connectedPeers.filter(
        (p) => !p.teamId || !$session.teams.some((t) => t.id === p.teamId),
    );

    const handleSizeSelect = (size: GameSize) => {
        setGameSizeRule(size);
        void broadcastGameSessionSync();
    };

    const handleStartHiding = async () => {
        resetDeckForNewRound();
        startHidingPeriod();
        await broadcastGameSessionSync();
        const teamLabel = currentHiderTeam?.name || (isDe ? "Verstecker" : "Hider");
        triggerGameAlert({
            kind: "phase",
            titleDe: `Versteckzeit gestartet (${teamLabel})`,
            titleEn: `Hiding Period Started (${teamLabel})`,
            messageDe: `${cfg.hidingPeriodMin} Min. Countdown — Sucher warten bis Ablauf!`,
            messageEn: `${cfg.hidingPeriodMin} min countdown — Seekers wait until timer ends!`,
        });
    };

    const handleStartSeeking = async () => {
        startSeekingPhase();
        await broadcastGameSessionSync();
        triggerGameAlert({
            kind: "phase",
            titleDe: "Suche gestartet!",
            titleEn: "Seeking Started!",
            messageDe: "Versteck-Uhr läuft! Sucher dürfen jetzt losgehen und fragen.",
            messageEn: "Hiding clock running! Seekers may move and ask questions.",
        });
    };

    const handleEndgame = async () => {
        triggerEndgamePhase();
        await broadcastGameSessionSync();
        triggerGameAlert({
            kind: "phase",
            titleDe: "ENDGAME ausgelöst!",
            titleEn: "ENDGAME Triggered!",
            messageDe: "Verstecker darf sich ab sofort nicht mehr bewegen.",
            messageEn: "Hider must stay put until found.",
        });
    };

    const handleCaught = async () => {
        const hiderName =
            currentHiderTeam?.name ||
            $nickname.trim() ||
            (isDe ? "Verstecker" : "Hider");
        const { score, nextHiderTeam } = markHiderCaughtAndRotate(hiderName);
        resetMapState({ clearHiderSpot: true });
        resetDeckForNewRound();
        await broadcastGameSessionSync();
        triggerGameAlert({
            kind: "phase",
            titleDe: `${hiderName} gefunden! (${formatDurationMs(score.totalMs)})`,
            titleEn: `${hiderName} Caught! (${formatDurationMs(score.totalMs)})`,
            messageDe: `Zeit: ${formatDurationMs(score.runMs)} + ${score.bonusMinutes} Min. Bonus = ${formatDurationMs(score.totalMs)} · Nächster Verstecker: ${nextHiderTeam?.name || "Nächstes Team"} (Rollen getauscht!)`,
            messageEn: `Run: ${formatDurationMs(score.runMs)} + ${score.bonusMinutes}m bonus = ${formatDurationMs(score.totalMs)} · Next Hider: ${nextHiderTeam?.name || "Next team"} (roles rotated!)`,
        });
    };

    const handleRotateNextRound = async () => {
        resetMapState({ clearHiderSpot: true });
        resetDeckForNewRound();
        const nextSess = advanceToNextHiderTeam();
        const nextTeam = getCurrentHiderTeam(nextSess);
        await broadcastGameSessionSync();
        toast.info(
            isDe
                ? `Nächster Verstecker: ${nextTeam?.name || "Team"} (bis zu 10 Min. Planung laut Regelbuch)!`
                : `Next Hider: ${nextTeam?.name || "Team"} (up to 10 min planning per rulebook)!`,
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
                    {/* Teams & Hider/Seeker Assignment (3 Teams default) */}
                    <div className="rounded-lg border p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold flex items-center gap-1.5">
                                <Users className="h-4 w-4 text-emerald-400" />
                                {isDe
                                    ? `Teams (${$session.teams.length}) & Verstecker-Wahl`
                                    : `Teams (${$session.teams.length}) & Hider Order`}
                            </span>
                            <div className="flex items-center gap-1">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px] gap-1"
                                    onClick={() => {
                                        randomizeHiderOrder();
                                        void broadcastGameSessionSync();
                                        toast.info(
                                            isDe
                                                ? "Verstecker-Reihenfolge zufällig ausgelost!"
                                                : "Randomized Hider team order!",
                                        );
                                    }}
                                >
                                    <Shuffle className="h-3 w-3" />
                                    {isDe ? "Zufall" : "Shuffle"}
                                </Button>
                                {$session.teams.length < 6 && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2 text-[11px]"
                                        onClick={() => {
                                            addTeam();
                                            void broadcastGameSessionSync();
                                        }}
                                        title={isDe ? "Team hinzufügen" : "Add team"}
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                    </Button>
                                )}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            {$session.hiderOrderTeamIds
                                .map((id) =>
                                    $session.teams.find((t) => t.id === id),
                                )
                                .filter((t): t is NonNullable<typeof t> =>
                                    Boolean(t),
                                )
                                .map((team, idx) => {
                                    const isHiderTeam =
                                        $session.currentHiderTeamId === team.id;
                                    const isMyTeam = $myTeamId === team.id;
                                    const teamMembers = connectedPeers.filter(
                                        (p) => p.teamId === team.id,
                                    );
                                    return (
                                        <div
                                            key={team.id}
                                            className={`rounded-md border p-1.5 space-y-1.5 ${
                                                isHiderTeam
                                                    ? "border-emerald-500/70 bg-emerald-950/20"
                                                    : "border-border bg-muted/20"
                                            }`}
                                        >
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-[10px] font-mono text-muted-foreground w-4 text-center">
                                                    #{idx + 1}
                                                </span>
                                                <Input
                                                    value={team.name}
                                                    onChange={(e) =>
                                                        updateTeamName(
                                                            team.id,
                                                            e.target.value,
                                                        )
                                                    }
                                                    onBlur={() =>
                                                        void broadcastGameSessionSync()
                                                    }
                                                    className="h-7 flex-1 min-w-[90px] text-xs"
                                                />
                                                <Button
                                                    size="sm"
                                                    variant={
                                                        isHiderTeam
                                                            ? "default"
                                                            : "outline"
                                                    }
                                                    className={`h-7 px-2 text-[11px] ${
                                                        isHiderTeam
                                                            ? "bg-emerald-600 hover:bg-emerald-700"
                                                            : ""
                                                    }`}
                                                    onClick={() => {
                                                        setCurrentHiderTeam(
                                                            team.id,
                                                        );
                                                        void broadcastGameSessionSync();
                                                    }}
                                                >
                                                    {isHiderTeam
                                                        ? isDe
                                                            ? "Verstecker"
                                                            : "Hider"
                                                        : isDe
                                                          ? "Sucher"
                                                          : "Seeker"}
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant={
                                                        isMyTeam
                                                            ? "secondary"
                                                            : "ghost"
                                                    }
                                                    className="h-7 px-2 text-[11px]"
                                                    onClick={() => {
                                                        const nextId = isMyTeam
                                                            ? ""
                                                            : team.id;
                                                        myTeamId.set(nextId);
                                                        if (nextId) {
                                                            syncRoleFromTeamBinding();
                                                        }
                                                    }}
                                                    title={
                                                        isDe
                                                            ? "Dieses Handy automatisch diesem Team zuordnen"
                                                            : "Auto-sync this device role to this team"
                                                    }
                                                >
                                                    {isMyTeam
                                                        ? isDe
                                                            ? "Mein Team ✓"
                                                            : "Mine ✓"
                                                        : isDe
                                                          ? "Beitreten"
                                                          : "Join"}
                                                </Button>
                                                {$session.teams.length > 2 && (
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-7 w-7 text-muted-foreground hover:text-rose-400"
                                                        onClick={() => {
                                                            removeTeam(team.id);
                                                            void broadcastGameSessionSync();
                                                        }}
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                )}
                                            </div>
                                            {teamMembers.length > 0 && (
                                                <div className="flex flex-wrap items-center gap-1 pl-5">
                                                    {teamMembers.map((m) => (
                                                        <Badge
                                                            key={m.id}
                                                            variant="secondary"
                                                            className="text-[10px] px-1.5 py-0"
                                                        >
                                                            👤 {m.name}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                        </div>
                        {unassignedPeers.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                                <span>
                                    {isDe ? "Ohne Team:" : "Unassigned:"}
                                </span>
                                {unassignedPeers.map((p) => (
                                    <Badge
                                        key={p.id}
                                        variant="outline"
                                        className="text-[10px] px-1.5 py-0"
                                    >
                                        {p.name}
                                    </Badge>
                                ))}
                            </div>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                            {isDe
                                ? `Aktueller Verstecker: ${currentHiderTeam?.name || "Team 1"} · Alle anderen Teams suchen.`
                                : `Current Hider: ${currentHiderTeam?.name || "Team 1"} · All other teams seek.`}
                        </p>
                    </div>

                    {/* Quick Region + Size + Role */}
                    <div className="rounded-lg border p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">
                                {isDe ? "Region & Spielgröße" : "Region & Game Size"}
                            </span>
                            {$room.connected && (
                                <Badge
                                    variant="secondary"
                                    className="gap-1 text-[11px]"
                                >
                                    <Lock className="h-3 w-3 text-amber-400" />
                                    {$preset === "austria"
                                        ? isDe
                                            ? "Österreich"
                                            : "Austria"
                                        : isDe
                                          ? "Wien"
                                          : "Vienna"}{" "}
                                    · {cfg.shortLabel}
                                </Badge>
                            )}
                        </div>
                        {$room.connected ? (
                            <p className="text-[11px] text-muted-foreground">
                                {isDe
                                    ? "Spielmodus ist für diesen Live-Raum fixiert (wird beim Erstellen eines neuen Raums festgelegt)."
                                    : "Game mode is locked for this Live Room (set when creating a new room)."}
                            </p>
                        ) : (
                            <>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <Button
                                        size="sm"
                                        variant={
                                            $preset === "vienna"
                                                ? "default"
                                                : "outline"
                                        }
                                        onClick={() => {
                                            applyRegionPreset("vienna");
                                            setSessionRegionPreset("vienna");
                                            setGameSizeRule("medium");
                                            if (map)
                                                map.setView(
                                                    [48.2082, 16.3738],
                                                    12,
                                                );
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
                                            setSessionRegionPreset("austria");
                                            setGameSizeRule("large");
                                            if (map)
                                                map.setView(
                                                    [47.5162, 14.5501],
                                                    7,
                                                );
                                        }}
                                    >
                                        🇦🇹 {isDe ? "Österreich" : "Austria"}
                                    </Button>
                                </div>

                                <div className="grid grid-cols-3 gap-1.5">
                                    {(
                                        [
                                            "small",
                                            "medium",
                                            "large",
                                        ] as GameSize[]
                                    ).map((sz) => {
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
                                                onClick={() =>
                                                    handleSizeSelect(sz)
                                                }
                                            >
                                                <span className="font-bold">
                                                    {isDe
                                                        ? c.labelDe
                                                        : c.labelEn}
                                                </span>
                                                <span className="text-[10px] opacity-75">
                                                    {c.hidingPeriodMin}m ·{" "}
                                                    {c.hidingZoneRadiusMeters}m
                                                </span>
                                            </Button>
                                        );
                                    })}
                                </div>
                            </>
                        )}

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

                        {$myTeamId &&
                        $session.teams.some((t) => t.id === $myTeamId) ? (
                            <div className="rounded-md bg-muted/50 px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2">
                                <span>
                                    {isDe
                                        ? "Rolle wird automatisch über dein Team gesteuert:"
                                        : "Role synced automatically from your team:"}{" "}
                                    <b
                                        className={
                                            $role === "hider"
                                                ? "text-emerald-400"
                                                : "text-sky-400"
                                        }
                                    >
                                        {$role === "hider"
                                            ? isDe
                                                ? "Verstecker"
                                                : "Hider"
                                            : isDe
                                              ? "Sucher"
                                              : "Seeker"}
                                    </b>
                                </span>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-2 text-[10px]"
                                    onClick={() => myTeamId.set("")}
                                >
                                    {isDe ? "Lösen" : "Unbind"}
                                </Button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-3 gap-1.5">
                                <Button
                                    size="sm"
                                    variant={
                                        $role === "seeker"
                                            ? "default"
                                            : "outline"
                                    }
                                    onClick={() => playerRole.set("seeker")}
                                >
                                    {isDe ? "Sucher" : "Seeker"}
                                </Button>
                                <Button
                                    size="sm"
                                    variant={
                                        $role === "hider"
                                            ? "default"
                                            : "outline"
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
                        )}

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
                                onClick={() => {
                                    if (
                                        $session.phase === "seeking" ||
                                        $session.phase === "endgame"
                                    ) {
                                        setConfirmAction("restart_hiding");
                                    } else {
                                        void handleStartHiding();
                                    }
                                }}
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

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/50">
                            <div className="flex items-center gap-1.5">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px] gap-1"
                                    onClick={() =>
                                        alertSoundEnabled.set(!$soundOn)
                                    }
                                >
                                    {$soundOn ? (
                                        <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                                    ) : (
                                        <VolumeX className="h-3.5 w-3.5 text-muted-foreground" />
                                    )}
                                    {isDe
                                        ? $soundOn
                                            ? "Alarme AN"
                                            : "Alarme AUS"
                                        : $soundOn
                                          ? "Alerts ON"
                                          : "Alerts OFF"}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px] gap-1"
                                    onClick={async () => {
                                        const perm =
                                            await requestBrowserNotificationPermission();
                                        toast.info(`Notifications: ${perm}`);
                                    }}
                                >
                                    <Bell className="h-3.5 w-3.5" />
                                    Push
                                </Button>
                                {$room.connected && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 text-[11px] gap-1"
                                        onClick={() => {
                                            void liveRoom.requestSyncNow();
                                            toast.info(
                                                isDe
                                                    ? "Sync angefordert..."
                                                    : "Sync requested...",
                                                { autoClose: 1500 },
                                            );
                                        }}
                                    >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        Sync
                                    </Button>
                                )}
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px] gap-1 text-rose-400 border-rose-500/40"
                                    onClick={() => {
                                        gameControlModalOpen.set(false);
                                        resetMapDialogOpen.set(true);
                                    }}
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    {isDe ? "Karte leeren" : "Clear Map"}
                                </Button>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                            <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => setConfirmAction("caught")}
                            >
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                {isDe
                                    ? "Gefunden! (Rotieren)"
                                    : "Caught! (Next Team)"}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void handleRotateNextRound()}
                            >
                                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                                {isDe ? "Überspringen" : "Skip Team"}
                            </Button>
                        </div>

                        {confirmAction === "caught" && (
                            <div className="rounded-lg border-2 border-rose-500/80 bg-rose-950/40 p-2.5 space-y-2">
                                <div className="font-semibold text-rose-200">
                                    {isDe
                                        ? `Wirklich „${currentHiderTeam?.name || "Team 1"}“ gefunden?`
                                        : `Confirm “${currentHiderTeam?.name || "Team 1"}” caught?`}
                                </div>
                                <div className="text-[11px] text-rose-100/90 space-y-1">
                                    <div>
                                        {isDe ? "Laufzeit:" : "Run:"}{" "}
                                        <b>{formatDurationMs(runMs)}</b> +{" "}
                                        <b>{previewBonusMin} min</b>{" "}
                                        {isDe ? "Bonus" : "bonus"} ={" "}
                                        <b className="text-emerald-300">
                                            {formatDurationMs(previewTotalMs)}
                                        </b>
                                    </div>
                                    {($cardMode === "physical" ||
                                        $role !== "hider") && (
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span>
                                                    {$cardMode === "physical"
                                                        ? isDe
                                                            ? "Echte-Karten Bonus (Min.):"
                                                            : "Physical Bonus (min):"
                                                        : isDe
                                                          ? "Verstecker-Zeitbonus (Min.):"
                                                          : "Hider Time Bonus (min):"}
                                                </span>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    className="h-6 w-20 text-xs"
                                                    value={
                                                        $session.manualBonusMinutes
                                                    }
                                                    onChange={(e) =>
                                                        gameSession.set({
                                                            ...$session,
                                                            manualBonusMinutes:
                                                                Math.max(
                                                                    0,
                                                                    parseInt(
                                                                        e.target
                                                                            .value,
                                                                        10,
                                                                    ) || 0,
                                                                ),
                                                        })
                                                    }
                                                />
                                            </div>
                                            {$cardMode === "digital" &&
                                                $role !== "hider" && (
                                                    <p className="text-[10px] text-amber-200/80">
                                                        {isDe
                                                            ? "Digitale Handkarten sind geheim — frage den Verstecker nach seinen Bonus-Minuten (oder lass ihn selbst auf „Gefunden!“ tippen)."
                                                            : "Digital cards are private — enter Hider's announced bonus minutes (or have Hider confirm Caught!)."}
                                                    </p>
                                                )}
                                        </div>
                                    )}
                                    <p className="text-muted-foreground">
                                        {isDe
                                            ? "Karte, Verlauf & Deck werden geleert und die Rollen automatisch ans nächste Team übergeben."
                                            : "Map, log & deck reset and roles automatically rotate to the next team."}
                                    </p>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <Button
                                        size="sm"
                                        variant="destructive"
                                        className="h-7 text-xs"
                                        onClick={() => {
                                            setConfirmAction(null);
                                            void handleCaught();
                                        }}
                                    >
                                        ✓{" "}
                                        {isDe
                                            ? "Bestätigen & Rotieren"
                                            : "Confirm & Rotate"}
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 text-xs"
                                        onClick={() => setConfirmAction(null)}
                                    >
                                        {isDe ? "Abbrechen" : "Cancel"}
                                    </Button>
                                </div>
                            </div>
                        )}

                        {confirmAction === "restart_hiding" && (
                            <div className="rounded-lg border border-amber-500/80 bg-amber-950/40 p-2.5 space-y-2">
                                <div className="font-semibold text-amber-200">
                                    {isDe
                                        ? "Laufende Suche neu starten?"
                                        : "Restart running round?"}
                                </div>
                                <p className="text-[11px] text-amber-100/80">
                                    {isDe
                                        ? "Setzt die aktuelle Uhr und Fragen dieser Runde auf 0 zurück und startet die Versteckzeit."
                                        : "Resets current round timer & log to 0 and starts a fresh hiding period."}
                                </p>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <Button
                                        size="sm"
                                        className="h-7 text-xs bg-amber-600 hover:bg-amber-700"
                                        onClick={() => {
                                            setConfirmAction(null);
                                            void handleStartHiding();
                                        }}
                                    >
                                        ✓ {isDe ? "Neu starten" : "Restart"}
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 text-xs"
                                        onClick={() => setConfirmAction(null)}
                                    >
                                        {isDe ? "Abbrechen" : "Cancel"}
                                    </Button>
                                </div>
                            </div>
                        )}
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
                                        <span className="flex items-center gap-1.5">
                                            <span>
                                                {isDe ? c.titleDe : c.titleEn}
                                            </span>
                                            {typeof c.expiresAt === "number" && (
                                                <Badge
                                                    variant="destructive"
                                                    className="font-mono text-[10px] px-1.5 py-0"
                                                >
                                                    ⏱{" "}
                                                    {formatDurationMs(
                                                        Math.max(
                                                            0,
                                                            c.expiresAt - now,
                                                        ),
                                                    )}
                                                </Badge>
                                            )}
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
                        <div className="rounded-lg border p-3 space-y-2.5">
                            <div className="font-semibold flex items-center gap-1.5 text-amber-400">
                                <Trophy className="h-4 w-4" />
                                {isDe
                                    ? "Team-Bestenliste (längster Einzel-Run zählt)"
                                    : "Team Leaderboard (Best Single Run Wins)"}
                            </div>
                            {bestByTeam.map((r, idx) => (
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
                            {$session.rounds.length > bestByTeam.length && (
                                <div className="pt-1 border-t border-border/50 space-y-1">
                                    <div className="text-[11px] font-semibold text-muted-foreground">
                                        {isDe ? "Alle Runden:" : "All Runs:"}
                                    </div>
                                    {$session.rounds.map((r) => (
                                        <div
                                            key={r.id}
                                            className="flex items-center justify-between text-[11px] text-muted-foreground"
                                        >
                                            <span>{r.hiderName}</span>
                                            <span className="font-mono">
                                                {formatDurationMs(r.totalMs)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
};
