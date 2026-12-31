import { API_BASE } from '../api.js';

export const MAX_FILE_BYTES = 12 * 1024 * 1024;
export const FILE_TYPES = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';

const LABELS = {
  draft: 'Draft',
  submitted: 'Submitted',
  claimed: 'With an agent',
  forwarded: 'Sent to office',
  in_progress: 'In review',
  requires_information: 'Info requested',
  approved: 'Office approved',
  rejected: 'Not approved',
};

export const labelFor = (status) => LABELS[status] || status;
export const isActive = (request) => ['submitted', 'claimed', 'forwarded', 'in_progress'].includes(request.status);
export const shortId = (id) => id.slice(0, 8).toUpperCase();

/** Dates arrive as YYYY-MM-DD or as a full timestamp, depending on the database driver. */
export function toDateInput(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function formatDate(value) {
  if (!value) return '';
  return new Date(`${toDateInput(value)}T12:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  return `${formatDate(value)} · ${new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

export function formatSize(bytes) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function officeFor(request, offices) {
  if (!request.target_office) return request.status === 'draft' ? 'Not sent yet' : 'Waiting for an agent';
  return offices.find((office) => office.code === request.target_office)?.name || request.target_office;
}

/** Office messages start with the office's name; leave it out where the name is already shown. */
export const officeMessage = (update, office) => (update.message.startsWith(`${office}: `) ? update.message.slice(office.length + 2) : update.message);

export function etaFor(request) {
  if (request.status === 'requires_information') return 'Awaiting your reply';
  return request.eta ? `${formatDate(request.eta)} (est.)` : '—';
}

/** Returns a message when the file cannot be sent, so people find out before a long upload. */
export function fileProblem(file) {
  if (file.size > MAX_FILE_BYTES) return `${file.name} is larger than 12 MB. Choose a smaller file.`;
  if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return `${file.name} is not a PDF, JPG or PNG file.`;
  return '';
}

export async function openDocument(token, requestId, documentId) {
  const response = await fetch(`${API_BASE}/v1/requests/${requestId}/documents/${documentId}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error('Unable to open document.');
  const url = URL.createObjectURL(await response.blob());
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
