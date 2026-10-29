import type { CSSProperties } from "react"
import tokens from "../generated/tokens"

export const THEME_PRESETS = tokens.themePresets

export type ThemeId = keyof typeof THEME_PRESETS
export type ThemeMode = "light" | "dark"
export type ThemePreset = (typeof THEME_PRESETS)[ThemeId]
export const SURFACE_STYLE_IDS = ["soft", "tinted"] as const
export type SurfaceStyleId = (typeof SURFACE_STYLE_IDS)[number]
export type ThemePalette = ThemePreset["light"] &
  ThemePreset["surfaceOptions"]["light"][SurfaceStyleId]
export type ThemeVariables = CSSProperties & {
  [key: `--${string}`]: string
}

export const THEME_IDS = Object.keys(THEME_PRESETS) as ThemeId[]
export const DEFAULT_THEME_ID: ThemeId = "blueHorizon"
export const DEFAULT_SURFACE_STYLE: SurfaceStyleId = "soft"

export const SURFACE_STYLE_LABELS: Record<SurfaceStyleId, string> = {
  soft: "Soft",
  tinted: "Tinted",
}

export const SURFACE_STYLE_DESCRIPTIONS: Record<SurfaceStyleId, string> = {
  soft: "A quiet, low-chroma background",
  tinted: "A stronger wash of the palette hue",
}

const CSS_VARIABLE_BY_ROLE: Record<keyof ThemePalette, string> = {
  background: "--background",
  border: "--border",
  card: "--card",
  input: "--input",
  muted: "--muted",
  popover: "--popover",
  sidebar: "--sidebar",
  sidebarBorder: "--sidebar-border",
  primary: "--primary",
  primaryForeground: "--primary-foreground",
  secondary: "--secondary",
  secondaryForeground: "--secondary-foreground",
  accent: "--accent",
  accentForeground: "--accent-foreground",
  ring: "--ring",
  chart1: "--chart-1",
  chart2: "--chart-2",
  chart3: "--chart-3",
  chart4: "--chart-4",
  chart5: "--chart-5",
  chart6: "--chart-6",
  chart7: "--chart-7",
  chart8: "--chart-8",
  sidebarPrimary: "--sidebar-primary",
  sidebarPrimaryForeground: "--sidebar-primary-foreground",
  sidebarAccent: "--sidebar-accent",
  sidebarAccentForeground: "--sidebar-accent-foreground",
  sidebarRing: "--sidebar-ring",
}

function hexToHslChannels(hex: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!match) {
    throw new Error(`Expected a six-digit hex color, received "${hex}".`)
  }

  const [r, g, b] = match[1]
    .match(/.{2}/g)!
    .map((channel) => Number.parseInt(channel, 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lightness = (max + min) / 2
  let hue = 0
  let saturation = 0

  if (max !== min) {
    const delta = max - min
    saturation =
      lightness > 0.5
        ? delta / (2 - max - min)
        : delta / (max + min)

    if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0)
    else if (max === g) hue = (b - r) / delta + 2
    else hue = (r - g) / delta + 4

    hue /= 6
  }

  return `${Math.round(hue * 360)} ${Math.round(saturation * 1000) / 10}% ${
    Math.round(lightness * 1000) / 10
  }%`
}

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && Object.hasOwn(THEME_PRESETS, value)
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark"
}

export function isSurfaceStyleId(value: unknown): value is SurfaceStyleId {
  return typeof value === "string" && Object.hasOwn(SURFACE_STYLE_LABELS, value)
}

export function getThemeVariables(
  themeId: ThemeId,
  mode: ThemeMode,
  surfaceStyle: SurfaceStyleId = DEFAULT_SURFACE_STYLE,
): ThemeVariables {
  if (!isSurfaceStyleId(surfaceStyle)) {
    throw new TypeError(`Unknown surface style "${String(surfaceStyle)}".`)
  }

  const palette = {
    ...THEME_PRESETS[themeId][mode],
    ...THEME_PRESETS[themeId].surfaceOptions[mode][surfaceStyle],
  }
  const variables: Record<string, string> = {}

  for (const role of Object.keys(CSS_VARIABLE_BY_ROLE) as (keyof ThemePalette)[]) {
    variables[CSS_VARIABLE_BY_ROLE[role]] = hexToHslChannels(palette[role])
  }

  return variables as ThemeVariables
}