// app/dashboard/student/documents/page.tsx
'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { documentService, Document } from '@/services/documentService'
import { ArrowLeftIcon, DocumentArrowDownIcon, CloudArrowDownIcon, TrashIcon } from '@heroicons/react/24/outline'
import { listOfflineDocs, saveDocOffline, openOfflineDoc, removeOfflineDoc, offlineSupported, OfflineDoc } from '@/lib/pwa'

export default function StudentDocumentsPage() {
    const { user, loading } = useAuth()
    const router = useRouter()
    const [documents, setDocuments] = useState<Document[]>([])
    const [loadingData, setLoadingData] = useState(true)
    const [searchTerm, setSearchTerm] = useState('')
    const [offlineDocs, setOfflineDocs] = useState<OfflineDoc[]>([])
    const [saving, setSaving] = useState<string | null>(null)
    const [isOffline, setIsOffline] = useState(false)

    const refreshOffline = () => listOfflineDocs().then(setOfflineDocs).catch(() => setOfflineDocs([]))

    useEffect(() => {
        refreshOffline()
        const update = () => setIsOffline(!navigator.onLine)
        update()
        window.addEventListener('online', update)
        window.addEventListener('offline', update)
        return () => {
            window.removeEventListener('online', update)
            window.removeEventListener('offline', update)
        }
    }, [])

    // Mode hors ligne : garder le fichier sur le téléphone
    const handleKeepOffline = async (doc: Document) => {
        setSaving(doc.id)
        try {
            const result = await documentService.download(doc.id)
            if (!result?.url) throw new Error('Lien du document indisponible')
            await saveDocOffline(doc.id, doc.title, result.url)
            await refreshOffline()
            toast.success('Document disponible hors ligne sur ce téléphone')
        } catch (error: any) {
            toast.error(error?.response?.data?.error || error?.message || 'Impossible de garder ce document hors ligne')
        } finally {
            setSaving(null)
        }
    }

    useEffect(() => {
        if (!loading && !user && navigator.onLine) router.push('/login')
        if (user?.id) fetchDocuments()
        else if (!loading && !navigator.onLine) setLoadingData(false)
    }, [user, loading])

    const fetchDocuments = async () => {
        setLoadingData(true)
        try {
            const data = await documentService.getStudentDocuments()
            console.log('📚 Documents récupérés:', data)
            setDocuments(data || [])
        } catch (error) {
            console.error('Erreur chargement documents:', error)
            if (typeof navigator !== 'undefined' && !navigator.onLine) toast.info('Pas de connexion : vos documents gardés hors ligne restent consultables')
            else toast.error('Erreur lors du chargement')
        } finally {
            setLoadingData(false)
        }
    }

    const handleDownload = async (documentId: string) => {
        try {
            const result = await documentService.download(documentId)
            if (result.url) {
                window.open(result.url, '_blank')
                toast.success('Téléchargement commencé')
                fetchDocuments()
            }
        } catch (error: any) {
            toast.error(error.response?.data?.error || 'Erreur lors du téléchargement')
        }
    }

    const filteredDocuments = documents.filter(doc =>
        doc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.description?.toLowerCase().includes(searchTerm.toLowerCase())
    )

    if ((loading || loadingData) && !isOffline) {
        return (
            <div className="min-h-screen flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #0a1a5a 0%, #0f2d82 50%, #0a1e64 100%)' }}>
                <div className="w-10 h-10 border-2 border-white border-t-transparent rounded-full animate-spin" />
            </div>
        )
    }

    return (
        <div className="min-h-screen relative" style={{ fontFamily: "'Crimson Text', Georgia, serif" }}>
            <div className="fixed inset-0 bg-cover bg-center z-0" style={{ backgroundImage: "url('/ok.png')" }} />
            <div className="fixed inset-0 z-10" style={{ background: 'linear-gradient(135deg, rgba(8,20,90,0.94) 0%, rgba(15,45,130,0.9) 40%, rgba(10,30,100,0.92) 70%, rgba(4,12,65,0.96) 100%)' }} />

            <div className="relative z-30 max-w-7xl mx-auto px-4 py-6">
                <div className="flex items-center gap-4 mb-6">
                    <Link
                        href="/dashboard/student"
                        className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                    >
                        <ArrowLeftIcon className="w-5 h-5 text-white/60" />
                    </Link>
                    <div>
                        <h1 className="text-2xl font-normal text-white" style={{ fontFamily: "'Playfair Display', serif" }}>
                            📚 Bibliothèque de documents
                        </h1>
                        <p className="text-white/50 text-sm">Tous les documents mis à votre disposition</p>
                    </div>
                </div>

                {isOffline && (
                    <div className="mb-4 bg-amber-500/15 border border-amber-400/30 rounded-xl p-3 text-amber-100 text-sm">
                        📡 Vous êtes hors ligne. Les documents gardés sur ce téléphone restent consultables.
                    </div>
                )}

                {offlineSupported() && offlineDocs.length > 0 && (
                    <div className="mb-6 bg-white/[0.06] backdrop-blur-2xl border border-white/[0.1] rounded-xl p-4">
                        <h2 className="text-white text-lg mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>📥 Disponibles hors ligne</h2>
                        <div className="space-y-2">
                            {offlineDocs.map((d) => (
                                <div key={d.id} className="flex items-center gap-2 bg-white/[0.04] rounded-lg p-2">
                                    <button className="flex-1 text-left text-white/90 text-sm truncate" onClick={() => openOfflineDoc(d.id).catch((e) => toast.error(e.message))}>
                                        📄 {d.title}
                                        <span className="text-white/40 text-xs ml-2">{(d.size / 1048576).toFixed(1)} Mo</span>
                                    </button>
                                    <button
                                        className="p-1.5 text-white/40 hover:text-red-300"
                                        aria-label="Retirer du téléphone"
                                        onClick={() => removeOfflineDoc(d.id).then(refreshOffline)}
                                    >
                                        <TrashIcon className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <div className="mb-4">
                    <input
                        type="text"
                        placeholder="🔍 Rechercher un document..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full p-2.5 bg-white/90 border border-white/30 rounded-lg text-gray-900 text-sm focus:outline-none focus:border-indigo-400"
                    />
                </div>

                {filteredDocuments.length === 0 ? (
                    <div className="bg-white/[0.04] border border-white/[0.06] rounded-xl p-8 text-center text-white/40 text-sm">
                        {searchTerm ? 'Aucun document ne correspond à votre recherche' : 'Aucun document disponible pour le moment'}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredDocuments.map((doc) => (
                            <div key={doc.id} className="bg-white/[0.06] backdrop-blur-2xl border border-white/[0.1] rounded-xl overflow-hidden hover:bg-white/[0.08] transition-all hover:scale-[1.02] duration-300">
                                <div className="aspect-video bg-white/[0.04] flex items-center justify-center relative">
                                    {doc.cover_image_url ? (
                                        <img src={doc.cover_image_url} alt={doc.title} className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="text-6xl">📄</div>
                                    )}
                                    {!doc.is_downloadable && (
                                        <div className="absolute top-2 right-2 px-2 py-0.5 bg-orange-500/80 text-white text-xs rounded-full">
                                            Lecture seule
                                        </div>
                                    )}
                                </div>
                                <div className="p-4">
                                    <h3 className="text-white font-medium text-lg">{doc.title}</h3>
                                    {doc.description && (
                                        <p className="text-white/50 text-sm mt-1 line-clamp-2">{doc.description}</p>
                                    )}
                                    <div className="flex flex-wrap gap-2 mt-2">
                                        {doc.level && (
                                            <span className="px-2 py-0.5 bg-blue-500/20 text-blue-300 text-xs rounded-full">
                                                Niveau {doc.level}
                                            </span>
                                        )}
                                        {doc.branch && (
                                            <span className="px-2 py-0.5 bg-green-500/20 text-green-300 text-xs rounded-full">
                                                {doc.branch}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex justify-between items-center mt-3 pt-3 border-t border-white/[0.06]">
                                        <span className="text-xs text-white/40">
                                            📅 {new Date(doc.created_at).toLocaleDateString('fr-FR')}
                                        </span>
                                        {offlineSupported() && doc.is_downloadable && (
                                            <button
                                                onClick={() => handleKeepOffline(doc)}
                                                disabled={saving === doc.id || offlineDocs.some((d) => d.id === doc.id)}
                                                title="Garder sur ce téléphone pour le lire sans connexion"
                                                className="px-2.5 py-2 bg-white/10 text-white rounded-lg text-xs hover:bg-white/20 disabled:opacity-50 flex items-center gap-1"
                                            >
                                                <CloudArrowDownIcon className="w-4 h-4" />
                                                {offlineDocs.some((d) => d.id === doc.id) ? 'Hors ligne ✓' : saving === doc.id ? '…' : 'Hors ligne'}
                                            </button>
                                        )}
                                        <button
                                            onClick={() => handleDownload(doc.id)}
                                            disabled={!doc.is_downloadable}
                                            className="px-4 py-2 bg-white text-[#1a3a8f] rounded-lg text-sm font-bold hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                        >
                                            <DocumentArrowDownIcon className="w-4 h-4" />
                                            Télécharger
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}