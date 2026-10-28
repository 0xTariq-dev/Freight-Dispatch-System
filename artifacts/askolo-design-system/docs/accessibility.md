# Accessibility and keyboard behavior

This guide defines reusable design-system expectations for web consumers. Use
WCAG 2.2 AA as the implementation target, but do not treat this guide or the
style-guide preview as a conformance claim. Audit the consuming product's full
flows with keyboard and assistive technology before release.

## Keyboard and focus

- Use native buttons, links, form controls, and headings for their intended
  actions. Keep one visible, predictable tab order; do not reorder DOM content
  only to mirror a visual layout.
- Keep a visible `:focus-visible` indicator on interactive controls. A selected
  item in a command list must have a non-color cue as well as a background.
- Provide a skip-to-main link before repeated navigation. After client-side
  navigation, move focus to the new page heading so keyboard and screen-reader
  users know that the view changed.
- Dialogs and sheets need an accessible title, a useful description where
  needed, keyboard containment, Escape behavior, a named close control, and
  focus restoration to the invoking control.
- Respect `prefers-reduced-motion` for dialogs, sheets, and other motion that
  communicates state. Do not rely on an animation to explain a state change.

## Command surfaces and shortcuts

The package provides the `Command` primitives and `CommandDialog` presentation.
The command input has a default accessible name and can be relabeled by the
consumer. `CommandDialog` provides a default title and description; pass
localized or product-specific `title` and `description` values when composing
it. Provide its `trigger` element to get standard focus restoration on close.
When an app-wide shortcut opens the dialog from elsewhere, use
`onCloseAutoFocus` to return focus to the invoking control. Arrow keys move
through enabled results, Enter activates the selected result, and Escape closes
the dialog.

Shortcut registration belongs to the consuming app because it owns actions,
preferences, and platform behavior. A product shortcut must:

- Be customizable and disableable in app preferences.
- Use Ctrl on Windows/Linux and Command on macOS only where the browser does not
  reserve the combination. Never intercept browser/OS shortcuts that should
  retain their native behavior.
- Check that the binding is enabled and the command surface can open before
  calling `preventDefault()`. Ignore composition events and modified variants
  that are not part of the configured binding.
- Keep an always-visible button or menu action as a keyboard alternative; do
  not make a shortcut the only way to reach a command surface.
- Show the active binding in the UI and use `aria-keyshortcuts` on the control
  where the shortcut invokes it. `aria-keyshortcuts` only communicates a
  binding; it does not register or implement the key event.

The design-system preview demonstrates a button-opened command dialog only. It
does not register an app-wide Ctrl/Cmd+K listener or persist shortcut settings.

## Names and state

- Give each input a persistent label or accessible name; placeholder text alone
  is not a label.
- Give icon-only buttons accessible names and mark decorative icons as hidden
  from assistive technology.
- Use `aria-expanded`, `aria-current`, `aria-selected`, and dialog names only
  when their corresponding state and relationships are real.
- Announce asynchronous results or action outcomes with a suitable live region
  instead of relying on color or focus changes alone.

## Evidence for changed flows

The design-system browser tests cover keyboard navigation, command selection,
Escape and focus restoration, skip navigation, reduced motion, and responsive
layouts. For each consuming product, also:

1. Test the updated flow using only Tab, Shift+Tab, Enter, Space, arrow keys,
   and Escape as appropriate.
2. Check accessible names, focus order, and announcements with a screen reader.
3. Run WAVE and Lighthouse on affected public routes. Target Lighthouse
   accessibility score 90+ where applicable and record the findings.
4. Treat automated checks as evidence for the tested surfaces, not proof of
   full WCAG 2.2 AA conformance.