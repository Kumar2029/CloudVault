import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import toast from 'react-hot-toast';
import { useDropzone } from 'react-dropzone';
import { format } from 'date-fns';
import { Upload, FolderPlus, Search, Star, Trash2, Home, Share2, LogOut, File, Folder, MoreVertical, Download, Edit3, Link2, ArrowLeft, X, Clock, Grid, List, BarChart3 } from 'lucide-react';
import { UploadController, shouldUseChunkedUpload } from '../services/chunkedUpload';
import FilePreview, { canPreview } from '../components/FilePreview';

function formatSize(bytes) {
  const b = Number(bytes);
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
  if (b < 1073741824) return (b / 1048576).toFixed(1) + ' MB';
  return (b / 1073741824).toFixed(2) + ' GB';
}

function FileIcon({ mimeType }) {
  const color = mimeType?.startsWith('image') ? '#22c55e' : mimeType?.startsWith('video') ? '#a855f7' : mimeType?.includes('pdf') ? '#ef4444' : '#6366f1';
  return <File size={20} color={color} />;
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [files, setFiles] = useState([]);
  const [folders, setFolders] = useState([]);
  const [currentFolder, setCurrentFolder] = useState(null);
  const [breadcrumbs, setBreadcrumbs] = useState([]);
  const [view, setView] = useState('files');
  const [search, setSearch] = useState('');
  const [menuOpen, setMenuOpen] = useState(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [showShare, setShowShare] = useState(null);
  const [showRename, setShowRename] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [shares, setShares] = useState([]);
  const [activities, setActivities] = useState([]);
  const [profile, setProfile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadQueue, setUploadQueue] = useState([]);
  const [previewFile, setPreviewFile] = useState(null);
  const [viewMode, setViewMode] = useState('grid'); // grid or table
  const [storageBreakdown, setStorageBreakdown] = useState([]);

  const loadFiles = useCallback(async () => {
    try {
      const params = {};
      if (view === 'favorites') params.favorites = 'true';
      else if (view === 'trash') params.trashed = 'true';
      else if (search) params.search = search;
      else if (currentFolder) params.folderId = currentFolder;

      const [filesRes, foldersRes] = await Promise.all([
        api.get('/files', { params }),
        view === 'files' && !search ? api.get('/folders', { params: { parentId: currentFolder || '' } }) : Promise.resolve({ data: [] })
      ]);
      setFiles(filesRes.data);
      setFolders(foldersRes.data);
    } catch { toast.error('Failed to load files'); }
  }, [currentFolder, view, search]);

  useEffect(() => { loadFiles(); }, [loadFiles]);

  useEffect(() => {
    if (currentFolder) api.get(`/folders/${currentFolder}/path`).then(r => setBreadcrumbs(r.data));
    else setBreadcrumbs([]);
  }, [currentFolder]);

  useEffect(() => {
    if (view === 'shares') api.get('/shares').then(r => setShares(r.data));
    if (view === 'activity') api.get('/user/activity').then(r => setActivities(r.data));
    if (view === 'analytics') api.get('/user/storage').then(r => setStorageBreakdown(r.data));
  }, [view]);

  useEffect(() => { api.get('/user/profile').then(r => setProfile(r.data)); }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'n' && !e.ctrlKey) setShowNewFolder(true);
      if (e.key === 'g') setViewMode(v => v === 'grid' ? 'table' : 'grid');
      if (e.key === '/' || (e.key === 'k' && e.ctrlKey)) { e.preventDefault(); document.querySelector('.search-input')?.focus(); }
      if (e.key === 'Escape') { setMenuOpen(null); setPreviewFile(null); setShowNewFolder(false); setShowRename(null); setShowShare(null); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const onDrop = useCallback(async (acceptedFiles) => {
    if (!acceptedFiles.length) return;

    const smallFiles = acceptedFiles.filter(f => !shouldUseChunkedUpload(f));
    const largeFiles = acceptedFiles.filter(shouldUseChunkedUpload);

    // Small files — regular upload (no pause/resume needed)
    if (smallFiles.length) {
      setUploading(true);
      const formData = new FormData();
      smallFiles.forEach(f => formData.append('files', f));
      if (currentFolder) formData.append('folderId', currentFolder);
      try {
        await api.post('/files/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
        toast.success(`Uploaded ${smallFiles.length} file(s)`);
        loadFiles();
        api.get('/user/profile').then(r => setProfile(r.data));
      } catch { toast.error('Upload failed'); }
      finally { setUploading(false); }
    }

    // Large files — chunked with pause/resume/cancel
    for (const file of largeFiles) {
      const item = { id: Date.now() + Math.random(), name: file.name, size: file.size, percent: 0, status: 'pending', controller: null };
      setUploadQueue(q => [...q, item]);

      const controller = new UploadController(file, {
        folderId: currentFolder,
        onProgress: (p) => setUploadQueue(q => q.map(u => u.id === item.id ? { ...u, percent: p.percent } : u)),
        onComplete: () => {
          setUploadQueue(q => q.map(u => u.id === item.id ? { ...u, status: 'completed', percent: 100 } : u));
          loadFiles();
          api.get('/user/profile').then(r => setProfile(r.data));
        },
        onError: () => setUploadQueue(q => q.map(u => u.id === item.id ? { ...u, status: 'error' } : u)),
        onStatusChange: (status) => setUploadQueue(q => q.map(u => u.id === item.id ? { ...u, status } : u)),
      });

      item.controller = controller;
      setUploadQueue(q => q.map(u => u.id === item.id ? { ...u, controller } : u));
      controller.start();
    }
  }, [currentFolder, loadFiles]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, noClick: true });

  const createFolder = async () => {
    if (!newFolderName.trim()) return;
    try {
      await api.post('/folders', { name: newFolderName, parentId: currentFolder });
      setNewFolderName(''); setShowNewFolder(false); loadFiles();
    } catch { toast.error('Failed to create folder'); }
  };

  const handleAction = async (action, item, isFolder = false) => {
    setMenuOpen(null);
    try {
      if (action === 'download') window.open(`/api/files/${item.id}/download?token=${localStorage.getItem('token')}`, '_blank');
      else if (action === 'favorite') { await api.patch(`/files/${item.id}/favorite`); loadFiles(); }
      else if (action === 'trash') { await api.patch(`/files/${item.id}/trash`); toast.success('Moved to trash'); loadFiles(); }
      else if (action === 'restore') { await api.patch(`/files/${item.id}/restore`); toast.success('Restored'); loadFiles(); }
      else if (action === 'delete') {
        if (isFolder) await api.delete(`/folders/${item.id}`);
        else await api.delete(`/files/${item.id}`);
        toast.success('Deleted permanently'); loadFiles();
      }
      else if (action === 'rename') { setShowRename(item); setRenameValue(item.originalName || item.name); }
      else if (action === 'share') setShowShare(item);
    } catch { toast.error('Action failed'); }
  };

  const doRename = async () => {
    try {
      if (showRename.originalName) await api.patch(`/files/${showRename.id}/rename`, { name: renameValue });
      else await api.patch(`/folders/${showRename.id}/rename`, { name: renameValue });
      setShowRename(null); loadFiles();
    } catch { toast.error('Rename failed'); }
  };

  const doShare = async () => {
    try {
      const { data } = await api.post('/shares', { fileId: showShare.id });
      navigator.clipboard.writeText(`${window.location.origin}/shared/${data.token}`);
      toast.success('Share link copied!');
      setShowShare(null);
    } catch { toast.error('Share failed'); }
  };

  const navItems = [
    { id: 'files', icon: Home, label: 'My Files' },
    { id: 'favorites', icon: Star, label: 'Favorites' },
    { id: 'shares', icon: Share2, label: 'Shared' },
    { id: 'trash', icon: Trash2, label: 'Trash' },
    { id: 'activity', icon: Clock, label: 'Activity' },
    { id: 'analytics', icon: BarChart3, label: 'Analytics' },
  ];

  return (
    <div className="dashboard">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-logo">☁️ CloudVault</div>
        <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          {navItems.map(n => (
            <button key={n.id} className={`btn btn-ghost nav-item ${view === n.id ? 'active' : ''}`}
              onClick={() => { setView(n.id); setCurrentFolder(null); setSearch(''); }}>
              <n.icon size={18} /> <span>{n.label}</span>
            </button>
          ))}
        </nav>
        {profile && (
          <div className="storage-info" style={{ borderTop: '1px solid var(--border)', paddingTop: '1rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            <p style={{ fontWeight: 600, color: 'var(--text)', marginBottom: '0.25rem' }}>{profile.name}</p>
            <p>{formatSize(profile.storageUsed)} / {formatSize(profile.storageLimit)}</p>
            <div className="storage-bar">
              <div className="storage-bar-fill" style={{ width: `${Math.min(100, Number(profile.storageUsed) / Number(profile.storageLimit) * 100)}%` }} />
            </div>
            <button className="btn btn-ghost" onClick={logout} style={{ marginTop: '0.75rem', width: '100%', justifyContent: 'flex-start', fontSize: '0.8rem' }}>
              <LogOut size={15} /> <span>Sign Out</span>
            </button>
          </div>
        )}
      </aside>

      {/* Main */}
      <main className="main-content" {...getRootProps()}>
        <input {...getInputProps()} />

        {/* Toolbar */}
        <header className="toolbar">
          {breadcrumbs.length > 0 && (
            <button className="btn btn-ghost" onClick={() => setCurrentFolder(breadcrumbs.length > 1 ? breadcrumbs[breadcrumbs.length - 2].id : null)}>
              <ArrowLeft size={18} />
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            <button className="btn btn-ghost" onClick={() => setCurrentFolder(null)} style={{ padding: '0.25rem 0.5rem' }}>Home</button>
            {breadcrumbs.map(b => <span key={b.id}> / <button className="btn btn-ghost" onClick={() => setCurrentFolder(b.id)} style={{ padding: '0.25rem 0.5rem' }}>{b.name}</button></span>)}
          </div>
          <div style={{ flex: 1 }} />
          <div style={{ position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input className="input search-input" placeholder="Search files... (/ to focus)" value={search} onChange={e => setSearch(e.target.value)}
              style={{ paddingLeft: '2.25rem', width: '14rem' }} />
          </div>
          <button className="btn btn-ghost" onClick={() => setViewMode(v => v === 'grid' ? 'table' : 'grid')} title="Toggle view (G)">
            {viewMode === 'grid' ? <List size={18} /> : <Grid size={18} />}
          </button>
          {view === 'files' && (
            <>
              <button className="btn btn-ghost" onClick={() => setShowNewFolder(true)}><FolderPlus size={18} /> <span>New Folder</span></button>
              <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
                <Upload size={18} /> Upload
                <input type="file" multiple hidden onChange={e => onDrop(Array.from(e.target.files))} />
              </label>
            </>
          )}
        </header>

        {/* Drop overlay */}
        {isDragActive && (
          <div className="drop-overlay">
            <div style={{ textAlign: 'center' }}>
              <Upload size={48} style={{ color: 'var(--primary)', marginBottom: '0.5rem' }} />
              <p style={{ fontSize: '1.1rem', color: 'var(--primary)', fontWeight: 500 }}>Drop files here to upload</p>
            </div>
          </div>
        )}

        {uploading && <div className="uploading-bar">Uploading small files...</div>}

        {/* Upload Queue Panel */}
        {uploadQueue.length > 0 && (
          <div style={{ borderBottom: '1px solid var(--border)', padding: '0.75rem 1.5rem', background: 'rgba(15,23,42,0.6)', maxHeight: '12rem', overflow: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Upload Queue ({uploadQueue.filter(u => u.status !== 'completed' && u.status !== 'cancelled').length} active)</span>
              <button className="btn btn-ghost" style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                onClick={() => setUploadQueue(q => q.filter(u => u.status !== 'completed' && u.status !== 'cancelled'))}>Clear done</button>
            </div>
            {uploadQueue.map(item => (
              <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.4rem 0', fontSize: '0.8rem' }}>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
                <span style={{ color: 'var(--text-muted)', minWidth: '3rem', textAlign: 'right' }}>{item.percent}%</span>
                <div style={{ width: '6rem', height: 4, background: 'var(--border)', borderRadius: 2 }}>
                  <div style={{ height: '100%', borderRadius: 2, width: `${item.percent}%`,
                    background: item.status === 'error' ? 'var(--danger)' : item.status === 'completed' ? 'var(--success)' : 'var(--primary)',
                    transition: 'width 0.3s' }} />
                </div>
                {item.status === 'uploading' && (
                  <button className="btn btn-ghost" style={{ padding: '0.2rem', fontSize: '0.7rem' }} onClick={() => item.controller?.pause()}>⏸</button>
                )}
                {item.status === 'paused' && (
                  <button className="btn btn-ghost" style={{ padding: '0.2rem', fontSize: '0.7rem' }} onClick={() => item.controller?.resume()}>▶</button>
                )}
                {(item.status === 'uploading' || item.status === 'paused') && (
                  <button className="btn btn-ghost" style={{ padding: '0.2rem', fontSize: '0.7rem', color: 'var(--danger)' }} onClick={() => item.controller?.cancel()}>✕</button>
                )}
                {item.status === 'completed' && <span style={{ color: 'var(--success)' }}>✓</span>}
                {item.status === 'cancelled' && <span style={{ color: 'var(--text-muted)' }}>—</span>}
                {item.status === 'error' && <span style={{ color: 'var(--danger)' }}>!</span>}
              </div>
            ))}
          </div>
        )}

        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto', padding: '1.5rem' }}>
          {view === 'analytics' ? (
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1.5rem' }}>Storage Analytics</h2>
              {profile && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(14rem, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
                  <div className="file-card" style={{ padding: '1.5rem' }}>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.5rem' }}>Total Used</p>
                    <p style={{ fontSize: '1.5rem', fontWeight: 700 }}>{formatSize(profile.storageUsed)}</p>
                  </div>
                  <div className="file-card" style={{ padding: '1.5rem' }}>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.5rem' }}>Available</p>
                    <p style={{ fontSize: '1.5rem', fontWeight: 700 }}>{formatSize(Number(profile.storageLimit) - Number(profile.storageUsed))}</p>
                  </div>
                  <div className="file-card" style={{ padding: '1.5rem' }}>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.5rem' }}>Total Files</p>
                    <p style={{ fontSize: '1.5rem', fontWeight: 700 }}>{files.length}</p>
                  </div>
                </div>
              )}
              <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '1rem' }}>Storage by Type</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {storageBreakdown.map(item => (
                  <div key={item.type} className="list-item">
                    <span style={{ textTransform: 'capitalize', fontWeight: 500 }}>{item.type}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{formatSize(item.size)}</span>
                  </div>
                ))}
                {!storageBreakdown.length && <p style={{ color: 'var(--text-muted)' }}>No files uploaded yet</p>}
              </div>
            </div>
          ) : view === 'activity' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {activities.map(a => (
                <div key={a.id} className="list-item">
                  <span>{a.action} — {a.file?.originalName || a.details}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{format(new Date(a.createdAt), 'MMM d, h:mm a')}</span>
                </div>
              ))}
              {!activities.length && <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '3rem' }}>No activity yet</p>}
            </div>
          ) : view === 'shares' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {shares.map(s => (
                <div key={s.id} className="list-item">
                  <div>
                    <p style={{ fontWeight: 500 }}>{s.file?.originalName}</p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>{s.downloads} downloads • {s.isActive ? '🟢 Active' : '🔴 Revoked'}</p>
                  </div>
                  <button className="btn btn-ghost" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/shared/${s.token}`); toast.success('Link copied'); }}>
                    <Link2 size={16} />
                  </button>
                </div>
              ))}
              {!shares.length && <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '3rem' }}>No shared files</p>}
            </div>
          ) : (
            <>
            {viewMode === 'table' && (files.length > 0 || folders.length > 0) ? (
              <div style={{ borderRadius: '0.75rem', border: '1px solid var(--border)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                  <thead>
                    <tr style={{ background: 'rgba(15,23,42,0.6)', borderBottom: '1px solid var(--border)' }}>
                      <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 500, color: 'var(--text-muted)' }}>Name</th>
                      <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 500, color: 'var(--text-muted)' }}>Size</th>
                      <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 500, color: 'var(--text-muted)' }}>Modified</th>
                      <th style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 500, color: 'var(--text-muted)' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {folders.map(f => (
                      <tr key={f.id} style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onDoubleClick={() => setCurrentFolder(f.id)}>
                        <td style={{ padding: '0.625rem 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Folder size={16} color="#f59e0b" /> {f.name}</td>
                        <td style={{ padding: '0.625rem 1rem', color: 'var(--text-muted)' }}>—</td>
                        <td style={{ padding: '0.625rem 1rem', color: 'var(--text-muted)' }}>{format(new Date(f.createdAt), 'MMM d, yyyy')}</td>
                        <td style={{ padding: '0.625rem 1rem', textAlign: 'right' }}>
                          <button className="btn btn-ghost" style={{ padding: '0.25rem' }} onClick={() => setMenuOpen(menuOpen === f.id ? null : f.id)}><MoreVertical size={14} /></button>
                        </td>
                      </tr>
                    ))}
                    {files.map(f => (
                      <tr key={f.id} style={{ borderBottom: '1px solid var(--border)', cursor: canPreview(f.mimeType) ? 'pointer' : 'default' }} onClick={() => canPreview(f.mimeType) && setPreviewFile(f)}>
                        <td style={{ padding: '0.625rem 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}><FileIcon mimeType={f.mimeType} /> {f.originalName} {f.isFavorite && <Star size={12} color="#f59e0b" fill="#f59e0b" />}</td>
                        <td style={{ padding: '0.625rem 1rem', color: 'var(--text-muted)' }}>{formatSize(f.size)}</td>
                        <td style={{ padding: '0.625rem 1rem', color: 'var(--text-muted)' }}>{format(new Date(f.createdAt), 'MMM d, yyyy')}</td>
                        <td style={{ padding: '0.625rem 1rem', textAlign: 'right' }}>
                          <button className="btn btn-ghost" style={{ padding: '0.25rem' }} onClick={(e) => { e.stopPropagation(); setMenuOpen(menuOpen === f.id ? null : f.id); }}><MoreVertical size={14} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
            <div className="file-grid">
              {folders.map(f => (
                <div key={f.id} className="file-card" onDoubleClick={() => setCurrentFolder(f.id)} style={{ cursor: 'pointer' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Folder size={20} color="#f59e0b" />
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.875rem', fontWeight: 500 }}>{f.name}</span>
                    <button className="btn btn-ghost" style={{ padding: '0.25rem' }} onClick={e => { e.stopPropagation(); setMenuOpen(menuOpen === f.id ? null : f.id); }}>
                      <MoreVertical size={14} />
                    </button>
                  </div>
                  {menuOpen === f.id && (
                    <div className="context-menu">
                      <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => handleAction('rename', f, true)}><Edit3 size={14} /> Rename</button>
                      <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start', color: 'var(--danger)' }} onClick={() => handleAction('delete', f, true)}><Trash2 size={14} /> Delete</button>
                    </div>
                  )}
                </div>
              ))}
              {files.map(f => (
                <div key={f.id} className="file-card" onClick={() => canPreview(f.mimeType) && setPreviewFile(f)} style={{ cursor: canPreview(f.mimeType) ? 'pointer' : 'default' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    <FileIcon mimeType={f.mimeType} />
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.875rem', fontWeight: 500 }}>{f.originalName}</span>
                    <button className="btn btn-ghost" style={{ padding: '0.25rem' }} onClick={() => setMenuOpen(menuOpen === f.id ? null : f.id)}>
                      <MoreVertical size={14} />
                    </button>
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{formatSize(f.size)} • {format(new Date(f.createdAt), 'MMM d, yyyy')}</p>
                  {f.isFavorite && <Star size={12} color="#f59e0b" fill="#f59e0b" style={{ position: 'absolute', top: 10, right: 10 }} />}
                  {menuOpen === f.id && (
                    <div className="context-menu">
                      <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => handleAction('download', f)}><Download size={14} /> Download</button>
                      <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => handleAction('rename', f)}><Edit3 size={14} /> Rename</button>
                      <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => handleAction('favorite', f)}><Star size={14} /> {f.isFavorite ? 'Unfavorite' : 'Favorite'}</button>
                      <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => handleAction('share', f)}><Share2 size={14} /> Share</button>
                      {view === 'trash' ? (
                        <>
                          <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => handleAction('restore', f)}><ArrowLeft size={14} /> Restore</button>
                          <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start', color: 'var(--danger)' }} onClick={() => handleAction('delete', f)}><Trash2 size={14} /> Delete Forever</button>
                        </>
                      ) : (
                        <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start', color: 'var(--danger)' }} onClick={() => handleAction('trash', f)}><Trash2 size={14} /> Trash</button>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {!folders.length && !files.length && (
                <div className="empty-state">
                  <Upload size={48} />
                  <p style={{ fontSize: '1rem' }}>{view === 'trash' ? 'Trash is empty' : view === 'favorites' ? 'No favorites yet' : 'Drop files here or click Upload'}</p>
                </div>
              )}
            </div>
            )}
            </>
          )}
        </div>
      </main>

      {/* New Folder Modal */}
      {showNewFolder && (
        <div className="modal-overlay" onClick={() => setShowNewFolder(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2>New Folder</h2>
            <input className="input" placeholder="Folder name" value={newFolderName} onChange={e => setNewFolderName(e.target.value)} autoFocus onKeyDown={e => e.key === 'Enter' && createFolder()} />
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.5rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setShowNewFolder(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={createFolder}>Create</button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {showRename && (
        <div className="modal-overlay" onClick={() => setShowRename(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2>Rename</h2>
            <input className="input" value={renameValue} onChange={e => setRenameValue(e.target.value)} autoFocus onKeyDown={e => e.key === 'Enter' && doRename()} />
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.5rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setShowRename(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={doRename}>Rename</button>
            </div>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {showShare && (
        <div className="modal-overlay" onClick={() => setShowShare(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2>Share "{showShare.originalName}"</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>A shareable link will be created and copied to your clipboard.</p>
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setShowShare(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={doShare}><Link2 size={16} /> Create Link</button>
            </div>
          </div>
        </div>
      )}

      {/* File Preview */}
      {previewFile && (
        <FilePreview file={previewFile} onClose={() => setPreviewFile(null)}
          onDownload={(f) => window.open(`/api/files/${f.id}/download?token=${localStorage.getItem('token')}`, '_blank')} />
      )}
    </div>
  );
}
