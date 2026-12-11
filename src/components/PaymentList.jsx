import { displayRecordReference } from '../lib/displayRecordReference.js'
import {sortPaymentProofs} from '../lib/paymentProofSorting'
import { companionEnabled } from '../lib/serviceEndpoint'
import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { useAnnouncements } from '../context/AnnouncementsContext'
import Icon from './Icon'
import {SearchInput,  Badge, Button, EmptyState, Field, Modal, inputClass } from './ui'
import { formatDate, formatPeso } from '../lib/amortization'
import Pagination from './Pagination'
import { usePagination } from '../hooks/usePagination'
import PaymentAllocationDialog from './PaymentAllocationDialog'

const TABS = ['pending', 'approved', 'rejected', 'all']

// Auto toast templates fired on review, with built-in fallbacks if the admin
// hasn't created the named templates in the Announcements tab yet.
const APPROVE_TOAST = {
  templateName: 'Payment posted',
  fallback: { title: '✅ Payment posted', body: 'Your proof of payment was verified and posted to your account. Thank you!' },
}
const REJECT_TOAST = {
  templateName: 'Payment unsuccessful',
  fallback: { title: '⚠️ Payment unsuccessful', body: 'Your proof of payment could not be verified. Please review the note on your submission and re-upload.' },
}

// Shared proof-of-payment list used by the admin Verification Queue (and the
// Overview mirror) with review actions, and by the borrower's My Payments /
// Recent Payments read-only (View + Download, no Approve/Reject).
export default function PaymentList({
  payments,
  canReview = false,
  showTabs = true,
  showControls = false, // adds a search box + Date/Amount sort (My Payments)
  showBorrower = false,
  defaultTab,
  emptyBody = 'No submissions yet.',
  pageSize = 0, // 0 = no pagination (default); >0 paginates the list
}) {
  const { users, loans,transactions, reviewPayment, getProofUrl, deletePayment } = useApp()
  const { triggerTemplateToast } = useAnnouncements()

  // Approve / reject, then push the matching one-time toast to that borrower.
  const approve = async (p,allocation) => {
    const result=await reviewPayment(p.id,'approved',allocation.note,allocation);
    if(result?.error)return result;
    if(!companionEnabled)triggerTemplateToast({ ...APPROVE_TOAST, userId:p.userId });
    return result;
  }
  const reject = async (p, note) => {
    setBusy(true);setReviewError('');const result=await reviewPayment(p.id,'rejected',note);setBusy(false);
    if(result?.error){setReviewError(result.error);return false;}
    if(!companionEnabled)triggerTemplateToast({ ...REJECT_TOAST, userId:p.userId });return true;
  }
  // Admin queue defaults to "pending" (work to do); the borrower's own history
  // defaults to "all" so approved/rejected proofs aren't hidden.
  const [filter, setFilter] = useState(defaultTab ?? (showTabs ? 'pending' : 'all'))
  const [rejecting, setRejecting] = useState(null)
  const [allocating,setAllocating]=useState(null)
  const [note, setNote] = useState('')
  const [viewing, setViewing] = useState(null)
  const [deleting, setDeleting] = useState(null) // payment pending delete confirm
  const [busy, setBusy] = useState(false)
  const [reviewError,setReviewError]=useState('')
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState('date') // date | amount
  const [sortDir, setSortDir] = useState('desc')
  const toggleSort = (k) => {
    if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(k)
      setSortDir('asc')
    }
  }

  const base = payments.filter((p) => filter === 'all' || p.status === filter && !p.retractedAt)
  const q = query.trim().toLowerCase()
  // Search + sort only when the host opts in (My Payments); otherwise the list
  // keeps the caller's original order (dashboard preview, admin queue).
  const list = !showControls
    ? base
    : sortPaymentProofs(base
        .filter((p) => {
          if (!q) return true
          const borrower = users.find((u) => u.id === p.userId)?.name ?? ''
          const loan = loans.find((l) => l.id === p.loanId)?.label ?? ''
          const hay = `${borrower} ${loan} ${p.method ?? ''} ${p.reference ?? ''} ${p.fileName ?? ''} ${p.amount}`.toLowerCase()
          return hay.includes(q)
        })
      ,users,sortKey,sortDir)
  const pendingCount = payments.filter((p) => p.status === 'pending' && !p.retractedAt).length
  const paginate = pageSize > 0
  const pag = usePagination(list, paginate ? pageSize : 1)
  const rows = paginate ? pag.pageItems : list

  const hasProof = (p) => !!(p.fileUrl || p.filePath)
  const openProof = async (p) => {
    const url = await getProofUrl(p)
    if (url) setViewing({ ...p, fileUrl: url })
  }
  const downloadProof = async (p) => {
    const url = await getProofUrl(p)
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = p.fileName
    a.click()
  }
  const confirmReject = async () => {
    if(!await reject(rejecting, note.trim()))return;
    setRejecting(null)
    setNote('')
  }
  const confirmDelete = async () => {
    setBusy(true)
    await deletePayment(deleting)
    setBusy(false)
    setDeleting(null)
  }

  return (
    <>
      {reviewError&&<p role="alert" className="px-5 text-red-600">{reviewError}</p>}
      {showTabs && (
        <div
          className="flex flex-wrap gap-2 px-5 pt-4"
          role="tablist"
          aria-label="Filter payments by status"
        >
          {TABS.map((f) => (
            <button
              key={f}
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={`min-h-9 cursor-pointer rounded-full px-3.5 py-1 text-sm font-medium capitalize transition-colors duration-200 ${
                filter === f
                  ? 'bg-navy-800 text-white'
                  : 'border border-slate-300 bg-white/70 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {f}
              {f === 'pending' && pendingCount > 0 && (
                <span className="ml-1.5 text-xs opacity-80">({pendingCount})</span>
              )}
            </button>
          ))}
        </div>
      )}

      {showControls && payments.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-5 pt-3">
          <SearchInput
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={showBorrower?"Search borrower, reference, method…":"Search reference, method, loan…"}
            aria-label="Search payments"
            className={`${inputClass} sm:max-w-[16rem]`}
          />
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500">Sort</span>
            <div className="flex rounded-lg border border-slate-300 p-0.5">
              {[
                ['date', 'Date'],
                ['amount', 'Amount'],
                ...(showBorrower?[['borrower','Borrower']]:[]),
              ].map(([k, t]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => toggleSort(k)}
                  aria-pressed={sortKey === k}
                  className={`min-h-8 cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    sortKey === k ? 'bg-navy-800 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {sortKey === k ? `${t} ${sortDir === 'asc' ? '↑' : '↓'}` : t}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState icon="upload" title="Nothing here" body={emptyBody} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((p) => {
            const borrower = users.find((u) => u.id === p.userId)
            const loan = loans.find((l) => l.id === p.loanId)
            // Status-themed thumbnail (approved=green check, rejected=red x,
            // pending=amber clock) instead of a flat gray file icon.
            const thumb =
              {
                approved: {
                  wrap: 'border-emerald-200 bg-emerald-50 hover:border-emerald-400',
                  circle: 'bg-emerald-100 text-emerald-600',
                  icon: 'check',
                },
                rejected: {
                  wrap: 'border-red-200 bg-red-50 hover:border-red-400',
                  circle: 'bg-red-100 text-red-600',
                  icon: 'x',
                },
                pending: {
                  wrap: 'border-amber-200 bg-amber-50 hover:border-amber-400',
                  circle: 'bg-amber-100 text-amber-600',
                  icon: 'clock',
                },
              }[p.status] ?? {
                wrap: 'border-slate-200 bg-slate-50 hover:border-navy-400',
                circle: 'bg-slate-100 text-slate-500',
                icon: p.fileType === 'pdf' ? 'file' : 'image',
              }
            return (
              <li key={p.id} className="px-5 py-4">
                <div className="flex items-start gap-4 sm:items-center">
                  <button
                    type="button"
                    onClick={() => hasProof(p) && openProof(p)}
                    disabled={!hasProof(p)}
                    aria-label={`View proof ${p.fileName} (${p.status})`}
                    title={hasProof(p) ? 'View proof' : 'File unavailable'}
                    className={`flex h-14 w-14 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${thumb.wrap}`}
                  >
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full ${thumb.circle}`}>
                      <Icon name={thumb.icon} className="h-4 w-4" strokeWidth={2.5} />
                    </span>
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                      {p.fileType}
                    </span>
                  </button>

                  {/* Text + actions stack on mobile, then share one row from
                      sm up. Stacking sidesteps a Safari (WebKit) flex-wrap bug
                      where a growing `flex-1 min-w-0` column collapses to 0
                      width and its text overflows on top of the action
                      buttons — Blink/Android wrapped it correctly instead. */}
                  <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 sm:flex-1">
                    <p className="font-medium text-slate-900">
                      {showBorrower && <span>{borrower?.name ?? p.userId} · </span>}
                      <span className="font-mono text-sm text-slate-700">{formatPeso(p.amount)}</span>
                    </p>
                    {/* On mobile, wrap fully (no clipping) at a smaller size;
                        keep the desktop single-line truncation unchanged. */}
                    <p className="text-[11px] leading-snug text-slate-500 md:truncate md:text-xs md:leading-normal">
                      {loan?.label || displayRecordReference(p.loanId, 'LOAN') || 'Payment'} · {p.method} · Ref {p.reference}
                    </p>
                    {p.allocations?.length>0&&<details className="text-xs text-slate-600"><summary>{p.postedAt?'Posted':'Requested'} allocation · {p.allocations.length} items</summary>{p.allocations.map(x=><p key={x.id}>{x.description} · {x.dueDate} · {formatPeso(x.amount)}</p>)}{!p.postedAt&&<p>The lender reviews the final allocation before posting.</p>}</details>}
                    {p.postedAt&&<p className="text-xs font-medium text-emerald-700">Posted to account · retained for audit</p>}
                    {canReview&&p.status==='pending'&&p.manualReviewReason&&<p className="mt-1 text-xs font-medium text-amber-800">{p.manualReviewReason}</p>}
                    {p.submissionNotes&&<p className="text-xs text-slate-500">Borrower notes: {p.submissionNotes}</p>}
                    <p className="text-[11px] leading-snug text-slate-400 md:truncate md:text-xs md:leading-normal">
                      {p.fileName}
                    </p>
                    <p className="flex flex-wrap gap-x-3 text-xs text-slate-600">
                      <span>Submitted date · {formatDate(p.submittedAt)}</span>
                      {p.status === 'approved' && !p.retractedAt
                        ? <span className="font-medium text-emerald-700">Approved date · {p.reviewedAt || p.postedAt ? formatDate(p.reviewedAt || p.postedAt) : '—'}</span>
                        : p.reviewedAt && <span>Reviewed date · {formatDate(p.reviewedAt)}</span>}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    {hasProof(p) && (
                      <>
                        <Button
                          variant="ghost"
                          className="!min-h-9 !px-2.5"
                          onClick={() => openProof(p)}
                          aria-label={`View proof ${p.fileName}`}
                        >
                          <Icon name="eye" className="h-4 w-4" />
                          View
                        </Button>
                        <button
                          onClick={() => downloadProof(p)}
                          aria-label={`Download proof ${p.fileName}`}
                          title="Download proof"
                          className="cursor-pointer rounded-lg p-2 text-slate-500 transition-colors duration-200 hover:bg-navy-50 hover:text-navy-800"
                        >
                          <Icon name="download" className="h-4 w-4" />
                        </button>
                      </>
                    )}
                    {canReview&&!p.postedAt&&<button
                      onClick={() => setDeleting(p)}
                      aria-label={`Delete proof ${p.fileName}`}
                      title="Delete proof permanently"
                      className="cursor-pointer rounded-lg p-2 text-slate-500 transition-colors duration-200 hover:bg-red-50 hover:text-red-600"
                    >
                      <Icon name="trash" className="h-4 w-4" />
                    </button>}
                    {p.retractedAt?<span className="text-xs text-slate-500">Withdrawn</span>:p.status==='approved'?<span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800" >{p.approvalSource==='automatic'?'Auto-approved':p.approvalSource==='lender'?'Approved by lender':'Approved'}</span>:p.status==='pending'&&p.manualReviewReason?<span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">Pending manual review</span>:<Badge status={p.status} />}
                    {canReview && !p.retractedAt &&
                      (p.status === 'pending' ? (
                        <>
                          <Button
                            variant="primary"
                            className="!min-h-9 !px-3"
                            disabled={busy} onClick={() => setAllocating(p)}
                          >
                            <Icon name="check" className="h-4 w-4" />
                            Review & post
                          </Button>
                          <Button
                            variant="danger"
                            className="!min-h-9 !px-3"
                            onClick={() => setRejecting(p)}
                          >
                            <Icon name="x" className="h-4 w-4" />
                            Reject
                          </Button>
                        </>
                      ) : !p.postedAt&&(
                        <Button
                          variant="ghost"
                          className="!min-h-9 !px-3"
                          disabled={busy} onClick={async()=>{const r=await reviewPayment(p.id,'pending');if(r?.error)setReviewError(r.error)}}
                        >
                          Re-open
                        </Button>
                      ))}
                  </div>
                  </div>
                </div>
                {p.status === 'rejected' && p.note && (
                  <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                    <span className="font-semibold">Admin note:</span> {p.note}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {paginate && list.length > 0 && (
        <Pagination
          page={pag.page}
          pageCount={pag.pageCount}
          pageSize={pag.pageSize}
          total={pag.total}
          start={pag.start}
          end={pag.end}
          onPageChange={pag.setPage}
          onPageSizeChange={pag.setPageSize}
          pageSizeOptions={[8, 15, 25, 50]}
          itemLabel="proofs"
        />
      )}

      {/* Reject reason (admin only) */}
      {allocating&&<PaymentAllocationDialog key={allocating.id} proof={allocating} borrower={users.find(u=>u.id===allocating.userId)} transactions={transactions} onSubmit={allocation=>approve(allocating,allocation)} onClose={()=>setAllocating(null)}/>}
      <Modal
        open={!!rejecting}
        title="Reject payment proof"
        onClose={() => setRejecting(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmReject}>
              Reject submission
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          The borrower will see this submission marked <Badge status="rejected" /> along with your
          note. They can re-upload a corrected proof.
        </p>
        <div className="mt-4">
          <Field label="Reason (shown to borrower)" htmlFor="reject-note">
            <textarea
              id="reject-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={inputClass}
              placeholder="e.g. Reference number not legible. Please re-upload a clearer photo."
            />
          </Field>
        </div>
      </Modal>

      {/* Delete confirmation (both roles) */}
      <Modal
        open={!!deleting}
        title="Delete proof of payment"
        onClose={() => !busy && setDeleting(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} disabled={busy}>
              <Icon name="trash" className="h-4 w-4" />
              {busy ? 'Deleting…' : 'Delete permanently'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          This permanently deletes the proof <span className="font-semibold">{deleting?.fileName}</span>{' '}
          and its file from storage. This cannot be undone.
        </p>
      </Modal>

      {/* Proof preview */}
      <Modal
        open={!!viewing}
        title={viewing?.fileName ?? 'Proof of payment'}
        onClose={() => setViewing(null)}
        footer={
          viewing && (
            <a
              href={viewing.fileUrl}
              download={viewing.fileName}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-navy-800 px-4 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-navy-700"
            >
              <Icon name="download" className="h-4 w-4" />
              Download
            </a>
          )
        }
      >
        {viewing &&
          (viewing.fileUrl.startsWith('data:image') || viewing.fileType === 'image' ? (
            <img
              src={viewing.fileUrl}
              alt={`Proof of payment: ${viewing.fileName}`}
              className="mx-auto max-h-[55vh] rounded-lg border border-slate-200"
            />
          ) : (
            <iframe
              src={viewing.fileUrl}
              title={`Proof of payment: ${viewing.fileName}`}
              className="h-[55vh] w-full rounded-lg border border-slate-200"
            />
          ))}
      </Modal>
    </>
  )
}
