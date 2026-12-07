// The place-lead form's check, in the website's words (src/features/site/PlaceLeadForm.tsx). Pure, tested in lead.test.ts.
export function missingLead(name: string, email: string): string | null {
  const miss = [!name.trim() && 'your name', !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email.trim()) && 'a valid email address'].filter(Boolean);
  return miss.length ? `Still needed: ${miss.join(', ')}.` : null;
}
