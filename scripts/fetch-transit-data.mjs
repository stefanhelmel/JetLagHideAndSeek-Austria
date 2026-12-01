import fs from "node:fs";
import https from "node:https";
import path from "node:path";
import * as turf from "@turf/turf";

const DATA_DIR = path.resolve(process.cwd(), "public/data");

const UBAHN_COLORS = {
    U1: "#e20613",
    U2: "#a762a3",
    U3: "#ef7c00",
    U4: "#00963f",
    U6: "#9d6930",
};

function roundCoord(n, factor = 1e5) {
    return Math.round(n * factor) / factor;
}

function roundGeometryCoords(coords, factor = 1e5) {
    if (!Array.isArray(coords)) return coords;
    if (typeof coords[0] === "number") {
        return [roundCoord(coords[0], factor), roundCoord(coords[1], factor)];
    }
    return coords.map((c) => roundGeometryCoords(c, factor));
}

function slugify(str) {
    return str
        .toLowerCase()
        .replace(/ä/g, "ae")
        .replace(/ö/g, "oe")
        .replace(/ü/g, "ue")
        .replace(/ß/g, "ss")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
}

function httpsRequest(url, options = {}, body = null) {
    return new Promise((resolve, reject) => {
        const req = https.request(url, options, (res) => {
            let data = "";
            res.on("data", (chunk) => {
                data += chunk;
            });
            res.on("end", () => {
                if (res.statusCode && res.statusCode >= 400) {
                    reject(
                        new Error(
                            `HTTP ${res.statusCode} for ${url}: ${data.slice(0, 300)}`,
                        ),
                    );
                    return;
                }
                resolve(data);
            });
        });
        req.on("error", reject);
        req.setTimeout(70_000, () => {
            req.destroy(new Error(`Timeout fetching ${url}`));
        });
        if (body) req.write(body);
        req.end();
    });
}

async function fetchTextHttp1(url) {
    return httpsRequest(url, {
        method: "GET",
        headers: {
            "User-Agent": "JetLagHideAndSeekAustria/1.0",
        },
    });
}

async function fetchJsonHttp1(url) {
    const raw = await fetchTextHttp1(url);
    return JSON.parse(raw);
}

function normalizeUBahnLine(raw) {
    const s = String(raw || "")
        .trim()
        .toUpperCase();
    if (/^[1-6]$/.test(s)) return `U${s}`;
    if (/^U[1-6]$/.test(s)) return s;
    return null;
}

async function fetchViennaUBahnLines() {
    const url =
        "https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:OEFFLINIENOGD&outputFormat=json&srsName=EPSG:4326&cql_filter=LBEZEICHNUNG%20IN%20(%27U1%27,%27U2%27,%27U3%27,%27U4%27,%27U6%27)";
    const raw = await fetchJsonHttp1(url);
    const features = (raw.features || [])
        .map((f) => {
            const line = normalizeUBahnLine(f.properties?.LBEZEICHNUNG);
            if (!line || !f.geometry) return null;
            return {
                type: "Feature",
                geometry: {
                    type: f.geometry.type,
                    coordinates: roundGeometryCoords(f.geometry.coordinates),
                },
                properties: {
                    line,
                    color: UBAHN_COLORS[line] || "#e20613",
                    operator: "Wiener Linien",
                },
            };
        })
        .filter(Boolean);

    const outPath = path.join(DATA_DIR, "vienna-ubahn-lines.geojson");
    const fc = { type: "FeatureCollection", features };
    fs.writeFileSync(outPath, JSON.stringify(fc));
    console.log(
        `Saved ${features.length} U-Bahn line segments to ${outPath} (${fs.statSync(outPath).size} bytes)`,
    );
    return fc;
}

async function fetchViennaUBahnStations(linesFc) {
    const url =
        "https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:UBAHNHALTOGD&outputFormat=json&srsName=EPSG:4326";
    const raw = await fetchJsonHttp1(url);

    const byName = new Map();
    for (const f of raw.features || []) {
        const name = String(f.properties?.HTXT || "").trim();
        const line = normalizeUBahnLine(f.properties?.LINFO);
        const coords = f.geometry?.coordinates;
        if (!name || !Array.isArray(coords) || coords.length < 2) continue;

        const key = name.toLocaleLowerCase("de-AT");
        let entry = byName.get(key);
        if (!entry) {
            entry = {
                name,
                lines: new Set(),
                lons: [],
                lats: [],
            };
            byName.set(key, entry);
        }
        if (line) entry.lines.add(line);
        entry.lons.push(coords[0]);
        entry.lats.push(coords[1]);
    }

    const features = Array.from(byName.values())
        .map((entry) => {
            const lon =
                entry.lons.reduce((a, b) => a + b, 0) / entry.lons.length;
            const lat =
                entry.lats.reduce((a, b) => a + b, 0) / entry.lats.length;
            const pt = turf.point([lon, lat]);
            if (linesFc?.features) {
                for (const l of linesFc.features) {
                    if (
                        turf.pointToLineDistance(pt, l, { units: "meters" }) <=
                        120
                    ) {
                        entry.lines.add(l.properties.line);
                    }
                }
            }
            const lines = Array.from(entry.lines).sort();
            return {
                type: "Feature",
                geometry: {
                    type: "Point",
                    coordinates: [roundCoord(lon), roundCoord(lat)],
                },
                properties: {
                    id: `wl-ubahn-${slugify(entry.name)}`,
                    name: entry.name,
                    lines,
                    operator: "Wiener Linien",
                    kind: "ubahn",
                },
            };
        })
        .sort((a, b) =>
            a.properties.name.localeCompare(b.properties.name, "de-AT"),
        );

    const outPath = path.join(DATA_DIR, "vienna-ubahn-stations.geojson");
    const fc = { type: "FeatureCollection", features };
    fs.writeFileSync(outPath, JSON.stringify(fc));
    console.log(
        `Saved ${features.length} U-Bahn stations to ${outPath} (${fs.statSync(outPath).size} bytes)`,
    );
}

async function fetchAustriaRailStations() {
    const csvUrl =
        "https://raw.githubusercontent.com/trainline-eu/stations/master/stations.csv";
    const csv = await fetchTextHttp1(csvUrl);
    const lines = csv.split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) {
        throw new Error("Unexpected empty CSV from trainline-eu/stations");
    }

    const header = lines[0].split(";");
    const idx = (col) => header.indexOf(col);
    const iId = idx("id");
    const iName = idx("name");
    const iUic = idx("uic");
    const iLat = idx("latitude");
    const iLon = idx("longitude");
    const iCountry = idx("country");
    const iIsCity = idx("is_city");
    const iIsMain = idx("is_main_station");
    const iIsAirport = idx("is_airport");
    const iObbId = idx("obb_id");
    const iObbEnabled = idx("obb_is_enabled");
    const iWestbahnId = idx("westbahn_id");

    const candidates = [];
    for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(";");
        if (cols[iCountry] !== "AT") continue;
        if (cols[iIsCity] === "t" || cols[iIsAirport] === "t") continue;

        const name = String(cols[iName] || "").trim();
        const lat = parseFloat(cols[iLat]);
        const lon = parseFloat(cols[iLon]);
        if (
            !name ||
            !Number.isFinite(lat) ||
            !Number.isFinite(lon) ||
            lat < 46.35 ||
            lat > 49.05 ||
            lon < 9.5 ||
            lon > 17.2
        ) {
            continue;
        }

        const obbId = String(cols[iObbId] || "").trim();
        const uic = String(cols[iUic] || "").trim();
        const westbahnId = String(cols[iWestbahnId] || "").trim();

        const isRail =
            obbId.startsWith("81") ||
            uic.startsWith("81") ||
            Boolean(westbahnId);
        if (!isRail) continue;

        candidates.push({
            rowId: cols[iId],
            obbId,
            uic,
            westbahnId,
            name,
            lat,
            lon,
            isMain: cols[iIsMain] === "t",
            obbEnabled: cols[iObbEnabled] === "t",
        });
    }

    // Prefer main stations and enabled ÖBB entries when deduplicating
    candidates.sort((a, b) => {
        const scoreA = (a.isMain ? 2 : 0) + (a.obbEnabled ? 1 : 0);
        const scoreB = (b.isMain ? 2 : 0) + (b.obbEnabled ? 1 : 0);
        return scoreB - scoreA;
    });

    const dedupedByName = new Map();
    for (const c of candidates) {
        const key = c.name.toLocaleLowerCase("de-AT");
        const bucket = dedupedByName.get(key) || [];
        const duplicate = bucket.find(
            (existing) =>
                haversineMeters(existing.lat, existing.lon, c.lat, c.lon) < 350,
        );
        if (duplicate) continue;
        bucket.push(c);
        dedupedByName.set(key, bucket);
    }

    const features = [];
    for (const bucket of dedupedByName.values()) {
        for (const st of bucket) {
            const operator =
                st.westbahnId && !st.obbId ? "WESTbahn" : "ÖBB";
            features.push({
                type: "Feature",
                geometry: {
                    type: "Point",
                    coordinates: [roundCoord(st.lon), roundCoord(st.lat)],
                },
                properties: {
                    id: `oebb-${st.obbId || st.uic || st.rowId}`,
                    ...(st.obbId ? { obbId: st.obbId } : {}),
                    ...(st.uic ? { uic: st.uic } : {}),
                    name: st.name,
                    lines: [],
                    operator,
                    network: "ÖBB / S-Bahn",
                    kind: "rail",
                },
            });
        }
    }

    features.sort((a, b) =>
        a.properties.name.localeCompare(b.properties.name, "de-AT"),
    );

    const outPath = path.join(DATA_DIR, "austria-rail-stations.geojson");
    const fc = { type: "FeatureCollection", features };
    fs.writeFileSync(outPath, JSON.stringify(fc));
    console.log(
        `Saved ${features.length} Austria rail stations to ${outPath} (${fs.statSync(outPath).size} bytes)`,
    );
}

async function fetchViennaTramLines() {
    const url =
        "https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:OEFFLINIENOGD&outputFormat=json&srsName=EPSG:4326&cql_filter=LTYP%20IN%20(%271%27,%276%27)";
    const raw = await fetchJsonHttp1(url);
    const features = (raw.features || [])
        .map((f) => {
            if (!f.geometry) return null;
            const simplified = turf.simplify(f, {
                tolerance: 0.00015,
                highQuality: false,
            });
            return {
                type: "Feature",
                geometry: {
                    type: simplified.geometry.type,
                    coordinates: roundGeometryCoords(
                        simplified.geometry.coordinates,
                        1e4,
                    ),
                },
                properties: {
                    lines: String(f.properties?.LBEZEICHNUNG || "").trim(),
                    type: String(f.properties?.LTYPTXT || "Straßenbahn").trim(),
                    isWlb: String(f.properties?.LTYP || "") === "6",
                },
            };
        })
        .filter(Boolean);

    const outPath = path.join(DATA_DIR, "vienna-tram-lines.geojson");
    const fc = { type: "FeatureCollection", features };
    fs.writeFileSync(outPath, JSON.stringify(fc));
    console.log(
        `Saved ${features.length} Vienna tram/WLB line segments to ${outPath} (${fs.statSync(outPath).size} bytes)`,
    );
}

async function fetchViennaSBahnLines() {
    const url =
        "https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:OEFFLINIENOGD&outputFormat=json&srsName=EPSG:4326&cql_filter=LTYP=%275%27";
    const raw = await fetchJsonHttp1(url);
    const features = (raw.features || [])
        .map((f) => {
            if (!f.geometry) return null;
            const simplified = turf.simplify(f, {
                tolerance: 0.0002,
                highQuality: false,
            });
            return {
                type: "Feature",
                geometry: {
                    type: simplified.geometry.type,
                    coordinates: roundGeometryCoords(
                        simplified.geometry.coordinates,
                        1e4,
                    ),
                },
                properties: {
                    lines: String(f.properties?.LBEZEICHNUNG || "").trim(),
                    type: String(f.properties?.LTYPTXT || "Zug / S-Bahn").trim(),
                },
            };
        })
        .filter(Boolean);

    const outPath = path.join(DATA_DIR, "vienna-sbahn-lines.geojson");
    const fc = { type: "FeatureCollection", features };
    fs.writeFileSync(outPath, JSON.stringify(fc));
    console.log(
        `Saved ${features.length} Vienna S-Bahn line segments to ${outPath} (${fs.statSync(outPath).size} bytes)`,
    );
}

async function main() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const linesFc = await fetchViennaUBahnLines();
    await fetchViennaUBahnStations(linesFc);
    await fetchViennaTramLines();
    await fetchViennaSBahnLines();
    await fetchAustriaRailStations();
}

main().catch((err) => {
    console.error("Failed to fetch transit data:", err);
    process.exit(1);
});
