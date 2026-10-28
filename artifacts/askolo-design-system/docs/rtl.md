# Right-to-left web UI guidance

The consuming app owns the active locale, persistence, and document language and
direction. Set `lang` and `dir` together on the document root from the app's
locale state. The design system does not store locale preferences or provide
translation catalogs.

```tsx
function applyDocumentLocale(language: string, direction: "ltr" | "rtl") {
  const root = document.documentElement
  root.lang = language
  root.dir = direction
}
```

Apply the root attributes before painting the selected language when possible.
When a user changes language, update the attributes without remounting the
current view so keyboard focus and in-progress UI state remain intact.

## Layout conventions

- Prefer logical CSS and Tailwind properties: `ps`/`pe`, `ms`/`me`,
  `start`/`end`, `text-start`/`text-end`, and inline-start/inline-end borders.
- Keep semantic content order stable. Do not reverse component arrays or
  keyboard tab order to make a layout look mirrored.
- Mirror only directional icons, such as back/forward chevrons. Do not mirror
  neutral icons such as clocks, calendars, or menu symbols.
- Use `dir="auto"` for unknown user-authored text. Use `<bdi>` to isolate
  embedded values whose direction differs from the surrounding sentence.
- Mark embedded English values such as email addresses, URLs, and identifiers
  with `lang="en"` and `dir="ltr"` when their direction must remain stable.
- Keep overlays and portal content under the document root so they inherit the
  active direction. Avoid setting a fixed direction on reusable components
  unless the content itself requires it.

## Preview and testing

The design-system style guide has an English/LTR and Arabic/RTL preview toggle.
It changes only the preview document's `lang` and `dir`; it does not translate
the guide's copy or persist a preference. Use it to check logical alignment,
directional icons, menus, focus retention, and mixed-direction specimens.

The RTL sample in the Layout foundation is illustrative content for layout and
bidirectional text checks. It is not a product translation.