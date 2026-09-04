const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('http://localhost:3000/app/profile?tab=Credentials');
  
  // wait for banner
  await page.waitForTimeout(2000);
  const addButtons = await page.$$('text="+ Add"');
  console.log("Add buttons found:", addButtons.length);
  
  if (addButtons.length > 0) {
      await addButtons[0].click();
      console.log("Clicked first Add button");
      await page.waitForTimeout(1000);
      const remaining = await page.$$('text="+ Add"');
      console.log("Remaining add buttons:", remaining.length);
  }
  
  await browser.close();
})();
