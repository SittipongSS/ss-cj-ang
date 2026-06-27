import { useState, useRef, useMemo } from 'react';
import { useProjects } from '../context/ProjectContext';
import { useAuth } from '../context/AuthContext';
import { useEmployees } from '../hooks/useEmployees';
import { Send, MessageSquare, Clock, Flag, Filter, Edit2, X, Printer, Reply } from 'lucide-react';
import { openUpdatesPrintWindow } from '../utils/updatesPrint';

const formatDate = (dateStr) => {
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(dateStr));
};

const timeAgo = (dateStr) => {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffMins = Math.round(diffMs / 60000);
  if (diffMins < 1) return 'เมื่อสักครู่';
  if (diffMins < 60) return `${diffMins} นาทีที่แล้ว`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs} ชั่วโมงที่แล้ว`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 30) return `${diffDays} วันที่แล้ว`;
  return formatDate(dateStr);
};

export default function GlobalUpdatesFeed({ embeddedProjectId }) {
  const { projects, projectUpdates, updateComments, addProjectUpdate, updateProjectUpdate, removeProjectUpdate, addUpdateComment, removeUpdateComment } = useProjects();
  const { user } = useAuth();
  const { employees } = useEmployees();
  
  const activeStaff = useMemo(() => employees.filter(e => e.status === 'Active').map(e => e.name), [employees]);

  const [content, setContent] = useState('');
  const [postProjectId, setPostProjectId] = useState(embeddedProjectId || '');
  const [postTaskId, setPostTaskId] = useState('');
  
  const [filterProjectId, setFilterProjectId] = useState(embeddedProjectId || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Edit state for updates
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [isEditingSubmit, setIsEditingSubmit] = useState(false);

  // Comment state
  const [commentingOn, setCommentingOn] = useState(null); // updateId
  const [commentContent, setCommentContent] = useState('');
  const [isCommentingSubmit, setIsCommentingSubmit] = useState(false);
  
  // Mention dropdown state
  const [mentionActive, setMentionActive] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [cursorPos, setCursorPos] = useState(0);
  const commentInputRef = useRef(null);
  const postInputRef = useRef(null);

  // Helper to handle text changes and trigger mention dropdown
  const handleTextChange = (e, setContentFn) => {
    const val = e.target.value;
    setContentFn(val);
    const pos = e.target.selectionStart;
    setCursorPos(pos);
    
    // Check if we are typing a mention
    const textBeforeCursor = val.substring(0, pos);
    const words = textBeforeCursor.split(/\s/);
    const lastWord = words[words.length - 1];
    
    if (lastWord.startsWith('@')) {
      setMentionActive(true);
      setMentionQuery(lastWord.substring(1).toLowerCase());
    } else {
      setMentionActive(false);
    }
  };

  const insertMention = (name, contentVal, setContentFn, inputRef) => {
    const textBeforeCursor = contentVal.substring(0, cursorPos);
    const textAfterCursor = contentVal.substring(cursorPos);
    
    // หาตำแหน่ง @ สุดท้ายก่อน cursor (รองรับชื่อที่มีเว้นวรรค)
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');
    const beforeAt = lastAtIndex > 0 ? textBeforeCursor.substring(0, lastAtIndex) : '';
    const newTextBefore = beforeAt + `@${name} `;
    
    setContentFn(newTextBefore + textAfterCursor);
    setMentionActive(false);
    
    // Focus back
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        const newPos = newTextBefore.length;
        inputRef.current.setSelectionRange(newPos, newPos);
      }
    }, 0);
  };

  const filteredStaff = useMemo(() => {
    if (!mentionQuery) return activeStaff;
    return activeStaff.filter(name => name.toLowerCase().includes(mentionQuery));
  }, [mentionQuery, activeStaff]);

  // ข้อมูล Project ที่กำลังจะโพสต์
  const selectedPostProject = useMemo(() => projects.find(p => p.id === postProjectId), [projects, postProjectId]);
  const postTasks = selectedPostProject?.tasks || [];

  // Group tasks by phase for the dropdown
  const tasksByPhase = useMemo(() => {
    const groups = {};
    postTasks.forEach(t => {
      const p = t.phase || 'ขั้นตอนทั่วไป';
      if (!groups[p]) groups[p] = [];
      groups[p].push(t);
    });
    return groups;
  }, [postTasks]);

  // กรองอัปเดตสำหรับ Feed
  const updates = useMemo(() => {
    let filtered = projectUpdates;
    if (filterProjectId) {
      filtered = filtered.filter(u => u.project_id === filterProjectId);
    }
    return filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, [projectUpdates, filterProjectId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() || !postProjectId) return;

    setIsSubmitting(true);
    const authorName = user?.user_metadata?.name || user?.email || 'Unknown';
    await addProjectUpdate(postProjectId, postTaskId || null, authorName, content);
    setContent('');
    setPostTaskId('');
    setIsSubmitting(false);
  };

  const handleEditSubmit = async (updateId) => {
    if (!editContent.trim()) return;
    setIsEditingSubmit(true);
    await updateProjectUpdate(updateId, editContent);
    setEditingId(null);
    setIsEditingSubmit(false);
  };

  const handleCommentSubmit = async (updateId) => {
    if (!commentContent.trim()) return;
    setIsCommentingSubmit(true);
    const authorName = user?.user_metadata?.name || user?.email || 'Unknown';
    await addUpdateComment(updateId, authorName, commentContent);
    setCommentContent('');
    setCommentingOn(null);
    setMentionActive(false);
    setIsCommentingSubmit(false);
  };

  const handlePrint = () => {
    // ถ้ามีการเลือกโปรเจกต์ ก็ส่งโปรเจกต์นั้นไป
    // ถ้าเป็นหน้า Global ทั้งหมด ส่งโปรเจกต์จำลองชื่อ 'All Projects'
    const proj = filterProjectId ? projects.find(p => p.id === filterProjectId) : { code: 'ALL', name: 'รวมทุกโปรเจกต์', customer: '-' };
    const tasks = filterProjectId ? (proj?.tasks || []) : [];
    openUpdatesPrintWindow(proj, updates, tasks);
  };

  const getTaskName = (projectId, taskId) => {
    const proj = projects.find(p => p.id === projectId);
    if (!proj) return 'Unknown Task';
    const task = proj.tasks?.find(t => t.id === taskId);
    return task ? task.name : 'Unknown Task';
  };

  const getProjectName = (projectId) => {
    const proj = projects.find(p => p.id === projectId);
    return proj ? `${proj.code} - ${proj.name}` : 'Unknown Project';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '16px', marginTop: embeddedProjectId ? '0' : '16px' }}>
      
      {/* กล่องโพสต์อัปเดต */}
      <div className="glass-panel" style={{ padding: '20px', borderRadius: '12px' }}>
        <h3 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <MessageSquare size={16} color="var(--accent)" /> โพสต์อัปเดตความคืบหน้า
        </h3>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: embeddedProjectId ? '1fr' : '1fr 1fr', gap: '12px' }}>
            {!embeddedProjectId && (
              <div>
                <select
                  className="premium-select"
                  value={postProjectId}
                  onChange={(e) => { setPostProjectId(e.target.value); setPostTaskId(''); }}
                  style={{ width: '100%' }}
                  required
                >
                  <option value="" disabled>— เลือกโปรเจกต์ —</option>
                  {projects.filter(p => p.status !== 'Dropped').map(p => (
                    <option key={p.id} value={p.id}>{p.code} - {p.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <select
                className="premium-select"
                value={postTaskId}
                onChange={(e) => setPostTaskId(e.target.value)}
                style={{ width: '100%' }}
                disabled={!postProjectId}
              >
                <option value="">📣 อัปเดตภาพรวมโปรเจกต์ (General)</option>
                {Object.entries(tasksByPhase).map(([phase, phaseTasks]) => (
                  <optgroup key={phase} label={phase}>
                    {phaseTasks.map(t => (
                      <option key={t.id} value={t.id}>{t.name} ({t.role})</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>
          
          <div style={{ position: 'relative' }}>
            <textarea
              ref={postInputRef}
              className="premium-input"
              placeholder="พิมพ์รายละเอียดความคืบหน้า, พิมพ์ @ เพื่อแท็กทีมงาน..."
              value={content}
              onChange={(e) => handleTextChange(e, setContent, postInputRef)}
              onClick={(e) => handleTextChange(e, setContent, postInputRef)}
              onKeyUp={(e) => handleTextChange(e, setContent, postInputRef)}
              rows={3}
              style={{ width: '100%', resize: 'vertical' }}
              required
            />
            {/* Mention Dropdown for Post Box */}
            {mentionActive && filteredStaff.length > 0 && (
              <div style={{ position: 'absolute', bottom: '100%', left: 0, background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: '8px', padding: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', zIndex: 10, maxHeight: '150px', overflowY: 'auto', minWidth: '200px', marginBottom: '8px' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-3)', marginBottom: '4px', padding: '0 8px' }}>เลือกคนที่จะแท็ก</div>
                {filteredStaff.map(name => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => insertMention(name, content, setContent, postInputRef)}
                    style={{ display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', background: 'transparent', border: 'none', color: 'var(--text-1)', fontSize: '13px', cursor: 'pointer', borderRadius: '4px' }}
                    onMouseEnter={(e) => e.target.style.background = 'var(--bg)'}
                    onMouseLeave={(e) => e.target.style.background = 'transparent'}
                  >
                    @{name}
                  </button>
                ))}
              </div>
            )}
          </div>
          
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              className="btn btn-primary glow-emerald"
              disabled={isSubmitting || !content.trim() || !postProjectId}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 20px' }}
            >
              {isSubmitting ? <span className="spinner-border spinner-border-sm" /> : <Send size={16} />}
              โพสต์อัปเดต
            </button>
          </div>
        </form>
      </div>

      {/* พื้นที่สำหรับ Feed */}
      <div className="glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', borderRadius: '12px', overflow: 'hidden', minHeight: '500px' }}>
        
        {/* Header ของ Feed */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--panel-2)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Clock size={18} color="var(--text-2)" />
            <span style={{ fontSize: '15px', fontWeight: 600 }}>Feed & Update</span>
          </div>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {!embeddedProjectId && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Filter size={14} color="var(--text-3)" />
                <select
                  className="premium-select"
                  value={filterProjectId}
                  onChange={(e) => setFilterProjectId(e.target.value)}
                  style={{ fontSize: '13px', padding: '4px 8px', height: 'auto', width: '240px' }}
                >
                  <option value="">ดูทั้งหมดทุกโปรเจกต์ (All Projects)</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.code} - {p.name}</option>
                  ))}
                </select>
              </div>
            )}
            <button
              onClick={handlePrint}
              className="btn btn-secondary"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '6px 12px', borderRadius: '8px' }}
              title="พิมพ์เอกสาร A4 หรือบันทึกเป็น PDF"
            >
              <Printer size={14} /> พิมพ์รีพอร์ต
            </button>
          </div>
        </div>

        {/* เนื้อหา Feed */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px', background: 'var(--panel)', position: 'relative' }}>
          {updates.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-3)' }}>
              ไม่มีประวัติการอัปเดต
            </div>
          ) : (
            <div style={{ position: 'relative' }}>
              {/* เส้นแกนกลางของ Timeline */}
              <div style={{ position: 'absolute', top: 0, bottom: 0, left: '24px', width: '2px', background: 'var(--border)' }}></div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                {updates.map((update) => {
                  const date = new Date(update.created_at);
                  const isTaskSpecific = !!update.task_id;
                  
                  return (
                    <div key={update.id} style={{ display: 'flex', gap: '16px', position: 'relative', zIndex: 1 }}>
                      {/* Timeline Dot */}
                      <div style={{ 
                        width: '48px', height: '48px', borderRadius: '50%', background: 'var(--panel-2)', 
                        border: `2px solid ${isTaskSpecific ? 'var(--blue)' : 'var(--accent)'}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        boxShadow: '0 0 0 4px var(--bg)'
                      }}>
                        {isTaskSpecific ? <Flag size={20} color="var(--blue)" /> : <MessageSquare size={20} color="var(--accent)" />}
                      </div>

                      {/* Content Card */}
                      <div style={{ flex: 1, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                              <span style={{ fontWeight: 600, color: 'var(--text-1)' }}>{update.author}</span>
                              <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>•</span>
                              <span style={{ fontSize: '12px', color: 'var(--text-3)' }} title={formatDate(date)}>
                                {timeAgo(date)}
                              </span>
                            </div>
                            
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              {/* Project Tag */}
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--panel-2)', border: '1px solid var(--border)', color: 'var(--text-2)', padding: '2px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600 }}>
                                📁 {getProjectName(update.project_id)}
                              </div>

                              {/* Task Tag */}
                              {isTaskSpecific && (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'color-mix(in srgb, var(--blue) 15%, transparent)', color: 'var(--blue)', padding: '2px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600 }}>
                                  <Flag size={10} />
                                  งาน: {getTaskName(update.project_id, update.task_id)}
                                </div>
                              )}
                              {!isTaskSpecific && (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'color-mix(in srgb, var(--accent) 15%, transparent)', color: 'var(--accent)', padding: '2px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600 }}>
                                  📣 ภาพรวมโปรเจกต์
                                </div>
                              )}
                            </div>
                          </div>

                          {(user?.user_metadata?.name === update.author || user?.email === update.author || user?.role === 'admin') && (
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button 
                                onClick={() => {
                                  setEditingId(update.id);
                                  setEditContent(update.content);
                                }}
                                style={{ background: 'transparent', border: 'none', color: 'var(--blue)', cursor: 'pointer', fontSize: '12px', opacity: 0.6 }}
                                onMouseEnter={(e) => e.target.style.opacity = 1}
                                onMouseLeave={(e) => e.target.style.opacity = 0.6}
                                title="แก้ไข"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button 
                                onClick={() => {
                                  if(window.confirm('ต้องการลบอัปเดตนี้ใช่หรือไม่?')) removeProjectUpdate(update.id);
                                }}
                                style={{ background: 'transparent', border: 'none', color: 'var(--red)', cursor: 'pointer', fontSize: '12px', opacity: 0.6 }}
                                onMouseEnter={(e) => e.target.style.opacity = 1}
                                onMouseLeave={(e) => e.target.style.opacity = 0.6}
                                title="ลบ"
                              >
                                <X size={16} />
                              </button>
                            </div>
                          )}
                        </div>
                        
                        {editingId === update.id ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <textarea
                              className="premium-input"
                              value={editContent}
                              onChange={(e) => setEditContent(e.target.value)}
                              rows={3}
                              style={{ width: '100%', resize: 'vertical', fontSize: '14px' }}
                            />
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                              <button 
                                className="btn btn-secondary" 
                                onClick={() => setEditingId(null)}
                                style={{ fontSize: '12px', padding: '4px 12px' }}
                              >
                                ยกเลิก
                              </button>
                              <button 
                                className="btn btn-primary"
                                onClick={() => handleEditSubmit(update.id)}
                                disabled={isEditingSubmit || !editContent.trim()}
                                style={{ fontSize: '12px', padding: '4px 12px' }}
                              >
                                {isEditingSubmit ? 'กำลังบันทึก...' : 'บันทึก'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div style={{ fontSize: '14px', color: 'var(--text-1)', lineHeight: 1.6, whiteSpace: 'pre-wrap', marginTop: '8px' }}>
                            {update.content}
                          </div>
                        )}

                        {/* Flat Comments Section */}
                        <div style={{ marginTop: '16px', borderTop: '1px dashed var(--border)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                          {updateComments.filter(c => c.update_id === update.id).map(comment => (
                            <div key={comment.id} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                              <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: '12px', fontWeight: 600, color: 'var(--text-2)' }}>
                                {comment.author.charAt(0).toUpperCase()}
                              </div>
                              <div style={{ flex: 1, background: 'var(--bg)', padding: '10px 14px', borderRadius: '12px', border: '1px solid var(--border)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-1)' }}>{comment.author}</span>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ fontSize: '10px', color: 'var(--text-3)' }} title={formatDate(comment.created_at)}>{timeAgo(comment.created_at)}</span>
                                    {(user?.user_metadata?.name === comment.author || user?.email === comment.author || user?.role === 'admin') && (
                                      <button 
                                        onClick={() => { if(window.confirm('ลบคอมเมนต์นี้?')) removeUpdateComment(comment.id); }}
                                        style={{ background: 'none', border: 'none', color: 'var(--red)', cursor: 'pointer', padding: 0, opacity: 0.6 }}
                                        title="ลบ"
                                      ><X size={12} /></button>
                                    )}
                                  </div>
                                </div>
                                <div style={{ fontSize: '13px', color: 'var(--text-2)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                                  {comment.content}
                                </div>
                              </div>
                            </div>
                          ))}

                          {commentingOn === update.id ? (
                            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', marginTop: '4px' }}>
                              <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: '12px', fontWeight: 600, color: '#fff' }}>
                                {(user?.user_metadata?.name || user?.email || '?').charAt(0).toUpperCase()}
                              </div>
                              <div style={{ flex: 1, position: 'relative' }}>
                                <textarea
                                  ref={commentInputRef}
                                  className="premium-input"
                                  placeholder="พิมพ์ @ เพื่อแท็กทีมงาน..."
                                  value={commentContent}
                                  onChange={(e) => handleTextChange(e, setCommentContent, commentInputRef)}
                                  onClick={(e) => handleTextChange(e, setCommentContent, commentInputRef)}
                                  onKeyUp={(e) => handleTextChange(e, setCommentContent, commentInputRef)}
                                  rows={2}
                                  style={{ width: '100%', resize: 'vertical', fontSize: '13px' }}
                                  autoFocus
                                />
                                {/* Mention Dropdown for Comments */}
                                {mentionActive && filteredStaff.length > 0 && (
                                  <div style={{ position: 'absolute', bottom: '100%', left: 0, background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: '8px', padding: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', zIndex: 10, maxHeight: '150px', overflowY: 'auto', minWidth: '200px', marginBottom: '8px' }}>
                                    <div style={{ fontSize: '11px', color: 'var(--text-3)', marginBottom: '4px', padding: '0 8px' }}>เลือกคนที่จะแท็ก</div>
                                    {filteredStaff.map(name => (
                                      <button
                                        key={name}
                                        type="button"
                                        onClick={() => insertMention(name, commentContent, setCommentContent, commentInputRef)}
                                        style={{ display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', background: 'transparent', border: 'none', color: 'var(--text-1)', fontSize: '13px', cursor: 'pointer', borderRadius: '4px' }}
                                        onMouseEnter={(e) => e.target.style.background = 'var(--bg)'}
                                        onMouseLeave={(e) => e.target.style.background = 'transparent'}
                                      >
                                        @{name}
                                      </button>
                                    ))}
                                  </div>
                                )}
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                                  <button className="btn btn-secondary" onClick={() => { setCommentingOn(null); setMentionActive(false); }} style={{ fontSize: '11px', padding: '4px 10px' }}>ยกเลิก</button>
                                  <button className="btn btn-primary glow-emerald" onClick={() => handleCommentSubmit(update.id)} disabled={isCommentingSubmit || !commentContent.trim()} style={{ fontSize: '11px', padding: '4px 10px' }}>
                                    {isCommentingSubmit ? 'กำลังส่ง...' : 'ส่งความคิดเห็น'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => { setCommentingOn(update.id); setCommentContent(''); setMentionActive(false); }}
                              style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', color: 'var(--text-3)', fontSize: '12px', fontWeight: 600, cursor: 'pointer', alignSelf: 'flex-start', padding: '4px 8px', borderRadius: '6px' }}
                              onMouseEnter={(e) => { e.target.style.background = 'var(--bg)'; e.target.style.color = 'var(--text-2)'; }}
                              onMouseLeave={(e) => { e.target.style.background = 'transparent'; e.target.style.color = 'var(--text-3)'; }}
                            >
                              <Reply size={14} /> แสดงความคิดเห็น
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
