import { test, expect } from '@playwright/test';

test.describe('Manual Interactive Walkthrough in Playwright', () => {
  test('Step-by-step visual test of Marketplace, Search Highlights, and Profile Modal', async ({ page }) => {
    // 1. Open Marketplace with a visual slow-down so you can follow along
    console.log('Navigating to Marketplace...');
    await page.goto('/app/marketplace');
    await page.waitForTimeout(2000);

    // 2. Locate and interact with the search bar
    const searchInput = page.locator('input[type="text"]').first();
    if (await searchInput.isVisible()) {
      console.log('Typing "Residential" in Search...');
      await searchInput.fill('Residential');
      await page.waitForTimeout(2000);

      // Clear and type "OSHA"
      console.log('Typing "OSHA" in Search...');
      await searchInput.fill('OSHA');
      await page.waitForTimeout(2000);

      // Clear search
      await searchInput.fill('');
      await page.waitForTimeout(1500);
    }

    // 3. Open the "Filter Results" drawer if present
    const filterBtn = page.getByRole('button', { name: /filter/i });
    if (await filterBtn.isVisible()) {
      console.log('Opening Filter Results drawer...');
      await filterBtn.click();
      await page.waitForTimeout(2000);

      // Close filters drawer
      const closeFiltersBtn = page.getByRole('button', { name: /close filters|show results/i }).last();
      if (await closeFiltersBtn.isVisible()) {
        await closeFiltersBtn.click();
        await page.waitForTimeout(1500);
      }
    }

    // 4. Find the first Worker Card and click "View Profile"
    const viewProfileBtn = page.getByRole('button', { name: /view profile/i }).first();
    if (await viewProfileBtn.isVisible()) {
      console.log('Clicking "View Profile" to open Worker Profile Modal...');
      await viewProfileBtn.click();
      await page.waitForTimeout(2500);

      // 5. Interact with tabs inside the modal (Credentials, Reviews)
      const credentialsTab = page.locator('button:has-text("Credentials"), [role="tab"]:has-text("Credentials")').first();
      if (await credentialsTab.isVisible()) {
        console.log('Switching to Credentials tab in modal...');
        await credentialsTab.click();
        await page.waitForTimeout(2000);
      }

      const rolesTab = page.locator('button:has-text("Roles"), [role="tab"]:has-text("Roles")').first();
      if (await rolesTab.isVisible()) {
        console.log('Switching back to Roles & Vetting tab...');
        await rolesTab.click();
        await page.waitForTimeout(2000);
      }

      // 6. Test Secondary Role Accordion Expansion
      const secondaryAccordion = page.locator('button:has-text("Division"), div:has-text("Secondary Roles") button').first();
      if (await secondaryAccordion.isVisible()) {
        console.log('Expanding Secondary Role accordion...');
        await secondaryAccordion.click();
        await page.waitForTimeout(2000);
      }

      // 7. Inspect Booking Rail (Right 40%)
      console.log('Inspecting Booking Rail and Calendar...');
      await page.waitForTimeout(3000);

      // Close modal
      const closeBtn = page.locator('button[aria-label="Close"], svg.lucide-x, button:has-text("✕")').first();
      if (await closeBtn.isVisible()) {
        console.log('Closing modal...');
        await closeBtn.click();
        await page.waitForTimeout(1500);
      }
    }

    console.log('Visual walkthrough completed successfully!');
  });
});
