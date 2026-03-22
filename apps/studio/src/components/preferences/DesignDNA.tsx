import { memo, useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { TasteProfile } from '@/stores/types';

// ─── Types ──────────────────────────────────────────────────────────────────

interface DesignDNAProps {
  profile: TasteProfile;
  currentStreak: number;
  swipeCount: number;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

interface DNATrait {
  label: string;
  value: number;
  category: string;
}

function extractTopTraits(profile: TasteProfile): DNATrait[] {
  const all: DNATrait[] = [];

  for (const [key, value] of Object.entries(profile.style_vector)) {
    all.push({ label: key.replace(/_/g, ' '), value, category: 'Style' });
  }
  for (const [key, value] of Object.entries(profile.color_preferences)) {
    all.push({ label: key.replace(/_/g, ' '), value, category: 'Color' });
  }
  for (const [key, value] of Object.entries(profile.material_preferences)) {
    all.push({ label: key.replace(/_/g, ' '), value, category: 'Material' });
  }
  for (const [key, value] of Object.entries(profile.spatial_preferences)) {
    all.push({ label: key.replace(/_/g, ' '), value, category: 'Spatial' });
  }

  return all
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 8);
}

function getDesignPersona(traits: DNATrait[]): string {
  if (traits.length === 0) return 'The Explorer';
  const topPositive = traits.filter((t) => t.value > 0).slice(0, 2);
  if (topPositive.length === 0) return 'The Contrarian';
  const words = topPositive.map((t) => t.label);
  if (words.some((w) => w.includes('minimalist'))) return 'The Minimalist';
  if (words.some((w) => w.includes('natural') || w.includes('biophilic')))
    return 'The Naturalist';
  if (words.some((w) => w.includes('bold') || w.includes('maximalist')))
    return 'The Maximalist';
  if (words.some((w) => w.includes('mid century'))) return 'The Modernist';
  if (words.some((w) => w.includes('japanese') || w.includes('scandinavian')))
    return 'The Zen Curator';
  return 'The Visionary';
}

// ─── Reveal States ──────────────────────────────────────────────────────────

type RevealState = 'locked' | 'ready' | 'revealing' | 'revealed';

// ─── Helix Strand SVG ───────────────────────────────────────────────────────

interface HelixProps {
  traits: DNATrait[];
}

function HelixStrand({ traits }: HelixProps) {
  const strandHeight = 200;
  const cx = 60;
  const amplitude = 25;
  const steps = traits.length;

  return (
    <svg viewBox="0 0 120 200" className="mx-auto h-52 w-28">
      {/* Double helix strands */}
      {Array.from({ length: 40 }, (_, i) => {
        const y = (strandHeight / 40) * i;
        const phase = (i / 40) * Math.PI * 4;
        const x1 = cx + amplitude * Math.sin(phase);
        const x2 = cx - amplitude * Math.sin(phase);
        return (
          <line
            key={i}
            x1={x1}
            y1={y}
            x2={x2}
            y2={y}
            stroke="hsl(var(--primary))"
            strokeWidth="0.5"
            opacity={0.15}
          />
        );
      })}

      {/* Strand 1 */}
      <path
        d={Array.from({ length: 80 }, (_, i) => {
          const y = (strandHeight / 80) * i;
          const x = cx + amplitude * Math.sin((i / 80) * Math.PI * 4);
          return `${i === 0 ? 'M' : 'L'}${x},${y}`;
        }).join(' ')}
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth="2"
        opacity={0.6}
      />

      {/* Strand 2 */}
      <path
        d={Array.from({ length: 80 }, (_, i) => {
          const y = (strandHeight / 80) * i;
          const x = cx - amplitude * Math.sin((i / 80) * Math.PI * 4);
          return `${i === 0 ? 'M' : 'L'}${x},${y}`;
        }).join(' ')}
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth="2"
        opacity={0.4}
      />

      {/* Trait nodes */}
      {traits.map((trait, i) => {
        const y = ((i + 0.5) / steps) * strandHeight;
        const phase = ((y / strandHeight) * 80 / 80) * Math.PI * 4;
        const isLeft = i % 2 === 0;
        const x = isLeft
          ? cx + amplitude * Math.sin(phase)
          : cx - amplitude * Math.sin(phase);
        const radius = 3 + Math.abs(trait.value) * 3;

        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={radius}
            fill={trait.value > 0 ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))'}
            opacity={0.8}
          />
        );
      })}
    </svg>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────

function DesignDNAInner({ profile, currentStreak, swipeCount }: DesignDNAProps) {
  const canReveal = currentStreak >= 3;
  const hasData = swipeCount >= 10;

  const initialState: RevealState = !hasData
    ? 'locked'
    : canReveal
      ? 'ready'
      : 'locked';

  const [revealState, setRevealState] = useState<RevealState>(initialState);

  const topTraits = extractTopTraits(profile);
  const persona = getDesignPersona(topTraits);

  const handleReveal = useCallback(() => {
    setRevealState('revealing');
    // Transition to revealed after animation
    setTimeout(() => setRevealState('revealed'), 1500);
  }, []);

  if (revealState === 'locked') {
    return (
      <Card className="w-full border-border bg-card">
        <CardContent className="flex flex-col items-center gap-3 py-8">
          <div className="text-3xl opacity-30">🧬</div>
          <p className="text-center text-sm text-muted-foreground">
            {!hasData
              ? `Swipe ${10 - swipeCount} more to unlock your Design DNA`
              : `Reach a 3-day streak to reveal your Design DNA (current: ${currentStreak})`}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full overflow-hidden border-border bg-card">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <span>🧬</span>
          Design DNA
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        <AnimatePresence mode="wait">
          {revealState === 'ready' && (
            <motion.div
              key="ready"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-4 py-4"
            >
              <motion.div
                className="text-5xl"
                animate={{
                  scale: [1, 1.1, 1],
                  rotate: [0, 5, -5, 0],
                }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              >
                🧬
              </motion.div>
              <p className="text-center text-sm text-muted-foreground">
                Your Design DNA is ready to reveal
              </p>
              <Button onClick={handleReveal} size="sm">
                Reveal My Design DNA
              </Button>
            </motion.div>
          )}

          {revealState === 'revealing' && (
            <motion.div
              key="revealing"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-2 py-4"
            >
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1.5, ease: 'linear' }}
                className="text-5xl"
              >
                🧬
              </motion.div>
              <p className="text-sm text-muted-foreground">
                Analyzing your design preferences...
              </p>
            </motion.div>
          )}

          {revealState === 'revealed' && (
            <motion.div
              key="revealed"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, staggerChildren: 0.1 }}
              className="space-y-4"
            >
              {/* Persona Title */}
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 }}
                className="text-center"
              >
                <h3 className="text-lg font-semibold text-foreground">
                  {persona}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Your unique design identity
                </p>
              </motion.div>

              {/* DNA Helix */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.4 }}
              >
                <HelixStrand traits={topTraits} />
              </motion.div>

              {/* Top Traits */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="space-y-2"
              >
                <h4 className="text-sm font-medium text-foreground">
                  Core Traits
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {topTraits.map((trait) => (
                    <Badge
                      key={`${trait.category}-${trait.label}`}
                      variant={trait.value > 0 ? 'default' : 'secondary'}
                      className="text-xs"
                    >
                      {trait.value > 0 ? '+' : ''}
                      {trait.label}
                    </Badge>
                  ))}
                </div>
              </motion.div>

              {/* Conversation Keywords */}
              {profile.conversation_keywords.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.8 }}
                  className="space-y-2"
                >
                  <h4 className="text-sm font-medium text-foreground">
                    Your Words
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {profile.conversation_keywords.slice(0, 5).map((kw) => (
                      <Badge
                        key={kw}
                        variant="outline"
                        className="text-xs"
                      >
                        {kw}
                      </Badge>
                    ))}
                  </div>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}

export const DesignDNA = memo(DesignDNAInner);
