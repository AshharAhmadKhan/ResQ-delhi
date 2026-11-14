/**
 * Database utility functions
 */

type Bindings = {
  DB: D1Database;
  ALLOW_DEMO_DATA?: string;
};

/**
 * Check if demo data should be included based on environment variable
 */
export function shouldIncludeDemoData(env: Bindings): boolean {
  return env.ALLOW_DEMO_DATA === 'true';
}

/**
 * Get SQL filter clause for demo data
 * Returns a WHERE clause fragment to filter out demo data when appropriate
 */
export function getDemoDataFilter(env: Bindings, tableAlias?: string): string {
  const prefix = tableAlias ? `${tableAlias}.` : '';
  if (shouldIncludeDemoData(env)) {
    return ''; // No filter - include all data
  }
  return `${prefix}source_type != 'demo'`;
}
