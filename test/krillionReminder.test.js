const assert = require('node:assert/strict');
const { test } = require('node:test');
const BrightonHoveBot = require('../src/bot');
const { config } = require('../src/config');

test('Krillion reminder stays at 9 a.m. London time across clock changes', async (t) => {
  t.mock.method(console, 'log', () => {});
  const webhookUrl = 'https://example.com/krillion-webhook';
  const originalKrillion = { ...config.krillion };
  const originalTimezone = config.schedule.timezone;
  config.krillion.webhookUrl = webhookUrl;
  config.krillion.launchCommandId = '1234567890123456789';
  config.schedule.timezone = 'Europe/London';
  t.after(() => {
    Object.assign(config.krillion, originalKrillion);
    config.schedule.timezone = originalTimezone;
  });

  const send = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));
  const clockChanges = [
    ['2026-03-28T09:00:01Z', '2026-03-29T08:00:00.000Z'],
    ['2026-10-24T08:00:01Z', '2026-10-25T09:00:00.000Z'],
  ];

  for (const [now, nextRun] of clockChanges) {
    t.mock.timers.enable({ apis: ['Date'], now: new Date(now) });
    const bot = new BrightonHoveBot();
    t.mock.method(bot.client, 'login', async () => {});
    try {
      await bot.start();
      assert.equal(bot.krillionReminderTask.getNextRun().toISOString(), nextRun);
      await bot.krillionReminderTask.execute();
    } finally {
      await bot.stop();
      t.mock.timers.reset();
    }
  }

  assert.equal(send.mock.callCount(), clockChanges.length);
  for (const { arguments: [url, request] } of send.mock.calls) {
    assert.equal(url, webhookUrl);
    assert.equal(request.method, 'POST');
    assert.equal(request.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(request.body), {
      content: "🦐 **Today's Krillion dive is live!** Click </launch:1234567890123456789> to play.",
    });
  }
});

test('Krillion reminder falls back to plain /launch without a command ID', async (t) => {
  const originalKrillion = { ...config.krillion };
  config.krillion.webhookUrl = 'https://example.com/krillion-webhook';
  config.krillion.launchCommandId = undefined;
  t.after(() => Object.assign(config.krillion, originalKrillion));

  const send = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));
  await new BrightonHoveBot().postKrillionReminder();

  assert.deepEqual(JSON.parse(send.mock.calls[0].arguments[1].body), {
    content: "🦐 **Today's Krillion dive is live!** Click `/launch` to play.",
  });
});
