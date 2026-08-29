const { chromium } = require('playwright');
const path = require('path');

async function run() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });

  const artifactDir = '/Users/apple/.gemini/antigravity-ide/brain/0bfb0970-d26b-40fb-8e4a-2ece87100fb4';

  try {
    console.log('Navigating to landing page...');
    await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 15000 });
    await page.screenshot({ path: path.join(artifactDir, 'test_evidence_landing.png'), fullPage: false });
    console.log('Saved landing page screenshot');
  } catch (err) {
    console.error('Error on landing page:', err.message);
  }

  try {
    console.log('Navigating to login page...');
    await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle', timeout: 15000 });
    await page.screenshot({ path: path.join(artifactDir, 'test_evidence_login.png'), fullPage: false });
    console.log('Saved login page screenshot');
  } catch (err) {
    console.error('Error on login page:', err.message);
  }

  try {
    console.log('Navigating to how it works page...');
    await page.goto('http://localhost:3000/how-it-works', { waitUntil: 'networkidle', timeout: 15000 });
    await page.screenshot({ path: path.join(artifactDir, 'test_evidence_how_it_works.png'), fullPage: false });
    console.log('Saved how it works page screenshot');
  } catch (err) {
    console.error('Error on how it works page:', err.message);
  }

  await browser.close();
  console.log('Done capturing screenshots.');
}

run().catch(console.error);
