import { apiRequest } from '../api/client';

export const MAX_UPLOAD_MB = 25;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
export const UPLOAD_TIMEOUT_MS = 180000;
export const MAX_BATCH_FILES = 3;
export const MAX_BATCH_BYTES = 16 * 1024 * 1024;

export const ALLOWED_UPLOAD_EXTENSIONS = [
  '.pdf',
  '.docx',
  '.pptx',
  '.txt',
  '.md',
  '.csv',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
];

const MIME_BY_EXT = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function createFileError(message, { code = 'FILE_INVALID', fileName = '' } = {}) {
  const err = new Error(message);
  err.code = code;
  err.fileName = fileName;
  err.isFileReadError = true;
  return err;
}

export function getFileExtension(filename) {
  const name = String(filename || '').trim();
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

export function resolveMimeType(file) {
  if (file?.type && String(file.type).trim()) {
    return String(file.type).trim();
  }
  const ext = getFileExtension(file?.name);
  return MIME_BY_EXT[ext] || 'application/octet-stream';
}

export function validateUploadCandidate(file) {
  const name = String(file?.name || 'untitled').trim() || 'untitled';
  const ext = getFileExtension(name);
  if (!ext || !ALLOWED_UPLOAD_EXTENSIONS.includes(ext)) {
    throw createFileError(
      `Unsupported file format '${name}'. Allowed: ${ALLOWED_UPLOAD_EXTENSIONS.join(', ')}.`,
      { code: 'UNSUPPORTED_EXTENSION', fileName: name }
    );
  }
  const size = Number(file?.size);
  if (!Number.isFinite(size) || size <= 0) {
    throw createFileError(
      `Selected file '${name}' is empty or could not be accessed. Save a local copy to your device and select it again.`,
      { code: 'EMPTY_OR_UNREADABLE', fileName: name }
    );
  }
  if (size > MAX_UPLOAD_BYTES) {
    throw createFileError(
      `'${name}' exceeds the ${MAX_UPLOAD_MB} MB per-file upload limit.`,
      { code: 'FILE_TOO_LARGE', fileName: name }
    );
  }
  return { name, ext, size };
}

/**
 * Copy raw file bytes immediately into an in-memory Blob so mobile browsers (Android Chrome SAF,
 * Google Drive, WhatsApp pickers) cannot invalidate the stream with ERR_UPLOAD_FILE_CHANGED.
 */
export async function readFileIntoStableBlob(file) {
  const { name } = validateUploadCandidate(file);
  let buffer;
  try {
    if (typeof file.arrayBuffer === 'function') {
      buffer = await file.arrayBuffer();
    } else {
      buffer = await new Response(file).arrayBuffer();
    }
  } catch (err) {
    const errName = err?.name || 'ReadError';
    const isPermOrMissing =
      errName === 'NotReadableError' ||
      errName === 'NotFoundError' ||
      errName === 'SecurityError' ||
      errName === 'AbortError';
    const reason = isPermOrMissing
      ? `(${errName}: file handle changed or permission expired)`
      : `(${errName})`;
    throw createFileError(
      `Unable to read '${name}' from your device or cloud picker ${reason}. Please save a local copy to Downloads and select it again.`,
      { code: errName === 'NotFoundError' ? 'FILE_NOT_FOUND' : 'FILE_NOT_READABLE', fileName: name }
    );
  }

  if (!buffer || buffer.byteLength <= 0) {
    throw createFileError(
      `Could not load bytes from '${name}'. Please save a local copy and select it again.`,
      { code: 'FILE_NOT_READABLE', fileName: name }
    );
  }
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw createFileError(
      `'${name}' exceeds the ${MAX_UPLOAD_MB} MB per-file upload limit.`,
      { code: 'FILE_TOO_LARGE', fileName: name }
    );
  }

  const mimeType = resolveMimeType(file);
  const blob = new Blob([buffer], { type: mimeType });
  return {
    blob,
    name,
    type: mimeType,
    size: buffer.byteLength,
  };
}

/**
 * Sequentially read candidate files into stable in-memory Blobs to limit mobile peak RAM.
 */
export async function prepareStableUploadFiles(fileList) {
  const rawFiles = Array.from(fileList || []);
  rawFiles.forEach(validateUploadCandidate);
  const prepared = [];
  for (const file of rawFiles) {
    prepared.push(await readFileIntoStableBlob(file));
  }
  return prepared;
}

export function buildUploadFormData(preparedFiles, subject) {
  const formData = new FormData();
  for (const item of preparedFiles) {
    formData.append('files', item.blob, item.name);
  }
  formData.append('subject', String(subject || '').trim() || 'General Workshop');
  return formData;
}

function partitionUploadBatches(rawFiles) {
  const batches = [];
  let current = [];
  let currentBytes = 0;

  for (const file of rawFiles) {
    const fileSize = Number(file?.size) || 0;
    const exceedsCount = current.length >= MAX_BATCH_FILES;
    const exceedsBytes = current.length > 0 && currentBytes + fileSize > MAX_BATCH_BYTES;
    if (exceedsCount || exceedsBytes) {
      batches.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(file);
    currentBytes += fileSize;
  }
  if (current.length) {
    batches.push(current);
  }
  return batches;
}

/**
 * Validate, copy bytes sequentially into stable Blobs in bounded batches,
 * and upload via authenticated apiRequest (never setting manual Content-Type).
 */
export async function uploadStableDocuments({ fileList, subject, timeoutMs = UPLOAD_TIMEOUT_MS }) {
  const rawFiles = Array.from(fileList || []);
  if (!rawFiles.length) {
    return { uploaded: [], duplicates: [] };
  }

  rawFiles.forEach(validateUploadCandidate);
  const batches = partitionUploadBatches(rawFiles);

  const uploaded = [];
  const duplicates = [];

  for (const batch of batches) {
    const stableBatch = await prepareStableUploadFiles(batch);
    const formData = buildUploadFormData(stableBatch, subject);
    const res = await apiRequest('/documents/upload', {
      method: 'POST',
      body: formData,
      timeoutMs,
      retries: 0,
    });
    if (Array.isArray(res?.uploaded)) uploaded.push(...res.uploaded);
    if (Array.isArray(res?.duplicates)) duplicates.push(...res.duplicates);
  }

  return { uploaded, duplicates };
}
