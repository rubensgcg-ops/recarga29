/* Recarga 29 — gerador de calendário (.ics)
 * Gera eventos individuais (um por ciclo) em vez de RRULE, porque
 * "a cada 29 dias" com RRULE quebra em vários apps de calendário.
 * Horário "flutuante" (sem TZID) para o alarme tocar na hora certa
 * em qualquer fuso/aparelho.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Recarga29ICS = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const pad = (n) => String(n).padStart(2, '0');
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  function addDays(date, days) {
    const d = new Date(date.getTime());
    d.setDate(d.getDate() + days);
    return d;
  }

  function atTime(date, hm) {
    const parts = String(hm || '09:00').split(':');
    const h = Number(parts[0]) || 0;
    const m = Number(parts[1]) || 0;
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m, 0, 0);
  }

  function floating(date) {
    return (
      date.getFullYear() +
      pad(date.getMonth() + 1) +
      pad(date.getDate()) +
      'T' +
      pad(date.getHours()) +
      pad(date.getMinutes()) +
      '00'
    );
  }

  function stampUTC(date) {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }

  function escapeText(value) {
    return String(value == null ? '' : value)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  // RFC 5545: linhas de até 75 octetos, continuação com espaço.
  function fold(line) {
    if (line.length <= 73) return line;
    let out = line.slice(0, 73);
    let rest = line.slice(73);
    while (rest.length) {
      out += '\r\n ' + rest.slice(0, 72);
      rest = rest.slice(72);
    }
    return out;
  }

  function money(value) {
    const n = Number(value) || 0;
    return n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  function build(options) {
    const o = options || {};
    const due = o.due ? new Date(o.due) : null;
    if (!due || Number.isNaN(due.getTime())) return null;

    const cycle = clamp(Number(o.cycleDays) || 29, 1, 120);
    const count = clamp(Number(o.count) || 24, 1, 60);
    const time = o.time || '09:00';
    const amount = Number(o.amount) || 0;
    const phone = o.phone || '';
    const card = o.cardLast4 ? ' (cartão final ' + o.cardLast4 + ')' : '';
    const url = o.url || 'https://www.tim.com.br/recarga';
    const now = o.now ? new Date(o.now) : new Date();

    const title = amount ? 'Recarga TIM - R$ ' + money(amount) : 'Recarga TIM';
    const description =
      'Recarregar ' + (phone || 'seu numero TIM') + ' com R$ ' + money(amount) + card + '.\n' +
      'Abrir: ' + url;

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Recarga 29//Lembrete de recarga TIM//PT-BR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Recarga TIM (' + cycle + ' dias)',
      'X-WR-TIMEZONE:America/Sao_Paulo',
    ];

    for (let i = 0; i < count; i += 1) {
      const start = atTime(addDays(due, i * cycle), time);
      const end = new Date(start.getTime() + 15 * 60 * 1000);

      lines.push('BEGIN:VEVENT');
      lines.push('UID:recarga29-' + start.getTime() + '@recarga29.local');
      lines.push('DTSTAMP:' + stampUTC(now));
      lines.push('DTSTART:' + floating(start));
      lines.push('DTEND:' + floating(end));
      lines.push('SUMMARY:' + escapeText(title));
      lines.push('DESCRIPTION:' + escapeText(description));
      lines.push('URL:' + url);
      lines.push('TRANSP:TRANSPARENT');

      if (o.dayBefore) {
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push('DESCRIPTION:' + escapeText('Amanha e dia de recarregar a TIM'));
        lines.push('TRIGGER:-P1D');
        lines.push('END:VALARM');
      }

      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push('DESCRIPTION:' + escapeText(title));
      lines.push('TRIGGER:-PT0M');
      lines.push('END:VALARM');

      lines.push('END:VEVENT');
    }

    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  return { build };
});
