import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react"
import { cn } from "../lib/utils"
import {
  DEFAULT_SURFACE_STYLE,
  DEFAULT_THEME_ID,
  getThemeVariables,
  isThemeId,
  isThemeMode,
  isSurfaceStyleId,
  type ThemeId,
  type ThemeMode,
  type SurfaceStyleId,
  type ThemeVariables,
} from "./theme-presets"

export interface ThemePreferences {
  accountThemeId: ThemeId
  mode: ThemeMode
  surfaceStyles?: Partial<Record<ThemeMode, SurfaceStyleId>>
  spaceOverrides: Record<string, ThemeId>
}

export interface ResolvedThemePreferences extends ThemePreferences {
  surfaceStyles: Record<ThemeMode, SurfaceStyleId>
}

export const DEFAULT_THEME_PREFERENCES: ResolvedThemePreferences = {
  accountThemeId: DEFAULT_THEME_ID,
  mode: "light",
  surfaceStyles: {
    light: DEFAULT_SURFACE_STYLE,
    dark: DEFAULT_SURFACE_STYLE,
  },
  spaceOverrides: Object.create(null) as Record<string, ThemeId>,
}

interface AskoloThemeContextValue {
  preferences: ResolvedThemePreferences
  setAccountTheme: (themeId: ThemeId, surfaceStyle?: SurfaceStyleId) => void
  setMode: (mode: ThemeMode) => void
  setSurfaceStyle: (surfaceStyle: SurfaceStyleId) => void
  setSpaceThemeOverride: (spaceId: string, themeId: ThemeId | null) => void
  getThemeForSpace: (spaceId: string) => ThemeId
  getThemeStyleForSpace: (spaceId: string) => ThemeVariables
}

interface ThemeProviderProps {
  children: ReactNode
  /** Initial value for the provider's local state. */
  defaultPreferences?: ThemePreferences
  /** Supply value + onChange when preferences are persisted by the host app. */
  value?: ThemePreferences
  onChange?: (preferences: ResolvedThemePreferences) => void
  className?: string
}

const AskoloThemeContext = createContext<AskoloThemeContextValue | null>(null)

function assertPreferences(
  input: ThemePreferences,
): ResolvedThemePreferences {
  if (!input || typeof input !== "object" || !isThemeId(input.accountThemeId)) {
    throw new TypeError("Theme preferences need a valid accountThemeId.")
  }
  if (!isThemeMode(input.mode)) {
    throw new TypeError('Theme preferences mode must be "light" or "dark".')
  }
  if (
    input.surfaceStyles !== undefined &&
    (!input.surfaceStyles ||
      typeof input.surfaceStyles !== "object" ||
      Array.isArray(input.surfaceStyles))
  ) {
    throw new TypeError("Theme surface styles need a light/dark options object.")
  }

  const surfaceStyles = {} as Record<ThemeMode, SurfaceStyleId>
  for (const mode of ["light", "dark"] as const) {
    const surfaceStyle = input.surfaceStyles?.[mode]
    if (surfaceStyle === undefined) {
      surfaceStyles[mode] = DEFAULT_SURFACE_STYLE
    } else if (!isSurfaceStyleId(surfaceStyle)) {
      throw new TypeError(`Unknown ${mode} surface style "${String(surfaceStyle)}".`)
    } else {
      surfaceStyles[mode] = surfaceStyle
    }
  }

  if (
    !input.spaceOverrides ||
    typeof input.spaceOverrides !== "object" ||
    Array.isArray(input.spaceOverrides)
  ) {
    throw new TypeError("Theme preferences need a spaceOverrides object.")
  }

  const overrides = Object.create(null) as Record<string, ThemeId>
  for (const [spaceId, themeId] of Object.entries(input.spaceOverrides)) {
    if (!spaceId.trim() || spaceId.length > 128) {
      throw new TypeError("Space IDs must be between 1 and 128 characters.")
    }
    if (!isThemeId(themeId)) {
      throw new TypeError(`Unknown theme "${String(themeId)}" for space "${spaceId}".`)
    }
    overrides[spaceId] = themeId
  }

  return {
    accountThemeId: input.accountThemeId,
    mode: input.mode,
    surfaceStyles,
    spaceOverrides: overrides,
  }
}

function validateSpaceId(spaceId: string) {
  if (typeof spaceId !== "string" || !spaceId.trim() || spaceId.length > 128) {
    throw new TypeError("Space IDs must be between 1 and 128 characters.")
  }
}

export function ThemeProvider({
  children,
  defaultPreferences = DEFAULT_THEME_PREFERENCES,
  value,
  onChange,
  className,
}: ThemeProviderProps) {
  const [internalPreferences, setInternalPreferences] = useState(() =>
    assertPreferences(defaultPreferences),
  )
  const preferences = useMemo(
    () => assertPreferences(value ?? internalPreferences),
    [internalPreferences, value],
  )
  if (value !== undefined && !onChange) {
    throw new TypeError("A controlled ThemeProvider requires an onChange callback.")
  }
  const themeVariables = useMemo(
    () =>
      getThemeVariables(
        preferences.accountThemeId,
        preferences.mode,
        preferences.surfaceStyles[preferences.mode],
      ),
    [
      preferences.accountThemeId,
      preferences.mode,
      preferences.surfaceStyles,
    ],
  )
  const restoreGlobals = useRef<(() => void) | null>(null)

  const commit = useCallback(
    (next: ThemePreferences) => {
      const validated = assertPreferences(next)
      if (value === undefined) setInternalPreferences(validated)
      onChange?.(validated)
    },
    [onChange, value],
  )

  const setAccountTheme = useCallback(
    (themeId: ThemeId, surfaceStyle?: SurfaceStyleId) => {
      if (!isThemeId(themeId)) throw new TypeError(`Unknown theme "${themeId}".`)
      if (surfaceStyle !== undefined && !isSurfaceStyleId(surfaceStyle)) {
        throw new TypeError(`Unknown surface style "${String(surfaceStyle)}".`)
      }
      commit({
        ...preferences,
        accountThemeId: themeId,
        surfaceStyles:
          surfaceStyle === undefined
            ? preferences.surfaceStyles
            : { ...preferences.surfaceStyles, [preferences.mode]: surfaceStyle },
      })
    },
    [commit, preferences],
  )

  const setMode = useCallback(
    (mode: ThemeMode) => {
      if (!isThemeMode(mode)) throw new TypeError(`Unknown theme mode "${mode}".`)
      commit({ ...preferences, mode })
    },
    [commit, preferences],
  )

  const setSurfaceStyle = useCallback(
    (surfaceStyle: SurfaceStyleId) => {
      if (!isSurfaceStyleId(surfaceStyle)) {
        throw new TypeError(`Unknown surface style "${String(surfaceStyle)}".`)
      }
      commit({
        ...preferences,
        surfaceStyles: {
          ...preferences.surfaceStyles,
          [preferences.mode]: surfaceStyle,
        },
      })
    },
    [commit, preferences],
  )

  const setSpaceThemeOverride = useCallback(
    (spaceId: string, themeId: ThemeId | null) => {
      validateSpaceId(spaceId)
      if (themeId !== null && !isThemeId(themeId)) {
        throw new TypeError(`Unknown theme "${String(themeId)}".`)
      }

      const overrides = Object.assign(
        Object.create(null),
        preferences.spaceOverrides,
      ) as Record<string, ThemeId>
      if (themeId === null) delete overrides[spaceId]
      else overrides[spaceId] = themeId

      commit({ ...preferences, spaceOverrides: overrides })
    },
    [commit, preferences],
  )

  const getThemeForSpace = useCallback(
    (spaceId: string) => {
      validateSpaceId(spaceId)
      return Object.hasOwn(preferences.spaceOverrides, spaceId)
        ? preferences.spaceOverrides[spaceId]
        : preferences.accountThemeId
    },
    [preferences],
  )

  const getThemeStyleForSpace = useCallback(
    (spaceId: string) =>
      getThemeVariables(
        getThemeForSpace(spaceId),
        preferences.mode,
        preferences.surfaceStyles[preferences.mode],
      ),
    [getThemeForSpace, preferences.mode, preferences.surfaceStyles],
  )

  const contextValue = useMemo(
    () => ({
      preferences,
      setAccountTheme,
      setMode,
      setSurfaceStyle,
      setSpaceThemeOverride,
      getThemeForSpace,
      getThemeStyleForSpace,
    }),
    [
      preferences,
      setAccountTheme,
      setMode,
      setSurfaceStyle,
      setSpaceThemeOverride,
      getThemeForSpace,
      getThemeStyleForSpace,
    ],
  )

  useLayoutEffect(() => {
    if (typeof document === "undefined") return
    const root = document.documentElement
    const variableNames = Object.keys(themeVariables)
    const previousVariables = new Map(
      variableNames.map((name) => [name, root.style.getPropertyValue(name)]),
    )
    const wasDark = root.classList.contains("dark")
    const previousColorScheme = root.style.colorScheme
    const previousTheme = root.getAttribute("data-askolo-theme")
    const previousSurfaceStyle = root.getAttribute("data-askolo-surface-style")

    restoreGlobals.current = () => {
      root.classList.toggle("dark", wasDark)
      root.style.colorScheme = previousColorScheme
      if (previousTheme === null) root.removeAttribute("data-askolo-theme")
      else root.setAttribute("data-askolo-theme", previousTheme)
      if (previousSurfaceStyle === null) {
        root.removeAttribute("data-askolo-surface-style")
      } else {
        root.setAttribute("data-askolo-surface-style", previousSurfaceStyle)
      }
      for (const [name, previousValue] of previousVariables) {
        if (previousValue) root.style.setProperty(name, previousValue)
        else root.style.removeProperty(name)
      }
    }

    return () => restoreGlobals.current?.()
  }, [])

  useLayoutEffect(() => {
    if (typeof document === "undefined") return
    const root = document.documentElement
    root.classList.toggle("dark", preferences.mode === "dark")
    root.style.colorScheme = preferences.mode
    root.dataset.askoloTheme = preferences.accountThemeId
    root.dataset.askoloSurfaceStyle = preferences.surfaceStyles[preferences.mode]
    for (const [name, channelValue] of Object.entries(themeVariables)) {
      root.style.setProperty(name, channelValue)
    }
  }, [
    preferences.accountThemeId,
    preferences.mode,
    preferences.surfaceStyles,
    themeVariables,
  ])

  const wrapperStyle: CSSProperties = {
    ...themeVariables,
    colorScheme: preferences.mode,
  }

  return (
    <AskoloThemeContext.Provider value={contextValue}>
      <div
        className={cn("min-h-screen bg-background text-foreground", className)}
        data-askolo-theme={preferences.accountThemeId}
        data-askolo-surface-style={preferences.surfaceStyles[preferences.mode]}
        style={wrapperStyle}
      >
        {children}
      </div>
    </AskoloThemeContext.Provider>
  )
}

export function useAskoloTheme(): AskoloThemeContextValue {
  const context = useContext(AskoloThemeContext)
  if (!context) {
    throw new Error("useAskoloTheme must be used within a ThemeProvider.")
  }
  return context
}

interface ThemeScopeProps {
  spaceId: string
  children: ReactNode
  className?: string
  style?: CSSProperties
}

/** Apply the account theme or the optional override for one space subtree. */
export function ThemeScope({
  spaceId,
  children,
  className,
  style,
}: ThemeScopeProps) {
  const { getThemeForSpace, preferences } = useAskoloTheme()
  const themeId = getThemeForSpace(spaceId)
  const surfaceStyle = preferences.surfaceStyles[preferences.mode]
  const variables = getThemeVariables(themeId, preferences.mode, surfaceStyle)

  return (
    <div
      className={className}
      data-askolo-space={spaceId}
      data-askolo-theme={themeId}
      data-askolo-surface-style={surfaceStyle}
      style={{ ...variables, ...style }}
    >
      {children}
    </div>
  )
}