// hooks/useAuth.ts
'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import axiosInstance from '@/lib/axios'
import { getLegacyToken, clearLegacyToken } from '@/lib/authToken'
import { clearOfflineUserData } from '@/lib/pwa'

interface User {
    id: string
    name: string
    username: string
    role: string
    serviceId?: string
    email?: string
    phone?: string
    level?: number
    maisonGrace?: string
    profileImageUrl?: string
    baptized?: boolean | null
}

// Dernier profil confirmé par le serveur, gardé pour l'onglet en cours (sessionStorage).
// Il sert UNIQUEMENT quand le serveur est momentanément injoignable : sans lui, une
// coupure réseau de quelques secondes renvoyait la personne sur la page de connexion
// alors que sa session était toujours valide. Les droits restent vérifiés par le serveur.
const LAST_USER_KEY = 'ag_last_user'

function readLastUser(): User | null {
    try {
        const raw = typeof window !== 'undefined' ? sessionStorage.getItem(LAST_USER_KEY) : null
        return raw ? (JSON.parse(raw) as User) : null
    } catch {
        return null
    }
}

function writeLastUser(u: User | null) {
    try {
        if (typeof window === 'undefined') return
        if (u) sessionStorage.setItem(LAST_USER_KEY, JSON.stringify(u))
        else sessionStorage.removeItem(LAST_USER_KEY)
    } catch {
        // stockage indisponible (navigation privée...) : sans conséquence
    }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function useAuth() {
    const [user, setUser] = useState<User | null>(null)
    const [loading, setLoading] = useState(true)
    const router = useRouter()

    // Vérifie la session ; en cas de panne passagère (réseau, 5xx), réessaie deux fois.
    // Un 401 (session vraiment invalide) n'est jamais réessayé.
    const verifySession = async () => {
        for (let attempt = 0; ; attempt++) {
            try {
                return await axiosInstance.get('/auth/verify')
            } catch (error: any) {
                const status = error?.response?.status
                if (status === 401 || status === 403 || attempt >= 2) throw error
                await wait(1000 * (attempt + 1))
            }
        }
    }

    const fetchUser = async () => {
        // La session est dans un cookie httpOnly : on demande simplement au serveur qui est connecté
        try {
            const response = await verifySession()
            const userData = response.data.user
            // Le serveur a posé le cookie : l'ancien jeton stocké dans le navigateur n'est plus utile
            if (userData && getLegacyToken()) clearLegacyToken()
            if (userData) {
                const next: User = {
                    id: userData.id,
                    name: userData.name || userData.full_name,
                    username: userData.username,
                    role: userData.role,
                    serviceId: userData.serviceId || userData.service_id,
                    email: userData.email,
                    phone: userData.phone,
                    level: userData.level,
                    maisonGrace: userData.maisonGrace || userData.maison_grace,
                    profileImageUrl: userData.profileImageUrl || userData.profile_image_url,
                    baptized: userData.baptized ?? null
                }
                writeLastUser(next)
                setUser(next)
            } else {
                clearLegacyToken()
                writeLastUser(null)
                setUser(null)
            }
        } catch (error: any) {
            console.error('❌ Erreur verification:', error)
            // On ne déconnecte que si le serveur dit que la session est invalide (401).
            // Une panne passagère (503, réseau coupé...) ne doit pas renvoyer à la page
            // de connexion : on garde le dernier profil connu de cet onglet.
            if (error?.response?.status === 401) {
                clearLegacyToken()
                writeLastUser(null)
                setUser(null)
            } else {
                setUser(readLastUser())
            }
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchUser()
    }, [])

    const refreshUser = async () => {
        setLoading(true)
        await fetchUser()
        return user
    }

    const login = async (username: string, password: string) => {
        try {
            const response = await axiosInstance.post('/auth/login', { username, password })
            const data = response.data
            if (data.success) {
                clearLegacyToken()
                await fetchUser()
                return { success: true, user: data.user }
            }
            return { success: false, error: data.error }
        } catch (error: any) {
            return { success: false, error: error.response?.data?.error || 'Erreur de connexion' }
        }
    }

    const logout = async () => {
        try {
            await axiosInstance.post('/auth/logout')
        } catch {
            // même si le serveur ne répond pas, on quitte la session côté navigateur
        }
        clearLegacyToken()
        writeLastUser(null)
        await clearOfflineUserData()
        setUser(null)
        router.push('/login')
    }

    return { user, loading, login, logout, refreshUser }
}