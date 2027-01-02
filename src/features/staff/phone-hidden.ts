/** A number this person may not read by itself (0214) comes as "Ends in 0142". The Call button works without it. */
export const phoneHidden = (phone: string | null | undefined): boolean => !!phone?.startsWith('Ends in ')
