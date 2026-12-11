import { ExternalLink, FileText, Image, Upload } from 'lucide-react';
import { DragEvent, useEffect, useRef, useState } from 'react';
import { api, apiFile, apiUpload } from '../api';
import { Banner, Card, DeleteButton, EmptyState, Screen } from '../components/ui';
import { formatRelativeDate, toISODate } from '../utils/date';

type Invoice = {
  id: number;
  filename: string;
  contentType: string;
  sizeBytes: number;
  status: string;
  createdAt: string;
};

const ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
const MAX_BYTES = 10 * 1024 * 1024;

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const kindLabel = (contentType: string) => (contentType === 'application/pdf' ? 'PDF' : 'Photo');

/** "uploaded today" / "uploaded on Wed, 10 Dec 2026". The backend's times are UTC, sometimes without a "Z". */
const uploadedWhen = (createdAt: string) => {
  const utc = /[zZ]|[+-]\d\d:\d\d$/.test(createdAt) ? createdAt : `${createdAt}Z`;
  const day = formatRelativeDate(toISODate(new Date(utc)));
  return day === 'Today' || day === 'Yesterday' ? `uploaded ${day.toLowerCase()}` : `uploaded on ${day}`;
};

/** Upload bills and receipts. Reading them into transactions is the next step. */
export function InvoiceScreen() {
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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
      const saved = await apiUpload<Invoice>('/invoices', file);
      setInvoices((list) => [saved, ...(list ?? [])]);
      setSavedMessage(`Uploaded “${saved.filename}”.`);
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

  const remove = async (invoice: Invoice) => {
    if (confirmDeleteId !== invoice.id) {
      setConfirmDeleteId(invoice.id);
      return;
    }
    setConfirmDeleteId(null);
    try {
      await api('DELETE', `/invoices/${invoice.id}`);
      setInvoices((list) => (list ?? []).filter((i) => i.id !== invoice.id));
    } catch (err) {
      setError(`Couldn't delete: ${(err as Error).message}`);
    }
  };

  return (
    <Screen title="Add Invoice">
      <Card
        title="Upload an invoice"
        description="A PDF bill or a photo of a paper receipt (JPG or PNG), up to 10 MB."
      >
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

      <Card
        title="Uploaded invoices"
        description="Reading an invoice and creating its transactions is coming next."
      >
        {invoices === null && <EmptyState text="Loading…" />}
        {invoices?.length === 0 && <EmptyState text="No invoices yet." />}
        {invoices?.map((invoice) => {
          const Icon = invoice.contentType === 'application/pdf' ? FileText : Image;
          return (
            <div key={invoice.id} className="list-row row gap-12">
              <Icon size={22} className="invoice-icon" />
              <div className="flex-1">
                <div className="body truncate" title={invoice.filename}>
                  {invoice.filename}
                </div>
                <div className="muted">
                  {kindLabel(invoice.contentType)} · {formatSize(invoice.sizeBytes)} · {uploadedWhen(invoice.createdAt)} · not
                  read yet
                </div>
              </div>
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
