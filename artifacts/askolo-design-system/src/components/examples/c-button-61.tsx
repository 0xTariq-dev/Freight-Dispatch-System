import { useState } from "react"

import { cn } from "cn"
import { Button } from "#components/reui/ui/button"
import { SunIcon, MoonIcon } from "lucide-react"

export function Pattern() {
  const [theme, setTheme] = useState<"light" | "dark">("light")

  return (
    <Button
      variant="outline"
      size="icon"
      onClick={() => setTheme(theme === "light" ? "dark" : "light")}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
    >
      <SunIcon className={cn(
                    "size-4 transition-all duration-300",
                    theme === "dark"
                      ? "scale-0 -rotate-90 opacity-0"
                      : "scale-100 rotate-0 opacity-100"
                  )} />
      <MoonIcon className={cn(
                    "absolute size-4 transition-all duration-300",
                    theme === "dark"
                      ? "scale-100 rotate-0 opacity-100"
                      : "scale-0 rotate-90 opacity-0"
                  )} />
      <span className="sr-only">Toggle theme</span>
    </Button>
  )
}