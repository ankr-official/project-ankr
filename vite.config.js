import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://vitejs.dev/config/
export default defineConfig({
    base: "/",
    plugins: [react(), tailwindcss()],
    server: {
        host: true,
        // 모바일 테스트용 cloudflared 터널만 허용 (true는 DNS rebinding 보호를 꺼버림)
        allowedHosts: [".trycloudflare.com"],
    },
    build: {
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes("framer-motion")) return "motion";
                    if (id.includes("firebase")) return "firebase";
                    if (
                        id.includes("react-dom") ||
                        id.includes("react-router") ||
                        id.includes("/react/")
                    )
                        return "vendor";
                },
            },
        },
    },
});