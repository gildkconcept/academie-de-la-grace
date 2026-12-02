// app/dashboard/superadmin/settings/page.tsx — réglages généraux de la version 3.0
'use client'

import { PageShell, FullPageSpinner, Glass, SectionTitle, useRequireRole } from '@/components/v3/ui'
import { SettingsForm } from '@/components/v3/SettingsForm'
import { PushToggle } from '@/components/v3/PushToggle'

export default function SettingsPage() {
  const { user, loading } = useRequireRole('superadmin')
  if (loading || !user) return <FullPageSpinner />
  return (
    <PageShell title="⚙️ Réglages" subtitle="Année académique, rappels, rapports, surveillance" backHref="/dashboard/superadmin" maxWidth="max-w-4xl">
      <div className="space-y-4">
        <PushToggle />
        <Glass className="p-4">
          <SectionTitle>Année académique</SectionTitle>
          <SettingsForm section="academic" fields={[{ key: 'startMonth', label: "Mois de début de l'année académique (9 = septembre)", type: 'number' }]} />
        </Glass>
        <Glass className="p-4">
          <SectionTitle>Rappels sur le téléphone</SectionTitle>
          <SettingsForm
            section="reminders"
            fields={[
              { key: 'enabled', label: 'Envoyer des rappels avant les cours planifiés et les examens' },
              { key: 'courseHoursBefore', label: 'Rappels de cours : heures avant (ex. 24, 1)', type: 'list' },
              { key: 'examHoursBefore', label: "Rappels d'examen : heures avant (ex. 24, 1)", type: 'list' },
            ]}
          />
        </Glass>
        <Glass className="p-4">
          <SectionTitle>Rapports automatiques</SectionTitle>
          <SettingsForm
            section="reports"
            fields={[
              { key: 'weekly', label: 'Rapport hebdomadaire (chaque lundi, semaine précédente)' },
              { key: 'monthly', label: 'Rapport mensuel (le 1er du mois, mois précédent)' },
            ]}
          />
        </Glass>
        <Glass className="p-4">
          <SectionTitle>Surveillance technique</SectionTitle>
          <SettingsForm
            section="monitoring"
            fields={[
              { key: 'errorThreshold5min', label: 'Erreurs serveur en 5 minutes avant de prévenir les superadmins', type: 'number' },
              { key: 'slowRequestMs', label: 'Requête considérée comme lente (millisecondes)', type: 'number' },
            ]}
          />
        </Glass>
      </div>
    </PageShell>
  )
}
