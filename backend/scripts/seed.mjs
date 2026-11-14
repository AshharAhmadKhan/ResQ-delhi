#!/usr/bin/env node
/**
 * ResQ Database Seed Script
 * 
 * Idempotent seeding of hospitals and departments.
 * Usage:
 *   node scripts/seed.mjs [--demo]
 * 
 * --demo: Add demo availability data (source_type='demo') for local testing
 */

import { execSync } from 'child_process';

// Parse command line arguments
const args = process.argv.slice(2);
const isDemoMode = args.includes('--demo');

console.log('🌱 ResQ Database Seed Script');
console.log(`Mode: ${isDemoMode ? 'WITH DEMO DATA' : 'Production (no demo data)'}\n`);

/**
 * Execute a SQL command against the local D1 database
 */
function executeSQL(sql, description) {
  try {
    console.log(`📝 ${description}...`);
    const escapedSQL = sql.replace(/"/g, '\\"').replace(/\n/g, ' ');
    const result = execSync(
      `npx wrangler d1 execute resq --local --command "${escapedSQL}"`,
      { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }
    );
    console.log(`   ✅ Done\n`);
    return result;
  } catch (error) {
    console.error(`   ❌ Error: ${error.message}\n`);
    throw error;
  }
}

/**
 * Get count from a table
 */
function getCount(table) {
  try {
    const result = execSync(
      `npx wrangler d1 execute resq --local --command "SELECT COUNT(*) as count FROM ${table};"`,
      { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }
    );
    // Extract count from wrangler output (it's in a table format)
    const match = result.match(/│\s*(\d+)\s*│/);
    return match ? parseInt(match[1], 10) : 0;
  } catch (error) {
    return 0;
  }
}

// =============================================================================
// DEPARTMENTS
// =============================================================================

const departments = [
  { name: 'General Medicine', slug: 'general-medicine' },
  { name: 'Surgery', slug: 'surgery' },
  { name: 'Paediatrics', slug: 'paediatrics' },
  { name: 'Orthopaedics', slug: 'orthopaedics' },
  { name: 'ENT', slug: 'ent' },
  { name: 'Dermatology', slug: 'dermatology' },
  { name: 'Gynaecology', slug: 'gynaecology' },
  { name: 'Ophthalmology', slug: 'ophthalmology' }
];

console.log('📋 Seeding Departments...');
for (const dept of departments) {
  const sql = `
    INSERT OR IGNORE INTO departments (name, slug)
    VALUES ('${dept.name}', '${dept.slug}');
  `;
  executeSQL(sql, `Insert ${dept.name}`);
}

// =============================================================================
// HOSPITALS
// =============================================================================

const hospitals = [
  // Delhi Government Hospitals (30)
  { name: 'Acharya Shree Bhikshu Hospital (ASBH)', short_name: 'ASBH', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Ambedkar Nagar Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Aruna Asaf Ali Govt. Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Attar Sain Jain Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Ayurvedic and Unani Tibbia College and Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'ayush' },
  { name: 'B R Sur Homeopathic Medical College and Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'homeopathy' },
  { name: 'Babu Jagjivan Ram Memorial Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Bhagwan Mahavir Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Burari Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Deen Dayal Upadhyay Hospital', short_name: 'DDU Hospital', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Deep Chand Bandhu Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Dr. Baba Saheb Ambedkar Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Dr. Hedgewar Arogya Sansthan', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Dr. N.C. Joshi Memorial Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'G.B. Pant Hospital (GIPMER)', short_name: 'GB Pant', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Guru Govind Singh Govt. Hospital', short_name: 'GGS Hospital', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Guru Nanak Eye Center', short_name: 'GNEC', category: 'delhi_govt', specialty_type: 'eye' },
  { name: 'Guru Teg Bahadur Hospital', short_name: 'GTB Hospital', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Indira Gandhi Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Jag Pravesh Chandra Hospital', short_name: 'JPC Hospital', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Lal Bahadur Shastri Hospital', short_name: 'LBS Hospital', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Lok Nayak Hospital (LNJP)', short_name: 'LNJP', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Maharishi Valmiki Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Nehru Homeopathic Medical College and Hospital', short_name: null, category: 'delhi_govt', specialty_type: 'homeopathy' },
  { name: 'Pt. Madan Mohan Malviya Hospital', short_name: 'MMM Hospital', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Rao Tula Ram Memorial Hospital', short_name: 'RTR Hospital', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Sanjay Gandhi Memorial Hospital', short_name: 'SGM Hospital', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Sardar Vallabh Bhai Patel Hospital', short_name: 'SVB Patel Hospital', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Satyawadi Raja Harish Chandra Hospital', short_name: 'SRHC Hospital', category: 'delhi_govt', specialty_type: 'general' },
  { name: 'Shri Dada Dev Matri Avum Shishu Chikitsalaya', short_name: null, category: 'delhi_govt', specialty_type: 'maternity_child' },
  
  // Society/Autonomous (8)
  { name: 'Chacha Nehru Bal Chikitsalaya', short_name: 'CNBC', category: 'society_autonomous', specialty_type: 'maternity_child' },
  { name: 'Chaudhary Brahm Prakash Ayurved Charak Sansthan', short_name: 'CBP Ayurved', category: 'society_autonomous', specialty_type: 'ayush' },
  { name: 'Delhi State Cancer Institute', short_name: 'DSCI', category: 'society_autonomous', specialty_type: 'cancer' },
  { name: 'IHBAS', short_name: 'IHBAS', category: 'society_autonomous', specialty_type: 'mental_health' },
  { name: 'ILBS', short_name: 'ILBS', category: 'society_autonomous', specialty_type: 'liver' },
  { name: 'Janakpuri Super Speciality Hospital', short_name: 'Janakpuri SSH', category: 'society_autonomous', specialty_type: 'super_speciality' },
  { name: 'Maulana Azad Institute of Dental Sciences (MAIDS)', short_name: 'MAIDS', category: 'society_autonomous', specialty_type: 'dental' },
  { name: 'Rajiv Gandhi Super Speciality Hospital', short_name: 'RGSSH', category: 'society_autonomous', specialty_type: 'super_speciality' },
  
  // Central Government (3)
  { name: 'AIIMS', short_name: 'AIIMS', category: 'central_govt', specialty_type: 'super_speciality' },
  { name: 'VMMC & Safdarjung Hospital', short_name: 'Safdarjung', category: 'central_govt', specialty_type: 'general' },
  { name: 'Dr. Ram Manohar Lohia Hospital', short_name: 'RML Hospital', category: 'central_govt', specialty_type: 'general' }
];

console.log('\n🏥 Seeding Hospitals...');
for (const hospital of hospitals) {
  const shortNameValue = hospital.short_name ? `'${hospital.short_name}'` : 'NULL';
  const sql = `
    INSERT OR IGNORE INTO hospitals (name, short_name, category, specialty_type)
    VALUES ('${hospital.name}', ${shortNameValue}, '${hospital.category}', '${hospital.specialty_type}');
  `;
  executeSQL(sql, `Insert ${hospital.name}`);
}

// =============================================================================
// DEMO AVAILABILITY DATA (optional)
// =============================================================================

if (isDemoMode) {
  console.log('\n🎭 Seeding DEMO Availability Data...');
  console.log('⚠️  This is DEMO data - source_type=\'demo\' - for local testing only!\n');
  
  // Specific hospital IDs for demo data
  const demoHospitals = [
    { id: 1, name: 'Acharya Shree Bhikshu Hospital (ASBH)' },
    { id: 18, name: 'Guru Teg Bahadur Hospital' },
    { id: 22, name: 'Lok Nayak Hospital (LNJP)' },
    { id: 39, name: 'AIIMS' },
    { id: 40, name: 'VMMC & Safdarjung Hospital' }
  ];
  
  const resourceTypes = ['general_bed', 'icu_bed', 'ventilator'];
  
  // Create demo availability for these 5 hospitals
  for (let i = 0; i < demoHospitals.length; i++) {
    const hospital = demoHospitals[i];
    const hospitalId = hospital.id;
    const hospitalName = hospital.name;
    
    for (const resourceType of resourceTypes) {
      // Generate some realistic-looking demo numbers
      const total = resourceType === 'general_bed' ? 200 + (i * 50) : 
                    resourceType === 'icu_bed' ? 20 + (i * 5) : 
                    10 + (i * 2);
      const occupied = Math.floor(total * (0.6 + Math.random() * 0.3)); // 60-90% occupancy
      const vacant = total - occupied;
      
      // Demo data with timestamp from 2-12 hours ago for variety
      const hoursAgo = 2 + (i * 2);
      const reportedAt = new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();
      
      const sql = `
        INSERT INTO availability_records 
          (hospital_id, resource_type, report_status, total, occupied, vacant, 
           verification, source_type, source_url, reported_at, note)
        VALUES 
          (${hospitalId}, '${resourceType}', 'reported', ${total}, ${occupied}, ${vacant},
           'unverified', 'demo', 'https://demo.example.com', '${reportedAt}', 
           'DEMO DATA - For local testing only');
      `;
      executeSQL(sql, `Demo ${resourceType} for ${hospitalName}`);
    }
  }
}

// =============================================================================
// SUMMARY
// =============================================================================

console.log('\n📊 Seed Summary:');
console.log('================');

const deptCount = getCount('departments');
const hospitalCount = getCount('hospitals');
const availCount = getCount('availability_records');

console.log(`Departments:           ${deptCount}`);
console.log(`Hospitals:             ${hospitalCount}`);
console.log(`Availability Records:  ${availCount}${isDemoMode ? ' (includes demo data)' : ''}`);

console.log('\n✅ Seeding complete!\n');

if (isDemoMode) {
  console.log('⚠️  Remember: Demo data has source_type=\'demo\' and should be filtered out in production.');
  console.log('   Set ALLOW_DEMO_DATA=false in production environment.\n');
}
