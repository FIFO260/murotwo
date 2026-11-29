/** Pure so it's testable without mocking the clock — pass `new Date()` at the call site. */
export function getGreeting(date: Date): string {
  const hour = date.getHours();

  if (hour >= 5 && hour < 11) return "Dobré ráno";
  if (hour >= 11 && hour < 18) return "Dobrý deň";
  if (hour >= 18 && hour < 22) return "Dobrý večer";
  return "Dobrú noc";
}
