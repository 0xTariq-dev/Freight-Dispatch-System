import { Badge } from "../components/reui/badge"
import { Button } from "../components/reui/ui/button"
import { Card, CardContent, CardHeader } from "../components/reui/ui/card"
import { Label } from "../components/reui/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/reui/ui/select"
import {
  DEFAULT_THEME_ID,
  getThemeVariables,
  isThemeId,
  SURFACE_STYLE_DESCRIPTIONS,
  SURFACE_STYLE_IDS,
  SURFACE_STYLE_LABELS,
  THEME_IDS,
  THEME_PRESETS,
  ThemeScope,
  useAskoloTheme,
  type ThemeId,
} from "../theme"

const SPACES = [
  {
    id: "personal",
    name: "Personal",
    description: "Private routines, plans, and appointments.",
    accentClass: "bg-space-personal text-space-personal-foreground",
  },
  {
    id: "team",
    name: "Team",
    description: "Work plans and shared project commitments.",
    accentClass: "bg-space-team text-space-team-foreground",
  },
  {
    id: "family",
    name: "Family",
    description: "Household plans and shared events.",
    accentClass: "bg-space-family text-space-family-foreground",
  },
] as const
const CHART_SWATCHES = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const
const ADDITIONAL_ACCENT_SWATCHES = [
  "bg-chart-6",
  "bg-chart-7",
  "bg-chart-8",
] as const
const SWATCH_CLASS =
  "size-7 rounded-full shadow-sm ring-2 ring-background motion-safe:transition-transform motion-safe:hover:scale-110 hover:shadow-md"

export function ThemesPage() {
  const {
    preferences,
    setAccountTheme,
    setSpaceThemeOverride,
    getThemeForSpace,
    getThemeStyleForSpace,
  } = useAskoloTheme()

  const changeAccountTheme = (value: string | null) => {
    if (value === null) {
      throw new TypeError("The account default theme cannot be cleared.")
    }
    if (!isThemeId(value)) throw new TypeError(`Unknown theme "${value}".`)
    setAccountTheme(value)
  }

  const changeSpaceTheme = (spaceId: string, value: string | null) => {
    if (value === null) {
      throw new TypeError('Choose "Use account default" to clear an override.')
    }
    if (value === "inherit") {
      setSpaceThemeOverride(spaceId, null)
      return
    }
    if (!isThemeId(value)) throw new TypeError(`Unknown theme "${value}".`)
    setSpaceThemeOverride(spaceId, value)
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="theme-account-heading">
        <Card>
          <CardHeader className="gap-2">
            <h2
              id="theme-account-heading"
              className="text-lg font-semibold tracking-tight"
            >
              Account default
            </h2>
            <p className="text-sm text-muted-foreground">
              Choose the palette used across your account. Spaces follow this
              choice unless you set an override.
            </p>
          </CardHeader>
          <CardContent className="space-y-2">
            <Label htmlFor="theme-account-default">Default palette</Label>
            <Select
              value={preferences.accountThemeId}
              onValueChange={changeAccountTheme}
            >
              <SelectTrigger
                id="theme-account-default"
                size="sm"
                className="w-full sm:max-w-sm"
              >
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
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="theme-space-heading" className="space-y-4">
        <div>
          <h2 id="theme-space-heading" className="text-lg font-semibold">
            Space overrides
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Space identity colors stay distinct. A palette override changes
            the UI accents without changing who can see the space.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {SPACES.map((space) => {
            const override = preferences.spaceOverrides[space.id]
            const activeTheme = getThemeForSpace(space.id)

            return (
              <ThemeScope key={space.id} spaceId={space.id}>
                <Card className="h-full">
                  <CardHeader className="gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">{space.name}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {space.description}
                        </p>
                      </div>
                      <Badge className={space.accentClass}>{space.name}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {override
                        ? `Override: ${THEME_PRESETS[activeTheme].label}`
                        : `Following account default: ${THEME_PRESETS[activeTheme].label}`}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor={`theme-space-${space.id}`}>
                        Space palette
                      </Label>
                      <Select
                        value={override ?? "inherit"}
                        onValueChange={(value) =>
                          changeSpaceTheme(space.id, value)
                        }
                      >
                        <SelectTrigger
                          id={`theme-space-${space.id}`}
                          size="sm"
                          className="w-full"
                        >
                          <SelectValue>
                            {override
                              ? THEME_PRESETS[override].label
                              : "Use account default"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent style={getThemeStyleForSpace(space.id)}>
                          <SelectItem value="inherit">
                            Use account default
                          </SelectItem>
                          {THEME_IDS.map((themeId) => (
                            <SelectItem key={themeId} value={themeId}>
                              {THEME_PRESETS[themeId].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div
                      role="group"
                      aria-label={`${space.name} palette preview`}
                      className="space-y-3"
                    >
                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-md bg-primary px-2 py-2.5 text-xs font-medium text-primary-foreground">
                          Primary
                        </div>
                        <div className="rounded-md bg-secondary px-2 py-2.5 text-xs font-medium text-secondary-foreground">
                          Secondary
                        </div>
                        <div className="rounded-md bg-accent px-2 py-2.5 text-xs font-medium text-accent-foreground">
                          Accent
                        </div>
                      </div>
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-muted-foreground">
                          Additional accents
                        </p>
                        <div
                          role="img"
                          aria-label={`${space.name} additional accent colors`}
                          className="flex gap-2"
                        >
                          {ADDITIONAL_ACCENT_SWATCHES.map((className) => (
                            <span
                              key={className}
                              aria-hidden="true"
                              className={`${SWATCH_CLASS} ${className}`}
                            />
                          ))}
                        </div>
                      </div>
                      </div>
                  </CardContent>
                </Card>
              </ThemeScope>
            )
          })}
        </div>
      </section>

      <section aria-labelledby="theme-presets-heading" className="space-y-4">
        <div>
          <h2 id="theme-presets-heading" className="text-lg font-semibold">
            Palette and background options
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Each palette keeps its action colors and offers two matching
            background treatments for the selected light or dark mode.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {THEME_IDS.map((themeId: ThemeId) => (
            <Card
              key={themeId}
              style={getThemeVariables(
                themeId,
                preferences.mode,
                preferences.surfaceStyles[preferences.mode],
              )}
            >
              <CardHeader className="gap-1">
                <h3 className="font-semibold">
                  {THEME_PRESETS[themeId].label}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {THEME_PRESETS[themeId].description}
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    {preferences.mode === "light" ? "Light" : "Dark"} background options
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {SURFACE_STYLE_IDS.map((surfaceStyle) => {
                      const selected =
                        preferences.accountThemeId === themeId &&
                        preferences.surfaceStyles[preferences.mode] === surfaceStyle
                      const variables = getThemeVariables(
                        themeId,
                        preferences.mode,
                        surfaceStyle,
                      )

                      return (
                        <Button
                          key={surfaceStyle}
                          type="button"
                          variant="outline"
                          aria-pressed={selected}
                          aria-label={`Use ${SURFACE_STYLE_LABELS[surfaceStyle]} ${preferences.mode} background for ${THEME_PRESETS[themeId].label}`}
                          className="h-auto min-w-0 flex-col items-stretch justify-start gap-2 whitespace-normal p-2 text-left focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                          style={variables}
                          onClick={() => setAccountTheme(themeId, surfaceStyle)}
                        >
                          <span className="flex w-full items-center justify-between gap-1">
                            <span className="text-xs font-semibold">
                              {SURFACE_STYLE_LABELS[surfaceStyle]}
                            </span>
                            {selected && (
                              <Badge variant="secondary" className="text-[10px]">
                                Selected
                              </Badge>
                            )}
                          </span>
                          <span className="w-full text-[11px] font-normal leading-snug text-muted-foreground">
                            {SURFACE_STYLE_DESCRIPTIONS[surfaceStyle]}
                          </span>
                          <span className="grid w-full grid-cols-2 gap-1 text-[10px] font-medium">
                            <span className="rounded bg-background px-1.5 py-1 text-foreground">
                              Page
                            </span>
                            <span className="rounded bg-card px-1.5 py-1 text-card-foreground">
                              Card
                            </span>
                            <span className="rounded bg-muted px-1.5 py-1 text-muted-foreground">
                              Muted
                            </span>
                            <span className="rounded bg-primary px-1.5 py-1 text-primary-foreground">
                              Action
                            </span>
                          </span>
                        </Button>
                      )
                    })}
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Semantic roles
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">
                      Primary
                    </div>
                    <div className="rounded-lg bg-secondary px-3 py-2 text-sm font-medium text-secondary-foreground">
                      Secondary
                    </div>
                    <div className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-foreground">
                      Accent
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Core chart series
                  </p>
                  <div
                    role="img"
                    aria-label="Five chart palette colors"
                    className="flex gap-2"
                  >
                    {CHART_SWATCHES.map((className) => (
                      <span
                        key={className}
                        aria-hidden="true"
                        className={`${SWATCH_CLASS} ${className}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Additional accents
                  </p>
                  <div
                    role="img"
                    aria-label="Three additional palette accents"
                    className="flex gap-2"
                  >
                    {ADDITIONAL_ACCENT_SWATCHES.map((className) => (
                      <span
                        key={className}
                        aria-hidden="true"
                        className={`${SWATCH_CLASS} ${className}`}
                      />
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  )
}