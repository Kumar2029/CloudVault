import React from 'react';
import { X, Download } from 'lucide-react';

function getPreviewUrl(fileId) {
  return `/api/files/${fileId}/preview?token=${localStorage.getItem('token')}`;
}

function ImagePreview({ file }) {
  return <img src={getPreviewUrl(file.id)} alt={file.originalName} style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: '0.5rem' }} />;
}

function VideoPreview({ file }) {
  return (
    <video controls style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: '0.5rem' }}>
      <source src={getPreviewUrl(file.id)} type={file.mimeType} />
    </video>
  );
}

function PDFPreview({ file }) {
  return <iframe src={getPreviewUrl(file.id)} title={file.originalName} style={{ width: '100%', height: '70vh', border: 'none', borderRadius: '0.5rem' }} />;
}

function TextPreview({ file }) {
  const [content, setContent] = React.useState('Loading...');
  React.useEffect(() => {
    fetch(getPreviewUrl(file.id)).then(r => r.text()).then(setContent).catch(() => setContent('Failed to load'));
  }, [file.id]);
  return (
    <pre style={{ maxHeight: '70vh', overflow: 'auto', padding: '1rem', background: 'rgba(0,0,0,0.3)', borderRadius: '0.5rem', fontSize: '0.8rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
      {content}
    </pre>
  );
}

function AudioPreview({ file }) {
  return <audio controls src={getPreviewUrl(file.id)} style={{ width: '100%' }} />;
}

export function canPreview(mimeType) {
  if (!mimeType) return false;
  return mimeType.startsWith('image/') || mimeType.startsWith('video/') || mimeType.startsWith('audio/') ||
    mimeType === 'application/pdf' || mimeType.startsWith('text/');
}

export default function FilePreview({ file, onClose, onDownload }) {
  if (!file) return null;

  const mime = file.mimeType || '';
  let Preview;
  if (mime.startsWith('image/')) Preview = ImagePreview;
  else if (mime.startsWith('video/')) Preview = VideoPreview;
  else if (mime.startsWith('audio/')) Preview = AudioPreview;
  else if (mime === 'application/pdf') Preview = PDFPreview;
  else if (mime.startsWith('text/')) Preview = TextPreview;
  else Preview = () => <p style={{ color: 'var(--text-muted)' }}>Preview not available for this file type</p>;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{ background: 'rgba(15,23,42,0.95)', borderRadius: '1.25rem', padding: '1.5rem', width: '90vw', maxWidth: '60rem', border: '1px solid var(--border)', backdropFilter: 'blur(20px)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.originalName}</h3>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {onDownload && <button className="btn btn-ghost" onClick={() => onDownload(file)}><Download size={16} /></button>}
            <button className="btn btn-ghost" onClick={onClose}><X size={16} /></button>
          </div>
        </div>
        <Preview file={file} />
      </div>
    </div>
  );
}
