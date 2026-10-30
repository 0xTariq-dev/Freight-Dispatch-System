import type { LucideIcon } from "lucide-react"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/reui/ui/breadcrumb"
import { ChevronLeftIcon, ChevronRightIcon, HouseIcon } from "lucide-react"
import { Link } from "wouter"

type C5BreadcrumbProps = {
  rootLabel: string
  currentLabel: string
  currentIcon: LucideIcon
  direction: "rtl" | "ltr"
}

export function C5Breadcrumb({
  rootLabel,
  currentLabel,
  currentIcon: CurrentIcon,
  direction,
}: C5BreadcrumbProps) {
  const SeparatorIcon = direction === "rtl" ? ChevronLeftIcon : ChevronRightIcon
  return (
    <Breadcrumb aria-label={rootLabel} className="crumb">
      <BreadcrumbList dir={direction} className="crumb-list">
        <BreadcrumbItem>
          <BreadcrumbLink asChild className="crumb-link">
            <Link href="/">
            <HouseIcon className="size-4" />
              {rootLabel}
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator><SeparatorIcon aria-hidden="true" /></BreadcrumbSeparator>
        <BreadcrumbItem aria-current="page">
          <BreadcrumbPage className="crumb-page">
            <CurrentIcon className="size-4" aria-hidden="true" />
            {currentLabel}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}