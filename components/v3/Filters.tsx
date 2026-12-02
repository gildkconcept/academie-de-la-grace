// components/v3/Filters.tsx — filtres communs (recherche, service, niveau)
'use client'

import { useEffect, useState } from 'react'
import { serviceService } from '@/services/serviceService'
import { inputClass, selectClass, ServiceOption } from './ui'

let servicesCache: ServiceOption[] | null = null

export function useServices() {
  const [services, setServices] = useState<ServiceOption[]>(servicesCache || [])
  useEffect(() => {
    if (servicesCache) return
    serviceService
      .getAll()
      .then((data: any) => {
        const list = (Array.isArray(data) ? data : data?.services || []).map((s: any) => ({ id: s.id, name: s.name }))
        servicesCache = list
        setServices(list)
      })
      .catch(() => setServices([]))
  }, [])
  return services
}

export const LEVELS = ['1', '2', '3']

export function ServiceSelect({ value, onChange, allLabel = 'Tous les services' }: { value: string; onChange: (v: string) => void; allLabel?: string }) {
  const services = useServices()
  return (
    <select className={selectClass} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="all">{allLabel}</option>
      {services.map((s) => (
        <option key={s.id} value={s.id}>{s.name}</option>
      ))}
    </select>
  )
}

export function LevelSelect({ value, onChange, allLabel = 'Tous les niveaux' }: { value: string; onChange: (v: string) => void; allLabel?: string }) {
  return (
    <select className={selectClass} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="all">{allLabel}</option>
      {LEVELS.map((l) => (
        <option key={l} value={l}>Niveau {l}</option>
      ))}
    </select>
  )
}

// Recherche avec délai (évite une requête par lettre tapée)
export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [text, setText] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => {
      if (text !== value) onChange(text)
    }, 400)
    return () => clearTimeout(t)
  }, [text, value, onChange])
  return <input className={`${inputClass} sm:max-w-xs`} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
}
