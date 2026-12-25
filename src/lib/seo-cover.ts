// What a "service in a place" page says about cover when the run belongs to another area. The website and the app both read this.
type Cover = { place: { name: string } | null; area: { name: string; part?: boolean } };
const other = (p: Cover): string | null => (p.place && p.place.name !== p.area.name ? p.place.name : null);
export const coverLine = (p: Cover): string | null => {
  const name = other(p); if (!name) return null;
  return p.area.part ? `In ${name}, our runs go out in ${p.area.name} today. Ask us about another part of ${name}.` : `${name} is covered by our ${p.area.name} run.`;
};
export const coverQuestion = (p: Cover): Array<{ question: string; answer: string }> => {
  const name = other(p); if (!name || !p.area.part) return [];
  return [{ question: `Do you deliver in all of ${name}?`, answer: `Our runs in ${name} go out in ${p.area.name} today. Tell us which part of ${name} you want on the request form, and a person writes back.` }];
};
