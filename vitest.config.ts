import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        setupFiles: ["./tests/setup.ts"],
        alias: {
            "@/": new URL("./src/", import.meta.url).pathname,
        },
    },
});
