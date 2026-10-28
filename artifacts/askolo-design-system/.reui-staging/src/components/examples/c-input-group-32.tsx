import { useState } from "react"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "#components/reui/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#components/reui/ui/dropdown-menu"
import { Field } from "#components/reui/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "#components/reui/ui/input-group"
import { ChevronDownIcon } from "lucide-react"

const roles = ["Admin", "Member", "Viewer"]

export function Pattern() {
  const [role, setRole] = useState("Admin")

  return (
    <Field className="max-w-xs">
      <InputGroup>
        <InputGroupAddon className="pr-1">
          <Avatar className="size-5">
            <AvatarImage src="https://github.com/shadcn.png" alt="Avatar" />
            <AvatarFallback>LR</AvatarFallback>
          </Avatar>
        </InputGroupAddon>

        <InputGroupInput defaultValue="@shadcn" className="pl-1!" />

        <InputGroupAddon align="inline-end">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <InputGroupButton variant="ghost" className="h-7 text-xs" />
              }
            >
              {role}
              <ChevronDownIcon className="size-3.5 opacity-60" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-32">
              {roles.map((r) => (
                <DropdownMenuItem key={r} onClick={() => setRole(r)}>
                  {r}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  )
}