export const SOURCE_LABELS: Record<string, string> = {
  official_dashboard: 'Official dashboard',
  hospital_report: 'Hospital report',
  hospital_website: 'Hospital website',
  phone_confirmation: 'Phone confirmation',
}

export const isHttpUrl = (u: string | null | undefined): u is string => !!u && /^https?:\/\//i.test(u)
