import {
  Button,
} from "../components/reui/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/reui/ui/select"
import {
  DEFAULT_THEME_ID,
  SURFACE_STYLE_IDS,
  SURFACE_STYLE_LABELS,
  THEME_IDS,
  THEME_PRESETS,
  isThemeId,
  isSurfaceStyleId,
} from "../theme"
import { useAskoloTheme } from "../theme"
import { MoonIcon, SunIcon } from "lucide-react"
import { Label } from "../components/reui/ui/label"

export function ThemeControls({ idPrefix = 'sidebar' }: { idPrefix?: string }) {
  const {
    preferences,
    setAccountTheme,
    setMode,
    setSurfaceStyle,
  } = useAskoloTheme()
  const themeSelectId = `${idPrefix}-account-theme`
  const surfaceSelectId = `${idPrefix}-surface-style`

  return (
    <section
      aria-label="Theme controls"
      className="shrink-0 space-y-3 border-b px-4 py-4"
    >
      <div className="space-y-1.5">
        <Label htmlFor={themeSelectId} className="text-xs">
          Account default
        </Label>
        <Select
          value={preferences.accountThemeId}
          onValueChange={(value) => {
            if (!isThemeId(value)) {
              throw new TypeError(`Unknown theme "${value}".`)
            }
            setAccountTheme(value)
          }}
        >
          <SelectTrigger id={themeSelectId} size="sm" className="w-full">
            <SelectValue>
              {THEME_PRESETS[preferences.accountThemeId]?.label ??
                THEME_PRESETS[DEFAULT_THEME_ID].label}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {THEME_IDS.map((themeId) => (
              <SelectItem key={themeId} value={themeId}>
                {THEME_PRESETS[themeId].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={surfaceSelectId} className="text-xs">
          Background option ({preferences.mode})
        </Label>
        <Select
          value={preferences.surfaceStyles[preferences.mode]}
          onValueChange={(value) => {
            if (!isSurfaceStyleId(value)) {
              throw new TypeError(`Unknown surface style "${value}".`)
            }
            setSurfaceStyle(value)
          }}
        >
          <SelectTrigger id={surfaceSelectId} size="sm" className="w-full">
            <SelectValue>
              {SURFACE_STYLE_LABELS[preferences.surfaceStyles[preferences.mode]]}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {SURFACE_STYLE_IDS.map((surfaceStyle) => (
              <SelectItem key={surfaceStyle} value={surfaceStyle}>
                {SURFACE_STYLE_LABELS[surfaceStyle]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium">Appearance</p>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={preferences.mode === "light" ? "secondary" : "outline"}
            aria-pressed={preferences.mode === "light"}
            onClick={() => setMode("light")}
            className="min-h-9 flex-1"
          >
            <SunIcon aria-hidden="true" className="size-4" />
            Light
          </Button>
          <Button
            type="button"
            size="sm"
            variant={preferences.mode === "dark" ? "secondary" : "outline"}
            aria-pressed={preferences.mode === "dark"}
            onClick={() => setMode("dark")}
            className="min-h-9 flex-1"
          >
            <MoonIcon aria-hidden="true" className="size-4" />
            Dark
          </Button>
        </div>
      </div>
    </section>
  )
}