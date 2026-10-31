import type { DeliveryStatus } from "@workspace/api-client-react"

export type DeliveryStatusLocale = "ar" | "en"

export const deliveryStatusLabels: Record<
  DeliveryStatus,
  Record<DeliveryStatusLocale, string>
> = {
  pending: { ar: "قيد الانتظار", en: "Pending" },
  in_transit: { ar: "في الطريق", en: "In transit" },
  delivered: { ar: "تم التسليم", en: "Delivered" },
  cancelled: { ar: "ملغاة", en: "Cancelled" },
}

export function getDeliveryStatusName(
  status: DeliveryStatus,
  locale: DeliveryStatusLocale,
): string {
  return deliveryStatusLabels[status][locale]
}

export function getDeliveryStatusNames(
  locale: DeliveryStatusLocale,
): Record<DeliveryStatus, string> {
  return {
    pending: getDeliveryStatusName("pending", locale),
    in_transit: getDeliveryStatusName("in_transit", locale),
    delivered: getDeliveryStatusName("delivered", locale),
    cancelled: getDeliveryStatusName("cancelled", locale),
  }
}
