import { expect, test } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@civilhospital.local';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';

test.describe('Civil Hospital Smoke Tests', () => {
  test('login, view dashboard, create OPD, re-entry without increment, search, and list', async ({
    page,
  }) => {
    await page.goto(`${BASE_URL}/login`);
    await expect(page.getByText('Civil Hospital')).toBeVisible();

    await page.getByLabel('Email Address').fill(ADMIN_EMAIL);
    await page.getByLabel('Password').fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /Login to Dashboard/i }).click();

    await expect(page).toHaveURL(/\/home/);
    // Close optional welcome emergency modal
    const closeBtn = page.getByRole('button', { name: 'Close' });
    if (await closeBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await closeBtn.click();
    }

    await expect(page.getByText('Total Amount')).toBeVisible();

    // Navigate to OPD New Entry
    await page.getByRole('link', { name: /^OPD$/i }).click();
    await expect(page).toHaveURL(/\/opd\/new/);
    await page.getByLabel(/Patient's Name/i).fill('Smoke Test Patient');
    await page.getByLabel(/Age:/i).fill('29');
    await page.getByLabel(/Father\/Husband Name/i).fill('Smoke Father');
    await page.getByLabel(/Address:/i).fill('Seoni Malwa');
    await page.getByLabel(/Charges:/i).selectOption('PAID');
    await page.getByRole('button', { name: /^Save$/i }).click();

    await expect(page.getByRole('button', { name: /Print PDF/i })).toBeEnabled();
    const createdOpdId = await page.getByLabel(/OPD ID:/i).inputValue();
    expect(Number(createdOpdId)).toBeGreaterThan(0);

    // Search the saved OPD and verify Sr is shown
    await page.goto(`${BASE_URL}/opd/search`);
    await page.getByLabel(/OPD ID:/i).fill(createdOpdId);
    await page.getByRole('button', { name: /Search OPD/i }).click();
    await expect(page.getByLabel(/Patient's Name/i)).toHaveValue('Smoke Test Patient');

    // Re-entry mode shows existing ID
    await page.goto(`${BASE_URL}/opd/reentry/${createdOpdId}`);
    await expect(page.getByText(`Re-entry #${createdOpdId}`)).toBeVisible();
    await expect(page.getByLabel(/OPD ID:/i)).toHaveValue(createdOpdId);

    // OPD List shows record
    await page.goto(`${BASE_URL}/opd/list`);
    await expect(page.getByText('Smoke Test Patient')).toBeVisible();
  });
});
