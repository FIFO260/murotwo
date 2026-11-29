const percentChangeFormatter = new Intl.NumberFormat("sk-SK", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

/** `changePercent` is a percentage number (e.g. 3.4 for 3.4 %), not a fraction. */
export function formatPercentChange(changePercent: number): string {
  return percentChangeFormatter.format(changePercent / 100);
}

const temperatureFormatter = new Intl.NumberFormat("sk-SK", {
  maximumFractionDigits: 0,
});

export function formatTemperatureC(celsius: number): string {
  return `${temperatureFormatter.format(celsius)} °C`;
}

const isoDateFormatter = new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "numeric", year: "numeric" });

/** `dateISO` is a plain "YYYY-MM-DD" calendar date — parsed as local y/m/d, never through Date.parse/UTC. */
export function formatIsoDate(dateISO: string): string {
  const [year, month, day] = dateISO.split("-").map(Number);
  return isoDateFormatter.format(new Date(year, month - 1, day));
}

const monthFormatter = new Intl.DateTimeFormat("sk-SK", { month: "long", year: "numeric" });

/** `monthISO` is a first-of-month "YYYY-MM-01" date. Intl doesn't capitalize sk-SK month names on its own. */
export function formatMonthLabel(monthISO: string): string {
  const [year, month] = monthISO.split("-").map(Number);
  const label = monthFormatter.format(new Date(year, month - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}


const megabyteFormatter = new Intl.NumberFormat("sk-SK", { maximumFractionDigits: 1 });

/** File sizes for people: "176 kB", "3,9 MB" (binary units, as the OS file dialog shows them). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} kB`;
  return `${megabyteFormatter.format(bytes / (1024 * 1024))} MB`;
}
