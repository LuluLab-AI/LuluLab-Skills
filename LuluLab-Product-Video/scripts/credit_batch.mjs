/** Authoritative prices and available credits for one complete submission. No task POSTs here. */
export function parseCreditCents(value) {
  if (typeof value !== 'string' &&
      (typeof value !== 'number' || !Number.isSafeInteger(Math.trunc(value)))) return null;
  const text = String(value);
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match || match[0] !== text) return null;
  const [, whole, fraction = ''] = match;
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

export function formatCreditCents(cents) {
  const whole = cents / 100n;
  const remainder = cents % 100n;
  if (remainder === 0n) return String(whole);
  const fraction = String(remainder).padStart(2, '0').replace(/0$/, '');
  return `${whole}.${fraction}`;
}

export function creditCentsToNumber(cents) {
  const amount = Number(formatCreditCents(cents));
  if (parseCreditCents(amount) !== cents) throw Error('Credit amount exceeds supported precision.');
  return amount;
}

function credits(value, label) {
  const cents = parseCreditCents(value);
  if (cents === null) throw Error(`Invalid ${label}.`);
  return cents;
}

function accountCount(value) {
  if (!['number', 'string'].includes(typeof value) || !/^(0|[1-9]\d*)$/.test(String(value)))
    throw Error('Invalid account count.');
  const count = Number(value);
  if (!Number.isSafeInteger(count)) throw Error('Invalid account count.');
  return count;
}

async function getAvailableCreditCents(client) {
  let available = 0n;
  let seen = 0;
  for (let page = 1; ; page++) {
    const result = await client.request(`/credits?page=${page}&pageSize=100`);
    const total = accountCount(result?.total);
    if (!Array.isArray(result?.items)) throw Error('Credit account list is unavailable.');
    for (const account of result.items) {
      const exactAvailable = account?.creditsAvailableExact ?? account?.creditsAvailable;
      if (exactAvailable != null) {
        available += credits(exactAvailable, 'available credits');
      } else {
        const balance = credits(account?.creditsBalanceExact ?? account?.creditsBalance, 'credit balance');
        const reserved = credits(account?.creditsReservedExact ?? account?.creditsReserved ?? 0, 'reserved credits');
        if (balance > reserved) available += balance - reserved;
      }
    }
    seen += result.items.length;
    if (seen >= total) return available;
    if (!result.items.length || page >= 10000) throw Error('Credit account pagination is incomplete.');
  }
}

async function assertAvailableCreditCents(client, required) {
  const available = await getAvailableCreditCents(client);
  if (available < required) {
    const error = new Error(`Insufficient credits. Required: ${formatCreditCents(required)}; available: ${formatCreditCents(available)}. No tasks were submitted.`);
    error.code = 'LULULAB_CREDITS_INSUFFICIENT'; error.status = 402;
    throw error;
  }
  return creditCentsToNumber(available);
}

export async function assertAvailableCredits(client, required) {
  return assertAvailableCreditCents(client, credits(required, 'required credits'));
}

export async function assertPlanBudget(client, items) {
  const estimate = await client.request('/billing/estimates', { method: 'POST', body: { items } });
  await assertAvailableCreditCents(client, credits(estimate?.creditsExact ?? estimate?.credits, 'estimated credits'));
}
export async function quoteTaskBatch(client, forms) {
  if (!Array.isArray(forms) || !forms.length || forms.length > 100) throw Error('A batch requires 1 to 100 tasks.');
  const quoted = [];
  let required = 0n;
  for (const form of forms) {
    if (!form || !['VideoGenV2', 'ImageGenV2', 'VideoCreationV1'].includes(form.workflowId) || !form.input || Array.isArray(form.input) || typeof form.input !== 'object')
      throw Error('Invalid task in image/video batch.');
    const quote = await client.request('/billing/quotes', { method: 'POST', body: form });
    if (typeof quote?.id !== 'string' || !quote.id.trim()) throw Error('Credit quote ID is missing.');
    required += credits(quote.creditsExact ?? quote.credits, 'quoted credits');
    quoted.push({ ...form, quoteId: quote.id });
  }
  await assertAvailableCreditCents(client, required);
  return quoted;
}
export function validateBatchResponse(tasks, count) {
  if (!Array.isArray(tasks) || tasks.length !== count || tasks.some(task => typeof task?.id !== 'string' || !task.id.trim()) || new Set(tasks.map(task => task.id)).size !== count)
    throw Error('Incomplete batch response; inspect owned task history before retrying.');
  return tasks;
}
