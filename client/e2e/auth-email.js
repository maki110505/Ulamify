import {expect} from '@playwright/test';

export async function readTestMail(page, email, subject) {
  let id;
  await expect.poll(async () => {
    const inbox = await (await page.request.get('http://127.0.0.1:8025/api/v1/messages')).json();
    id = inbox.messages.find(row => row.Subject === subject && row.To.some(recipient => recipient.Address === email))?.ID;
    return Boolean(id);
  }, {timeout: 30000}).toBe(true);
  return (await page.request.get('http://127.0.0.1:8025/api/v1/message/' + id)).json();
}
export async function confirmTestSignup(page, email) {
  await expect(page.getByRole('heading', {name: 'One last step.'})).toBeVisible();
  const message = await readTestMail(page, email, 'Confirm your Ulamify email');
  const url = message.Text.match(/https?:\/\/[^\s<>]+/)?.[0];
  expect(new URL(url).origin).toBe(new URL(page.url()).origin);
  await page.goto(url);
  await page.getByRole('button', {name: 'Confirm email', exact: true}).click();
  await expect(page).toHaveURL(/\/welcome$/);
}
