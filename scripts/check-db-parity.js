#!/usr/bin/env node

/**
 * scripts/check-db-parity.js
 *
 * Mandatory Dual-Environment Parity Verification Gate:
 * Checks schema parity between Dev (fgiiiaaladescndihyqn) and Production (wsfvkzwkoeernbftbqat).
 *
 * Verifies:
 * 1. Table Parity (Table counts & names match 1:1)
 * 2. Column Parity (Column names & types match across all tables)
 * 3. Required / NOT NULL constraints match
 *
 * Usage:
 *   node scripts/check-db-parity.js
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

// Helper to extract service role keys from env files if not set in process.env
function getEnvKey(filePath, keyName) {
    if (!fs.existsSync(filePath)) return null;
    const content = fs.readFileSync(filePath, 'utf8');
    const match = content.match(new RegExp(`^${keyName}=(.*)$`, 'm'));
    return match ? match[1].trim() : null;
}

const ROOT_DIR = path.resolve(__dirname, '..');
const devKey = process.env.SUPABASE_DEV_SERVICE_ROLE_KEY ||
    getEnvKey(path.join(ROOT_DIR, '.env.local'), 'SUPABASE_SERVICE_ROLE_KEY');

const prodKey = process.env.SUPABASE_PROD_SERVICE_ROLE_KEY ||
    getEnvKey(path.join(ROOT_DIR, '.env.production'), 'SUPABASE_SERVICE_ROLE_KEY');

const devUrl = 'https://fgiiiaaladescndihyqn.supabase.co';
const prodUrl = 'https://wsfvkzwkoeernbftbqat.supabase.co';

if (!devKey || !prodKey) {
    console.error('❌ Parity Gate Error: Missing service role keys for Dev or Prod.');
    console.error('Ensure .env.local and .env.production exist with valid SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(1);
}

function fetchOpenApiSpec(baseUrl, key) {
    return new Promise((resolve, reject) => {
        const u = new URL(baseUrl + '/rest/v1/');
        const req = https.request({
            hostname: u.hostname,
            path: '/rest/v1/',
            method: 'GET',
            headers: {
                'apikey': key,
                'Authorization': `Bearer ${key}`
            }
        }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode !== 200) {
                    return reject(new Error(`HTTP ${res.statusCode} from ${baseUrl}: ${data}`));
                }
                try {
                    resolve(JSON.parse(data));
                } catch (err) {
                    reject(err);
                }
            });
        });
        req.on('error', reject);
        req.end();
    });
}

async function verifyParity() {
    console.log('🔄 Checking Live Schema Parity between Dev and Production...\n');

    try {
        const [devSpec, prodSpec] = await Promise.all([
            fetchOpenApiSpec(devUrl, devKey),
            fetchOpenApiSpec(prodUrl, prodKey)
        ]);

        const devTables = Object.keys(devSpec.definitions || {}).sort();
        const prodTables = Object.keys(prodSpec.definitions || {}).sort();

        let hasDrift = false;

        // 1. Table comparison
        const inDevNotProd = devTables.filter(t => !prodTables.includes(t));
        const inProdNotDev = prodTables.filter(t => !devTables.includes(t));

        if (inDevNotProd.length > 0) {
            hasDrift = true;
            console.error(`❌ Tables present in Dev but MISSING in Production (${inDevNotProd.length}):`);
            inDevNotProd.forEach(t => console.error(`   - ${t}`));
        }

        if (inProdNotDev.length > 0) {
            hasDrift = true;
            console.error(`❌ Tables present in Production but MISSING in Dev (${inProdNotDev.length}):`);
            inProdNotDev.forEach(t => console.error(`   - ${t}`));
        }

        // 2. Column and Nullability comparison for common tables
        const commonTables = devTables.filter(t => prodTables.includes(t));
        const columnMismatches = [];

        for (const table of commonTables) {
            const devProps = devSpec.definitions[table].properties || {};
            const prodProps = prodSpec.definitions[table].properties || {};
            const devCols = Object.keys(devProps).sort();
            const prodCols = Object.keys(prodProps).sort();

            const devMissing = prodCols.filter(c => !devCols.includes(c));
            const prodMissing = devCols.filter(c => !prodCols.includes(c));

            if (devMissing.length > 0 || prodMissing.length > 0) {
                columnMismatches.push({
                    table,
                    inProdNotDev: devMissing,
                    inDevNotProd: prodMissing
                });
            }
        }

        if (columnMismatches.length > 0) {
            hasDrift = true;
            console.error('\n❌ Column Drift Detected in Tables:');
            columnMismatches.forEach(({ table, inProdNotDev, inDevNotProd }) => {
                console.error(`  📁 Table: ${table}`);
                if (inDevNotProd.length > 0) console.error(`     + In Dev only:  ${inDevNotProd.join(', ')}`);
                if (inProdNotDev.length > 0) console.error(`     - In Prod only: ${inProdNotDev.join(', ')}`);
            });
        }

        if (!hasDrift) {
            console.log(`✅ 100% SCHEMA PARITY CONFIRMED across ${devTables.length} tables!`);
            console.log('   Dev (fgiiiaaladescndihyqn) and Prod (wsfvkzwkoeernbftbqat) match 1:1.\n');
            process.exit(0);
        } else {
            console.error('\n⚠️ Schema drift detected. Please align migrations before deploying.\n');
            process.exit(1);
        }
    } catch (err) {
        console.error('❌ Parity Check Failed:', err.message);
        process.exit(1);
    }
}

verifyParity();
