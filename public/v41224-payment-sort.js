let recentPaymentSort = 'newest';
function recentPaymentTimestamp(payment) {
  for (const value of [payment.submittedAt, payment.paidDate]) {
    if (!value) continue;
    const time = Date.parse(value);
    if (Number.isFinite(time)) return time;
  }
  return null;
}
function sortRecentPayments(payments, direction = recentPaymentSort) {
  return payments.slice().sort((a, b) => {
    const first = recentPaymentTimestamp(a), second = recentPaymentTimestamp(b);
    if (first === null || second === null) {
      if (first !== second) return first === null ? 1 : -1;
    }
    return ((first - second) * (direction === 'oldest' ? 1 : -1)) || String(a.id).localeCompare(String(b.id));
  });
}
function setRecentPaymentSort(value) {
  recentPaymentSort = value === 'oldest' ? 'oldest' : 'newest';
  renderRecentPayments();
  document.querySelector('#recentPaymentSort')?.focus();
}

const recentPaymentMonth = new Intl.DateTimeFormat('en-PH', {
  month: 'long', year: 'numeric', timeZone: 'Asia/Manila',
});
function paymentSubmissionMonth(payment) {
  const date = recentPaymentTimestamp(payment);
  return date === null ? 'Date unavailable' : recentPaymentMonth.format(date);
}
function groupPaymentSubmissionHistory(payments, renderRow) {
  const groups = new Map();
  for (const payment of payments) {
    const month = paymentSubmissionMonth(payment);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month).push(renderRow(payment));
  }
  return [...groups].map(([month, rows]) => '<details class="recent-payment-month" open><summary>'+month+'</summary>'+rows.join('')+'</details>').join('');
}
if (typeof document !== 'undefined' && typeof renderRecentPayments === 'function') {
  const renderUngroupedRecentPayments = renderRecentPayments;
  renderRecentPayments = () => {
    renderUngroupedRecentPayments();
    const list = document.querySelector('#recentPaymentsPanel .recent-payment-list');
    if (!list) return;
    const byId = new Map(recentPayments.map(payment => [String(payment.id), payment]));
    if (mostRecentPayment) {
      const id = mostRecentPayment.id || 'latest-' + (mostRecentPayment.submittedAt || '');
      if (!byId.has(String(id))) byId.set(String(id), mostRecentPayment);
    }
    const groups = new Map();
    for (const row of list.querySelectorAll(':scope > .recent-payment-row')) {
      const id = row.querySelector('[onclick^="downloadRecentPayment"]')?.getAttribute('onclick').match(/'([^']+)'/)?.[1];
      const payment = byId.get(id);
      const month = paymentSubmissionMonth(payment || {});
      let group = groups.get(month);
      if (!group) {
        const heading = document.createElement('summary');
        heading.textContent = month;
        group = document.createElement('details');
        group.className = 'recent-payment-month';
        group.open = true;
        group.append(heading);
        groups.set(month, group);
        list.append(group);
      }
      group.append(row);
    }
  };
}
