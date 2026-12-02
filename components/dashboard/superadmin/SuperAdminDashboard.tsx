'use client'

import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ProfileSection } from '@/components/ProfileSection'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import { LiveStatus } from '@/components/LiveStatus'
import { NotificationBell } from '@/components/NotificationBell'
import { studentService } from '@/services/studentService'
import { serviceService } from '@/services/serviceService'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

// Importer tes composants conservés
import { GlobalStatsSection } from './GlobalStatsSection'
import { SessionsHistorySection } from './SessionsHistorySection'
import { CodeGenerationSection } from './CodeGenerationSection'
import { StudentsListSection } from './StudentsListSection'
import { QuizSection } from './QuizSection'
import { AnnouncementSection } from './AnnouncementSection'

// Importer le composant Sidebar
import { Sidebar } from '@/components/layout/Sidebar'

// Icônes
import { 
  HomeIcon, 
  ChartBarIcon, 
  QrCodeIcon,
  UsersIcon,
  BookOpenIcon,
  MegaphoneIcon,
  PlusIcon,
  FolderIcon
} from '@heroicons/react/24/outline'

// Types
interface Student {
  id: string
  full_name: string
  username: string
  email: string
  phone: string
  branch: string
  level: 1 | 2 | 3
  baptized: boolean
  service_id: string
  service_name?: string
  profile_image_url?: string
  maison_grace?: string
  created_at: string
}

// Configuration des sections
const sections = [
  { id: 'overview', label: "Vue d'ensemble", icon: HomeIcon, component: GlobalStatsSection },
  { id: 'history', label: 'Historique', icon: ChartBarIcon, component: SessionsHistorySection },
  { id: 'codegen', label: 'Générer code', icon: QrCodeIcon, component: CodeGenerationSection },
  { id: 'students', label: 'Étudiants', icon: UsersIcon, component: StudentsListSection },
  { id: 'documents', label: '📚 Documents', icon: FolderIcon, component: null },
  { id: 'quiz', label: 'Quiz bibliques', icon: BookOpenIcon, component: QuizSection },
  { id: 'announcements', label: 'Annonces', icon: MegaphoneIcon, component: AnnouncementSection },
]

export default function SuperAdminDashboard() {
  const { user, loading, logout, refreshUser } = useAuth()
  const router = useRouter()
  const [activeSectionId, setActiveSectionId] = useState('overview')
  const [showProfile, setShowProfile] = useState(false)
  
  // États pour la génération de code
  const [selectedGenerationLevel, setSelectedGenerationLevel] = useState('all')
  const [generatingCode, setGeneratingCode] = useState(false)

  // États pour les quiz
  const [showQuizSection, setShowQuizSection] = useState<string | false>(false)

  // États pour les étudiants
  const [students, setStudents] = useState<Student[]>([])
  const [services, setServices] = useState<any[]>([])
  const [filteredStudents, setFilteredStudents] = useState<Student[]>([])
  const [selectedService, setSelectedService] = useState('all')
  const [selectedBranch, setSelectedBranch] = useState('all')
  const [selectedLevel, setSelectedLevel] = useState('all')
  const [selectedBaptism, setSelectedBaptism] = useState('all')
  const [studentSearchTerm, setStudentSearchTerm] = useState('')
  const [studentServiceFilter, setStudentServiceFilter] = useState('all')
  const [studentLevelFilter, setStudentLevelFilter] = useState('all')
  const [studentBranchFilter, setStudentBranchFilter] = useState('all')
  const [studentBaptismFilter, setStudentBaptismFilter] = useState('all')
  const [studentMaisonGraceFilter, setStudentMaisonGraceFilter] = useState('all')
  const [studentMaisonGraceSearch, setStudentMaisonGraceSearch] = useState('')
  const [studentMaisonGraceList, setStudentMaisonGraceList] = useState<string[]>([])
  const [showStudentFilters, setShowStudentFilters] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [showBadgeModal, setShowBadgeModal] = useState(false)

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login')
    }
    if (user && user.role !== 'superadmin') {
      router.push('/dashboard/student')
    }
    if (user?.role === 'superadmin') {
      fetchServices()
      fetchStudents()
    }
  }, [user, loading, router])

  // useEffect avec TOUTES les dépendances pour appliquer les filtres
  useEffect(() => {
    applyFilters()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedService, selectedBranch, selectedLevel, selectedBaptism, studentSearchTerm, students])

  const handleNavigate = (sectionId: string) => {
    setActiveSectionId(sectionId)
    setShowProfile(false)
  }

  const handleLogout = async () => {
    await logout()
    router.push('/login')
  }

  const fetchStudents = async () => {
    try {
      const studentsData = await studentService.getAll()
      setStudents(studentsData || [])
      setFilteredStudents(studentsData || [])
      
      const maisons = new Set<string>()
      studentsData?.forEach((s: any) => {
        if (s.maison_grace && s.maison_grace.trim() !== '') {
          maisons.add(s.maison_grace.trim())
        }
      })
      setStudentMaisonGraceList(Array.from(maisons).sort())
    } catch (error) {
      console.error('Erreur chargement étudiants:', error)
      toast.error('Erreur lors du chargement des étudiants')
    }
  }

  const fetchServices = async () => {
    try {
      const data = await serviceService.getAll()
      setServices(data || [])
    } catch (error) {
      console.error('Erreur chargement services:', error)
    }
  }

  // Fonction applyFilters améliorée avec recherche robuste
  const applyFilters = useCallback(() => {
    if (!students || students.length === 0) {
      setFilteredStudents([])
      return
    }

    let filtered = [...students]
    
    // Filtre par service
    if (selectedService !== 'all') {
      filtered = filtered.filter(s => s.service_id === selectedService)
    }
    
    // Filtre par branche
    if (selectedBranch !== 'all') {
      filtered = filtered.filter(s => s.branch === selectedBranch)
    }
    
    // Filtre par niveau
    if (selectedLevel !== 'all') {
      filtered = filtered.filter(s => s.level === parseInt(selectedLevel))
    }
    
    // Filtre par baptême
    if (selectedBaptism !== 'all') {
      const isBaptized = selectedBaptism === 'yes'
      filtered = filtered.filter(s => s.baptized === isBaptized)
    }
    
    // FILTRE RECHERCHE - Version robuste avec gestion des valeurs nulles
    if (studentSearchTerm && studentSearchTerm.trim() !== '') {
      const search = studentSearchTerm.toLowerCase().trim()
      filtered = filtered.filter(s => {
        const fullName = (s.full_name || '').toLowerCase()
        const username = (s.username || '').toLowerCase()
        const branch = (s.branch || '').toLowerCase()
        
        return fullName.includes(search) || 
               username.includes(search) || 
               branch.includes(search)
      })
    }
    
    setFilteredStudents(filtered)
  }, [students, selectedService, selectedBranch, selectedLevel, selectedBaptism, studentSearchTerm])

  const resetFilters = () => {
    setSelectedService('all')
    setSelectedBranch('all')
    setSelectedLevel('all')
    setSelectedBaptism('all')
    setStudentSearchTerm('')
    setStudentServiceFilter('all')
    setStudentLevelFilter('all')
    setStudentBranchFilter('all')
    setStudentBaptismFilter('all')
    setStudentMaisonGraceFilter('all')
    setStudentMaisonGraceSearch('')
    // applyFilters sera déclenché par le useEffect
  }

  const handleDeleteStudent = async (studentId: string) => {
    if (!confirm('⚠️ Voulez-vous vraiment supprimer cet étudiant ? Cette action est irréversible.')) return
    try {
      await studentService.delete(studentId)
      toast.success('Étudiant supprimé')
      fetchStudents()
    } catch (error: any) {
      console.error(error)
      toast.error(error.response?.data?.error || 'Erreur serveur')
    }
  }

  // =====================================================
  // ✅ FONCTION PDF CORRIGÉE AVEC TRI ALPHABÉTIQUE
  // =====================================================
  const generateStudentsPDF = async () => {
    if (filteredStudents.length === 0) {
      toast.error('Aucun étudiant à exporter')
      return
    }

    // ✅ TRI ALPHABÉTIQUE PAR NOM
    const sortedStudents = [...filteredStudents].sort((a, b) => 
      a.full_name.localeCompare(b.full_name)
    )

    const doc = new jsPDF({ orientation: 'landscape' })
    
    doc.setFontSize(20)
    doc.text('Académie de la Grâce', 148, 15, { align: 'center' })
    doc.setFontSize(16)
    doc.text('Liste des étudiants (tri alphabétique)', 148, 25, { align: 'center' })
    
    const now = new Date()
    doc.setFontSize(10)
    doc.text(`Généré le ${now.toLocaleDateString('fr-FR')} à ${now.toLocaleTimeString('fr-FR')}`, 148, 33, { align: 'center' })
    
    // Afficher les filtres appliqués
    let filtersText = ''
    if (selectedService !== 'all') {
      const service = services.find(s => s.id === selectedService)
      filtersText += `Service: ${service?.name || selectedService} | `
    }
    if (selectedLevel !== 'all') filtersText += `Niveau ${selectedLevel} | `
    if (selectedBranch !== 'all') filtersText += `Branche: ${selectedBranch}`
    if (filtersText) {
      doc.setFontSize(9)
      doc.text(`Filtres: ${filtersText}`, 20, 42)
    }
    
    doc.setFontSize(12)
    doc.text(`Total: ${sortedStudents.length} étudiants`, 20, filtersText ? 50 : 45)

    // Utiliser les étudiants triés pour le tableau
    const tableData = sortedStudents.map(student => {
      const studentService = services.find(s => s.id === student.service_id)
      return [
        student.full_name || 'N/A',
        student.username || '-',
        studentService?.name || '-',
        `Niv. ${student.level || 1}`,
        student.branch || '-',
        student.baptized ? 'Oui' : 'Non',
        (student as any).maison_grace || '-',
        student.phone || '-'
      ]
    })

    autoTable(doc, {
      head: [['Nom', 'Username', 'Service', 'Niveau', 'Branche', 'Baptême', 'Maison grâce', 'Téléphone']],
      body: tableData,
      startY: filtersText ? 57 : 52,
      styles: { fontSize: 7 },
      headStyles: { fillColor: [79, 70, 229] },
      alternateRowStyles: { fillColor: [240, 240, 240] },
      columnStyles: {
        0: { cellWidth: 35 },
        1: { cellWidth: 25 },
        2: { cellWidth: 30 },
        3: { cellWidth: 15 },
        4: { cellWidth: 25 },
        5: { cellWidth: 15 },
        6: { cellWidth: 25 },
        7: { cellWidth: 25 }
      }
    })

    doc.save(`etudiants_tries_${now.toISOString().split('T')[0]}.pdf`)
    toast.success('PDF généré avec succès')
  }
  // =====================================================
  // FIN DE LA FONCTION CORRIGÉE
  // =====================================================

  if (loading) {
    return <LoadingSpinner />
  }

  if (!user) return null

  if (showProfile) {
    return <ProfileSection user={user} onClose={() => { setShowProfile(false); refreshUser() }} />
  }

  const activeSection = sections.find(s => s.id === activeSectionId)
  const ActiveComponent = activeSection?.component
  const SectionIcon = activeSection?.icon || HomeIcon
  const sectionTitle = activeSection?.label || "Vue d'ensemble"

  const renderSectionContent = () => {
    if (activeSectionId === 'codegen') {
      return (
        <CodeGenerationSection
          selectedGenerationLevel={selectedGenerationLevel}
          setSelectedGenerationLevel={setSelectedGenerationLevel}
          generatingCode={generatingCode}
          setGeneratingCode={setGeneratingCode}
          user={user}
        />
      )
    }
    
    if (activeSectionId === 'students') {
      return (
        <StudentsListSection
          displayedStudents={filteredStudents}
          services={services}
          selectedService={selectedService}
          setSelectedService={setSelectedService}
          selectedBranch={selectedBranch}
          setSelectedBranch={setSelectedBranch}
          selectedLevel={selectedLevel}
          setSelectedLevel={setSelectedLevel}
          selectedBaptism={selectedBaptism}
          setSelectedBaptism={setSelectedBaptism}
          studentSearchTerm={studentSearchTerm}
          setStudentSearchTerm={setStudentSearchTerm}
          studentServiceFilter={studentServiceFilter}
          setStudentServiceFilter={setStudentServiceFilter}
          studentLevelFilter={studentLevelFilter}
          setStudentLevelFilter={setStudentLevelFilter}
          studentBranchFilter={studentBranchFilter}
          setStudentBranchFilter={setStudentBranchFilter}
          studentBaptismFilter={studentBaptismFilter}
          setStudentBaptismFilter={setStudentBaptismFilter}
          studentMaisonGraceFilter={studentMaisonGraceFilter}
          setStudentMaisonGraceFilter={setStudentMaisonGraceFilter}
          studentMaisonGraceSearch={studentMaisonGraceSearch}
          setStudentMaisonGraceSearch={setStudentMaisonGraceSearch}
          studentMaisonGraceList={studentMaisonGraceList}
          showStudentFilters={showStudentFilters}
          setShowStudentFilters={setShowStudentFilters}
          showFilters={showFilters}
          setShowFilters={setShowFilters}
          resetFilters={resetFilters}
          handleDeleteStudent={handleDeleteStudent}
          setShowBadgeModal={setShowBadgeModal}
          generateStudentsPDF={generateStudentsPDF}
        />
      )
    }
    
    if (activeSectionId === 'quiz') {
      return (
        <QuizSection
          showQuizSection={showQuizSection}
          setShowQuizSection={setShowQuizSection}
        />
      )
    }

    // SECTION DOCUMENTS
    if (activeSectionId === 'documents') {
      return (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-normal text-white" style={{ fontFamily: "'Playfair Display', serif" }}>
              📚 Bibliothèque de documents
            </h2>
            <button
              onClick={() => router.push('/dashboard/superadmin/documents')}
              className="px-4 py-2 bg-white text-[#1a3a8f] rounded-lg text-sm font-bold hover:shadow-lg transition-all flex items-center gap-2"
            >
              <PlusIcon className="w-4 h-4" />
              Gérer les documents
            </button>
          </div>
          
          {/* Aperçu rapide des documents */}
          <div className="bg-white/[0.06] backdrop-blur-2xl border border-white/[0.1] rounded-xl p-8 text-center">
            <div className="text-6xl mb-4">📄</div>
            <h3 className="text-white font-medium text-lg">Bibliothèque de documents</h3>
            <p className="text-white/50 text-sm mt-2">
              Gérez tous les documents PDF mis à disposition des étudiants
            </p>
            <button
              onClick={() => router.push('/dashboard/superadmin/documents')}
              className="mt-4 px-6 py-2 bg-white/10 text-white/80 rounded-lg text-sm hover:bg-white/20 transition-colors"
            >
              Accéder à la bibliothèque →
            </button>
          </div>
        </div>
      )
    }
    
    if (ActiveComponent) {
      // Les sections qui ont besoin de props (codegen, students...) sont rendues plus haut
      const Section = ActiveComponent as import('react').ComponentType
      return <Section />
    }
    
    return (
      <div className="bg-white/[0.06] border border-white/[0.08] rounded-xl p-8 text-center">
        <p className="text-white/40 text-sm">Section en cours de développement</p>
      </div>
    )
  }

  return (
    <div className="shell">
      <Sidebar
        onNavigate={handleNavigate}
        activeSection={activeSectionId}
        onLogout={handleLogout}
        userName={user.name || user.username || 'Admin'}
        userRole={user.role}
      />

      <div className="main">
        <div className="topbar">
          <div className="topbar-title">
            <SectionIcon className="w-4 h-4 text-indigo-400" />
            <span>{sectionTitle}</span>
          </div>
          <div className="topbar-right">
            <LiveStatus />
            <NotificationBell />
            <button onClick={() => setShowProfile(true)} className="topbar-btn" aria-label="Profil">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </button>
          </div>
        </div>

        <div className="content">
          {renderSectionContent()}
        </div>
      </div>
    </div>
  )
}