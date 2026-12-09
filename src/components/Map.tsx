import "leaflet/dist/leaflet.css";
import "leaflet-contextmenu/dist/leaflet.contextmenu.css";
import "leaflet-contextmenu";

import { useStore } from "@nanostores/react";
import * as turf from "@turf/turf";
import * as L from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import { MapContainer, ScaleControl, TileLayer } from "react-leaflet";
import { toast } from "react-toastify";

import {
    AUSTRIA_PRESETS,
    getLocationBadgeAt,
    loadAustriaLaender,
    loadViennaBezirke,
    loadViennaSBahnLines,
    loadViennaTramLines,
    loadViennaUBahnLines,
    loadViennaUBahnStations,
} from "@/lib/austria-data";
import {
    activeSketchPoints,
    additionalMapGeoLocations,
    addQuestion,
    animateMapMovements,
    autoZoom,
    baseTileLayer,
    followMe,
    gamePreset,
    gpsTrackingEnabled,
    hiderAnchorStation,
    hiderMode,
    hidingRadius,
    hidingRadiusUnits,
    isLoading,
    leafletMapContext,
    manualSketches,
    mapGeoJSON,
    mapGeoLocation,
    myGpsLocation,
    peerSeekerLocations,
    permanentOverlay,
    pickingHiderSpot,
    planningModeEnabled,
    playerRole,
    polyGeoJSON,
    questionFinishedMapData,
    questions,
    quickThermoSpec,
    quickThermoStart,
    showDistrictOverlay,
    showSBahnOverlay,
    showTramOverlay,
    showTransitOverlay,
    sketchToolMode,
    thunderforestApiKey,
    triggerLocalRefresh,
} from "@/lib/context";
import { formatMsg, getTranslations } from "@/lib/i18n";
import {
    askQuestionInRoom,
    broadcastSeekerLocation,
    roomState,
} from "@/lib/room";
import { cn } from "@/lib/utils";
import { applyQuestionsToMapGeoData, holedMask } from "@/maps";
import { hiderifyQuestion } from "@/maps";
import { clearCache, determineMapBoundaries } from "@/maps/api";

import { DraggableMarkers } from "./DraggableMarkers";
import { PolygonDraw } from "./PolygonDraw";

const getTileLayer = (tileLayer: string, thunderforestApiKey: string) => {
    switch (tileLayer) {
        case "light":
            return (
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors; &copy; <a href="https://carto.com/attributions">CARTO</a>; Powered by Esri and Turf.js'
                    url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=cb1_2hdi_1_0b36dd202687c7d7c2b90861"
                    subdomains="abcd"
                    maxZoom={20} // This technically should be 6, but once the ratelimiting starts this can take over
                    minZoom={2}
                    noWrap
                />
            );

        case "dark":
            return (
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors; &copy; <a href="https://carto.com/attributions">CARTO</a>; Powered by Esri and Turf.js'
                    url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=cb1_2hdi_1_0b36dd202687c7d7c2b90861"
                    subdomains="abcd"
                    maxZoom={20} // This technically should be 6, but once the ratelimiting starts this can take over
                    minZoom={2}
                    noWrap
                />
            );

        case "transport":
            if (thunderforestApiKey)
                return (
                    <TileLayer
                        url={`https://tile.thunderforest.com/transport/{z}/{x}/{y}.png?apikey=${thunderforestApiKey}`}
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors; &copy; <a href="http://www.thunderforest.com/">Thunderforest</a>; Powered by Esri and Turf.js'
                        maxZoom={22}
                        minZoom={2}
                        noWrap
                    />
                );
            break;

        case "neighbourhood":
            if (thunderforestApiKey)
                return (
                    <TileLayer
                        url={`https://tile.thunderforest.com/neighbourhood/{z}/{x}/{y}.png?apikey=${thunderforestApiKey}`}
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors; &copy; <a href="http://www.thunderforest.com/">Thunderforest</a>; Powered by Esri and Turf.js'
                        maxZoom={22}
                        minZoom={2}
                        noWrap
                    />
                );
            break;

        case "basemap_at":
            return (
                <TileLayer
                    attribution='Datenquelle: <a href="https://www.basemap.at">basemap.at</a>; &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://mapsneu.wien.gv.at/basemap/geolandbasemap/normal/google3857/{z}/{y}/{x}.png"
                    maxZoom={19}
                    minZoom={2}
                    noWrap
                />
            );

        case "osmcarto":
            return (
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors; Powered by Esri and Turf.js'
                    url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                    maxZoom={19}
                    minZoom={2}
                    noWrap
                />
            );
    }

    return (
        <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors; &copy; <a href="https://carto.com/attributions">CARTO</a>; Powered by Esri and Turf.js'
            url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=cb1_2hdi_1_0b36dd202687c7d7c2b90861"
            subdomains="abcd"
            maxZoom={20} // This technically should be 6, but once the ratelimiting starts this can take over
            minZoom={2}
            noWrap
        />
    );
};

export const Map = ({ className }: { className?: string }) => {
    useStore(additionalMapGeoLocations);
    const $mapGeoLocation = useStore(mapGeoLocation);
    const $questions = useStore(questions);
    const $baseTileLayer = useStore(baseTileLayer);
    const $thunderforestApiKey = useStore(thunderforestApiKey);
    const $hiderMode = useStore(hiderMode);
    const $hidingRadius = useStore(hidingRadius);
    const $hidingRadiusUnits = useStore(hidingRadiusUnits);
    const $isLoading = useStore(isLoading);
    const $followMe = useStore(followMe);
    const $gpsTrackingEnabled = useStore(gpsTrackingEnabled);
    const $showDistrictOverlay = useStore(showDistrictOverlay);
    const $showTransitOverlay = useStore(showTransitOverlay);
    const $showSBahnOverlay = useStore(showSBahnOverlay);
    const $showTramOverlay = useStore(showTramOverlay);
    const $gamePreset = useStore(gamePreset);
    const $playerRole = useStore(playerRole);
    const $hiderAnchorStation = useStore(hiderAnchorStation);
    const $peerSeekerLocations = useStore(peerSeekerLocations);
    const $permanentOverlay = useStore(permanentOverlay);
    const $manualSketches = useStore(manualSketches);
    const $activeSketchPoints = useStore(activeSketchPoints);
    const $sketchMode = useStore(sketchToolMode);
    const map = useStore(leafletMapContext);

    const followMeMarkerRef = useMemo(
        () => ({ current: null as L.Marker | null }),
        [],
    );
    const geoWatchIdRef = useMemo(
        () => ({ current: null as number | null }),
        [],
    );
    const lastGpsBroadcastRef = useRef<number>(0);

    const refreshQuestions = async (focus: boolean = false) => {
        if (!map) return;

        if ($isLoading) return;

        isLoading.set(true);

        if ($questions.length === 0) {
            await clearCache();
        }

        let mapGeoData = mapGeoJSON.get();

        if (!mapGeoData) {
            const polyGeoData = polyGeoJSON.get();
            if (polyGeoData) {
                mapGeoData = polyGeoData;
                mapGeoJSON.set(polyGeoData);
            } else {
                await toast.promise(
                    determineMapBoundaries()
                        .then((x) => {
                            mapGeoJSON.set(x);
                            mapGeoData = x;
                        })
                        .catch((error) => console.log(error)),
                    {
                        error: "Error refreshing map data",
                    },
                );
            }
        }

        if ($hiderMode !== false) {
            for (const question of $questions) {
                await hiderifyQuestion(question);
            }

            triggerLocalRefresh.set(Math.random()); // Refresh the question sidebar with new information but not this map
        }

        map.eachLayer((layer: any) => {
            if (layer.questionKey || layer.questionKey === 0) {
                map.removeLayer(layer);
            }
        });

        try {
            mapGeoData = await applyQuestionsToMapGeoData(
                $questions,
                mapGeoData,
                planningModeEnabled.get(),
                (geoJSONObj, question) => {
                    const geoJSONPlane = L.geoJSON(geoJSONObj);
                    // @ts-expect-error This is a check such that only this type of layer is removed
                    geoJSONPlane.questionKey = question.key;
                    geoJSONPlane.addTo(map);
                },
            );

            mapGeoData = {
                type: "FeatureCollection",
                features: [holedMask(mapGeoData!)!],
            };

            map.eachLayer((layer: any) => {
                if (layer.eliminationGeoJSON) {
                    // Hopefully only geoJSON layers
                    map.removeLayer(layer);
                }
            });

            const g = L.geoJSON(mapGeoData);
            // @ts-expect-error This is a check such that only this type of layer is removed
            g.eliminationGeoJSON = true;
            g.addTo(map);

            questionFinishedMapData.set(mapGeoData);

            if (autoZoom.get() && focus) {
                const bbox = turf.bbox(holedMask(mapGeoData) as any);
                const bounds = [
                    [bbox[1], bbox[0]],
                    [bbox[3], bbox[2]],
                ];

                if (animateMapMovements.get()) {
                    map.flyToBounds(bounds as any);
                } else {
                    map.fitBounds(bounds as any);
                }
            }
        } catch (error) {
            console.log(error);

            isLoading.set(false);
            if (document.querySelectorAll(".Toastify__toast").length === 0) {
                return toast.error("No solutions found / error occurred");
            }
        } finally {
            isLoading.set(false);
        }
    };

    const displayMap = useMemo(
        () => (
            <MapContainer
                center={$mapGeoLocation.geometry.coordinates}
                zoom={$gamePreset === "austria" ? 7 : 12}
                zoomControl={false}
                className={cn("w-[500px] h-[500px]", className)}
                ref={leafletMapContext.set}
                // @ts-expect-error Typing doesn't update from react-contextmenu
                contextmenu={true}
                contextmenuWidth={165}
                contextmenuItems={[
                    {
                        text: "Same Vienna District",
                        callback: (e: any) => {
                            if (playerRole.get() === "hider") return;
                            addQuestion({
                                id: "matching",
                                data: {
                                    lat: e.latlng.lat,
                                    lng: e.latlng.lng,
                                    type: "vienna-district",
                                    same: true,
                                },
                            });
                        },
                    },
                    {
                        text: "Add Radius",
                        callback: (e: any) => {
                            if (playerRole.get() === "hider") return;
                            addQuestion({
                                id: "radius",
                                data: {
                                    lat: e.latlng.lat,
                                    lng: e.latlng.lng,
                                },
                            });
                        },
                    },
                    {
                        text: "Add Thermometer",
                        callback: (e: any) => {
                            if (playerRole.get() === "hider") return;
                            const spacingKm =
                                gamePreset.get() === "austria"
                                    ? AUSTRIA_PRESETS.austria.defaultThermometerKm
                                    : AUSTRIA_PRESETS.vienna.defaultThermometerKm;
                            const destination = turf.destination(
                                [e.latlng.lng, e.latlng.lat],
                                spacingKm,
                                90,
                                {
                                    units: "kilometers",
                                },
                            );

                            addQuestion({
                                id: "thermometer",
                                data: {
                                    latA: e.latlng.lat,
                                    lngA: e.latlng.lng,
                                    latB: destination.geometry.coordinates[1],
                                    lngB: destination.geometry.coordinates[0],
                                },
                            });
                        },
                    },
                    {
                        text: "Add Tentacles",
                        callback: (e: any) => {
                            if (playerRole.get() === "hider") return;
                            addQuestion({
                                id: "tentacles",
                                data: {
                                    lat: e.latlng.lat,
                                    lng: e.latlng.lng,
                                },
                            });
                        },
                    },
                    {
                        text: "Add Matching",
                        callback: (e: any) => {
                            if (playerRole.get() === "hider") return;
                            addQuestion({
                                id: "matching",
                                data: {
                                    lat: e.latlng.lat,
                                    lng: e.latlng.lng,
                                },
                            });
                        },
                    },
                    {
                        text: "Add Measuring",
                        callback: (e: any) => {
                            if (playerRole.get() === "hider") return;
                            addQuestion({
                                id: "measuring",
                                data: {
                                    lat: e.latlng.lat,
                                    lng: e.latlng.lng,
                                },
                            });
                        },
                    },
                    {
                        text: "Exclude Country",
                        callback: (e: any) => {
                            if (playerRole.get() === "hider") return;
                            addQuestion({
                                id: "matching",
                                data: {
                                    lat: e.latlng.lat,
                                    lng: e.latlng.lng,
                                    same: false,
                                    cat: {
                                        adminLevel: 2,
                                    },
                                    type: "zone",
                                },
                            });
                        },
                    },
                    {
                        text: "Copy Coordinates",
                        callback: (e: any) => {
                            if (!navigator || !navigator.clipboard) {
                                toast.error(
                                    "Clipboard API not supported in your browser",
                                );
                                return;
                            }

                            const latitude = e.latlng.lat;
                            const longitude = e.latlng.lng;

                            toast.promise(
                                navigator.clipboard.writeText(
                                    `${Math.abs(latitude)}°${latitude > 0 ? "N" : "S"}, ${Math.abs(
                                        longitude,
                                    )}°${longitude > 0 ? "E" : "W"}`,
                                ),
                                {
                                    pending: "Writing to clipboard...",
                                    success: "Coordinates copied!",
                                    error: "An error occurred while copying",
                                },
                                { autoClose: 1000 },
                            );
                        },
                    },
                ]}
            >
                {getTileLayer($baseTileLayer, $thunderforestApiKey)}
                <DraggableMarkers />
                <PolygonDraw />
                <ScaleControl position="bottomleft" />
            </MapContainer>
        ),
        [map, $baseTileLayer, $thunderforestApiKey],
    );

    useEffect(() => {
        if (!map) return;

        refreshQuestions(true);
    }, [$questions, map, $hiderMode, $mapGeoLocation]);

    useEffect(() => {
        const intervalId = setInterval(async () => {
            if (!map) return;
            let layerCount = 0;
            map.eachLayer((layer: any) => {
                if (layer.eliminationGeoJSON) {
                    // Hopefully only geoJSON layers
                    layerCount++;
                }
            });
            if (layerCount > 1) {
                console.log("Too many layers, refreshing...");
                refreshQuestions(false);
            }
        }, 1000);

        return () => clearInterval(intervalId);
    }, [map]);

    useEffect(() => {
        const handleFullscreenChange = () => {
            const mainElement: HTMLElement | null =
                document.querySelector("main");

            if (mainElement) {
                if (document.fullscreenElement) {
                    mainElement.classList.add("fullscreen");
                } else {
                    mainElement.classList.remove("fullscreen");
                }
            }
        };

        document.addEventListener("fullscreenchange", handleFullscreenChange);

        return () => {
            document.removeEventListener(
                "fullscreenchange",
                handleFullscreenChange,
            );
        };
    }, []);

    useEffect(() => {
        if (!map) return;
        const active = $followMe || $gpsTrackingEnabled;
        if (!active) {
            if (followMeMarkerRef.current) {
                map.removeLayer(followMeMarkerRef.current);
                followMeMarkerRef.current = null;
            }
            if (geoWatchIdRef.current !== null) {
                navigator.geolocation.clearWatch(geoWatchIdRef.current);
                geoWatchIdRef.current = null;
            }
            return;
        }

        if (!navigator?.geolocation) {
            toast.error("Geolocation not supported.");
            followMe.set(false);
            gpsTrackingEnabled.set(false);
            return;
        }

        geoWatchIdRef.current = navigator.geolocation.watchPosition(
            (pos) => {
                const lat = pos.coords.latitude;
                const lng = pos.coords.longitude;
                const gpsPoint = {
                    latitude: lat,
                    longitude: lng,
                    accuracy: pos.coords.accuracy,
                    updatedAt: Date.now(),
                };
                myGpsLocation.set(gpsPoint);

                const now = Date.now();
                if (now - lastGpsBroadcastRef.current >= 10_000) {
                    lastGpsBroadcastRef.current = now;
                    void broadcastSeekerLocation(gpsPoint);
                }

                if (followMeMarkerRef.current) {
                    followMeMarkerRef.current.setLatLng([lat, lng]);
                } else {
                    const marker = L.marker([lat, lng], {
                        icon: L.divIcon({
                            html: `<div class="text-blue-700 bg-white rounded-full border-2 border-blue-700 shadow w-5 h-5 flex items-center justify-center"><svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="#2A81CB" opacity="0.5"/><circle cx="8" cy="8" r="3" fill="#2A81CB"/></svg></div>`,
                            className: "",
                        }),
                        zIndexOffset: 1000,
                    });
                    marker.addTo(map);
                    followMeMarkerRef.current = marker;
                }
            },
            () => {
                toast.error("Unable to access your location.");
                followMe.set(false);
                gpsTrackingEnabled.set(false);
            },
            { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
        );
        return () => {
            if (followMeMarkerRef.current) {
                map.removeLayer(followMeMarkerRef.current);
                followMeMarkerRef.current = null;
            }
            if (geoWatchIdRef.current !== null) {
                navigator.geolocation.clearWatch(geoWatchIdRef.current);
                geoWatchIdRef.current = null;
            }
        };
    }, [$followMe, $gpsTrackingEnabled, map]);

    // Vienna Bezirke / Austria Bundeslaender border overlay
    useEffect(() => {
        if (!map) return;
        let cancelled = false;

        map.eachLayer((layer: any) => {
            if (layer.austriaOverlayGeoJSON) map.removeLayer(layer);
        });

        if (!$showDistrictOverlay) return;

        const loader =
            $gamePreset === "austria" ? loadAustriaLaender : loadViennaBezirke;

        loader()
            .then((fc) => {
                if (cancelled) return;
                const overlay = L.geoJSON(fc as any, {
                    style: {
                        color: "#1e40af",
                        weight: 1.5,
                        dashArray: "4 4",
                        fillColor: "#3b82f6",
                        fillOpacity: 0.03,
                    },
                    onEachFeature: (feature, layer) => {
                        const label =
                            feature?.properties?.fullName ||
                            feature?.properties?.name;
                        if (label) {
                            layer.bindTooltip(label, { sticky: true });
                        }
                    },
                });
                // @ts-expect-error marker flag for cleanup
                overlay.austriaOverlayGeoJSON = true;
                overlay.addTo(map);
                overlay.bringToBack();

                if ($gamePreset !== "austria") {
                    for (const feature of fc.features as any[]) {
                        const num = feature?.properties?.number;
                        if (!num) continue;
                        try {
                            const pt = turf.pointOnFeature(feature);
                            const [lng, lat] = pt.geometry.coordinates;
                            const labelMarker = L.marker([lat, lng], {
                                interactive: false,
                                icon: L.divIcon({
                                    html: `<span class="inline-flex items-center justify-center rounded-full bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-bold text-slate-100 border border-blue-400/50 shadow-sm">${num}.</span>`,
                                    className: "",
                                    iconSize: [24, 18],
                                    iconAnchor: [12, 9],
                                }),
                            });
                            // @ts-expect-error marker flag for cleanup
                            labelMarker.austriaOverlayGeoJSON = true;
                            labelMarker.addTo(map);
                        } catch {
                            // Ignore malformed feature label points
                        }
                    }
                }
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, [$showDistrictOverlay, $gamePreset, map]);

    // Vienna Straßenbahn (Bim + WLB) lines overlay
    useEffect(() => {
        if (!map) return;
        let cancelled = false;

        map.eachLayer((layer: any) => {
            if (layer.viennaTramLayer) map.removeLayer(layer);
        });

        if (!$showTramOverlay) return;

        loadViennaTramLines()
            .then((fc) => {
                if (cancelled) return;
                const tramLayer = L.geoJSON(fc as any, {
                    style: (feature) =>
                        feature?.properties?.isWlb
                            ? {
                                  color: "#1d4ed8",
                                  weight: 2.5,
                                  dashArray: "5 4",
                                  opacity: 0.8,
                              }
                            : {
                                  color: "#e11d48",
                                  weight: 1.8,
                                  opacity: 0.65,
                              },
                    onEachFeature: (feature, layer) => {
                        const lines = feature?.properties?.lines;
                        const isWlb = feature?.properties?.isWlb;
                        if (lines) {
                            layer.bindTooltip(
                                isWlb
                                    ? `Badner Bahn (${lines})`
                                    : `Bim ${lines}`,
                                { sticky: true },
                            );
                        }
                    },
                });
                // @ts-expect-error marker flag for cleanup
                tramLayer.viennaTramLayer = true;
                tramLayer.addTo(map);
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, [$showTramOverlay, map]);

    // Vienna S-Bahn / Zug lines overlay
    useEffect(() => {
        if (!map) return;
        let cancelled = false;

        map.eachLayer((layer: any) => {
            if (layer.viennaSBahnLayer) map.removeLayer(layer);
        });

        if (!$showSBahnOverlay) return;

        loadViennaSBahnLines()
            .then((fc) => {
                if (cancelled) return;
                const sbahnLayer = L.geoJSON(fc as any, {
                    style: {
                        color: "#0284c7",
                        weight: 2.5,
                        dashArray: "6 4",
                        opacity: 0.85,
                    },
                    onEachFeature: (feature, layer) => {
                        const lines = feature?.properties?.lines;
                        if (lines) {
                            layer.bindTooltip(`S-Bahn / Zug: ${lines}`, {
                                sticky: true,
                            });
                        }
                    },
                });
                // @ts-expect-error marker flag for cleanup
                sbahnLayer.viennaSBahnLayer = true;
                sbahnLayer.addTo(map);
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, [$showSBahnOverlay, map]);

    // Vienna U-Bahn lines & stations overlay
    useEffect(() => {
        if (!map) return;
        let cancelled = false;

        map.eachLayer((layer: any) => {
            if (layer.viennaTransitLayer) map.removeLayer(layer);
        });

        if (!$showTransitOverlay) return;

        const UBAHN_COLORS: Record<string, string> = {
            U1: "#e20613",
            U2: "#a762a3",
            U3: "#ef7c00",
            U4: "#00963f",
            U6: "#9d6930",
        };

        Promise.all([loadViennaUBahnLines(), loadViennaUBahnStations()])
            .then(([linesFc, stationsFc]) => {
                if (cancelled) return;
                const linesLayer = L.geoJSON(linesFc as any, {
                    style: (feature) => ({
                        color: feature?.properties?.color || "#e20613",
                        weight: 3.5,
                        opacity: 0.85,
                    }),
                    onEachFeature: (feature, layer) => {
                        const line = feature?.properties?.line;
                        if (line) {
                            layer.bindTooltip(`Wiener Linien ${line}`, {
                                sticky: true,
                            });
                        }
                    },
                });
                // @ts-expect-error marker flag for cleanup
                linesLayer.viennaTransitLayer = true;
                linesLayer.addTo(map);

                const stationsLayer = L.geoJSON(stationsFc as any, {
                    pointToLayer: (feature, latlng) => {
                        const lines: string[] = Array.isArray(
                            feature?.properties?.lines,
                        )
                            ? feature.properties.lines
                            : [];
                        const primary = lines[0] || "U1";
                        const marker = L.circleMarker(latlng, {
                            radius: 4.5,
                            color: "#ffffff",
                            weight: 1.5,
                            fillColor: UBAHN_COLORS[primary] || "#0f172a",
                            fillOpacity: 0.95,
                        });
                        const name = feature?.properties?.name || "U-Bahn";
                        const lineStr =
                            lines.length > 0 ? ` (${lines.join(", ")})` : "";
                        marker.bindTooltip(`${name}${lineStr}`);
                        return marker;
                    },
                });
                // @ts-expect-error marker flag for cleanup
                stationsLayer.viennaTransitLayer = true;
                stationsLayer.addTo(map);
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, [$showTransitOverlay, map]);

    // Private Hider spot marker, Anchor Station & hiding radius circle (visible ONLY to Hider)
    useEffect(() => {
        if (!map) return;
        map.eachLayer((layer: any) => {
            if (layer.hiderSecretLayer) map.removeLayer(layer);
        });

        if ($playerRole !== "hider") return;
        if ($hiderMode === false && !$hiderAnchorStation) return;

        const radiusMeters = turf.convertLength(
            $hidingRadius,
            $hidingRadiusUnits,
            "meters",
        );

        const zoneCenter: [number, number] | null = $hiderAnchorStation
            ? [$hiderAnchorStation.lat, $hiderAnchorStation.lng]
            : $hiderMode !== false
              ? [$hiderMode.latitude, $hiderMode.longitude]
              : null;

        if (zoneCenter) {
            const circle = L.circle(zoneCenter, {
                radius: radiusMeters,
                color: "#10b981",
                weight: 2,
                dashArray: "6 4",
                fillColor: "#10b981",
                fillOpacity: 0.12,
                interactive: false,
            });
            // @ts-expect-error marker flag for cleanup
            circle.hiderSecretLayer = true;
            circle.addTo(map);
        }

        if ($hiderAnchorStation) {
            const anchorPin = L.circleMarker(
                [$hiderAnchorStation.lat, $hiderAnchorStation.lng],
                {
                    radius: 8,
                    color: "#ffffff",
                    weight: 2,
                    fillColor: "#f59e0b",
                    fillOpacity: 1,
                },
            ).bindTooltip(
                `Zone: ${$hiderAnchorStation.name} (${Math.round(radiusMeters)} m)`,
            );
            // @ts-expect-error marker flag for cleanup
            anchorPin.hiderSecretLayer = true;
            anchorPin.addTo(map);
        }

        if ($hiderMode !== false) {
            const pin = L.circleMarker(
                [$hiderMode.latitude, $hiderMode.longitude],
                {
                    radius: 7,
                    color: "#ffffff",
                    weight: 2,
                    fillColor: "#059669",
                    fillOpacity: 1,
                },
            ).bindTooltip(getTranslations().roleHider);
            // @ts-expect-error marker flag for cleanup
            pin.hiderSecretLayer = true;
            pin.addTo(map);
        }
    }, [
        $hiderMode,
        $hiderAnchorStation,
        $playerRole,
        $hidingRadius,
        $hidingRadiusUnits,
        map,
    ]);

    // Live Peer Seeker markers in room
    useEffect(() => {
        if (!map) return;
        map.eachLayer((layer: any) => {
            if (layer.peerSeekerLayer) map.removeLayer(layer);
        });

        for (const peer of Object.values($peerSeekerLocations)) {
            const marker = L.circleMarker([peer.latitude, peer.longitude], {
                radius: 6,
                color: "#ffffff",
                weight: 2,
                fillColor: "#2563eb",
                fillOpacity: 0.9,
            }).bindTooltip(peer.name, { permanent: true, direction: "top" });
            // @ts-expect-error marker flag for cleanup
            marker.peerSeekerLayer = true;
            marker.addTo(map);
        }
    }, [$peerSeekerLocations, map]);

    // Render Manual Backup Sketch lines, zones, and live drawing preview
    useEffect(() => {
        if (!map) return;
        map.eachLayer((layer: any) => {
            if (layer.sketchLayer) map.removeLayer(layer);
        });

        for (const sk of $manualSketches) {
            if (sk.kind === "line" && sk.points.length >= 2) {
                const poly = L.polyline(sk.points, {
                    color: sk.color,
                    weight: 4,
                    dashArray: "8 6",
                    opacity: 0.9,
                });
                // @ts-expect-error marker flag for cleanup
                poly.sketchLayer = true;
                poly.addTo(map);
            } else if (sk.kind === "zone" && sk.points.length >= 3) {
                const area = L.polygon(sk.points, {
                    color: sk.color,
                    weight: 2.5,
                    fillColor: sk.color,
                    fillOpacity: 0.22,
                });
                // @ts-expect-error marker flag for cleanup
                area.sketchLayer = true;
                area.addTo(map);
            }
        }

        if ($sketchMode !== "off" && $activeSketchPoints.length > 0) {
            for (const pt of $activeSketchPoints) {
                const dot = L.circleMarker(pt, {
                    radius: 5,
                    color: "#ffffff",
                    weight: 2,
                    fillColor: "#f97316",
                    fillOpacity: 1,
                });
                // @ts-expect-error marker flag for cleanup
                dot.sketchLayer = true;
                dot.addTo(map);
            }
            if ($sketchMode === "line" && $activeSketchPoints.length >= 2) {
                const preview = L.polyline($activeSketchPoints, {
                    color: "#f97316",
                    weight: 3,
                    dashArray: "6 4",
                });
                // @ts-expect-error marker flag for cleanup
                preview.sketchLayer = true;
                preview.addTo(map);
            } else if ($sketchMode === "zone" && $activeSketchPoints.length >= 3) {
                const preview = L.polygon($activeSketchPoints, {
                    color: "#f97316",
                    weight: 2,
                    dashArray: "6 4",
                    fillColor: "#f97316",
                    fillOpacity: 0.2,
                });
                // @ts-expect-error marker flag for cleanup
                preview.sketchLayer = true;
                preview.addTo(map);
            }
        }
    }, [$manualSketches, $activeSketchPoints, $sketchMode, map]);

    // Map click handler for Manual Sketch Tool, Picking Hider Spot, and 2-tap Quick Thermometer
    useEffect(() => {
        if (!map) return;

        const onMapClick = (e: L.LeafletMouseEvent) => {
            if (sketchToolMode.get() !== "off") {
                activeSketchPoints.set([
                    ...activeSketchPoints.get(),
                    [e.latlng.lat, e.latlng.lng],
                ]);
                return;
            }

            if (pickingHiderSpot.get()) {
                const { lat, lng } = e.latlng;
                hiderMode.set({ latitude: lat, longitude: lng });
                pickingHiderSpot.set(false);
                void getLocationBadgeAt(lat, lng).then((place) => {
                    const dict = getTranslations();
                    toast.success(
                        formatMsg(dict.hiderSpotLockedToast, {
                            place:
                                place ||
                                `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
                        }),
                    );
                });
                return;
            }

            const thermoStart = quickThermoStart.get();
            if (thermoStart) {
                const specMeta = quickThermoSpec.get();
                quickThermoStart.set(null);
                quickThermoSpec.set(null);
                const payload = {
                    id: "thermometer" as const,
                    data: {
                        latA: thermoStart.lat,
                        lngA: thermoStart.lng,
                        latB: e.latlng.lat,
                        lngB: e.latlng.lng,
                        warmer: true,
                    },
                };
                if (roomState.get().connected && playerRole.get() === "seeker") {
                    void askQuestionInRoom(
                        payload,
                        specMeta
                            ? {
                                  catalogId: specMeta.catalogId,
                                  category: "thermometer",
                                  titleDe: specMeta.titleDe,
                                  titleEn: specMeta.titleEn,
                              }
                            : undefined,
                    );
                } else {
                    addQuestion(payload);
                }
            }
        };

        map.on("click", onMapClick);
        return () => {
            map.off("click", onMapClick);
        };
    }, [map]);

    useEffect(() => {
        if (!map) return;

        map.eachLayer((layer: any) => {
            if (layer.permanentGeoJSON) map.removeLayer(layer);
        });

        if ($permanentOverlay === null) return;

        try {
            const overlay = L.geoJSON($permanentOverlay, {
                interactive: false,

                // @ts-expect-error Type hints force a Layer to be returned, but Leaflet accepts null as well
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                pointToLayer(geoJsonPoint, latlng) {
                    return null;
                },

                style(feature) {
                    return {
                        color: feature?.properties?.stroke,
                        weight: feature?.properties?.["stroke-width"],
                        opacity: feature?.properties?.["stroke-opacity"],
                        fillColor: feature?.properties?.fill,
                        fillOpacity: feature?.properties?.["fill-opacity"],
                    };
                },
            });
            // @ts-expect-error This is a check such that only this type of layer is removed
            overlay.permanentGeoJSON = true;
            overlay.addTo(map);
            overlay.bringToBack();
        } catch (e) {
            toast.error(`Failed to display GeoJSON overlay: ${e}`);
        }
    }, [$permanentOverlay, map]);

    return displayMap;
};
