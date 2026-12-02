import axios from "axios";
import { getLegacyToken, clearLegacyToken } from "./authToken";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://85.31.238.112:3001";

const axiosInstance = axios.create({
    baseURL: `${API_URL}/api`,
    headers: {
        "Content-Type": "application/json",
        // La session voyage dans un cookie httpOnly : le serveur ne renvoie plus le jeton
        "X-Auth-Mode": "cookie",
    },
    withCredentials: true,
    timeout: 30000,
});

// Transition : un ancien jeton (version précédente du site) est envoyé une dernière
// fois ; le serveur répond en posant le cookie, puis le jeton est effacé (voir useAuth).
axiosInstance.interceptors.request.use(
    (config) => {
        const legacy = getLegacyToken();
        if (legacy) {
            config.headers.Authorization = `Bearer ${legacy}`;
        }

        if (process.env.NODE_ENV === "development") {
            console.log(`📤 [API] ${config.method?.toUpperCase()} ${config.url}`);
        }

        return config;
    },
    (error) => {
        console.error("❌ [API] Erreur requête:", error);
        return Promise.reject(error);
    }
);

// 🔁 Gestion des réponses
axiosInstance.interceptors.response.use(
    (response) => {
        if (process.env.NODE_ENV === "development") {
            console.log(
                `📥 [API] ${response.config.method?.toUpperCase()} ${response.config.url} - ${response.status}`
            );
        }
        return response;
    },
    (error) => {
        if (typeof window !== "undefined") {
            // 401 → session expirée : retour à la connexion
            // (sauf pour la vérification de session elle-même et sur les pages publiques)
            if (error.response?.status === 401) {
                clearLegacyToken();
                const path = window.location.pathname;
                const isPublicPage = path === "/" || /^\/(login|register|verify|verify-certificate|forgot-credentials|reset-account)(\/|$)/.test(path);
                const isSessionCheck = String(error.config?.url || "").includes("/auth/verify");
                if (!isPublicPage && !isSessionCheck) {
                    window.location.href = "/login";
                }
            }
        }

        if (error.response?.status === 403) {
            console.error("⛔ Accès interdit");
        }

        if (error.response?.status >= 500) {
            console.error(
                "🔥 Erreur serveur:",
                error.response?.data?.error || error.message
            );
        }

        if (process.env.NODE_ENV === "development") {
            console.error("❌ [API] Erreur réponse:", {
                url: error.config?.url,
                method: error.config?.method,
                status: error.response?.status,
                message: error.response?.data?.error || error.message,
            });
        }

        return Promise.reject(error);
    }
);

export default axiosInstance;