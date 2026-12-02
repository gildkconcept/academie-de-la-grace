// components/RankingList.tsx
'use client'

import { useState, useEffect } from 'react'
import { serviceService } from '@/services/serviceService'
import { studentService } from '@/services/studentService'
import { toast } from 'sonner'
import { TrophyIcon, FunnelIcon, DocumentArrowDownIcon, XMarkIcon, ScaleIcon, ChartBarIcon, ArrowPathIcon } from '@heroicons/react/24/outline'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import axiosInstance from '@/lib/axios'

interface RankingStudent {
  id: string
  rank: number
  final_score: number
  attendance_score: number
  quiz_score: number
  missed_quizzes?: number
  missed_sessions?: number
  total_quizzes_expected?: number
  total_sessions_expected?: number
  student: {
    id: string
    full_name: string
    username: string
    profile_image_url: string | null
    branch: string
    level: number
    service_id: string | null
    service_name: string
    baptized: boolean
  }
}

export const RankingList = ({ userRole, serviceId }: { userRole: string; serviceId?: string }) => {
  const [rankings, setRankings] = useState<RankingStudent[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [selectedLevel, setSelectedLevel] = useState('all')
  const [selectedPeriod, setSelectedPeriod] = useState('monthly')
  const [selectedService, setSelectedService] = useState('all')
  const [selectedBranch, setSelectedBranch] = useState('all')
  const [services, setServices] = useState<any[]>([])
  const [branches, setBranches] = useState<string[]>([])
  const [showFilters, setShowFilters] = useState(false)
  const [useFairRanking, setUseFairRanking] = useState(true)
  const [stats, setStats] = useState({ 
    totalStudents: 0, 
    averageScore: 0, 
    topStudent: null as RankingStudent | null,
    totalStudentsWithMissedQuizzes: 0,
    totalStudentsWithMissedSessions: 0
  })

  useEffect(() => {
    fetchServicesAndBranches()
    fetchRankings()
  }, [])

  useEffect(() => {
    fetchRankings()
  }, [selectedLevel, selectedPeriod, selectedService, selectedBranch, useFairRanking])

  // Rafraîchissement automatique toutes les 30 secondes
  useEffect(() => {
    const interval = setInterval(() => {
      fetchRankings(true)
    }, 30000)
    return () => clearInterval(interval)
  }, [selectedLevel, selectedPeriod, selectedService, selectedBranch, useFairRanking])

  const fetchServicesAndBranches = async () => {
    try {
      const servicesData = await serviceService.getAll()
      setServices(servicesData || [])
    } catch (error) {
      console.error('Erreur chargement services:', error)
    }
    
    try {
      const branchesData = await studentService.getBranches()
      setBranches(branchesData || [])
    } catch (error) {
      console.error('Erreur chargement branches:', error)
    }
  }

  const fetchRankings = async (silent = false) => {
    if (!silent) setLoading(true)
    else setRefreshing(true)
    
    try {
      let url = useFairRanking ? '/rankings/fair' : '/rankings'
      
      const params = new URLSearchParams()
      if (selectedLevel !== 'all') params.append('level', selectedLevel)
      if (selectedService !== 'all') params.append('serviceId', selectedService)
      if (selectedBranch !== 'all') params.append('branch', selectedBranch)
      if (selectedPeriod !== 'all' && !useFairRanking) params.append('period', selectedPeriod)
      
      if (params.toString()) url += `?${params.toString()}`
      
      const response = await axiosInstance.get(url)
      const data = response.data
      
      const rankingsData = Array.isArray(data) ? data : (data.rankings || [])
      const statsData = data.stats || {}
      
      setRankings(rankingsData)
      setStats({
        totalStudents: statsData.totalStudents || rankingsData.length,
        averageScore: statsData.averageScore || 0,
        topStudent: rankingsData[0] || null,
        totalStudentsWithMissedQuizzes: statsData.totalStudentsWithMissedQuizzes || 0,
        totalStudentsWithMissedSessions: statsData.totalStudentsWithMissedSessions || 0
      })
      
      if (!silent && rankingsData.length > 0) {
        toast.success(`Classement mis à jour (${rankingsData.length} étudiants)`)
      }
    } catch (error: any) {
      console.error('Erreur fetchRankings:', error)
      if (!silent) {
        const errorMsg = error.response?.data?.error || error.message || 'Erreur chargement classement'
        toast.error(errorMsg)
      }
    } finally {
      if (!silent) setLoading(false)
      else setRefreshing(false)
    }
  }

  const getMedalIcon = (rank: number) => {
    if (rank === 1) return '🥇'
    if (rank === 2) return '🥈'
    if (rank === 3) return '🥉'
    return null
  }

  const getMedalColor = (rank: number) => {
    if (rank === 1) return 'from-yellow-500 to-amber-600'
    if (rank === 2) return 'from-gray-400 to-gray-500'
    if (rank === 3) return 'from-amber-600 to-amber-700'
    return 'from-blue-500/20 to-indigo-500/20'
  }

  const exportRankingsPDF = async () => {
    if (!rankings.length) {
      toast.error('Aucune donnée à exporter')
      return
    }

    const doc = new jsPDF({ orientation: 'landscape' })
    const modeText = useFairRanking ? 'Classement équitable' : 'Classement simple'
    const periodText = selectedPeriod === 'monthly' ? 'Mensuel' : 
                       selectedPeriod === 'weekly' ? 'Hebdomadaire' :
                       selectedPeriod === 'quarterly' ? 'Trimestriel' : 'Annuel'

    doc.setFontSize(20)
    doc.text('Académie de la Grâce', 148, 15, { align: 'center' })
    doc.setFontSize(16)
    doc.text(`${modeText} - ${periodText}`, 148, 25, { align: 'center' })
    
    const now = new Date()
    doc.setFontSize(10)
    doc.text(`Généré le ${now.toLocaleDateString('fr-FR')} à ${now.toLocaleTimeString('fr-FR')}`, 148, 33, { align: 'center' })
    
    doc.setFontSize(12)
    doc.text(`Total étudiants: ${stats.totalStudents}`, 20, 45)
    doc.text(`Score moyen: ${stats.averageScore}%`, 20, 52)
    
    if (rankings.length > 0 && rankings[0]) {
      doc.text(`Meilleur étudiant: ${rankings[0].student.full_name} (${Math.round(rankings[0].final_score)}%)`, 20, 59)
    }
    
    if (useFairRanking && stats.totalStudentsWithMissedQuizzes > 0) {
      doc.text(`Étudiants avec quiz manqués: ${stats.totalStudentsWithMissedQuizzes}`, 20, 66)
      doc.text(`Étudiants avec codes manqués: ${stats.totalStudentsWithMissedSessions}`, 20, 73)
    }

    let dataToExport = rankings
    if (selectedLevel !== 'all') {
      dataToExport = dataToExport.filter(r => r.student.level === parseInt(selectedLevel))
    }
    if (selectedService !== 'all') {
      dataToExport = dataToExport.filter(r => r.student.service_id === selectedService)
    }
    if (selectedBranch !== 'all') {
      dataToExport = dataToExport.filter(r => r.student.branch === selectedBranch)
    }

    const tableData = dataToExport.map(r => [
      `#${r.rank}`,
      r.student.full_name,
      `Niv. ${r.student.level}`,
      r.student.service_name || '-',
      r.student.branch,
      `${Math.round(r.final_score)}%`,
      `${Math.round(r.attendance_score)}%`,
      `${Math.round(r.quiz_score)}%`,
      useFairRanking ? `${r.missed_quizzes || 0}/${r.total_quizzes_expected || 0}` : '-',
      useFairRanking ? `${r.missed_sessions || 0}/${r.total_sessions_expected || 0}` : '-'
    ])

    const headers = useFairRanking 
      ? [['Rang', 'Étudiant', 'Niveau', 'Service', 'Branche', 'Score', 'Présence', 'Quiz', 'Quiz manqués', 'Codes manqués']]
      : [['Rang', 'Étudiant', 'Niveau', 'Service', 'Branche', 'Score', 'Présence', 'Quiz']]

    autoTable(doc, {
      head: headers,
      body: tableData,
      startY: useFairRanking ? 82 : 68,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [99, 102, 241] },
      alternateRowStyles: { fillColor: [240, 240, 240] },
    })

    doc.save(`classement_${useFairRanking ? 'equitable' : 'simple'}_${now.toISOString().split('T')[0]}.pdf`)
    toast.success('PDF exporté avec succès')
  }

  const selectClass = "w-full px-4 py-2.5 bg-white/90 border border-white/30 rounded-lg text-gray-900 text-sm focus:outline-none focus:border-indigo-400 [&>option]:bg-white [&>option]:text-gray-900"

  if (loading && !refreshing) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-10 h-10 border-2 border-white/30 border-t-white rounded-full animate-spin" />
      </div>
    )
  }

  const top3 = rankings.slice(0, 3)
  const rest = rankings.slice(3)

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="flex items-center gap-2 sm:gap-3">
          <TrophyIcon className="w-6 h-6 sm:w-8 sm:h-8 text-yellow-400" />
          <div>
            <h2 className="text-base sm:text-xl font-normal text-white" style={{ fontFamily: "'Playfair Display', serif" }}>
              {useFairRanking ? '⚖️ Classement équitable' : '📊 Classement académique'}
            </h2>
            <p className="text-white/40 text-[10px] sm:text-xs hidden sm:block">
              {useFairRanking 
                ? 'Prend en compte les quiz manqués et les codes manqués' 
                : 'Basé sur les présences (40%) et quiz (60%)'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <div className="flex gap-1 bg-white/10 rounded-lg p-0.5">
            <button
              onClick={() => setUseFairRanking(true)}
              className={`px-3 py-1.5 text-xs rounded-md transition-all flex items-center gap-1 ${
                useFairRanking 
                  ? 'bg-green-500/30 text-green-300' 
                  : 'text-white/50 hover:text-white/70'
              }`}
            >
              <ScaleIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Équitable</span>
            </button>
            <button
              onClick={() => setUseFairRanking(false)}
              className={`px-3 py-1.5 text-xs rounded-md transition-all flex items-center gap-1 ${
                !useFairRanking 
                  ? 'bg-blue-500/30 text-blue-300' 
                  : 'text-white/50 hover:text-white/70'
              }`}
            >
              <ChartBarIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Simple</span>
            </button>
          </div>
          
          <button
            onClick={() => fetchRankings(false)}
            disabled={refreshing}
            className="px-3 py-2 bg-blue-500/20 text-blue-300 rounded-lg text-xs hover:bg-blue-500/30 transition-colors flex items-center justify-center gap-1 disabled:opacity-50"
          >
            <ArrowPathIcon className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Mise à jour...' : 'Rafraîchir'}
          </button>
          
          <button
            onClick={exportRankingsPDF}
            className="px-3 py-2 bg-red-500/20 text-red-300 rounded-lg text-xs hover:bg-red-500/30 transition-colors flex items-center justify-center gap-1"
          >
            <DocumentArrowDownIcon className="w-3.5 h-3.5" />
            PDF
          </button>
          
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="px-3 py-2 bg-white/10 text-white/80 rounded-lg text-xs hover:bg-white/20 transition-colors flex items-center justify-center gap-1"
          >
            <FunnelIcon className="w-3.5 h-3.5" />
            Filtres
          </button>
        </div>
      </div>

      {/* Filtres */}
      {showFilters && (
        <div className="bg-white/[0.06] backdrop-blur-2xl border border-white/[0.1] rounded-xl p-3 sm:p-4">
          <div className="flex justify-between items-center mb-3 sm:hidden">
            <h3 className="text-sm text-white/80">Filtres</h3>
            <button onClick={() => setShowFilters(false)} className="p-1">
              <XMarkIcon className="w-5 h-5 text-white/60" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] sm:text-xs text-white/50 mb-1">Niveau</label>
              <select value={selectedLevel} onChange={(e) => setSelectedLevel(e.target.value)} className={selectClass}>
                <option value="all">Tous niveaux</option>
                <option value="1">Niveau 1</option>
                <option value="2">Niveau 2</option>
                <option value="3">Niveau 3</option>
              </select>
            </div>
            {userRole === 'superadmin' && (
              <div>
                <label className="block text-[10px] sm:text-xs text-white/50 mb-1">Service</label>
                <select value={selectedService} onChange={(e) => setSelectedService(e.target.value)} className={selectClass}>
                  <option value="all">Tous services</option>
                  {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="block text-[10px] sm:text-xs text-white/50 mb-1">Branche</label>
              <select value={selectedBranch} onChange={(e) => setSelectedBranch(e.target.value)} className={selectClass}>
                <option value="all">Toutes branches</option>
                {branches.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            {!useFairRanking && (
              <div>
                <label className="block text-[10px] sm:text-xs text-white/50 mb-1">Période</label>
                <select value={selectedPeriod} onChange={(e) => setSelectedPeriod(e.target.value)} className={selectClass}>
                  <option value="weekly">Cette semaine</option>
                  <option value="monthly">Ce mois</option>
                  <option value="quarterly">Ce trimestre</option>
                  <option value="yearly">Cette année</option>
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white/[0.06] backdrop-blur-2xl border border-white/[0.08] rounded-xl p-3 sm:p-4 text-center">
          <div className="text-xl sm:text-2xl font-bold text-white">{stats.totalStudents}</div>
          <div className="text-[10px] sm:text-xs text-white/40">Étudiants classés</div>
        </div>
        <div className="bg-white/[0.06] backdrop-blur-2xl border border-white/[0.08] rounded-xl p-3 sm:p-4 text-center">
          <div className="text-xl sm:text-2xl font-bold text-blue-300">{Math.round(stats.averageScore)}%</div>
          <div className="text-[10px] sm:text-xs text-white/40">Score moyen</div>
        </div>
        {useFairRanking && (
          <>
            <div className="bg-white/[0.06] backdrop-blur-2xl border border-white/[0.08] rounded-xl p-3 sm:p-4 text-center">
              <div className="text-xl sm:text-2xl font-bold text-orange-300">{stats.totalStudentsWithMissedQuizzes}</div>
              <div className="text-[10px] sm:text-xs text-white/40">Quiz manqués</div>
            </div>
            <div className="bg-white/[0.06] backdrop-blur-2xl border border-white/[0.08] rounded-xl p-3 sm:p-4 text-center">
              <div className="text-xl sm:text-2xl font-bold text-red-300">{stats.totalStudentsWithMissedSessions}</div>
              <div className="text-[10px] sm:text-xs text-white/40">Codes manqués</div>
            </div>
          </>
        )}
      </div>

      {/* Podium Desktop */}
      {top3.length > 0 && (
        <div className="hidden lg:grid grid-cols-3 gap-2 sm:gap-4">
          {top3.map((student) => {
            const rank = student.rank
            const isSecond = rank === 2
            return (
              <div key={student.student.id} className={`text-center ${isSecond ? 'order-first' : ''}`}>
                <div className={`relative bg-gradient-to-b ${getMedalColor(rank)} rounded-xl p-3 sm:p-4 backdrop-blur-2xl`}>
                  <div className="text-3xl sm:text-4xl mb-1">{getMedalIcon(rank)}</div>
                  {student.student.profile_image_url ? (
                    <img src={student.student.profile_image_url} alt="" className="w-12 h-12 sm:w-16 sm:h-16 rounded-full mx-auto object-cover border-2 border-white/20" />
                  ) : (
                    <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-white/20 mx-auto flex items-center justify-center">
                      <span className="text-lg sm:text-2xl font-bold text-white/60">{student.student.full_name?.charAt(0)}</span>
                    </div>
                  )}
                  <p className="text-white font-medium text-xs sm:text-sm mt-2 truncate">{student.student.full_name}</p>
                  <p className="text-white/60 text-[10px] sm:text-xs">Niveau {student.student.level}</p>
                  <p className="text-white font-bold text-sm sm:text-base mt-1">{Math.round(student.final_score)}%</p>
                  {useFairRanking && ((student.missed_quizzes ?? 0) > 0 || (student.missed_sessions ?? 0) > 0) && (
                    <p className="text-white/40 text-[8px] mt-1">
                      {(student.missed_quizzes ?? 0) > 0 && `⚠️ ${student.missed_quizzes} quiz`}
                      {(student.missed_quizzes ?? 0) > 0 && (student.missed_sessions ?? 0) > 0 && ' • '}
                      {(student.missed_sessions ?? 0) > 0 && `📱 ${student.missed_sessions} code`}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Podium Mobile */}
      <div className="space-y-3 lg:hidden">
        {top3[0] && (
          <div key="first-place" className="bg-gradient-to-b from-yellow-500 to-amber-600 rounded-xl p-4 text-center">
            <div className="text-5xl mb-2">🥇</div>
            {top3[0].student.profile_image_url ? (
              <img src={top3[0].student.profile_image_url} alt="" className="w-16 h-16 rounded-full mx-auto object-cover border-2 border-white/30" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-white/20 mx-auto flex items-center justify-center">
                <span className="text-2xl font-bold text-white/60">{top3[0].student.full_name?.charAt(0)}</span>
              </div>
            )}
            <p className="text-white font-semibold text-base mt-2">{top3[0].student.full_name}</p>
            <p className="text-white/80 text-sm">{Math.round(top3[0].final_score)}%</p>
            {useFairRanking && ((top3[0]?.missed_quizzes ?? 0) > 0 || (top3[0]?.missed_sessions ?? 0) > 0) && (
              <p className="text-white/50 text-[10px] mt-1">
                {(top3[0].missed_quizzes ?? 0) > 0 && `⚠️ ${top3[0].missed_quizzes} quiz`}
                {(top3[0].missed_quizzes ?? 0) > 0 && (top3[0].missed_sessions ?? 0) > 0 && ' • '}
                {(top3[0].missed_sessions ?? 0) > 0 && `📱 ${top3[0].missed_sessions} code`}
              </p>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          {top3[1] && (
            <div key="second-place" className="bg-gradient-to-b from-gray-400 to-gray-500 rounded-xl p-3 text-center">
              <div className="text-3xl mb-1">🥈</div>
              <div className="w-12 h-12 rounded-full bg-white/20 mx-auto flex items-center justify-center">
                <span className="text-lg font-bold text-white/60">{top3[1].student.full_name?.charAt(0)}</span>
              </div>
              <p className="text-white font-medium text-sm mt-1 truncate">{top3[1].student.full_name}</p>
              <p className="text-white/80 text-xs">{Math.round(top3[1].final_score)}%</p>
            </div>
          )}
          {top3[2] && (
            <div key="third-place" className="bg-gradient-to-b from-amber-600 to-amber-700 rounded-xl p-3 text-center">
              <div className="text-3xl mb-1">🥉</div>
              <div className="w-12 h-12 rounded-full bg-white/20 mx-auto flex items-center justify-center">
                <span className="text-lg font-bold text-white/60">{top3[2].student.full_name?.charAt(0)}</span>
              </div>
              <p className="text-white font-medium text-sm mt-1 truncate">{top3[2].student.full_name}</p>
              <p className="text-white/80 text-xs">{Math.round(top3[2].final_score)}%</p>
            </div>
          )}
        </div>
      </div>

      {/* Liste Desktop */}
      <div className="hidden lg:block bg-white/[0.06] backdrop-blur-2xl border border-white/[0.1] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-white/[0.04]">
              <tr>
                <th className="px-4 py-3 text-left text-xs text-white/40">#</th>
                <th className="px-4 py-3 text-left text-xs text-white/40">Étudiant</th>
                <th className="px-4 py-3 text-left text-xs text-white/40">Niveau</th>
                <th className="px-4 py-3 text-left text-xs text-white/40">Service</th>
                <th className="px-4 py-3 text-left text-xs text-white/40">Branche</th>
                <th className="px-4 py-3 text-center text-xs text-white/40">Score</th>
                <th className="px-4 py-3 text-center text-xs text-white/40">Présence</th>
                <th className="px-4 py-3 text-center text-xs text-white/40">Quiz</th>
                {useFairRanking && (
                  <>
                    <th className="px-4 py-3 text-center text-xs text-white/40">Quiz manqués</th>
                    <th className="px-4 py-3 text-center text-xs text-white/40">Codes manqués</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {rest.map((ranking) => (
                <tr key={ranking.student.id} className="hover:bg-white/[0.04] transition-colors">
                  <td className="px-4 py-3">
                    <span className="text-sm text-white/40">#{ranking.rank}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {ranking.student.profile_image_url ? (
                        <img src={ranking.student.profile_image_url} alt="" className="w-8 h-8 rounded-full object-cover" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
                          <span className="text-xs font-bold text-white/60">{ranking.student.full_name?.charAt(0)}</span>
                        </div>
                      )}
                      <span className="text-sm text-white/80">{ranking.student.full_name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-white/60">Niveau {ranking.student.level}</td>
                  <td className="px-4 py-3 text-sm text-white/60">{ranking.student.service_name || '-'}</td>
                  <td className="px-4 py-3 text-sm text-white/60">{ranking.student.branch}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="text-lg font-bold text-white">{Math.round(ranking.final_score)}%</span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <div className="w-12 bg-white/10 rounded-full h-1.5">
                        <div className="bg-green-400 h-1.5 rounded-full" style={{ width: `${ranking.attendance_score}%` }} />
                      </div>
                      <span className="text-xs text-white/60">{Math.round(ranking.attendance_score)}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <div className="w-12 bg-white/10 rounded-full h-1.5">
                        <div className="bg-blue-400 h-1.5 rounded-full" style={{ width: `${ranking.quiz_score}%` }} />
                      </div>
                      <span className="text-xs text-white/60">{Math.round(ranking.quiz_score)}%</span>
                    </div>
                  </td>
                  {useFairRanking && (
                    <>
                      <td className="px-4 py-3 text-center">
                        <span className="text-xs text-orange-300">
                          {ranking.missed_quizzes || 0}/{ranking.total_quizzes_expected || 0}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="text-xs text-red-300">
                          {ranking.missed_sessions || 0}/{ranking.total_sessions_expected || 0}
                        </span>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Liste Mobile */}
      <div className="space-y-3 lg:hidden">
        {rest.map((ranking) => (
          <div key={ranking.student.id} className="bg-white/[0.04] border border-white/[0.08] rounded-xl p-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
                <span className="text-xs font-bold text-white/60">#{ranking.rank}</span>
              </div>
              {ranking.student.profile_image_url ? (
                <img src={ranking.student.profile_image_url} alt="" className="w-10 h-10 rounded-full object-cover" />
              ) : (
                <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center">
                  <span className="text-sm font-bold text-white/60">{ranking.student.full_name?.charAt(0)}</span>
                </div>
              )}
              <div className="flex-1">
                <p className="text-white font-medium text-sm">{ranking.student.full_name}</p>
                <p className="text-white/40 text-xs">Niv.{ranking.student.level} • {ranking.student.service_name || '-'}</p>
                {useFairRanking && ((ranking.missed_quizzes ?? 0) > 0 || (ranking.missed_sessions ?? 0) > 0) && (
                  <div className="flex gap-2 mt-1">
                    {(ranking.missed_quizzes ?? 0) > 0 && (
                      <span className="text-orange-300 text-[10px]">⚠️ {ranking.missed_quizzes} quiz</span>
                    )}
                    {(ranking.missed_sessions ?? 0) > 0 && (
                      <span className="text-red-300 text-[10px]">📱 {ranking.missed_sessions} code</span>
                    )}
                  </div>
                )}
              </div>
              <div className="text-right">
                <p className="text-white font-bold">{Math.round(ranking.final_score)}%</p>
                <div className="flex gap-1 mt-1">
                  <div className="w-8 bg-white/10 rounded-full h-1">
                    <div className="bg-green-400 h-1 rounded-full" style={{ width: `${ranking.attendance_score}%` }} />
                  </div>
                  <div className="w-8 bg-white/10 rounded-full h-1">
                    <div className="bg-blue-400 h-1 rounded-full" style={{ width: `${ranking.quiz_score}%` }} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {rankings.length === 0 && (
        <div className="text-center py-8 text-white/40 text-sm">Aucun classement disponible</div>
      )}
    </div>
  )
}