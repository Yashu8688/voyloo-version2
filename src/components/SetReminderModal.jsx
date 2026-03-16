import React, { useState } from 'react';
import './SetReminderModal.css';

const SetReminderModal = ({ isOpen, onClose, taskName = "OPT Application", dueDate = "Jan 5, 2026" }) => {
    const [remindDays, setRemindDays] = useState(7);
    const [time, setTime] = useState("09:00 AM");
    const [notifyType, setNotifyType] = useState("push");

    if (!isOpen) return null;

    const dayOptions = [
        { label: '1 day before', value: 1 },
        { label: '3 days before', value: 3 },
        { label: '7 days before', value: 7 },
        { label: '14 days before', value: 14 },
        { label: '30 days before', value: 30 },
    ];

    const notificationOptions = [
        { id: 'push', label: 'Push Notification', desc: 'Get notified on your device', icon: '📱' },
        { id: 'email', label: 'Email', desc: 'Receive email reminder', icon: '✉️' },
        { id: 'sms', label: 'SMS', desc: 'Get text message alert', icon: '🔔' },
    ];

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="reminder-modal-container" onClick={(e) => e.stopPropagation()}>
                <div className="reminder-header">
                    <div className="header-content">
                        <div className="bell-icon-container">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                            </svg>
                        </div>
                        <div className="header-text">
                            <h2>Set Reminder</h2>
                            <p>Configure your notification preferences</p>
                        </div>
                    </div>
                    <button className="close-modal-btn" onClick={onClose}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                    </button>
                </div>

                <div className="reminder-body">
                    <div className="task-summary-card">
                        <div className="task-label">Task</div>
                        <div className="task-name">{taskName}</div>
                        <div className="due-date-row">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                                <line x1="16" y1="2" x2="16" y2="6"></line>
                                <line x1="8" y1="2" x2="8" y2="6"></line>
                                <line x1="3" y1="10" x2="21" y2="10"></line>
                            </svg>
                            <span>Due: {dueDate}</span>
                        </div>
                    </div>

                    <div className="reminder-form-section">
                        <label>When should we remind you?</label>
                        <div className="days-grid">
                            {dayOptions.map((opt) => (
                                <button
                                    key={opt.value}
                                    className={`day-chip ${remindDays === opt.value ? 'active' : ''}`}
                                    onClick={() => setRemindDays(opt.value)}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="reminder-form-section">
                        <label className="with-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="12" r="10"></circle>
                                <polyline points="12 6 12 12 16 14"></polyline>
                            </svg>
                            What time?
                        </label>
                        <div className="time-picker-container">
                            <input
                                type="text"
                                value={time}
                                onChange={(e) => setTime(e.target.value)}
                                className="time-input"
                            />
                            <svg className="time-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2">
                                <circle cx="12" cy="12" r="10"></circle>
                                <polyline points="12 6 12 12 16 14"></polyline>
                            </svg>
                        </div>
                    </div>

                    <div className="reminder-form-section">
                        <label>How should we notify you?</label>
                        <div className="notify-list">
                            {notificationOptions.map((opt) => (
                                <div
                                    key={opt.id}
                                    className={`notify-item ${notifyType === opt.id ? 'active' : ''}`}
                                    onClick={() => setNotifyType(opt.id)}
                                >
                                    <div className="notify-icon-box">
                                        {opt.id === 'push' && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect><line x1="12" y1="18" x2="12.01" y2="18"></line></svg>}
                                        {opt.id === 'email' && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>}
                                        {opt.id === 'sms' && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>}
                                    </div>
                                    <div className="notify-text">
                                        <div className="notify-label">{opt.label}</div>
                                        <div className="notify-desc">{opt.desc}</div>
                                    </div>
                                    {notifyType === opt.id && (
                                        <div className="check-icon">
                                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                <polyline points="20 6 9 17 4 12"></polyline>
                                            </svg>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="reminder-footer">
                    <button className="cancel-btn" onClick={onClose}>Cancel</button>
                    <button className="set-btn" onClick={() => {
                        alert("Reminder set successfully!");
                        onClose();
                    }}>Set Reminder</button>
                </div>
            </div>
        </div>
    );
};

export default SetReminderModal;
