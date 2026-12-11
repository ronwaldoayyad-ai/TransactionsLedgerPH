import { displayRecordReference } from '../../lib/displayRecordReference.js'
import { debugError } from "../../lib/debugLog"
import { useMemo, useState } from 'react'
import { useApp } from '../../context/AppContext'
import { useNotifications } from '../../context/NotificationsContext'
import PaymentAdjustmentActivity from '../../components/PaymentAdjustmentActivity'
import { PageHeader } from '../../components/AppShell'
import Icon from '../../components/Icon'
import RefreshButton from '../../components/RefreshButton'
import {SearchInput,  Badge, Button, Card, CardHeader, CurrencyInput, EmptyState, Field, Modal, MultiSelect, inputClass } from '../../components/ui'
import Pagination from '../../components/Pagination'
import { usePagination } from '../../hooks/usePagination'
import { formatDate, formatPeso, toISODate } from '../../lib/amortization'
import PaymentAllocationDialog from '../../components/PaymentAllocationDialog'
import {postingFigures} from '../../lib/paymentCollections'
import {
  PAY_LOG_METHODS,
  PAY_LOG_STATUSES,
  allocate,
  defaultSubject,
  paymentLogNotification,
  suggestedAmountOwed,
} from '../../lib/paymentLogs'

// Settled & Credited render green; Overpayment blue; Underpayment red.
const allocBadge = {
  Settled: 'paid',
  Overpayment: 'refunded',
  Underpayment: 'past_due',
  Credited: 'active',
}

// Admin Payment Logs: a dedicated ledger of payments received from borrowers.
// Independent of the amortization ledger — recording a payment never writes the
// transactions table. Over/under payments produce a separate carry entry that
// auto-nets into the next log.
export default function PaymentLogs() {
  const {
    users,
    transactions,
    paymentLogs,
    createPaymentLog,
    updatePaymentLog,
    deletePaymentLog,
    paymentPostings,postCredit,reversePayment,
  } = useApp()
  const { createNotification } = useNotifications()
  const borrowers = useMemo(() => users.filter((u) => u.role === 'user'), [users])
  const today = toISODate(new Date())
  const nameOf = (userId) => users.find((u) => u.id === userId)?.name ?? userId

  const [borrowerSel, setBorrowerSel] = useState(() => new Set()) // empty = all borrowers
  const [statusSel, setStatusSel] = useState(() => new Set()) // empty = all statuses
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState(null) // null = creating
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(null) // log id
  const [creditPicker,setCreditPicker]=useState(false),[creditBorrower,setCreditBorrower]=useState(''),[creditReview,setCreditReview]=useState(null)
  const [reversing,setReversing]=useState(null),[reverseReason,setReverseReason]=useState(''),[reverseConfirmed,setReverseConfirmed]=useState(false),[reverseError,setReverseError]=useState('')
  const openReversal=posting=>{setReversing({posting,key:crypto.randomUUID(),credit:users.find(u=>u.id===posting.user_id)?.creditBalance??0});setReverseReason('');setReverseConfirmed(false);setReverseError('')}
  const submitReversal=async()=>{setSaving(true);const r=await reversePayment({key:reversing.key,id:reversing.posting.id,reviewed:true,expectedCredit:String(reversing.credit),reason:reverseReason});setSaving(false);if(r.error)setReverseError(r.error);else setReversing(null)}
  const postingsById=useMemo(()=>new Map(paymentPostings.map(p=>[p.id,p])),[paymentPostings])
  const reversedIds=useMemo(()=>new Set(paymentPostings.filter(p=>p.reversal_of).map(p=>p.reversal_of)),[paymentPostings])
  const postingFor=log=>postingsById.get(log.sourcePostingId)
  const canReverse=posting=>posting&&!posting.reversal_of&&!reversedIds.has(posting.id)
  const blank = {
    userId: '',
    txnDate: today,
    reference: '',
    subject: '',
    dueDate: today,
    amountOwed: 0,
    method: PAY_LOG_METHODS[0],
    fundsApplied: 0,
    statusOverride: null, // null = use the computed allocation status
    remainingOverride: null, // null = use the computed remaining balance
    subjectTouched: false,
    owedTouched: false,
  }
  const [form, setForm] = useState(blank)

  const { remaining, status: computedStatus } = allocate(form.amountOwed, form.fundsApplied)
  const effectiveStatus = form.statusOverride ?? computedStatus
  // Admin may override the auto-computed Remaining Balance; until they do it
  // tracks the amounts (Amount Owed − Funds Applied).
  const effectiveRemaining = form.remainingOverride ?? remaining

  const openForm = () => {
    setForm(blank)
    setEditingId(null)
    setOpen(true)
  }

  const openEdit = (l) => {
    setForm({
      userId: l.userId,
      txnDate: l.txnDate,
      reference: l.reference,
      subject: l.subject,
      dueDate: l.dueDate,
      amountOwed: l.amountOwed,
      method: l.method ?? PAY_LOG_METHODS[0],
      fundsApplied: l.fundsApplied,
      statusOverride: l.allocStatus,
      remainingOverride: l.remainingBalance,
      subjectTouched: true,
      owedTouched: true,
    })
    setEditingId(l.id)
    setOpen(true)
  }

  // When borrower or due date changes, refresh the auto-filled fields the admin
  // hasn't manually overridden yet.
  const recompute = (next) => {
    const owed = next.owedTouched
      ? next.amountOwed
      : suggestedAmountOwed(transactions, next.userId, next.dueDate, today)
    const subject = next.subjectTouched ? next.subject : defaultSubject(next.dueDate)
    return { ...next, amountOwed: owed, subject }
  }
  const update = (patch) => setForm((f) => recompute({ ...f, ...patch }))

  const handleSave = async () => {
    if (!form.userId) return
    setSaving(true)
    if (editingId) {
      await updatePaymentLog(editingId, {
        txnDate: form.txnDate,
        reference: form.reference,
        subject: form.subject,
        dueDate: form.dueDate,
        amountOwed: form.amountOwed,
        method: form.method,
        fundsApplied: form.fundsApplied,
        remainingBalance: effectiveRemaining,
        allocStatus: effectiveStatus,
      })
    } else {
      const created = await createPaymentLog({
        userId: form.userId,
        txnDate: form.txnDate,
        reference: form.reference,
        subject: form.subject,
        dueDate: form.dueDate,
        amountOwed: form.amountOwed,
        method: form.method,
        fundsApplied: form.fundsApplied,
        remainingBalance: effectiveRemaining,
        status: effectiveStatus,
      })
      // Automation: notify the borrower of the recorded payment. Message is
      // dynamic per allocation status and carries the amounts. The recorded log
      // is the source of truth — a notify failure never fails the save.
      if (created) {
        try {
          await createNotification({
            autoEvent:'payment.recorded',eventPayload:{source_id:created.id,status:created.allocStatus,funds_applied:created.fundsApplied,remaining_balance:created.remainingBalance,reference:created.reference||'',amount:created.fundsApplied},
            ...paymentLogNotification(created),
            audience: 'targeted',
            targetUserIds: [created.userId],
          })
        } catch (e) {
          debugError('[payment-logs] payment notification failed:', e?.message ?? e)
        }
      }
      // Historical acknowledgements do not settle dues. Reviewed postings own
      // the atomic financial changes and their linked immutable history.
    }
    setSaving(false)
    setOpen(false)
  }

  const allRows = useMemo(() => {
    const q = query.trim().toLowerCase()
    // Only acknowledgement rows — there are no "carried forward" entries.
    const list = paymentLogs.filter((l) => {
      if (l.kind !== 'payment') return false
      if (borrowerSel.size > 0 && !borrowerSel.has(l.userId)) return false
      if (statusSel.size > 0 && !statusSel.has(l.allocStatus)) return false
      if (q) {
        const name = users.find((u) => u.id === l.userId)?.name ?? l.userId
        const hay = [name, l.reference, displayRecordReference(l.reference), l.subject, l.method, l.allocStatus, l.txnDate,
          l.dueDate, l.amountOwed, l.fundsApplied, l.remainingBalance]
          .map((v) => String(v ?? ''))
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    return [...list].sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
  }, [paymentLogs, borrowerSel, statusSel, query, users])

  const rows=allRows.filter(l=>!l.sourcePostingId)
  const postedRows=allRows.filter(l=>postingFor(l))
  const postedPag=usePagination(postedRows,10)
  const shownCash=postedRows.reduce((sum,l)=>sum+postingFigures(postingFor(l)).cash,0)

  const pag = usePagination(rows, 10)

  const totals = useMemo(
    () =>
      rows.reduce(
        (a, l) => ({
          amountOwed: a.amountOwed + (Number(l.amountOwed) || 0),
          fundsApplied: a.fundsApplied + (Number(l.fundsApplied) || 0),
          remaining: a.remaining + (Number(l.remainingBalance) || 0),
        }),
        { amountOwed: 0, fundsApplied: 0, remaining: 0 },
      ),
    [rows],
  )

  return (
    <>
      <PageHeader
        title="Payment Logs"
        subtitle="Review posted payments and account credit. Manual acknowledgements do not allocate funds or settle dues."
        action={
          <div className="flex flex-wrap gap-2">
            <RefreshButton />
            <Button variant="secondary" onClick={()=>{setCreditBorrower('');setCreditPicker(true)}}>Apply account credit</Button>
            <Button variant="gold" onClick={openForm}>
              <Icon name="plus" className="h-4 w-4" />
              Manual acknowledgement
            </Button>
          </div>
        }
      />
      <PaymentAdjustmentActivity />

      <Card className="mb-5">
        <CardHeader title="Posted payments & account credit" subtitle={`Net cash in shown entries: ${formatPeso(shownCash)} · ${postedRows.length} accounting entries`}/>
        <p className="px-5 pb-3 text-xs text-slate-500">Cash received, amounts applied to dues and credit changes are shown separately. Reversals retain the original entry. Receipt balances are snapshots and are not added together.</p>
        {postedRows.length===0?<EmptyState title="No reviewed postings" body="Approved allocations, credit applications and reversals will appear here."/>:<div className="divide-y divide-slate-100">{postedPag.pageItems.map(l=>{const posting=postingFor(l),figures=postingFigures(posting),reversed=reversedIds.has(posting.id);return <article key={l.id} className={'px-5 py-4 '+(!posting.reversal_of&&!reversed?'bg-emerald-50/50':'')}>
          <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="font-medium text-slate-900">{nameOf(l.userId)}</p><p className="mt-1 break-all text-xs text-slate-500">{formatDate(l.txnDate)} · {displayRecordReference(l.reference)}</p></div><span className={`rounded-full px-2 py-1 text-xs font-semibold ${posting.reversal_of||reversed?'bg-slate-100 text-slate-600':'bg-blue-50 text-blue-700'}`}>{posting.reversal_of?'Reversal':reversed?'Reversed':posting.cash_amount>0?'Payment posted':'Credit applied'}</span></div>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-slate-50 p-3 text-sm"><dt>Cash received</dt><dd className="text-right font-mono">{formatPeso(figures.cash)}</dd><dt>Applied to dues</dt><dd className="text-right font-mono">{formatPeso(figures.allocated)}</dd><dt>Credit change</dt><dd className="text-right font-mono">{formatPeso(figures.creditChange)}</dd></dl>
          {posting.note&&<p className="mt-2 break-words text-xs text-slate-600">{posting.note}</p>}
          {canReverse(posting)&&<div className="mt-3 flex justify-end"><Button variant="danger" onClick={()=>openReversal(posting)}>Review reversal</Button></div>}
        </article>})}</div>}
        {postedRows.length>0&&<Pagination page={postedPag.page} pageCount={postedPag.pageCount} pageSize={postedPag.pageSize} total={postedPag.total} start={postedPag.start} end={postedPag.end} onPageChange={postedPag.setPage} onPageSizeChange={postedPag.setPageSize} itemLabel="accounting entries"/>}
      </Card>

      <Card>
        <CardHeader
          title="Manual acknowledgements"
          subtitle={`${rows.filter((r) => r.kind === 'payment').length} payment${rows.filter((r) => r.kind === 'payment').length === 1 ? '' : 's'} logged`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                type="search"
                aria-label="Search payment logs"
                placeholder="Search…"
                className={`${inputClass} max-w-44`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <MultiSelect
                label="Status"
                options={PAY_LOG_STATUSES.map((s) => ({ value: s, label: s }))}
                selected={statusSel}
                onChange={setStatusSel}
                className="w-40"
              />
              <MultiSelect
                label="Borrower"
                options={borrowers.map((b) => ({ value: b.id, label: b.name }))}
                selected={borrowerSel}
                onChange={setBorrowerSel}
                className="w-48"
              />
            </div>
          }
        />
        {rows.length === 0 ? (
          <EmptyState
            icon="scroll"
            title="No payment logs found"
            body={
              paymentLogs.some((l) => l.kind === 'payment'&&!l.sourcePostingId)
                ? 'No logs match your search or status filter.'
                : 'Historical and manually recorded acknowledgements appear here. Reviewed postings are shown above.'
            }
          />
        ) : (
          <>
          {/* Mobile: stacked cards so every value stays visible (no clipping). */}
          <div className="md:hidden">
            {pag.pageItems.map((l) => {
              const isCarry = l.kind === 'carry'
              return (
                <div
                  key={l.id}
                  className={`border-b border-slate-100 px-3 py-3 ${isCarry ? 'bg-slate-50/60' : ''} ${l.consumed ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-slate-900">{nameOf(l.userId)}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                        {formatDate(l.txnDate)}
                        {l.method ? ` · ${l.method}` : ''}
                        {l.reference ? ` · Ref ${displayRecordReference(l.reference)}` : ''}
                      </p>
                    </div>
                    <Badge status={allocBadge[l.allocStatus] ?? 'upcoming'}>{l.allocStatus}</Badge>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-600">
                    {isCarry && <Icon name="list" className="mr-1 inline h-3 w-3 align-text-bottom" />}
                    {l.subject}
                    {l.consumed && <span className="ml-1 italic">(applied)</span>}
                  </p>
                  <div className="mt-1.5 flex items-end justify-between gap-2">
                    <div className="text-[11px] leading-snug text-slate-500">
                      {!isCarry && (
                        <>
                          Owed <span className="font-mono text-slate-700">{formatPeso(l.amountOwed)}</span> · Applied{' '}
                          <span className="font-mono text-slate-700">{formatPeso(l.fundsApplied)}</span> ·{' '}
                        </>
                      )}
                      Remaining{' '}
                      <span className="font-mono font-semibold text-slate-900">{formatPeso(l.remainingBalance)}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {!isCarry && !l.sourcePostingId && (
                        <button
                          onClick={() => openEdit(l)}
                          aria-label="Edit log"
                          className="cursor-pointer rounded-md p-1.5 text-slate-400 transition-colors duration-200 hover:bg-slate-100 hover:text-navy-700"
                        >
                          <Icon name="pencil" className="h-4 w-4" />
                        </button>
                      )}
                      {!l.sourcePostingId&&<button
                        onClick={() => setConfirmDelete(l.id)}
                        aria-label="Delete log"
                        className="cursor-pointer rounded-md p-1.5 text-slate-400 transition-colors duration-200 hover:bg-red-50 hover:text-red-600"
                      >
                        <Icon name="trash" className="h-4 w-4" />
                      </button>}
                      {canReverse(postingFor(l))&&<Button variant="danger" onClick={()=>openReversal(postingFor(l))}>Reverse</Button>}
                    </div>
                  </div>
                </div>
              )
            })}
            <div className="flex items-center justify-between border-t-2 border-slate-200 bg-navy-50/70 px-3 py-3 text-[11px] font-semibold text-navy-900">
              <span>Totals ({rows.length} payment{rows.length === 1 ? '' : 's'})</span>
              <span className="text-xs">Receipt snapshots</span>
            </div>
          </div>

          {/* Desktop / tablet: full table. */}
          <div className="hidden overflow-x-auto px-1 py-2 md:block">
            <table className="w-full min-w-[920px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-2">Txn Date</th>
                  <th className="px-3 py-2">Borrower</th>
                  <th className="px-3 py-2">Reference</th>
                  <th className="px-3 py-2">Subject</th>
                  <th className="px-3 py-2">Method</th>
                  <th className="px-3 py-2 text-right">Amount Owed</th>
                  <th className="px-3 py-2 text-right">Funds Applied</th>
                  <th className="px-3 py-2 text-right">Remaining</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {pag.pageItems.map((l) => {
                  const isCarry = l.kind === 'carry'
                  return (
                    <tr
                      key={l.id}
                      className={`border-b border-slate-50 ${isCarry ? 'bg-slate-50/60 text-slate-500' : ''} ${l.consumed ? 'opacity-60' : ''}`}
                    >
                      <td className="px-3 py-2 whitespace-nowrap">{formatDate(l.txnDate)}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{nameOf(l.userId)}</td>
                      <td className="px-3 py-2">{displayRecordReference(l.reference) || '—'}</td>
                      <td className="px-3 py-2">
                        {isCarry && <Icon name="list" className="mr-1 inline h-3.5 w-3.5 align-text-bottom" />}
                        {l.subject}
                        {l.consumed && <span className="ml-1 text-xs italic">(applied)</span>}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{l.method ?? '—'}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {isCarry ? '—' : formatPeso(l.amountOwed)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {isCarry ? '—' : formatPeso(l.fundsApplied)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">{formatPeso(l.remainingBalance)}</td>
                      <td className="px-3 py-2">
                        <Badge status={allocBadge[l.allocStatus] ?? 'upcoming'}>{l.allocStatus}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {!isCarry && !l.sourcePostingId && (
                          <button
                            onClick={() => openEdit(l)}
                            aria-label="Edit log"
                            className="mr-1 cursor-pointer rounded-md p-1.5 text-slate-400 transition-colors duration-200 hover:bg-slate-100 hover:text-navy-700"
                          >
                            <Icon name="pencil" className="h-4 w-4" />
                          </button>
                        )}
                        {!l.sourcePostingId&&<button
                          onClick={() => setConfirmDelete(l.id)}
                          aria-label="Delete log"
                          className="cursor-pointer rounded-md p-1.5 text-slate-400 transition-colors duration-200 hover:bg-red-50 hover:text-red-600"
                        >
                          <Icon name="trash" className="h-4 w-4" />
                        </button>}
                        {canReverse(postingFor(l))&&<Button variant="danger" onClick={()=>openReversal(postingFor(l))}>Reverse</Button>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-navy-50/70 text-xs font-semibold text-navy-900">
                  <td className="px-3 py-2" colSpan={5}>
                    Totals ({rows.length} payment{rows.length === 1 ? '' : 's'})
                  </td>
                  <td className="px-3 py-2 text-right font-mono">—</td>
                  <td className="px-3 py-2 text-right font-mono">{formatPeso(totals.fundsApplied)}</td>
                  <td className="px-3 py-2 text-right font-mono">—</td>
                  <td className="px-3 py-2" colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
          </>
        )}
        {rows.length > 0 && (
          <Pagination
            page={pag.page}
            pageCount={pag.pageCount}
            pageSize={pag.pageSize}
            total={pag.total}
            start={pag.start}
            end={pag.end}
            onPageChange={pag.setPage}
            onPageSizeChange={pag.setPageSize}
            itemLabel="payments"
          />
        )}
      </Card>

      <Modal open={creditPicker} title="Choose a borrower for account credit" onClose={()=>setCreditPicker(false)} footer={<Button disabled={!borrowers.some(b=>b.id===creditBorrower&&b.creditBalance>0)} onClick={()=>{setCreditReview(borrowers.find(b=>b.id===creditBorrower));setCreditPicker(false)}}>Review allocation</Button>}>
        <Field label="Borrower" htmlFor="credit-borrower"><select id="credit-borrower" value={creditBorrower} onChange={e=>setCreditBorrower(e.target.value)} className={inputClass}><option value="">Select borrower</option>{borrowers.filter(b=>b.creditBalance>0).map(b=><option key={b.id} value={b.id}>{b.name} · {formatPeso(b.creditBalance)} credit</option>)}</select></Field>
        {!borrowers.some(b=>b.creditBalance>0)&&<p className="mt-3 text-sm text-slate-500">No borrower currently has unapplied account credit.</p>}
      </Modal>
      {creditReview&&<PaymentAllocationDialog key={creditReview.id} borrower={creditReview} transactions={transactions} onSubmit={postCredit} onClose={()=>setCreditReview(null)}/>}
      <Modal open={!!reversing} title="Reverse payment posting" onClose={()=>!saving&&setReversing(null)} footer={<><Button variant="secondary" disabled={saving} onClick={()=>setReversing(null)}>Cancel</Button><Button variant="danger" disabled={saving||!reverseConfirmed||reverseReason.trim().length<10} onClick={submitReversal}>{saving?'Reversing…':'Confirm reversal'}</Button></>}>
        <p className="text-sm text-slate-600">This restores the allocated dues and reverses the credit movement. The original proof and history remain visible. It does not issue a refund.</p>
        <p className="my-3 text-sm font-medium">Posting amount: {formatPeso(Number(reversing?.posting.cash_amount||0)+Number(reversing?.posting.credit_used||0))} · Current credit: {formatPeso(reversing?.credit||0)}</p>
        <Field label="Reason (10–2000 characters)" htmlFor="reversal-reason"><textarea id="reversal-reason" rows={3} maxLength={2000} disabled={saving||!!reverseError} value={reverseReason} onChange={e=>setReverseReason(e.target.value)} className={inputClass}/></Field>
        <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={reverseConfirmed} disabled={saving||!!reverseError} onChange={e=>setReverseConfirmed(e.target.checked)}/>I reviewed the original allocation and its credit movement.</label>
        {reverseError&&<p role="alert" className="mt-3 text-sm text-red-700">{reverseError} Retry keeps the same request. If balances changed, cancel, refresh and review again.</p>}
      </Modal>
      <Modal
        open={open}
        title={editingId ? 'Edit Payment Log' : 'Record Payment'}
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="gold" onClick={handleSave} disabled={!form.userId || saving}>
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Save log'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Borrower" htmlFor="pl-borrower">
            <select
              id="pl-borrower"
              className={inputClass}
              value={form.userId}
              disabled={!!editingId}
              onChange={(e) => update({ userId: e.target.value })}
            >
              <option value="">Select a borrower…</option>
              {borrowers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Transaction Date" htmlFor="pl-txndate">
              <input
                id="pl-txndate"
                type="date"
                className={inputClass}
                value={form.txnDate ?? ''}
                onChange={(e) => update({ txnDate: e.target.value })}
              />
            </Field>
            <Field
              label="Due Date"
              htmlFor="pl-duedate"
              hint="Amount Owed sums unpaid + past-due up to this date."
            >
              <input
                id="pl-duedate"
                type="date"
                className={inputClass}
                value={form.dueDate ?? ''}
                onChange={(e) => update({ dueDate: e.target.value })}
              />
            </Field>
          </div>

          <Field label="Transaction Reference #" htmlFor="pl-ref">
            <input
              id="pl-ref"
              type="text"
              className={inputClass}
              placeholder="e.g. GC-20260617-001"
              value={form.reference}
              onChange={(e) => update({ reference: e.target.value })}
            />
          </Field>

          <Field label="Subject" htmlFor="pl-subject">
            <input
              id="pl-subject"
              type="text"
              className={inputClass}
              value={form.subject}
              onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value, subjectTouched: true }))}
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Amount Owed" htmlFor="pl-owed" hint="Auto-filled; editable.">

              <CurrencyInput
                id="pl-owed"
                value={form.amountOwed}
                onValueChange={(v) => setForm((f) => ({ ...f, amountOwed: v ?? 0, owedTouched: true }))}
              />
            </Field>
            <Field label="Payment Method" htmlFor="pl-method">
              <select
                id="pl-method"
                className={inputClass}
                value={form.method}
                onChange={(e) => update({ method: e.target.value })}
              >
                {PAY_LOG_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Funds Applied" htmlFor="pl-funds">
              <CurrencyInput
                id="pl-funds"
                value={form.fundsApplied}
                onValueChange={(v) => update({ fundsApplied: v ?? 0 })}
              />
            </Field>
            <Field
              label="Status"
              htmlFor="pl-status"
              hint="Auto from amounts; override to Credited if applicable."
            >
              <select
                id="pl-status"
                className={inputClass}
                value={effectiveStatus}
                onChange={(e) => setForm((f) => ({ ...f, statusOverride: e.target.value }))}
              >
                {PAY_LOG_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="flex items-end justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
            <Field
              label="Remaining Balance"
              htmlFor="pl-remaining"
              hint="Auto-computed from the amounts; editable. Negative = still owed."
            >
              <CurrencyInput
                id="pl-remaining"
                allowNegative
                value={effectiveRemaining}
                onValueChange={(v) => setForm((f) => ({ ...f, remainingOverride: v ?? 0 }))}
              />
            </Field>
            <Badge status={allocBadge[effectiveStatus] ?? 'upcoming'}>{effectiveStatus}</Badge>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!confirmDelete}
        title="Delete payment log?"
        onClose={() => setConfirmDelete(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await deletePaymentLog(confirmDelete)
                setConfirmDelete(null)
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          This permanently removes the log entry. Any carry it generated stays for the record but is
          detached. This does not affect the amortization ledger.
        </p>
      </Modal>
    </>
  )
}
