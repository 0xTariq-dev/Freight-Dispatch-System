import type { LucideIcon } from "lucide-react"
import { Fragment } from "react"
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

export type BreadcrumbSegment = {
  label: string
  href?: string
  icon?: LucideIcon
}

type C5BreadcrumbProps = {
  rootLabel: string
  segments: BreadcrumbSegment[]
  direction: "rtl" | "ltr"
}

export function C5Breadcrumb({
  rootLabel,
  segments,
  direction,
}: C5BreadcrumbProps) {
  const SeparatorIcon = direction === "rtl" ? ChevronLeftIcon : ChevronRightIcon
  return (
    <Breadcrumb aria-label={direction === "rtl" ? "مسار التنقل" : "Breadcrumb"} className="crumb">
      <BreadcrumbList dir={direction} className="crumb-list">
        <BreadcrumbItem>
          <BreadcrumbLink asChild className="crumb-link">
            <Link href="/">
              <HouseIcon className="size-4" aria-hidden="true" />
              {rootLabel}
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        {segments.map((segment, index) => {
          const isCurrent = index === segments.length - 1
          const SegmentIcon = segment.icon
          return (
            <Fragment key={`${segment.href ?? "current"}-${segment.label}-${index}`}>
              <BreadcrumbSeparator>
                <SeparatorIcon aria-hidden="true" />
              </BreadcrumbSeparator>
              <BreadcrumbItem>
                {isCurrent || !segment.href ? (
                  <BreadcrumbPage className="crumb-page">
                    {SegmentIcon && <SegmentIcon className="size-4" aria-hidden="true" />}
                    <span>{segment.label}</span>
                  </BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild className="crumb-link">
                    <Link href={segment.href}>
                      {SegmentIcon && <SegmentIcon className="size-4" aria-hidden="true" />}
                      {segment.label}
                    </Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}