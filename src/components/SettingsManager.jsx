import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { Settings, Save, Key, ShieldAlert } from 'lucide-react';

export default function SettingsManager() {
  const { isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [geminiKey, setGeminiKey] = useState('');
  const [message, setMessage] = useState(null);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('system_settings')
      .select('*')
      .eq('key', 'GEMINI_API_KEY')
      .single();
    
    if (data) {
      setGeminiKey(data.value || '');
    }
    setLoading(false);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    
    setSaving(true);
    setMessage(null);
    
    const { error } = await supabase
      .from('system_settings')
      .upsert({
        key: 'GEMINI_API_KEY',
        value: geminiKey,
        updated_at: new Date().toISOString(),
        updated_by: 'admin'
      });
      
    if (error) {
      setMessage({ type: 'error', text: 'บันทึกไม่สำเร็จ: ' + error.message });
    } else {
      setMessage({ type: 'success', text: 'บันทึกการตั้งค่าเรียบร้อยแล้ว' });
      // clear message after 3 seconds
      setTimeout(() => setMessage(null), 3000);
    }
    setSaving(false);
  };

  if (!isAdmin) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--red)' }}>
        <ShieldAlert size={48} style={{ marginBottom: '16px', opacity: 0.8 }} />
        <h2>ปฏิเสธการเข้าถึง</h2>
        <p>คุณไม่มีสิทธิ์เข้าถึงหน้านี้ (เฉพาะ Admin เท่านั้น)</p>
      </div>
    );
  }

  return (
    <div>
      <div className="premium-header">
        <div className="header-content">
          <h1><span className="premium-header-icon"><Settings size={22} /></span> System Settings</h1>
          <p>ตั้งค่าระบบและการเชื่อมต่อภายนอก (Admin Only)</p>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-3)' }}>กำลังโหลดข้อมูล...</div>
      ) : (
        <div style={{ maxWidth: '600px', margin: '0 auto', paddingTop: '20px' }}>
          <div className="glass-panel" style={{ padding: '32px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '24px' }}>
              <Key size={18} className="text-gradient-gold" /> การเชื่อมต่อ AI (Google Gemini)
            </h2>
            
            <form onSubmit={handleSave}>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: 'var(--text-2)', fontWeight: 600 }}>
                  Gemini API Key
                </label>
                <input 
                  type="password" 
                  className="premium-input" 
                  style={{ width: '100%', fontFamily: 'monospace' }}
                  value={geminiKey}
                  onChange={e => setGeminiKey(e.target.value)}
                  placeholder="AIzaSy..."
                />
                <div style={{ fontSize: '12px', color: 'var(--text-3)', marginTop: '8px', lineHeight: 1.5 }}>
                  Key นี้อ่านได้เฉพาะ Admin และถูกเรียกใช้ผ่าน server (Edge Function) เท่านั้น จึงไม่ถูกส่งลงไปยังเบราว์เซอร์ของผู้ใช้ทั่วไป ใช้สำหรับฟีเจอร์ "✨ สรุปด้วย AI" ในหน้ารายละเอียดโปรเจกต์<br/>
                  (ขอรับ API Key ฟรีได้ที่ <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" style={{ color: 'var(--blue)', textDecoration: 'none' }}>Google AI Studio</a>)
                </div>
              </div>
              
              {message && (
                <div style={{ 
                  padding: '12px', borderRadius: '8px', marginBottom: '20px', fontSize: '13px',
                  background: message.type === 'success' ? 'var(--green-soft, rgba(16,185,129,0.1))' : 'var(--red-soft, rgba(239,68,68,0.1))',
                  color: message.type === 'success' ? 'var(--green)' : 'var(--red)',
                  border: `1px solid ${message.type === 'success' ? 'var(--green)' : 'var(--red)'}`
                }}>
                  {message.text}
                </div>
              )}
              
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary glow-emerald" disabled={saving}>
                  <Save size={16} /> {saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
