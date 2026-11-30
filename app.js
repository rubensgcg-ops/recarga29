'use strict';

/* Recarga 29 — lembrete de recarga TIM pré-pago
 * Tudo local (localStorage). Sem servidor, sem login, sem senha de cartão.
 */

const STORE_KEY = 'recarga29.v1';
const TIM_RECHARGE_URL = 'https://www.tim.com.br/recarga';
const MAX_HISTORY = 60;

const DEFAULTS = {
  phone: '',
  amount: 30,
  cycleDays: 29,
  lastRechargeAt: null,
  remindTime: '09:00',
  dayBefore: true,
  cardLast4: '',
  history: [],
};

const $ = (sel, root = document) => root.querySelector(sel);

const el = {};
let state = load();
let notifyTimer = null;
let toastTimer = null;
let installPrompt = null;

const fmtLong = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: 'long' });
const fmtShort = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brlShort = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/* ---------------- utilidades ---------------- */

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const pad = (n) => String(n).padStart(2, '0');
const digits = (v) => String(v == null ? '' : v).replace(/\D+/g, '');

function brDigits(value) {
  let d = digits(value);
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  return d.slice(0, 11);
}

function formatPhone(value) {
  const d = brDigits(value);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(date, days) {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

function dayDiff(a, b) {
  return Math.round((startOfDay(a) - startOfDay(b)) / 86400000);
}

function atTime(date, hm) {
  const [h, m] = String(hm || '09:00').split(':').map(Number);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), h || 0, m || 0, 0, 0);
}

function toDateInput(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fromDateInput(value) {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
}

/* ---------------- estado ---------------- */

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    return {
      ...DEFAULTS,
      ...raw,
      history: Array.isArray(raw.history) ? raw.history : [],
    };
  } catch {
    return { ...DEFAULTS };
  }
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    toast('Não consegui salvar neste navegador.');
  }
}

function lastRechargeDate() {
  if (!state.lastRechargeAt) return null;
  const d = new Date(state.lastRechargeAt);
  return Number.isNaN(d.getTime()) ? null : d;
}

function cycleDays() {
  return clamp(Math.round(Number(state.cycleDays) || 29), 1, 120);
}

function dueDate() {
  const last = lastRechargeDate();
  return last ? addDays(last, cycleDays()) : null;
}

/* ---------------- lembretes ---------------- */

function canNotify() {
  return 'Notification' in window && Notification.permission === 'granted';
}

async function notify(title, body) {
  if (!canNotify()) return;
  const options = {
    body,
    icon: './icon.svg',
    badge: './icon.svg',
    tag: 'recarga29',
    renotify: true,
  };
  try {
    const reg = navigator.serviceWorker ? await navigator.serviceWorker.getRegistration() : null;
    if (reg && reg.showNotification) {
      await reg.showNotification(title, options);
      return;
    }
  } catch {
    /* segue para o fallback */
  }
  try {
    new Notification(title, options);
  } catch {
    /* navegador sem suporte a notificação direta */
  }
}

function scheduleNotify() {
  clearTimeout(notifyTimer);
  notifyTimer = null;
  if (!canNotify()) return;

  const due = dueDate();
  if (!due) return;

  const base = atTime(due, state.remindTime);
  const candidates = [];
  if (state.dayBefore) candidates.push(new Date(base.getTime() - 86400000));
  candidates.push(base);

  const now = Date.now();
  const next = candidates.find((d) => d.getTime() > now);
  if (!next) return;

  const delay = next.getTime() - now;
  // setTimeout estoura em ~24,8 dias; acima disso, reagenda na próxima abertura.
  if (delay > 2147483647) return;

  notifyTimer = setTimeout(() => {
    notify(
      'Hora de recarregar a TIM',
      `Recarga de ${fmtShort.format(new Date())} · ${formatPhone(state.phone) || 'seu número'}`
    );
    scheduleNotify();
  }, Math.max(1000, delay));
}

function updateNotifyButton() {
  const on = canNotify();
  el.btnNotify.textContent = on ? 'Notificações ativas' : 'Ativar notificações';
  el.btnNotify.classList.toggle('is-on', on);
}

/* ---------------- renderização ---------------- */

function render() {
  const due = dueDate();
  const days = due ? dayDiff(due, new Date()) : null;
  const cycle = cycleDays();

  const circumference = 2 * Math.PI * 56;
  el.ringFill.style.strokeDasharray = String(circumference);

  let progress = 0;
  if (days !== null) progress = days <= 0 ? 1 : clamp(1 - days / cycle, 0, 1);
  el.ringFill.style.strokeDashoffset = String(circumference * (1 - progress));

  el.hero.classList.toggle('is-today', days === 0);
  el.hero.classList.toggle('is-late', days !== null && days < 0);

  if (days === null) {
    el.daysNum.textContent = '—';
    el.daysCap.textContent = 'dias';
    el.statusPill.textContent = 'Configure seu plano';
    el.dueText.textContent = 'Informe a data da última recarga para começar.';
  } else if (days < 0) {
    const late = Math.abs(days);
    el.daysNum.textContent = String(late);
    el.daysCap.textContent = late === 1 ? 'dia atrás' : 'dias atrás';
    el.statusPill.textContent = 'Recarga atrasada';
    el.dueText.textContent = `Deveria ter recarregado em ${fmtLong.format(due)}.`;
  } else if (days === 0) {
    el.daysNum.textContent = '0';
    el.daysCap.textContent = 'é hoje';
    el.statusPill.textContent = 'Recarregar hoje';
    el.dueText.textContent = `Vence hoje, ${fmtLong.format(due)}.`;
  } else {
    el.daysNum.textContent = String(days);
    el.daysCap.textContent = days === 1 ? 'dia' : 'dias';
    el.statusPill.textContent = days <= 3 ? 'Perto de vencer' : 'Em dia';
    el.dueText.textContent = `Próxima recarga: ${fmtLong.format(due)}.`;
  }

  const parts = ['TIM pré-pago'];
  if (Number(state.amount) > 0) parts.push(`R$ ${brlShort.format(Number(state.amount))}`);
  parts.push(`a cada ${cycle} dias`);
  if (state.cardLast4) parts.push(`cartão •••• ${state.cardLast4}`);
  el.planText.textContent = parts.join(' · ');

  renderHistory();
}

function renderHistory() {
  el.history.textContent = '';

  if (!state.history.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Nenhuma recarga registrada ainda.';
    el.history.append(li);
    el.btnUndo.hidden = true;
    return;
  }

  state.history.slice(0, 8).forEach((item) => {
    const when = new Date(item.at);
    const li = document.createElement('li');

    const date = document.createElement('span');
    date.textContent = Number.isNaN(when.getTime()) ? '—' : fmtShort.format(when);

    const amount = document.createElement('span');
    amount.className = 'amt';
    amount.textContent = Number(item.amount) > 0 ? brl.format(Number(item.amount)) : '—';

    li.append(date, amount);
    el.history.append(li);
  });

  el.btnUndo.hidden = false;
}

function fillForm() {
  el.phone.value = state.phone ? formatPhone(state.phone) : '';
  el.amount.value = state.amount;
  el.cycleDays.value = cycleDays();
  const last = lastRechargeDate();
  el.lastDate.value = last ? toDateInput(last) : '';
  el.remindTime.value = state.remindTime || '09:00';
  el.dayBefore.checked = Boolean(state.dayBefore);
  el.cardLast4.value = state.cardLast4 || '';
}

/* ---------------- ações ---------------- */

function toast(message, ms = 3400) {
  el.toast.textContent = message;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms);
}

function recordRecharge(amount, date) {
  const when = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
  const at = when.toISOString();

  state.lastRechargeAt = at;
  state.history.unshift({ at, amount });
  state.history = state.history.slice(0, MAX_HISTORY);
  if (amount > 0) state.amount = amount;

  save();
  fillForm();
  render();
  scheduleNotify();
}

function savePlan(event) {
  if (event) event.preventDefault();

  const phone = brDigits(el.phone.value);
  if (phone.length < 10) {
    toast('Digite o número TIM com DDD (10 ou 11 dígitos).');
    el.phone.focus();
    return;
  }

  state.phone = phone;
  state.amount = clamp(Number(el.amount.value) || 0, 5, 1000);
  state.cycleDays = clamp(Math.round(Number(el.cycleDays.value) || 29), 1, 120);
  state.remindTime = el.remindTime.value || '09:00';
  state.dayBefore = el.dayBefore.checked;
  state.cardLast4 = digits(el.cardLast4.value).slice(-4);

  const date = fromDateInput(el.lastDate.value);
  state.lastRechargeAt = date
    ? new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).toISOString()
    : null;

  save();
  fillForm();
  render();
  scheduleNotify();

  toast(date ? 'Plano salvo.' : 'Plano salvo. Falta informar a última recarga.');
}

function copyPhone() {
  // Só dígitos: campo de recarga costuma ser numérico e não aceita máscara.
  const number = brDigits(state.phone);
  if (!number) return Promise.resolve(false);
  if (!navigator.clipboard || !navigator.clipboard.writeText) return Promise.resolve(false);
  return navigator.clipboard.writeText(number).then(
    () => true,
    () => false
  );
}

function openRecharge() {
  // window.open sincrono para não cair no bloqueador de pop-up
  window.open(TIM_RECHARGE_URL, '_blank', 'noopener');

  copyPhone().then((copied) => {
    const number = formatPhone(state.phone);
    if (copied) toast(`Número ${number} copiado. Cole no campo da TIM.`, 5000);
    else if (number) toast(`Use o número ${number} na recarga.`, 5000);
    else toast('Cadastre seu número para copiar automaticamente.', 4500);
  });
}

function openDoneDialog() {
  el.doneAmount.value = Number(state.amount) || 30;
  el.doneDate.value = toDateInput(new Date());
  el.dlgDone.showModal();
}

function confirmDone() {
  const date = fromDateInput(el.doneDate.value) || new Date();
  const amount = clamp(Number(el.doneAmount.value) || 0, 0, 1000);

  recordRecharge(amount, date);
  el.dlgDone.close();
  toast(`Recarga registrada. Próxima em ${cycleDays()} dias.`);
}

function undoLast() {
  if (!state.history.length) return;
  state.history.shift();
  state.lastRechargeAt = state.history.length ? state.history[0].at : null;
  save();
  fillForm();
  render();
  scheduleNotify();
  toast('Última recarga desfeita.');
}

async function askNotifications() {
  if (!('Notification' in window)) {
    toast('Este navegador não suporta notificações. Use o arquivo .ics.');
    return;
  }

  if (Notification.permission === 'granted') {
    await notify('Lembretes ativos', `Aviso às ${state.remindTime} nos dias de recarga.`);
    scheduleNotify();
    toast('Notificações já estão ativas.');
    return;
  }

  const permission = await Notification.requestPermission();
  updateNotifyButton();

  if (permission === 'granted') {
    await notify('Lembretes ativos', `Aviso às ${state.remindTime} nos dias de recarga.`);
    scheduleNotify();
    toast('Notificações ativadas.');
  } else {
    toast('Permissão negada. Ative nas configurações do navegador ou use o .ics.');
  }
}

function downloadIcs() {
  const due = dueDate();
  if (!due) {
    toast('Salve o plano e a data da última recarga primeiro.');
    return;
  }
  if (!window.Recarga29ICS) {
    toast('Gerador de calendário não carregou.');
    return;
  }

  const text = window.Recarga29ICS.build({
    due,
    cycleDays: cycleDays(),
    count: 24,
    time: state.remindTime,
    amount: state.amount,
    phone: formatPhone(state.phone),
    cardLast4: state.cardLast4,
    dayBefore: state.dayBefore,
    url: TIM_RECHARGE_URL,
  });

  if (!text) {
    toast('Não consegui gerar o calendário.');
    return;
  }

  const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'recarga-29d.ics';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);

  toast('Arquivo .ics gerado. Abra para adicionar à agenda.');
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `recarga29-backup-${toDateInput(new Date())}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  toast('Backup exportado.');
}

async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('formato');

    state = {
      ...DEFAULTS,
      ...data,
      phone: brDigits(data.phone || ''),
      history: Array.isArray(data.history) ? data.history.slice(0, MAX_HISTORY) : [],
    };
    save();
    fillForm();
    render();
    scheduleNotify();
    toast('Backup restaurado.');
  } catch {
    toast('Arquivo de backup inválido.');
  }
}

/* ---------------- inicialização ---------------- */

function init() {
  const ids = [
    'hero', 'ringFill', 'daysNum', 'daysCap', 'statusPill', 'dueText', 'planText',
    'btnRecharge', 'btnDone', 'btnNotify', 'btnIcs', 'btnUndo', 'history',
    'btnExport', 'btnImport', 'fileImport', 'dlgDone', 'doneAmount', 'doneDate',
    'btnCancelDone', 'btnConfirmDone', 'toast', 'formPlan', 'phone', 'amount',
    'cycleDays', 'lastDate', 'remindTime', 'dayBefore', 'cardLast4', 'btnInstall',
  ];
  ids.forEach((id) => {
    el[id] = document.getElementById(id);
  });

  const today = toDateInput(new Date());
  el.lastDate.max = today;
  el.doneDate.max = today;

  fillForm();
  render();
  updateNotifyButton();
  scheduleNotify();

  el.formPlan.addEventListener('submit', savePlan);

  el.phone.addEventListener('blur', () => {
    el.phone.value = formatPhone(el.phone.value);
  });

  el.cardLast4.addEventListener('input', () => {
    el.cardLast4.value = digits(el.cardLast4.value).slice(0, 4);
  });

  el.remindTime.addEventListener('change', () => {
    state.remindTime = el.remindTime.value || '09:00';
    save();
    scheduleNotify();
  });

  el.dayBefore.addEventListener('change', () => {
    state.dayBefore = el.dayBefore.checked;
    save();
    scheduleNotify();
  });

  el.btnRecharge.addEventListener('click', openRecharge);
  el.btnDone.addEventListener('click', openDoneDialog);
  el.btnCancelDone.addEventListener('click', () => el.dlgDone.close());
  el.btnConfirmDone.addEventListener('click', confirmDone);
  el.btnUndo.addEventListener('click', undoLast);
  el.btnNotify.addEventListener('click', askNotifications);
  el.btnIcs.addEventListener('click', downloadIcs);
  el.btnExport.addEventListener('click', exportBackup);
  el.btnImport.addEventListener('click', () => el.fileImport.click());

  el.fileImport.addEventListener('change', () => {
    const file = el.fileImport.files && el.fileImport.files[0];
    if (file) importBackup(file);
    el.fileImport.value = '';
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      render();
      scheduleNotify();
    }
  });

  window.addEventListener('storage', (event) => {
    if (event.key !== STORE_KEY) return;
    state = load();
    fillForm();
    render();
    scheduleNotify();
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    el.btnInstall.hidden = false;
  });

  el.btnInstall.addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try {
      await installPrompt.userChoice;
    } catch {
      /* ignora */
    }
    installPrompt = null;
    el.btnInstall.hidden = true;
  });

  if (window.matchMedia('(display-mode: standalone)').matches) {
    el.btnInstall.hidden = true;
  }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        /* sem SW: app continua funcionando */
      });
    });
  }
}

init();
