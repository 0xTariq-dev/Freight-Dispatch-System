# Theme provider and space overrides

Askolo themes combine a curated action palette with two coordinated surface
styles for both light and dark appearance. "Soft" keeps surfaces close to
neutral; "Tinted" gives the palette hue more presence. Blue Horizon with Soft
surfaces is the default. The token generator exports the complete presets as
hex colors for web and native consumers. Web components consume semantic CSS
variables, not preset-specific colors.

## Install the stylesheet

Import the shared stylesheet once near the application's entry point:

```tsx
import "@workspace/askolo-design-system/styles.css"
```

## Controlled account preferences

The provider can keep local state for a preview, or run in controlled mode so
the host app can persist the user's account preferences to its own backend.
Controlled mode requires both `value` and `onChange`; the design system does not
write to browser storage or make persistence assumptions.

```tsx
import { useState } from "react"
import {
  ThemeProvider,
  type ThemePreferences,
} from "@workspace/askolo-design-system/theme"

const initialPreferences: ThemePreferences = {
  accountThemeId: "blueHorizon",
  mode: "light",
  surfaceStyles: {
    light: "soft",
    dark: "soft",
  },
  spaceOverrides: {},
}

function App() {
  const [preferences, setPreferences] =
    useState<ThemePreferences>(initialPreferences)

  return (
    <ThemeProvider value={preferences} onChange={setPreferences}>
      <ProductRoutes />
    </ThemeProvider>
  )
}
```

Available theme IDs are exported as `THEME_IDS`; preset labels, descriptions,
action colors, and surface options are exported as `THEME_PRESETS`. The `mode`
is `light` or `dark`. `surfaceStyles.light` and `surfaceStyles.dark` each accept
`"soft"` or `"tinted"` and are remembered independently. Older preference
objects without `surfaceStyles` are normalized to Soft for both modes.

Changing the account palette updates all scopes that do not have an override.
Changing the surface style updates the selected style for the current mode.

## Space-level overrides

Wrap a space subtree in `ThemeScope`. If there is no matching entry in
`spaceOverrides`, that subtree inherits the account default. Setting an override
does not change the space's identity color or access rules.

```tsx
import {
  ThemeScope,
  useAskoloTheme,
} from "@workspace/askolo-design-system/theme"
import { Button } from
  "@workspace/askolo-design-system/components/reui/ui/button"

function FamilySpace() {
  const { setSpaceThemeOverride } = useAskoloTheme()

  return (
    <ThemeScope spaceId="family">
      <div className="mb-4 flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={() => setSpaceThemeOverride("family", "warmPaper")}
        >
          Use Warm Paper
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setSpaceThemeOverride("family", null)}
        >
          Use account default
        </Button>
      </div>
      <FamilySpaceContents />
    </ThemeScope>
  )
}
```

The consumer should persist the `ThemePreferences` value received by
`onChange`. `setSpaceThemeOverride(spaceId, null)` removes the override; passing
a theme ID stores it. Space IDs must be non-empty strings no longer than 128
characters.

## Portals and overlays

CSS variables inherit through a `ThemeScope` subtree. A portal rendered at the
document root does not inherit that subtree's override. For a portal or
overlay owned by a space, apply the provider's resolved variables to its
content:

```tsx
const { getThemeStyleForSpace } = useAskoloTheme()

<PopoverContent style={getThemeStyleForSpace("family")}>
  <FamilySpaceMenu />
</PopoverContent>
```

The provider applies the selected light/dark mode at the document root and
provides the account palette to its wrapper. Use one root `ThemeProvider` per
application and nested `ThemeScope` elements for spaces.

## Theme roles

Presets change primary, secondary, accent, focus-ring, chart, and sidebar
accent roles. Each palette also provides Soft and Tinted values for background,
border, card, popover, muted, input, and sidebar surfaces in both modes.
Foreground text, destructive/status roles, and space identity colors remain
shared. Use semantic role classes or CSS variables so changing a palette or
surface style does not require component-specific color overrides.