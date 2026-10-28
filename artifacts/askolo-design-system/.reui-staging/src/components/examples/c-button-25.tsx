import { Button } from "#components/reui/ui/button"
import { BellIcon } from "lucide-react"

export function Pattern() {
  return (
    <Button size="icon-sm" variant="ghost" aria-label="Notifications">
      <BellIcon aria-hidden="true" />
    </Button>
  )
}