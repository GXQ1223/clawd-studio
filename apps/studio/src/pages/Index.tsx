import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { NewProjectModal } from '@/components/layout/NewProjectModal'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import type { Database } from '@/lib/database.types'
import type { ProjectType } from '@/stores/types'

type ProjectRow = Database['public']['Tables']['projects']['Row']

const TYPE_LABELS: Record<ProjectType, string> = {
  interior: 'Interior',
  architecture: 'Architecture',
  landscape: 'Landscape',
  product: 'Product',
}

export default function Index() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [projects, setProjects] = useState<ProjectRow[]>([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)

  useEffect(() => {
    if (!user) return

    let cancelled = false

    async function loadProjects() {
      const { data } = await supabase
        .from('projects')
        .select('*')
        .eq('user_id', user!.id)
        .order('updated_at', { ascending: false })

      if (!cancelled && data) {
        setProjects(data as ProjectRow[])
      }
      if (!cancelled) {
        setLoading(false)
      }
    }

    loadProjects()
    return () => { cancelled = true }
  }, [user])

  const handleCreate = useCallback(
    async (data: { title: string; description: string; projectType: ProjectType }) => {
      if (!user) return

      const { data: created, error } = await supabase
        .from('projects')
        .insert({
          user_id: user.id,
          title: data.title,
          description: data.description || null,
          project_type: data.projectType,
        })
        .select('*')
        .single()

      const row = created as ProjectRow | null

      if (error) {
        console.error('Failed to create project:', error)
        return
      }

      if (row) {
        navigate(`/project/${row.id}`)
      }
    },
    [user, navigate]
  )

  const handleDelete = useCallback(
    async (projectId: string, e: React.MouseEvent) => {
      e.stopPropagation()
      const { error } = await supabase.from('projects').delete().eq('id', projectId)
      if (!error) {
        setProjects((prev) => prev.filter((p) => p.id !== projectId))
      }
    },
    []
  )

  return (
    <div className="flex h-full flex-col overflow-auto p-6">
      <div className="mx-auto w-full max-w-4xl">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Projects</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Your design projects. Click to open, or create a new one.
            </p>
          </div>
          <Button onClick={() => setModalOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-32 rounded-lg" />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-16 text-center">
            <p className="text-muted-foreground">No projects yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Create your first project to start designing with AI.
            </p>
            <Button onClick={() => setModalOpen(true)} className="mt-4 gap-2" variant="outline">
              <Plus className="h-4 w-4" />
              Create Project
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {projects.map((project) => (
                <motion.div
                  key={project.id}
                  layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                >
                  <Card
                    className="group cursor-pointer transition-colors hover:border-primary/50"
                    onClick={() => navigate(`/project/${project.id}`)}
                  >
                    <CardHeader className="relative">
                      <div className="flex items-start justify-between">
                        <Badge variant="secondary" className="mb-2 text-xs">
                          {TYPE_LABELS[project.project_type]}
                        </Badge>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 opacity-0 transition-opacity group-hover:opacity-100"
                          onClick={(e) => handleDelete(project.id, e)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                      </div>
                      <CardTitle className="text-base">{project.title}</CardTitle>
                      {project.description && (
                        <CardDescription className="line-clamp-2 text-xs">
                          {project.description}
                        </CardDescription>
                      )}
                      <p className="mt-2 text-xs text-muted-foreground">
                        {new Date(project.updated_at).toLocaleDateString()}
                      </p>
                    </CardHeader>
                  </Card>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <NewProjectModal open={modalOpen} onOpenChange={setModalOpen} onSubmit={handleCreate} />
    </div>
  )
}
