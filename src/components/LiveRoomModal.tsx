import { useStore } from "@nanostores/react";
import {
    Check,
    Copy,
    LogOut,
    MessageCircle,
    Radio,
    RefreshCw,
    ShieldCheck,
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
import {
    applyRegionPreset,
    autoReplyInRoom,
    gamePreset,
    liveRoomModalOpen,
    myTeamId,
    playerNickname,
    playerRole,
    shareSeekerGps,
} from "@/lib/context";
import { gameSession, syncRoleFromTeamBinding } from "@/lib/game-session";
import { useI18n } from "@/lib/i18n";
import {
    buildInviteUrl,
    buildWhatsAppInviteUrl,
    generateRoomCode,
    liveRoom,
    normalizeRoomCode,
    roomState,
} from "@/lib/room";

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
    const [draftRole, setDraftRole] = useState<"seeker" | "hider">(
        $role === "hider" ? "hider" : "seeker",
    );
    const [qrDataUrl, setQrDataUrl] = useState<string>("");
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if ($nickname && !draftName) {
            setDraftName($nickname);
        }
    }, [$nickname]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const params = new URLSearchParams(window.location.search);
        const roomParam = params.get("room");
        const roleParam = params.get("role");
        if (roomParam) {
            const nextRole =
                roleParam === "hider" || roleParam === "seeker"
                    ? roleParam
                    : "seeker";
            void liveRoom.join(roomParam, nextRole, playerNickname.get());
            params.delete("room");
            params.delete("role");
            const cleanUrl =
                window.location.pathname +
                (params.toString() ? `?${params.toString()}` : "");
            window.history.replaceState({}, "", cleanUrl);
        }
    }, []);

    useEffect(() => {
        if (!$room.connected || !$room.roomCode) {
            setQrDataUrl("");
            return;
        }
        const inviteUrl = buildInviteUrl($room.roomCode, "seeker");
        QRCode.toDataURL(inviteUrl, { width: 180, margin: 1 })
            .then(setQrDataUrl)
            .catch(() => setQrDataUrl(""));
    }, [$room.connected, $room.roomCode]);

    const handleCreate = async () => {
        const code = generateRoomCode();
        await liveRoom.join(code, draftRole, draftName.trim());
    };

    const handleJoin = async () => {
        const normalized = normalizeRoomCode(joinCode);
        if (!normalized) return;
        await liveRoom.join(normalized, draftRole, draftName.trim());
    };

    const handleCopyInvite = async () => {
        const url = buildInviteUrl($room.roomCode, "seeker");
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            toast.success(t.inviteCopied, { autoClose: 1500 });
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.info(url);
        }
    };

    const peersList = Object.values($room.peers);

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
            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Radio className="h-5 w-5 text-emerald-500" />
                        {$room.connected
                            ? fmt(t.roomConnected, { code: $room.roomCode })
                            : t.liveRoom}
                    </DialogTitle>
                    <DialogDescription>{t.privacyNote}</DialogDescription>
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

                        <div className="space-y-2">
                            <Label>{t.chooseRole}</Label>
                            <div className="grid grid-cols-2 gap-2">
                                <Button
                                    type="button"
                                    variant={
                                        draftRole === "seeker"
                                            ? "default"
                                            : "outline"
                                    }
                                    onClick={() => setDraftRole("seeker")}
                                >
                                    {t.roleSeeker}
                                </Button>
                                <Button
                                    type="button"
                                    variant={
                                        draftRole === "hider"
                                            ? "default"
                                            : "outline"
                                    }
                                    onClick={() => setDraftRole("hider")}
                                >
                                    {t.roleHider}
                                </Button>
                            </div>
                        </div>

                        {tab === "create" ? (
                            <>
                                <div className="space-y-2">
                                    <Label>Region</Label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button
                                            type="button"
                                            variant={
                                                $preset === "vienna"
                                                    ? "default"
                                                    : "outline"
                                            }
                                            onClick={() =>
                                                applyRegionPreset("vienna")
                                            }
                                        >
                                            {t.presetViennaFull}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant={
                                                $preset === "austria"
                                                    ? "default"
                                                    : "outline"
                                            }
                                            onClick={() =>
                                                applyRegionPreset("austria")
                                            }
                                        >
                                            {t.presetAustriaFull}
                                        </Button>
                                    </div>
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
                    <div className="space-y-4">
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <div>
                                <div className="text-xs text-muted-foreground">
                                    {t.roomCode}
                                </div>
                                <div className="text-2xl font-bold tracking-wider">
                                    {$room.roomCode}
                                </div>
                                <div className="mt-1 text-xs text-emerald-500">
                                    {statusText}
                                </div>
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
                                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                            >
                                <MessageCircle className="h-4 w-4" />
                                {t.shareWhatsApp}
                            </a>
                        </div>

                        <div className="space-y-2.5 rounded-lg border p-3">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 text-sm font-medium">
                                    <Users className="h-4 w-4" />
                                    {t.connectedPeers} ({peersList.length})
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2 text-xs gap-1"
                                    onClick={() => {
                                        void liveRoom.requestSyncNow();
                                        toast.info(
                                            isDe
                                                ? "Synchronisierung angefordert..."
                                                : "Sync requested...",
                                            { autoClose: 1500 },
                                        );
                                    }}
                                >
                                    <RefreshCw className="h-3 w-3" />
                                    Sync
                                </Button>
                            </div>

                            {/* Quick My-Team Picker inside Live Room */}
                            <div className="space-y-1">
                                <div className="text-[11px] text-muted-foreground">
                                    {isDe
                                        ? "Mein Team wählen (zeigt dich im Team-Roster & setzt deine Rolle):"
                                        : "Pick your team (shows you in the roster & syncs your role):"}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {$session.teams.map((team) => {
                                        const selected = $myTeamId === team.id;
                                        const isHiderTeam =
                                            $session.currentHiderTeamId ===
                                            team.id;
                                        return (
                                            <Button
                                                key={team.id}
                                                type="button"
                                                size="sm"
                                                variant={
                                                    selected
                                                        ? "default"
                                                        : "outline"
                                                }
                                                className={`h-7 text-xs px-2.5 ${
                                                    selected && isHiderTeam
                                                        ? "bg-emerald-600 hover:bg-emerald-700"
                                                        : ""
                                                }`}
                                                onClick={() => {
                                                    const next = selected
                                                        ? ""
                                                        : team.id;
                                                    myTeamId.set(next);
                                                    if (next) {
                                                        syncRoleFromTeamBinding();
                                                    }
                                                }}
                                            >
                                                {team.name}
                                                {isHiderTeam
                                                    ? isDe
                                                        ? " (Verstecker)"
                                                        : " (Hider)"
                                                    : ""}
                                                {selected ? " ✓" : ""}
                                            </Button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Connected Peers Grouped By Team */}
                            <div className="space-y-1.5 pt-1 border-t border-border/50">
                                {$session.teams.map((team) => {
                                    const members = peersList.filter(
                                        (p) => p.teamId === team.id,
                                    );
                                    const isHiderTeam =
                                        $session.currentHiderTeamId === team.id;
                                    return (
                                        <div
                                            key={team.id}
                                            className="flex flex-wrap items-center gap-1.5 text-xs"
                                        >
                                            <span
                                                className={`font-semibold ${
                                                    isHiderTeam
                                                        ? "text-emerald-400"
                                                        : "text-foreground"
                                                }`}
                                            >
                                                {team.name}
                                                {isHiderTeam
                                                    ? isDe
                                                        ? " (Verstecker):"
                                                        : " (Hider):"
                                                    : ":"}
                                            </span>
                                            {members.length === 0 ? (
                                                <span className="text-muted-foreground italic text-[11px]">
                                                    {isDe ? "—" : "—"}
                                                </span>
                                            ) : (
                                                members.map((peer) => (
                                                    <Badge
                                                        key={peer.id}
                                                        variant="secondary"
                                                        className="text-[11px]"
                                                    >
                                                        👤 {peer.name}
                                                    </Badge>
                                                ))
                                            )}
                                        </div>
                                    );
                                })}
                                {peersList.some(
                                    (p) =>
                                        !p.teamId ||
                                        !$session.teams.some(
                                            (t) => t.id === p.teamId,
                                        ),
                                ) && (
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs pt-0.5">
                                        <span className="text-muted-foreground">
                                            {isDe
                                                ? "Ohne Team:"
                                                : "Unassigned:"}
                                        </span>
                                        {peersList
                                            .filter(
                                                (p) =>
                                                    !p.teamId ||
                                                    !$session.teams.some(
                                                        (t) =>
                                                            t.id === p.teamId,
                                                    ),
                                            )
                                            .map((peer) => (
                                                <Badge
                                                    key={peer.id}
                                                    variant="outline"
                                                    className="gap-1 text-[11px]"
                                                >
                                                    {peer.name}
                                                    <span className="opacity-65">
                                                        ·{" "}
                                                        {peer.role === "hider"
                                                            ? t.roleHider
                                                            : t.roleSeeker}
                                                    </span>
                                                </Badge>
                                            ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {$role === "hider" && (
                            <div className="flex items-start gap-2 rounded-lg border p-3">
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
                            <div className="flex items-start gap-2 rounded-lg border p-3">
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

                        <div className="flex items-center gap-2 rounded-md bg-muted/60 p-2 text-xs text-muted-foreground">
                            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                            <span>E2E AES-256-GCM</span>
                        </div>

                        <Button
                            type="button"
                            variant="destructive"
                            className="w-full gap-1.5"
                            onClick={() => liveRoom.leave(true)}
                        >
                            <LogOut className="h-4 w-4" />
                            {t.leaveRoom}
                        </Button>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
};
