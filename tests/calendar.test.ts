import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Calendar } from '../src/components/ui/calendar';

test('calendário mantém os dois controles e o dia selecionado no DayPicker 9', () => {
  const date = new Date(2026, 0, 15);
  const html = renderToStaticMarkup(createElement(Calendar, {
    mode: 'single',
    defaultMonth: date,
    selected: date,
    labels: { labelNext: () => 'Próximo mês', labelPrevious: () => 'Mês anterior' },
    classNames: { selected: 'dia-ativo' },
  }));
  assert.match(html, /aria-label="Próximo mês"/);
  assert.match(html, /aria-label="Mês anterior"/);
  assert.match(html, /<td[^>]*dia-ativo[^>]*data-day="2026-01-15"/);
});
