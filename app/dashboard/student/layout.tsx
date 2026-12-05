// app/dashboard/student/layout.tsx — commun à toutes les pages de l'espace étudiant :
// ajoute la bulle flottante de l'assistant IA (visible seulement si l'assistant est ouvert).
import { AssistantBubble } from '@/components/assistant/AssistantBubble'

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <AssistantBubble />
    </>
  )
}
