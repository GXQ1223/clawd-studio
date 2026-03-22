import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TooltipProvider } from '@/components/ui/tooltip'

function App() {
  return (
    <TooltipProvider>
      <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-background p-8">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-foreground">Clawd Studio</h1>
          <p className="mt-2 text-muted-foreground">
            AI-powered design agent — dark theme active
          </p>
        </div>

        <div className="flex gap-3">
          <Badge>Design</Badge>
          <Badge variant="secondary">Interior</Badge>
          <Badge variant="outline">Architecture</Badge>
          <Badge variant="destructive">Landscape</Badge>
        </div>

        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Design System Preview</CardTitle>
            <CardDescription>
              Gallery aesthetic — monochromatic, minimal, professional
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
            </div>
            <Separator />
            <Input placeholder="Describe your dream space..." />
            <Progress value={73} />
            <div className="flex items-center gap-2">
              <Switch id="voice-mode" />
              <Label htmlFor="voice-mode">Voice mode</Label>
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="chat" className="w-full max-w-md">
          <TabsList className="w-full">
            <TabsTrigger value="chat" className="flex-1">
              Chat
            </TabsTrigger>
            <TabsTrigger value="swipe" className="flex-1">
              Swipe
            </TabsTrigger>
            <TabsTrigger value="editor" className="flex-1">
              3D Editor
            </TabsTrigger>
          </TabsList>
          <TabsContent value="chat">
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">
                  Chat interface will render here — ChatGPT-style with embedded
                  swipe cards.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="swipe">
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">
                  Swipe cards — renderings, floor plans, color palettes, and
                  more.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="editor">
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">
                  3D editor with React Three Fiber.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </TooltipProvider>
  )
}

export default App
