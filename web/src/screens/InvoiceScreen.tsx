import { Check, ExternalLink, FileText, Pencil, Upload, X } from 'lucide-react';
import { DragEvent, useEffect, useRef, useState } from 'react';
import { api, apiFile, apiUpload } from '../api';
import { InvoiceReview } from '../components/InvoiceReview';
import { Banner, Card, DeleteButton, EmptyState, Field, Input, Screen } from '../components/ui';
import { useData } from '../data/DataContext';
import { Invoice } from '../types';
import { formatRelativeDate, toISODate } from '../utils/date';
import { formatMoney } from '../utils/money';

const ACCEPT = '.pdf,application/pdf';
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_NAME = 100;

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** "uploaded today" / "uploaded on Wed, 10 Dec 2026". The backend's times are UTC, sometimes without a "Z". */
const uploadedWhen = (createdAt: string) => {
  const utc = /[zZ]|[+-]\d\d:\d\d$/.test(createdAt) ? createdAt : `${createdAt}Z`;
  const day = formatRelativeDate(toISODate(new Date(utc)));
  return day === 'Today' || day === 'Yesterday' ? `uploaded ${day.toLowerCase()}` : `uploaded on ${day}`;
};

/**
 * Upload PDF bills, read them, review the suggested expenses and save them. The reading happens on
 * the backend (backend/app/invoice_reader.py); PDFs it can't read are added by hand instead.
 */
export function InvoiceScreen({ onAddManually }: { onAddManually: () => void }) {
  const symbol = useData().data.settings.preferences.currencySymbol;
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [readingId, setReadingId] = useState<number | null>(null);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  /** The invoice whose reading just failed: shows "Add manually" with the error. */
  const [failedId, setFailedId] = useState<number | null>(null);
  const [listMessage, setListMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);

  const canReview = (i: Invoice) => !!i.reading || i.transactionIds.length > 0;
  const reviewing = invoices?.find((i) => i.id === reviewingId && canReview(i)) ?? null;

  const replaceInvoice = (saved: Invoice) =>
    setInvoices((list) => (list ?? []).map((i) => (i.id === saved.id ? saved : i)));

  useEffect(() => {
    if (reviewingId !== null) reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [reviewingId]);

  /** Reads the PDF on the backend, then opens the review. */
  const read = async (invoice: Invoice) => {
    if (readingId !== null) return;
    setListError(null);
    setListMessage(null);
    setFailedId(null);
    setReadingId(invoice.id);
    try {
      const saved = await api<Invoice>('POST', `/invoices/${invoice.id}/read`);
      replaceInvoice(saved);
      setReviewingId(saved.id);
    } catch (err) {
      setListError(`“${invoice.name || invoice.filename}”: ${(err as Error).message}`);
      setFailedId(invoice.id);
      // The backend marks it unreadable; show that in the list too.
      setInvoices((list) =>
        (list ?? []).map((i) =>
          i.id === invoice.id && i.status !== 'added' ? { ...i, status: 'unreadable', reading: null } : i,
        ),
      );
    } finally {
      setReadingId(null);
    }
  };

  const review = (invoice: Invoice) => {
    setListMessage(null);
    setReviewingId(invoice.id);
  };

  const onSaved = async (count: number) => {
    setReviewingId(null);
    setListMessage(`Saved ${count} ${count === 1 ? 'transaction' : 'transactions'}. You'll find them in History.`);
    try {
      setInvoices(await api<Invoice[]>('GET', '/invoices'));
    } catch {
      // The list just shows the old status until the next visit.
    }
  };

  const statusText = (invoice: Invoice) => {
    if (invoice.status === 'added')
      return `${invoice.addedCount} ${invoice.addedCount === 1 ? 'transaction' : 'transactions'} added`;
    if (invoice.status === 'read' && invoice.reading) {
      const n = invoice.reading.lines.length;
      const total = invoice.reading.total !== null ? ` · ${formatMoney(invoice.reading.total, symbol)}` : '';
      return `read: ${n} ${n === 1 ? 'line' : 'lines'}${total}, not added yet`;
    }
    if (invoice.status === 'unreadable') return 'not able to process: add manually';
    return 'not read yet';
  };

  useEffect(() => {
    api<Invoice[]>('GET', '/invoices')
      .then(setInvoices)
      .catch((err: Error) => {
        setInvoices([]);
        setError(err.message);
      });
  }, []);

  const upload = async (file: File | undefined) => {
    if (!file || uploading) return;
    setSavedMessage(null);
    // Checked here too so a wrong file fails at once, without sending 10+ MB first.
    if (file.size > MAX_BYTES) {
      setError(`“${file.name}” is ${formatSize(file.size)}. Files can be up to 10 MB.`);
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const name = newName.trim();
      const saved = await apiUpload<Invoice>('/invoices', file, name ? { name } : {});
      setInvoices((list) => [saved, ...(list ?? [])]);
      setSavedMessage(`Uploaded “${saved.name || saved.filename}”.`);
      setNewName('');
    } catch (err) {
      setError(`Couldn't upload: ${(err as Error).message}`);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void upload(event.dataTransfer.files[0]);
  };

  const open = async (invoice: Invoice) => {
    // Open the tab now: browsers block tabs opened after waiting for the download.
    const tab = window.open('', '_blank');
    try {
      const url = URL.createObjectURL(await apiFile(`/invoices/${invoice.id}/file`));
      if (tab) tab.location.href = url;
      else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      tab?.close();
      setError(`Couldn't open “${invoice.filename}”: ${(err as Error).message}`);
    }
  };

  const startEditing = (invoice: Invoice) => {
    setEditingId(invoice.id);
    setEditName(invoice.name);
    setEditError(null);
    setConfirmDeleteId(null);
  };

  const saveName = async (invoice: Invoice) => {
    const name = editName.trim();
    if (name === invoice.name) {
      setEditingId(null);
      return;
    }
    try {
      const saved = await api<Invoice>('PATCH', `/invoices/${invoice.id}`, { name });
      replaceInvoice(saved);
      setEditingId(null);
    } catch (err) {
      setEditError(`Couldn't save: ${(err as Error).message}`);
    }
  };

  const remove = async (invoice: Invoice) => {
    if (confirmDeleteId !== invoice.id) {
      setConfirmDeleteId(invoice.id);
      return;
    }
    setConfirmDeleteId(null);
    try {
      await api('DELETE', `/invoices/${invoice.id}`);
      setInvoices((list) => (list ?? []).filter((i) => i.id !== invoice.id));
      if (reviewingId === invoice.id) setReviewingId(null);
    } catch (err) {
      setError(`Couldn't delete: ${(err as Error).message}`);
    }
  };

  return (
    <Screen title="Add Invoice">
      <Card
        title="Upload an invoice"
        description="A digital PDF bill, like the invoices from Swiggy Instamart, up to 10 MB."
      >
        <Field label="Name (optional)">
          <Input
            value={newName}
            onChangeText={setNewName}
            maxLength={MAX_NAME}
            placeholder="e.g. Big Bazaar groceries, Dec"
            aria-label="Name for the invoice (optional)"
          />
        </Field>
        <label
          className={`dropzone${dragging ? ' dragging' : ''}${uploading ? ' busy' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <Upload size={26} />
          <span className="strong">{uploading ? 'Uploading…' : 'Choose a file'}</span>
          <span className="muted">or drop it here</span>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="visually-hidden"
            disabled={uploading}
            onChange={(e) => void upload(e.target.files?.[0])}
          />
        </label>
        {error && <Banner kind="error" text={error} />}
        {savedMessage && <Banner kind="success" text={savedMessage} />}
      </Card>

      {reviewing && (
        <div ref={reviewRef} className="scroll-anchor">
          <InvoiceReview
            key={reviewing.id}
            invoice={reviewing}
            onSaved={(count) => void onSaved(count)}
            onClose={() => setReviewingId(null)}
          />
        </div>
      )}

      <Card
        title="Uploaded invoices"
        description="Read an invoice to list its expenses. You check them before they're saved."
      >
        {listError && <Banner kind="error" text={listError} />}
        {listError && failedId !== null && (
          <button type="button" className="btn-secondary add-manually" onClick={onAddManually}>
            Add transactions manually
          </button>
        )}
        {listMessage && <Banner kind="success" text={listMessage} />}
        {invoices === null && <EmptyState text="Loading…" />}
        {invoices?.length === 0 && <EmptyState text="No invoices yet." />}
        {invoices?.map((invoice) => {
          if (editingId === invoice.id) {
            return (
              <div key={invoice.id} className="list-row">
                <div className="row gap-8">
                  <Input
                    small
                    className="flex-1"
                    value={editName}
                    maxLength={MAX_NAME}
                    placeholder={invoice.filename}
                    aria-label={`Name for ${invoice.filename}`}
                    onChangeText={(text) => {
                      setEditName(text);
                      setEditError(null);
                    }}
                    onSubmit={() => void saveName(invoice)}
                    onKeyDown={(e) => e.key === 'Escape' && setEditingId(null)}
                    autoFocus
                  />
                  <button
                    type="button"
                    className="icon-btn primary"
                    aria-label="Save name"
                    title="Save"
                    onClick={() => void saveName(invoice)}
                  >
                    <Check size={19} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn muted"
                    aria-label="Cancel editing"
                    title="Cancel"
                    onClick={() => setEditingId(null)}
                  >
                    <X size={19} />
                  </button>
                </div>
                <p className="muted mt-10">File: {invoice.filename}. Leave the name empty to show just the file name.</p>
                {editError && <p className="error-text">{editError}</p>}
              </div>
            );
          }
          return (
            <div key={invoice.id} className="list-row row gap-12">
              <FileText size={22} className="invoice-icon" />
              <div className="flex-1">
                <div className="body truncate" title={invoice.name || invoice.filename}>
                  {invoice.name || invoice.filename}
                </div>
                {invoice.name && (
                  <div className="muted truncate" title={invoice.filename}>
                    {invoice.filename}
                  </div>
                )}
                <div className="muted">
                  PDF · {formatSize(invoice.sizeBytes)} · {uploadedWhen(invoice.createdAt)} ·{' '}
                  {statusText(invoice)}
                </div>
                <div className="row gap-8 mt-6">
                  {invoice.status === 'unreadable' && (
                    <button type="button" className="btn-secondary sm" onClick={onAddManually}>
                      Add manually
                    </button>
                  )}
                  {canReview(invoice) && (
                    <button
                      type="button"
                      className="btn-secondary sm"
                      onClick={() => review(invoice)}
                      disabled={readingId !== null}
                    >
                      {invoice.status === 'added' ? 'Review & edit' : 'Review'}
                    </button>
                  )}
                  {invoice.status !== 'added' && (
                  <button
                    type="button"
                    className={invoice.status === 'uploaded' ? 'btn-secondary sm' : 'btn-outline sm'}
                    onClick={() => void read(invoice)}
                    disabled={readingId !== null}
                    title={invoice.reading ? 'Read the invoice again' : 'Read the expenses from the invoice'}
                  >
                    {readingId === invoice.id ? 'Reading…' : invoice.status === 'uploaded' ? 'Read invoice' : 'Read again'}
                  </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="icon-btn muted"
                aria-label={`${invoice.name ? 'Rename' : 'Name'} ${invoice.name || invoice.filename}`}
                title={invoice.name ? 'Rename' : 'Add a name'}
                onClick={() => startEditing(invoice)}
              >
                <Pencil size={17} />
              </button>
              <button
                type="button"
                className="icon-btn muted"
                aria-label={`Open ${invoice.filename}`}
                title="Open"
                onClick={() => void open(invoice)}
              >
                <ExternalLink size={18} />
              </button>
              <DeleteButton
                label={`Delete ${invoice.filename}`}
                confirming={confirmDeleteId === invoice.id}
                onPress={() => void remove(invoice)}
              />
            </div>
          );
        })}
      </Card>
    </Screen>
  );
}
