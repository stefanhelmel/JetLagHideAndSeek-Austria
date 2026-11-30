import { useStore } from "@nanostores/react";
import * as turf from "@turf/turf";
import React from "react";
import { toast } from "react-toastify";

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { SidebarMenuButton } from "@/components/ui/sidebar-l";
import { AUSTRIA_PRESETS } from "@/lib/austria-data";
import {
    addQuestion,
    defaultCustomQuestions,
    gamePreset,
    isLoading,
    leafletMapContext,
    myGpsLocation,
} from "@/lib/context";
import { useI18n } from "@/lib/i18n";

export const AddQuestionDialog = ({
    children,
}: {
    children: React.ReactNode;
}) => {
    const $isLoading = useStore(isLoading);
    const { t } = useI18n();
    const [open, setOpen] = React.useState(false);

    const getAnchor = () => {
        const gps = myGpsLocation.get();
        if (gps) return { lat: gps.latitude, lng: gps.longitude };
        const map = leafletMapContext.get();
        if (!map) return null;
        const c = map.getCenter();
        return { lat: c.lat, lng: c.lng };
    };

    const runAddViennaDistrict = () => {
        const anchor = getAnchor();
        if (!anchor) return false;
        addQuestion({
            id: "matching",
            data: {
                lat: anchor.lat,
                lng: anchor.lng,
                type: "vienna-district",
                same: true,
            },
        });
        return true;
    };

    const runAddRadius = () => {
        const anchor = getAnchor();
        if (!anchor) return false;
        addQuestion({
            id: "radius",
            data: { lat: anchor.lat, lng: anchor.lng },
        });
        return true;
    };

    const runAddThermometer = () => {
        const anchor = getAnchor();
        if (!anchor) return false;
        const spacingKm =
            gamePreset.get() === "austria"
                ? AUSTRIA_PRESETS.austria.defaultThermometerKm
                : AUSTRIA_PRESETS.vienna.defaultThermometerKm;
        const destination = turf.destination(
            [anchor.lng, anchor.lat],
            spacingKm,
            90,
            {
                units: "kilometers",
            },
        );

        addQuestion({
            id: "thermometer",
            data: {
                latA: anchor.lat,
                lngA: anchor.lng,
                latB: destination.geometry.coordinates[1],
                lngB: destination.geometry.coordinates[0],
            },
        });

        return true;
    };

    const runAddTentacles = () => {
        const anchor = getAnchor();
        if (!anchor) return false;
        addQuestion({
            id: "tentacles",
            data: defaultCustomQuestions.get()
                ? {
                      lat: anchor.lat,
                      lng: anchor.lng,
                      locationType: "custom",
                      places: [],
                  }
                : { lat: anchor.lat, lng: anchor.lng },
        });
        return true;
    };

    const runAddMatching = () => {
        const anchor = getAnchor();
        if (!anchor) return false;
        addQuestion({
            id: "matching",
            data: defaultCustomQuestions.get()
                ? { lat: anchor.lat, lng: anchor.lng, type: "custom-points" }
                : { lat: anchor.lat, lng: anchor.lng },
        });
        return true;
    };

    const runAddMeasuring = () => {
        const anchor = getAnchor();
        if (!anchor) return false;
        addQuestion({
            id: "measuring",
            data: defaultCustomQuestions.get()
                ? { lat: anchor.lat, lng: anchor.lng, type: "custom-measure" }
                : { lat: anchor.lat, lng: anchor.lng },
        });
        return true;
    };

    const runPasteQuestion = async () => {
        if (!navigator || !navigator.clipboard) {
            toast.error("Clipboard API not supported in your browser");
            return false;
        }

        try {
            await toast.promise(
                navigator.clipboard.readText().then((text) => {
                    const parsed = JSON.parse(text);
                    const question =
                        parsed &&
                        typeof parsed === "object" &&
                        !Array.isArray(parsed)
                            ? { ...parsed, key: Math.random() }
                            : parsed;

                    return addQuestion(question);
                }),
                {
                    pending: "Reading from clipboard",
                    success: "Question added from clipboard!",
                    error: "No valid question found in clipboard",
                },
                { autoClose: 1000 },
            );

            return true;
        } catch {
            return false;
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>{children}</DialogTrigger>
            <DialogContent>
                <DialogTitle>{t.addQuestion}</DialogTitle>
                <DialogDescription>{t.addQuestionDesc}</DialogDescription>

                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <SidebarMenuButton
                        className="bg-blue-700/80 hover:bg-blue-700 text-white sm:col-span-2 justify-center"
                        onClick={() => {
                            if (runAddViennaDistrict()) setOpen(false);
                        }}
                        disabled={$isLoading}
                    >
                        {t.sameViennaDistrict} ({t.sameViennaDistrictDesc})
                    </SidebarMenuButton>
                    <SidebarMenuButton
                        onClick={() => {
                            if (runAddRadius()) setOpen(false);
                        }}
                        disabled={$isLoading}
                    >
                        Add Radius
                    </SidebarMenuButton>
                    <SidebarMenuButton
                        onClick={() => {
                            if (runAddThermometer()) setOpen(false);
                        }}
                        disabled={$isLoading}
                    >
                        Add Thermometer
                    </SidebarMenuButton>
                    <SidebarMenuButton
                        onClick={() => {
                            if (runAddTentacles()) setOpen(false);
                        }}
                        disabled={$isLoading}
                    >
                        Add Tentacles
                    </SidebarMenuButton>
                    <SidebarMenuButton
                        onClick={() => {
                            if (runAddMatching()) setOpen(false);
                        }}
                        disabled={$isLoading}
                    >
                        Add Matching
                    </SidebarMenuButton>
                    <SidebarMenuButton
                        onClick={() => {
                            if (runAddMeasuring()) setOpen(false);
                        }}
                        disabled={$isLoading}
                    >
                        Add Measuring
                    </SidebarMenuButton>
                    <SidebarMenuButton
                        onClick={async () => {
                            const ok = await runPasteQuestion();
                            if (ok) setOpen(false);
                        }}
                        disabled={$isLoading}
                    >
                        {t.pasteQuestion}
                    </SidebarMenuButton>
                </div>
            </DialogContent>
        </Dialog>
    );
};
