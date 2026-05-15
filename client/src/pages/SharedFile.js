import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { Download, Lock } from 'lucide-react';

export default function SharedFile() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    axios.get(`/api/shares/public/${token}`).then(r => setInfo(r.data)).catch(e => setError(e.response?.data?.error || 'Link not found'));
  }, [token]);

  const download = async () => {
    try {
      const res = await axios.post(`/api/shares/public/${token}/download`, { password }, { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a'); a.href = url; a.download = info.fileName; a.click();
      window.URL.revokeObjectURL(url);
    } catch (e) { setError(e.response?.data?.error || 'Download failed'); }
  };

  if (error) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="modal"><p style={{ color: 'var(--danger)' }}>{error}</p></div>
    </div>
  );

  if (!info) return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading...</div>;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
      <div className="modal" style={{ textAlign: 'center' }}>
        <h2>☁️ CloudVault</h2>
        <p style={{ margin: '1rem 0', fontSize: '1.1rem' }}>{info.fileName}</p>
        {info.fileSize && <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>{(Number(info.fileSize) / 1048576).toFixed(2)} MB</p>}
        {info.requiresPassword ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)' }}><Lock size={16} /> This file is password protected</div>
            <input className="input" type="password" placeholder="Enter password" value={password} onChange={e => setPassword(e.target.value)} />
            <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} onClick={download}><Download size={18} /> Download</button>
          </div>
        ) : (
          <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} onClick={download}><Download size={18} /> Download</button>
        )}
      </div>
    </div>
  );
}
