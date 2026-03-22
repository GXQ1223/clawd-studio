import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ImagePlus, X, Plus, Tag, Palette, Layers, Sofa, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import type { ImageAnalysis } from '@/skills/reference-analyzer/types'

interface MoodBoardProps {
  projectId: string
  userId: string
}

interface MoodBoardImage {
  id: string
  imageUrl: string
  analysis: ImageAnalysis
  annotations: string[]
  createdAt: string
}

export function MoodBoard({ projectId, userId }: MoodBoardProps) {
  // null = loading, array = loaded
  const [images, setImages] = useState<MoodBoardImage[] | null>(null)
  const [selectedImage, setSelectedImage] = useState<MoodBoardImage | null>(null)
  const [newAnnotation, setNewAnnotation] = useState('')

  const fetchImages = useCallback(async (): Promise<MoodBoardImage[]> => {
    let query = supabase
      .from('reference_images')
      .select('id, image_url, analysis, annotations, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (projectId) {
      query = query.eq('project_id', projectId)
    }

    const { data, error } = await query

    if (error) {
      console.error('Failed to load mood board:', error)
      return []
    }

    return (data ?? []).map((row) => ({
      id: row.id,
      imageUrl: row.image_url,
      analysis: row.analysis as unknown as ImageAnalysis,
      annotations: row.annotations ?? [],
      createdAt: row.created_at,
    }))
  }, [projectId, userId])

  useEffect(() => {
    let cancelled = false
    fetchImages().then((result) => {
      if (!cancelled) {
        setImages(result)
      }
    })
    return () => { cancelled = true }
  }, [fetchImages])

  // Subscribe to realtime updates for new reference images
  useEffect(() => {
    const channel = supabase
      .channel('reference_images_changes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'reference_images',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          fetchImages().then(setImages)
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId, fetchImages])

  const handleAddAnnotation = useCallback(
    async (imageId: string) => {
      const trimmed = newAnnotation.trim()
      if (!trimmed) return

      const target = (images ?? []).find((img) => img.id === imageId)
      if (!target) return

      const updatedAnnotations = [...target.annotations, trimmed]

      const { error } = await supabase
        .from('reference_images')
        .update({ annotations: updatedAnnotations })
        .eq('id', imageId)

      if (error) {
        console.error('Failed to add annotation:', error)
        return
      }

      setImages((prev) =>
        (prev ?? []).map((img) =>
          img.id === imageId ? { ...img, annotations: updatedAnnotations } : img,
        ),
      )

      if (selectedImage?.id === imageId) {
        setSelectedImage((prev) =>
          prev ? { ...prev, annotations: updatedAnnotations } : null,
        )
      }

      setNewAnnotation('')
    },
    [newAnnotation, images, selectedImage],
  )

  if (images === null) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <div className="flex gap-1.5">
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary [animation-delay:150ms]" />
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary [animation-delay:300ms]" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold text-foreground">Mood Board</h3>
        <p className="text-xs text-muted-foreground">
          {images?.length ?? 0} reference {images?.length === 1 ? 'image' : 'images'}
        </p>
      </div>

      <ScrollArea className="flex-1">
        {(images ?? []).length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
            <ImagePlus className="h-8 w-8 text-muted-foreground/50" />
            <p className="text-xs text-muted-foreground">
              Upload reference images in the chat to build your mood board.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 p-3">
            <AnimatePresence>
              {(images ?? []).map((image) => (
                <motion.div
                  key={image.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="group relative cursor-pointer overflow-hidden rounded-lg border border-border"
                  onClick={() => setSelectedImage(image)}
                >
                  <img
                    src={image.imageUrl}
                    alt="Reference"
                    className="aspect-square w-full object-cover transition-transform group-hover:scale-105"
                    loading="lazy"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2">
                    <div className="flex flex-wrap gap-1">
                      {image.analysis.style_keywords.slice(0, 2).map((kw) => (
                        <span
                          key={kw}
                          className="rounded-full bg-white/20 px-1.5 py-0.5 text-[9px] text-white backdrop-blur-sm"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                  {image.annotations.length > 0 && (
                    <div className="absolute right-1 top-1">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[9px] text-primary-foreground">
                        {image.annotations.length}
                      </span>
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </ScrollArea>

      {/* Selected image detail overlay */}
      <AnimatePresence>
        {selectedImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex flex-col bg-background"
          >
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <h4 className="text-xs font-semibold text-foreground">Image Details</h4>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={() => setSelectedImage(null)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>

            <ScrollArea className="flex-1">
              <div className="space-y-3 p-3">
                <img
                  src={selectedImage.imageUrl}
                  alt="Reference"
                  className="w-full rounded-lg object-cover"
                />

                <AnalysisSection analysis={selectedImage.analysis} />

                {/* Annotations */}
                <div className="space-y-2">
                  <h5 className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <Tag className="h-3 w-3" />
                    Annotations
                  </h5>
                  <div className="flex flex-wrap gap-1">
                    {selectedImage.annotations.map((ann, i) => (
                      <Badge key={i} variant="secondary" className="text-[10px]">
                        {ann}
                      </Badge>
                    ))}
                    {selectedImage.annotations.length === 0 && (
                      <p className="text-[10px] text-muted-foreground">No annotations yet</p>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <Input
                      value={newAnnotation}
                      onChange={(e) => setNewAnnotation(e.target.value)}
                      placeholder="Add annotation..."
                      className="h-7 text-xs"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAddAnnotation(selectedImage.id)
                        }
                      }}
                    />
                    <Button
                      size="icon"
                      variant="secondary"
                      className="h-7 w-7 shrink-0"
                      onClick={() => handleAddAnnotation(selectedImage.id)}
                      disabled={!newAnnotation.trim()}
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </div>
            </ScrollArea>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Analysis Section ──────────────────────────────────────────────────────

function AnalysisSection({ analysis }: { analysis: ImageAnalysis }) {
  return (
    <div className="space-y-2">
      {analysis.style_keywords.length > 0 && (
        <AnalysisRow
          icon={<Layers className="h-3 w-3" />}
          label="Style"
          items={analysis.style_keywords}
        />
      )}
      {analysis.dominant_colors.length > 0 && (
        <AnalysisRow
          icon={<Palette className="h-3 w-3" />}
          label="Colors"
          items={analysis.dominant_colors}
        />
      )}
      {analysis.materials.length > 0 && (
        <AnalysisRow
          icon={<Layers className="h-3 w-3" />}
          label="Materials"
          items={analysis.materials}
        />
      )}
      {analysis.spatial_qualities.length > 0 && (
        <AnalysisRow
          icon={<Layers className="h-3 w-3" />}
          label="Spatial"
          items={analysis.spatial_qualities}
        />
      )}
      {analysis.furniture_style && (
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
            <Sofa className="h-3 w-3" />
            Furniture
          </div>
          <p className="text-[10px] text-foreground">{analysis.furniture_style}</p>
        </div>
      )}
      {analysis.lighting_mood && (
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
            <Sun className="h-3 w-3" />
            Lighting
          </div>
          <p className="text-[10px] text-foreground">{analysis.lighting_mood}</p>
        </div>
      )}
    </div>
  )
}

function AnalysisRow({
  icon,
  label,
  items,
}: {
  icon: React.ReactNode
  label: string
  items: string[]
}) {
  return (
    <div className="space-y-0.5">
      <div className={cn('flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground')}>
        {icon}
        {label}
      </div>
      <div className="flex flex-wrap gap-1">
        {items.map((item) => (
          <Badge key={item} variant="outline" className="text-[9px]">
            {item}
          </Badge>
        ))}
      </div>
    </div>
  )
}
