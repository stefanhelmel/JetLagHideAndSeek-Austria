import { useStore } from "@nanostores/react";
import {
    Check,
    Copy,
    EyeOff,
    Lock,
    LogOut,
    MessageCircle,
    Play,
    Plus,
    Radio,
    RefreshCw,
    Search,
    ShieldCheck,
    Shuffle,
    Trash2,
    UserPlus,
    Users,
} from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AUSTRIA_PRESETS } from "@/lib/austria-data";
import {
    applyRegionPreset,
    autoReplyInRoom,
    gameControlModalOpen,
    gamePreset,
    leafletMapContext,
    liveRoomModalOpen,
    myTeamId,
    playerNickname,
    playerRole,
    resetMapState,
    savedRoomCode,
    shareSeekerGps,
} from "@/lib/context";
import { resetDeckForNewRound } from "@/lib/deck";
import {
    addTeam,
    gameSession,
    getCurrentHiderTeam,
    randomizeHiderOrder,
    removeTeam,
    resetEntireGameSession,
    setCurrentHiderTeam,
    syncRoleFromTeamBinding,
    updateTeamName,
} from "@/lib/game-session";
import { useI18n } from "@/lib/i18n";
import {
    broadcastGameSessionSync,
    buildInviteUrl,
    buildWhatsAppInviteUrl,
    generateRoomCode,
    liveRoom,
    normalizeRoomCode,
    roomState,
} from "@/lib/room";
import { GAME_SIZE_CONFIG, type GameSize } from "@/lib/rules";

export const LiveRoomModal = () => {
    const open = useStore(liveRoomModalOpen);
    const $room = useStore(roomState);
    const $role = useStore(playerRole);
    const $nickname = useStore(playerNickname);
    const $preset = useStore(gamePreset);
    const $autoReply = useStore(autoReplyInRoom);
    const $shareGps = useStore(shareSeekerGps);
    const $session = useStore(gameSession);
    const $myTeamId = useStore(myTeamId);
    const { lang, t, fmt } = useI18n();
    const isDe = lang === "de";

    const [tab, setTab] = useState<"create" | "join">("create");
    const [joinCode, setJoinCode] = useState("");
    const [draftName, setDraftName] = useState($nickname || "");
    const [draftPreset, setDraftPreset] = useState<"vienna" | "austria">(
        $preset === "austria" ? "austria" : "vienna",
    );
    const [draftSize, setDraftSize] = useState<GameSize>($session.gameSize);
    const [qrDataUrl, setQrDataUrl] = useState<string>("");
    const [copied, setCopied] = useState(false);
    const [joinedViaLink, setJoinedViaLink] = useState(false);

    useEffect(() => {
        if ($nickname && !draftName) {
            setDraftName($nickname);
        }
    }, [$nickname]);

    // Auto-join via QR code / invite link OR silently reconnect after accidental page refresh!
    useEffect(() => {
        if (typeof window === "undefined") return;
        const params = new URLSearchParams(window.location.search);
        const roomParam = params.get("room");
        const roleParam = params.get("role");
        if (roomParam) {
            const normalized = normalizeRoomCode(roomParam);
            if (normalized && normalized !== savedRoomCode.get()) {
                resetMapState({ clearHiderSpot: true });
                resetDeckForNewRound();
                resetEntireGameSession({ keepTeams: false, keepRounds: false });
                myTeamId.set("");
            }
            const explicitRole =
                roleParam === "hider" || roleParam === "seeker"
                    ? roleParam
                    : undefined;
            void liveRoom.join(normalized, explicitRole, playerNickname.get());
            setJoinedViaLink(true);
            liveRoomModalOpen.set(true);
            params.delete("room");
            params.delete("role");
            const cleanUrl =
                window.location.pathname +
                (params.toString() ? `?${params.toString()}` : "");
            window.history.replaceState({}, "", cleanUrl);
        } else if (savedRoomCode.get()) {
            const prevCode = savedRoomCode.get();
            void liveRoom.join(prevCode, undefined, playerNickname.get());
            toast.info(
                isDe
                    ? `Wieder mit Raum ${prevCode} verbunden`
                    : `Reconnected to room ${prevCode}`,
                { autoClose: 2000 },
            );
        }
    }, []);

    useEffect(() => {
        if (!$room.connected || !$room.roomCode) {
            setQrDataUrl("");
            return;
        }
        const inviteUrl = buildInviteUrl($room.roomCode);
        QRCode.toDataURL(inviteUrl, { width: 180, margin: 1 })
            .then(setQrDataUrl)
            .catch(() => setQrDataUrl(""));
    }, [$room.connected, $room.roomCode]);

    const handleCreate = async () => {
        const code = generateRoomCode();
        const trimmed = draftName.trim();
        if (trimmed) playerNickname.set(trimmed);
        // Fix Region & Game Size for the entire lifetime of this room
        applyRegionPreset(draftPreset);
        const map = leafletMapContext.get();
        if (map) {
            const cfg = AUSTRIA_PRESETS[draftPreset];
            map.setView(cfg.center, cfg.zoom);
        }
        // Creating a new room always resets the entire game cleanly
        resetMapState({ clearHiderSpot: true });
        resetDeckForNewRound();
        const fresh = resetEntireGameSession({
            keepTeams: false,
            keepRounds: false,
            gameSize: draftSize,
            regionPreset: draftPreset,
        });
        if (fresh.teams.length > 0) {
            myTeamId.set(fresh.teams[0].id);
            syncRoleFromTeamBinding(fresh);
        }
        await liveRoom.join(code, undefined, trimmed);
        await broadcastGameSessionSync();
    };

    const handleJoin = async () => {
        const normalized = normalizeRoomCode(joinCode);
        if (!normalized) return;
        const trimmed = draftName.trim();
        if (trimmed) playerNickname.set(trimmed);
        if (normalized !== savedRoomCode.get()) {
            resetMapState({ clearHiderSpot: true });
            resetDeckForNewRound();
            resetEntireGameSession({ keepTeams: false, keepRounds: false });
            myTeamId.set("");
        }
        await liveRoom.join(normalized, undefined, trimmed);
    };

    const handleCopyInvite = async () => {
        const url = buildInviteUrl($room.roomCode);
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            toast.success(t.inviteCopied, { autoClose: 1500 });
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.info(url);
        }
    };

    const handleJoinTeam = (teamId: string) => {
        myTeamId.set(teamId);
        syncRoleFromTeamBinding();
    };

    const handleSetTeamAsHider = (teamId: string) => {
        setCurrentHiderTeam(teamId);
        void broadcastGameSessionSync();
    };

    const peersList = Object.values($room.peers);
    const currentHiderTeam = getCurrentHiderTeam($session);
    const myTeamObj = $session.teams.find((tm) => tm.id === $myTeamId) || null;
    const unassignedPeers = peersList.filter(
        (p) => !p.teamId || !$session.teams.some((tm) => tm.id === p.teamId),
    );

    const statusText =
        $room.status === "mqtt"
            ? t.statusConnectedMqtt
            : $room.status === "local"
              ? t.statusConnectedLocal
              : $room.status === "connecting"
                ? t.statusConnecting
                : t.statusDisconnected;

    return (
        <Dialog
            open={open}
            onOpenChange={(val) => liveRoomModalOpen.set(val)}
        >
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Radio className="h-5 w-5 text-emerald-500" />
                        {$room.connected
                            ? fmt(t.roomConnected, { code: $room.roomCode })
                            : t.liveRoom}
                    </DialogTitle>
                    <DialogDescription>
                        {$room.connected
                            ? isDe
                                ? "Wähle dein Team — die Rolle (Verstecker / Sucher) gilt automatisch für das gesamte Team."
                                : "Pick your team — the Hider / Seeker role applies automatically to everyone in that team."
                            : t.privacyNote}
                    </DialogDescription>
                </DialogHeader>

                {!$room.connected ? (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
                            <button
                                type="button"
                                onClick={() => setTab("create")}
                                className={`rounded-md py-1.5 text-sm font-medium transition ${
                                    tab === "create"
                                        ? "bg-background shadow"
                                        : "text-muted-foreground"
                                }`}
                            >
                                {t.createRoom}
                            </button>
                            <button
                                type="button"
                                onClick={() => setTab("join")}
                                className={`rounded-md py-1.5 text-sm font-medium transition ${
                                    tab === "join"
                                        ? "bg-background shadow"
                                        : "text-muted-foreground"
                                }`}
                            >
                                {t.joinRoom}
                            </button>
                        </div>

                        <div className="space-y-2">
                            <Label>{t.nickname}</Label>
                            <Input
                                value={draftName}
                                onChange={(e) => setDraftName(e.target.value)}
                                placeholder={t.nicknamePlaceholder}
                            />
                        </div>

                        {tab === "create" ? (
                            <>
                                <div className="space-y-2">
                                    <Label>Region</Label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button
                                            type="button"
                                            variant={
                                                draftPreset === "vienna"
                                                    ? "default"
                                                    : "outline"
                                            }
                                            onClick={() => {
                                                setDraftPreset("vienna");
                                                setDraftSize("medium");
                                            }}
                                        >
                                            {t.presetViennaFull}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant={
                                                draftPreset === "austria"
                                                    ? "default"
                                                    : "outline"
                                            }
                                            onClick={() => {
                                                setDraftPreset("austria");
                                                setDraftSize("large");
                                            }}
                                        >
                                            {t.presetAustriaFull}
                                        </Button>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label>
                                        {isDe
                                            ? "Spielgröße (für diesen Raum fixiert)"
                                            : "Game Size (locked for this room)"}
                                    </Label>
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
                                                    type="button"
                                                    size="sm"
                                                    variant={
                                                        draftSize === sz
                                                            ? "default"
                                                            : "outline"
                                                    }
                                                    className="flex flex-col h-auto py-1.5"
                                                    onClick={() =>
                                                        setDraftSize(sz)
                                                    }
                                                >
                                                    <span className="font-bold">
                                                        {isDe
                                                            ? c.labelDe
                                                            : c.labelEn}
                                                    </span>
                                                    <span className="text-[10px] opacity-75">
                                                        {c.hidingPeriodMin}m ·{" "}
                                                        {
                                                            c.hidingZoneRadiusMeters
                                                        }
                                                        m
                                                    </span>
                                                </Button>
                                            );
                                        })}
                                    </div>
                                    <p className="text-[11px] text-muted-foreground">
                                        {isDe
                                            ? "Wird beim Erstellen fixiert und für alle Mitspieler übernommen — kein versehentliches Umstellen während des Spiels."
                                            : "Locked when the room is created and synced to everyone — cannot be switched accidentally mid-game."}
                                    </p>
                                </div>

                                <Button
                                    type="button"
                                    className="w-full"
                                    onClick={handleCreate}
                                >
                                    {t.createRoomBtn}
                                </Button>
                            </>
                        ) : (
                            <>
                                <div className="space-y-2">
                                    <Label>{t.roomCode}</Label>
                                    <Input
                                        value={joinCode}
                                        onChange={(e) =>
                                            setJoinCode(
                                                e.target.value.toUpperCase(),
                                            )
                                        }
                                        placeholder={t.roomCodePlaceholder}
                                    />
                                </div>
                                <Button
                                    type="button"
                                    className="w-full"
                                    disabled={!joinCode.trim()}
                                    onClick={handleJoin}
                                >
                                    {t.joinRoomBtn}
                                </Button>
                            </>
                        )}
                    </div>
                ) : (
                    <div className="space-y-3.5">
                        {/* Friendly welcome nudge after scanning QR code */}
                        {joinedViaLink && !myTeamObj && (
                            <div className="rounded-lg border border-blue-500/60 bg-blue-950/40 px-3 py-2 text-xs text-blue-100">
                                {isDe
                                    ? "🎉 Verbunden! Gib deinen Namen ein und tippe unten bei deinem Team auf „Beitreten“."
                                    : "🎉 Connected! Enter your name and tap “Join” on your team below."}
                            </div>
                        )}

                        {/* Step 1: Inline Nickname */}
                        <div className="flex items-center gap-2 rounded-lg border p-2.5">
                            <Label className="text-xs shrink-0 text-muted-foreground">
                                {isDe ? "Dein Name:" : "Your Name:"}
                            </Label>
                            <Input
                                value={$nickname}
                                onChange={(e) =>
                                    playerNickname.set(e.target.value)
                                }
                                placeholder={t.nicknamePlaceholder}
                                className="h-8 text-xs flex-1"
                            />
                        </div>

                        {/* Step 2: Unified Team & Role Lobby */}
                        <div className="space-y-2.5 rounded-xl border p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 text-sm font-semibold">
                                    <Users className="h-4 w-4 text-emerald-400" />
                                    {isDe
                                        ? `Teams & Rollen (${peersList.length} online)`
                                        : `Teams & Roles (${peersList.length} online)`}
                                </div>
                                <div className="flex items-center gap-1">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2 text-[11px] gap-1"
                                        onClick={() => {
                                            randomizeHiderOrder();
                                            void broadcastGameSessionSync();
                                            toast.info(
                                                isDe
                                                    ? "Verstecker-Team zufällig ausgelost!"
                                                    : "Randomized Hider team!",
                                            );
                                        }}
                                        title={
                                            isDe
                                                ? "Zufälliges Verstecker-Team auslosen"
                                                : "Pick random Hider team"
                                        }
                                    >
                                        <Shuffle className="h-3 w-3" />
                                        {isDe ? "Zufall" : "Shuffle"}
                                    </Button>
                                    {$session.teams.length < 6 && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-7 px-2 text-[11px]"
                                            onClick={() => {
                                                addTeam();
                                                void broadcastGameSessionSync();
                                            }}
                                            title={
                                                isDe
                                                    ? "Team hinzufügen"
                                                    : "Add team"
                                            }
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                        </Button>
                                    )}
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2 text-[11px] gap-1"
                                        onClick={() => {
                                            void liveRoom.requestSyncNow();
                                            toast.info(
                                                isDe
                                                    ? "Sync angefordert..."
                                                    : "Sync requested...",
                                                { autoClose: 1500 },
                                            );
                                        }}
                                        title="Sync"
                                    >
                                        <RefreshCw className="h-3 w-3" />
                                    </Button>
                                </div>
                            </div>

                            <div className="space-y-2">
                                {$session.teams.map((team) => {
                                    const isHiderTeam =
                                        $session.currentHiderTeamId === team.id;
                                    const isMyTeam = $myTeamId === team.id;
                                    const members = peersList.filter(
                                        (p) => p.teamId === team.id,
                                    );

                                    return (
                                        <div
                                            key={team.id}
                                            className={`rounded-lg border p-2.5 space-y-2 transition ${
                                                isHiderTeam
                                                    ? "border-emerald-500/80 bg-emerald-950/25"
                                                    : isMyTeam
                                                      ? "border-blue-500/70 bg-blue-950/20"
                                                      : "border-border bg-muted/20"
                                            }`}
                                        >
                                            <div className="flex flex-wrap items-center gap-1.5">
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
                                                    className="h-7 flex-1 min-w-[95px] text-xs font-semibold"
                                                />
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant={
                                                        isHiderTeam
                                                            ? "default"
                                                            : "outline"
                                                    }
                                                    className={`h-7 px-2 text-[11px] gap-1 ${
                                                        isHiderTeam
                                                            ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                                            : ""
                                                    }`}
                                                    onClick={() =>
                                                        handleSetTeamAsHider(
                                                            team.id,
                                                        )
                                                    }
                                                    title={
                                                        isDe
                                                            ? "Dieses Team als Verstecker festlegen (alle anderen suchen)"
                                                            : "Set this team as Hider (all other teams seek)"
                                                    }
                                                >
                                                    {isHiderTeam ? (
                                                        <>
                                                            <EyeOff className="h-3 w-3" />
                                                            {isDe
                                                                ? "Verstecker"
                                                                : "Hider"}
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Search className="h-3 w-3" />
                                                            {isDe
                                                                ? "Sucher"
                                                                : "Seeker"}
                                                        </>
                                                    )}
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant={
                                                        isMyTeam
                                                            ? "default"
                                                            : "secondary"
                                                    }
                                                    className={`h-7 px-2.5 text-[11px] gap-1 ${
                                                        isMyTeam
                                                            ? "bg-blue-600 hover:bg-blue-700 text-white"
                                                            : ""
                                                    }`}
                                                    onClick={() =>
                                                        handleJoinTeam(team.id)
                                                    }
                                                >
                                                    {isMyTeam ? (
                                                        <>
                                                            <Check className="h-3 w-3" />
                                                            {isDe
                                                                ? "Mein Team"
                                                                : "Joined"}
                                                        </>
                                                    ) : (
                                                        <>
                                                            <UserPlus className="h-3 w-3" />
                                                            {isDe
                                                                ? "Beitreten"
                                                                : "Join"}
                                                        </>
                                                    )}
                                                </Button>
                                                {$session.teams.length > 2 && (
                                                    <Button
                                                        type="button"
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

                                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                                {members.length === 0 ? (
                                                    <span className="text-muted-foreground italic">
                                                        {isDe
                                                            ? "Noch niemand in diesem Team"
                                                            : "No players in this team yet"}
                                                    </span>
                                                ) : (
                                                    members.map((peer) => (
                                                        <Badge
                                                            key={peer.id}
                                                            variant="secondary"
                                                            className="text-[11px] px-2 py-0.5"
                                                        >
                                                            👤 {peer.name}
                                                        </Badge>
                                                    ))
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {unassignedPeers.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/50 text-xs">
                                    <span className="text-muted-foreground">
                                        {isDe
                                            ? "Noch ohne Team:"
                                            : "Waiting to pick team:"}
                                    </span>
                                    {unassignedPeers.map((peer) => (
                                        <Badge
                                            key={peer.id}
                                            variant="outline"
                                            className="text-[11px]"
                                        >
                                            👤 {peer.name}
                                        </Badge>
                                    ))}
                                </div>
                            )}

                            {/* Clear summary of your active Team + automatic Role */}
                            <div className="rounded-md bg-muted/60 px-2.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                                <span>
                                    {myTeamObj ? (
                                        isDe ? (
                                            <>
                                                Du spielst in{" "}
                                                <b>{myTeamObj.name}</b> als{" "}
                                                <b
                                                    className={
                                                        $role === "hider"
                                                            ? "text-emerald-400"
                                                            : "text-sky-400"
                                                    }
                                                >
                                                    {$role === "hider"
                                                        ? "Verstecker (Hider)"
                                                        : "Sucher (Seeker)"}
                                                </b>
                                            </>
                                        ) : (
                                            <>
                                                You are in{" "}
                                                <b>{myTeamObj.name}</b> as{" "}
                                                <b
                                                    className={
                                                        $role === "hider"
                                                            ? "text-emerald-400"
                                                            : "text-sky-400"
                                                    }
                                                >
                                                    {$role === "hider"
                                                        ? "Hider"
                                                        : "Seeker"}
                                                </b>
                                            </>
                                        )
                                    ) : isDe ? (
                                        `Tippe oben bei einem Team auf „Beitreten“ (Verstecker: ${currentHiderTeam?.name || "Team 1"}).`
                                    ) : (
                                        `Tap “Join” on your team above (Hider: ${currentHiderTeam?.name || "Team 1"}).`
                                    )}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-0.5">
                                <Button
                                    type="button"
                                    size="sm"
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                                    onClick={() => {
                                        liveRoomModalOpen.set(false);
                                        gameControlModalOpen.set(true);
                                    }}
                                >
                                    <Play className="h-3.5 w-3.5" />
                                    {isDe ? "Timer & Start" : "Timers & Start"}
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => liveRoomModalOpen.set(false)}
                                >
                                    {isDe ? "Zur Karte" : "Back to Map"}
                                </Button>
                            </div>
                        </div>

                        {/* Room Code + QR Invite Box */}
                        <div className="space-y-2.5 rounded-lg border p-3">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <div className="text-xs text-muted-foreground">
                                        {t.roomCode}
                                    </div>
                                    <div className="text-xl font-bold tracking-wider">
                                        {$room.roomCode}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-emerald-500">
                                        {statusText}
                                    </div>
                                    <Badge
                                        variant="secondary"
                                        className="mt-1.5 gap-1 text-[11px]"
                                    >
                                        <Lock className="h-3 w-3" />
                                        {$preset === "austria"
                                            ? isDe
                                                ? "Österreich"
                                                : "Austria"
                                            : isDe
                                              ? "Wien"
                                              : "Vienna"}{" "}
                                        ·{" "}
                                        {
                                            GAME_SIZE_CONFIG[$session.gameSize]
                                                .shortLabel
                                        }{" "}
                                        (
                                        {
                                            GAME_SIZE_CONFIG[$session.gameSize]
                                                .hidingPeriodMin
                                        }
                                        m ·{" "}
                                        {
                                            GAME_SIZE_CONFIG[$session.gameSize]
                                                .hidingZoneRadiusMeters
                                        }
                                        m)
                                    </Badge>
                                </div>
                                {qrDataUrl && (
                                    <img
                                        src={qrDataUrl}
                                        alt={t.scanQrJoin}
                                        className="h-24 w-24 rounded border bg-white p-1"
                                    />
                                )}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="gap-1.5"
                                    onClick={handleCopyInvite}
                                >
                                    {copied ? (
                                        <Check className="h-4 w-4 text-emerald-500" />
                                    ) : (
                                        <Copy className="h-4 w-4" />
                                    )}
                                    {t.copyInvite}
                                </Button>
                                <a
                                    href={buildWhatsAppInviteUrl($room.roomCode)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                                >
                                    <MessageCircle className="h-4 w-4" />
                                    {t.shareWhatsApp}
                                </a>
                            </div>
                        </div>

                        {$role === "hider" && (
                            <div className="flex items-start gap-2 rounded-lg border p-2.5">
                                <Checkbox
                                    id="room-auto-reply"
                                    checked={$autoReply}
                                    onCheckedChange={(v) =>
                                        autoReplyInRoom.set(Boolean(v))
                                    }
                                />
                                <div className="grid gap-1 leading-none">
                                    <Label htmlFor="room-auto-reply">
                                        {t.autoReplyLabel}
                                    </Label>
                                    <p className="text-xs text-muted-foreground">
                                        {t.autoReplyHint}
                                    </p>
                                </div>
                            </div>
                        )}

                        {$role === "seeker" && (
                            <div className="flex items-start gap-2 rounded-lg border p-2.5">
                                <Checkbox
                                    id="room-share-gps"
                                    checked={$shareGps}
                                    onCheckedChange={(v) =>
                                        shareSeekerGps.set(Boolean(v))
                                    }
                                />
                                <div className="grid gap-1 leading-none">
                                    <Label htmlFor="room-share-gps">
                                        {t.shareSeekerGpsLabel}
                                    </Label>
                                    <p className="text-xs text-muted-foreground">
                                        {t.shareSeekerGpsHint}
                                    </p>
                                </div>
                            </div>
                        )}

                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                                <span>E2E AES-256-GCM</span>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                className="gap-1.5"
                                onClick={() => {
                                    setJoinedViaLink(false);
                                    liveRoom.leave(true);
                                }}
                            >
                                <LogOut className="h-3.5 w-3.5" />
                                {t.leaveRoom}
                            </Button>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
};
