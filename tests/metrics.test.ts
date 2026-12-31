import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { baselineFor, canSendReport, metricsFor, metricsStart, parseBaseline, weeklyGrowth } from '../src/lib/metrics';
import { weeklyMetrics } from '../src/lib/weekly-metrics';

const now = Date.parse('2026-01-03T02:59:59.999Z');
const first = Date.parse('2025-12-27T03:00:00Z');
const row = (ms: number, rating: unknown, status = 'approved') =>
  ({ createdAt: Timestamp.fromMillis(ms), rating, status });

test('Métricas incluem hoje em Brasília e não misturam o mesmo dia de anos distintos', () => {
  assert.equal(metricsStart(now, 7), first);
  const rows = [row(first, 4), row(first - 1, 3), row(now, 5), row(now + 1, 1),
    row(Date.parse('2025-01-02T12:00:00Z'), 1), { status: 'approved', rating: 2 }];
  const week = metricsFor(rows, [], '7', {}, now);
  assert.equal(week.total, 2);
  assert.deepEqual(week.chartData.map(d => d.count), [1,0,0,0,0,0,1]);
  assert.equal(metricsFor(rows, [], '30', {}, now).total, 3);
  const all = metricsFor(rows, [], 'all', {}, now);
  assert.equal(all.total, 4);
  assert.deepEqual(all.chartData.at(-1), { date: '02/01', count: 1 });
  assert.equal(metricsFor(rows, [], '7', {}, now + 1).total, 2);
});

test('Média e distribuição ignoram notas inválidas e incluem o Inbox e a retenção no histórico', () => {
  const rows = [row(now, '5'), row(now, null), row(now, 1, 'pending')];
  const inbox = [row(now, 1, 'resolved'), row(now, 6), row(now, 3.5)];
  const week = metricsFor(rows, inbox, '7', {4: 2}, now);
  assert.equal(week.total, 2);
  assert.equal(week.avgRating, '3,0');
  assert.deepEqual(week.pieData.map(d => d.value), [1,1]);
  assert.equal(metricsFor(rows, inbox, 'all', {4: 2}, now).avgRating, '3,5');
  assert.equal(metricsFor([], [], '7').avgRating, '—');
});

test('Ponto de partida só se aplica à empresa e ao perfil vinculados', () => {
  const a = { ...parseBaseline('4,3', '10')!, placeId: 'perfil' };
  assert.equal(a.googleRating, 4.3);
  assert.equal(baselineFor({ a }, 'b', 'perfil'), null);
  assert.equal(baselineFor({ a }, 'a', 'outro'), null);
  assert.equal(baselineFor({ a }, 'a', 'perfil'), a);
  for (const count of ['-1', '3.2', '', '10abc']) assert.equal(parseBaseline('4', count), null);
  assert.equal(parseBaseline('5x', '3'), null);
});

test('Relatório semanal segue a página de planos e não inventa crescimento sem base', () => {
  assert.equal(weeklyGrowth(3, 0), null);
  assert.equal(canSendReport({ membershipStatus: 'starter' }), false);
  assert.equal(canSendReport({ membershipStatus: 'gold' }), true);
  assert.equal(canSendReport({ membershipStatus: 'trial', trialEndsAt: Timestamp.fromMillis(1) }), false);
});

test('Relatório semanal no Firestore separa empresas, semanas e avaliações pendentes',
  { skip: !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '') }, async () => {
    const projectId = 'demo-metrics-' + Date.now();
    const app = initializeApp({ projectId }, projectId);
    try {
      const db = getFirestore(app);
      const ref = db.collection('businesses/a/testimonials');
      await Promise.all([
        ref.add(row(first, 5)), ref.add(row(now, 3)), ref.add(row(now, 5, 'pending')),
        ref.add(row(first - 1, 4)), ref.add(row(first - 1, 1, 'pending')),
        db.collection('businesses/a/private_feedbacks').add(row(now, 1, 'new')),
        db.collection('businesses/b/testimonials').add(row(now, 1)),
      ]);
      const report = await weeklyMetrics(db, 'a', now);
      assert.equal(report.currentCount, 2);
      assert.equal(report.growth, 100);
      assert.equal(report.avgRatingWeek, '3,0');
      assert.equal(report.currentDocs.length, 2);
    } finally {
      await deleteApp(app);
    }
  });
