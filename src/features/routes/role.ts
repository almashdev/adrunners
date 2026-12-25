/** The open delivery role on the central feed, or null: /deliver then sends people to the central careers page. */
export const deliveryRole = <T extends { title: string }>(roles: T[] | null): T | null => roles?.find((r) => /distribut|deliver|door hanger|flyer/i.test(r.title)) ?? null
