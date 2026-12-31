import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tourLayout } from '../src/lib/tour-layout';
import {
  dashboardTour,
  inboxTour,
  settingsTour,
  metricsTour,
  editorTour,
  supportTour,
  cardsTour,
  pricingTour,
} from '../src/lib/page-tours';

test('os oito roteiros apontam para controles das respectivas telas', () => {
  const routes = {
    dash: dashboardTour,
    private: inboxTour(false),
    settings: settingsTour(() => {}),
    support: supportTour,
    'social-cards': cardsTour,
    ppeditor: editorTour,
    metrics: metricsTour,
    pricing: pricingTour,
  };
  for (const [route, steps] of Object.entries(routes)) {
    const page = readFileSync('src/app/' + route + '/page.tsx', 'utf8');
    const targets =
      page +
      (route === 'dash'
        ? ['bottom-nav', 'review-refresh']
            .map((f) => readFileSync('src/components/' + f + '.tsx', 'utf8'))
            .join('')
        : '');
    assert.match(page, /<OnboardingTour/);
    assert.match(page, /Como funciona/);
    for (const { target } of steps)
      assert.ok(
        target && new RegExp('(?:data-tour=|tour: |\\? )[\'"\`]' + target + '[\'"\`]').test(targets),
        route + ' ' + target,
      );
  }
});

test('configurações alternam as abas ao avançar e voltar', () => {
  let tab = '';
  const steps = settingsTour((value) => (tab = value));
  const enter = (target: string) => steps.find((s) => s.target === target)?.onEnter?.();
  enter('s-plan');
  assert.equal(tab, 'perfil');
  enter('s-whatsapp');
  assert.equal(tab, 'negocio');
  enter('s-google');
  assert.equal(tab, 'google');
  enter('s-business');
  assert.equal(tab, 'negocio');
});

test('balão e recorte ficam dentro da área visível sem se sobrepor', () => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [768, 1024],
    [1366, 768],
  ]) {
    const view = { width, height, top: 16, left: 4 };
    for (const h of [140, 245, 430])
      for (const y of [0, 0.45, 0.9])
        for (const x of [0, 0.4, 0.85])
          for (const size of [42, 240, height * 2]) {
            const { bubble: b, hole: t } = tourLayout(
              view,
              { left: 4 + width * x, top: 16 + height * y, width: Math.min(size, width), height: size },
              h,
            );
            const bottom = b.top + Math.min(h, b.maxHeight);
            assert.ok(b.left >= 4 && b.top >= 16 && b.left + b.width <= width + 4 && bottom <= height + 16);
            if (t) {
              assert.ok(
                t.left >= 4 &&
                  t.top >= 16 &&
                  t.left + t.width <= width + 4 &&
                  t.top + t.height <= height + 16,
              );
              assert.ok(
                b.left + b.width <= t.left ||
                  b.left >= t.left + t.width ||
                  bottom <= t.top ||
                  b.top >= t.top + t.height,
              );
            }
          }
  }
});
