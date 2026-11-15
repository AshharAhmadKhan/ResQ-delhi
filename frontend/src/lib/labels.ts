export const CATEGORY_LABELS: Record<string, string> = {
  delhi_govt: 'Delhi Government',
  mcd_ndmc: 'MCD / NDMC',
  central_govt: 'Central Government',
  society_autonomous: 'Society / Autonomous',
}

export const SPECIALTY_LABELS: Record<string, string> = {
  general: 'General',
  ayush: 'AYUSH',
  homeopathy: 'Homeopathy',
  eye: 'Eye',
  maternity_child: 'Maternity and child',
  cancer: 'Cancer',
  mental_health: 'Mental health',
  dental: 'Dental',
  liver: 'Liver',
  super_speciality: 'Super speciality',
  other: 'Other',
}

export const FRESHNESS_LABELS: Record<string, string> = {
  fresh: 'Fresh (under 6 h)',
  aging: 'Aging (6 to 24 h)',
  stale: 'Stale (over 24 h)',
}

export const label = (map: Record<string, string>, key: string) => map[key] ?? key
