import fs from "node:fs";
import path from "node:path";

const originalFetch = globalThis.fetch;
const assetsPrefix = "@arcgis/core/assets/";

globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
        typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;

    const idx = url.indexOf(assetsPrefix);
    if (idx !== -1) {
        const rel = url.slice(idx + assetsPrefix.length).split("?")[0];
        const localPath = path.resolve(
            process.cwd(),
            "node_modules/@arcgis/core/assets",
            rel,
        );
        if (fs.existsSync(localPath)) {
            const buf = fs.readFileSync(localPath);
            return new Response(buf, {
                status: 200,
                headers: {
                    "Content-Type": rel.endsWith(".wasm")
                        ? "application/wasm"
                        : "application/octet-stream",
                },
            });
        }
    }

    const cleanPath = url.split("?")[0];
    if (cleanPath.endsWith(".geojson") && !cleanPath.startsWith("http")) {
        const relData = cleanPath.replace(/^\/+/, "");
        const localPublicPath = path.resolve(process.cwd(), "public", relData);
        if (fs.existsSync(localPublicPath)) {
            const text = fs.readFileSync(localPublicPath, "utf8");
            return new Response(text, {
                status: 200,
                headers: { "Content-Type": "application/json" },
            });
        }
    }

    return originalFetch(input, init);
};
