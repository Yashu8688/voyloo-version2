import React, { useState } from 'react';
import './TimelineSetupModal.css';

const visaOptions = [
    { id: 'f1', title: 'F-1 Student Visa', subtitle: 'Currently studying', icon: '🎓' },
    { id: 'opt', title: 'OPT', subtitle: 'Optional Training', icon: '💼' },
    { id: 'stem_opt', title: 'STEM OPT', subtitle: 'STEM Extension', icon: '🔬' },
    { id: 'h1b', title: 'H-1B', subtitle: 'Work visa', icon: '🏢' },
    { id: 'o1', title: 'O-1', subtitle: 'Extraordinary Ability', icon: '⭐' },
    { id: 'l1', title: 'L-1', subtitle: 'Intracompany Transfer', icon: '🔄' },
    { id: 'j1', title: 'J-1', subtitle: 'Exchange Visitor', icon: '🌍' },
    { id: 'e2', title: 'E-2', subtitle: 'Treaty Investor', icon: '💡' },
    { id: 'greencard', title: 'US Green Card', subtitle: 'Permanent Resident', icon: 'US' },
];

const TimelineSetupModal = ({ isOpen, onClose }) => {
    const [currentStep, setCurrentStep] = useState(1);
    const [selectedStatus, setSelectedStatus] = useState('f1');
    const [formData, setFormData] = useState({});

    // Step 3 States
    const [isOptPlanning, setIsOptPlanning] = useState(false);
    const [isStemEligible, setIsStemEligible] = useState(false);
    const [nextVisaGoal, setNextVisaGoal] = useState('h1b');

    if (!isOpen) return null;

    const handleNext = () => {
        if (currentStep < 3) setCurrentStep(currentStep + 1);
        else onClose();
    };

    const handleBack = () => {
        if (currentStep > 1) setCurrentStep(currentStep - 1);
    };

    const renderStep1 = () => (
        <>
            <div className="question-row">
                <div className="question-user-icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                        <circle cx="12" cy="7" r="4"></circle>
                    </svg>
                </div>
                <div className="question-texts">
                    <h3>What's your current visa status?</h3>
                    <p>Select where you are in your journey</p>
                </div>
            </div>

            <div className="visa-options-grid">
                {visaOptions.map((option) => (
                    <div
                        key={option.id}
                        className={`visa-option-card ${selectedStatus === option.id ? 'selected' : ''}`}
                        onClick={() => setSelectedStatus(option.id)}
                    >
                        <div className="option-icon">{option.icon}</div>
                        <div className="option-info">
                            <span className="option-title">{option.title}</span>
                            <span className="option-subtitle">{option.subtitle}</span>
                        </div>
                        {selectedStatus === option.id && (
                            <div className="selection-badge">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="20 6 9 17 4 12"></polyline>
                                </svg>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </>
    );

    const renderStep2 = () => {
        const statusData = {
            f1: {
                title: 'F-1 Student Visa Details',
                subtitle: 'Your current immigration status',
                icon: '🎓',
                fields: [
                    { label: 'Visa Approval Date', name: 'visaApproval', placeholder: 'dd-mm-yyyy', helper: 'When your F-1 visa was approved' },
                    { label: 'Visa End Date', name: 'visaEnd', placeholder: 'dd-mm-yyyy', helper: 'Visa expiration date' },
                    { label: 'I-20 Start Date', name: 'i20Start', placeholder: 'dd-mm-yyyy', helper: 'Program start date' },
                    { label: 'Graduation Date *', name: 'graduation', placeholder: 'dd-mm-yyyy', helper: 'Expected graduation' },
                ],
                infoBox: {
                    title: 'OPT Application Window',
                    desc: 'You can apply for OPT starting 90 days before graduation and up to 60 days after. We\'ll calculate your complete timeline automatically!',
                    type: 'blue'
                }
            },
            opt: {
                title: 'OPT Details',
                subtitle: 'Your current immigration status',
                icon: '💼',
                fields: [
                    { label: 'OPT Start Date *', name: 'optStart', placeholder: 'dd-mm-yyyy' },
                    { label: 'Graduation Date', name: 'graduation', placeholder: 'dd-mm-yyyy' },
                ],
                infoBox: {
                    title: '12-Month Work Authorization',
                    desc: 'OPT gives you 12 months to work. If you\'re in a STEM field, you can extend for 24 more months!',
                    type: 'green'
                }
            },
            stem_opt: {
                title: 'STEM OPT Details',
                subtitle: 'Your current immigration status',
                icon: '🔬',
                fields: [
                    { label: 'STEM OPT Start Date *', name: 'stemStart', placeholder: 'dd-mm-yyyy' },
                    { label: 'Previous OPT Start Date', name: 'prevOptStart', placeholder: 'dd-mm-yyyy' },
                ],
                infoBox: {
                    title: '24-Month Extension',
                    desc: 'STEM OPT extends your work authorization by 24 months. Perfect time to apply for H-1B!',
                    type: 'green'
                }
            },
            h1b: {
                title: 'H-1B Details',
                subtitle: 'Your current immigration status',
                icon: '🏢',
                fields: [
                    { label: 'Status Start Date *', name: 'h1bStart', placeholder: 'dd-mm-yyyy' },
                    { label: 'Expiration Date', name: 'h1bEnd', placeholder: 'dd-mm-yyyy' },
                ],
                infoBox: {
                    title: 'H-1B Status',
                    desc: 'H-1B is valid for 3 years initially, extendable to 6 years total. You can start your Green Card process anytime!',
                    type: 'orange'
                }
            },
            o1: {
                title: 'O-1 Details',
                subtitle: 'Your current immigration status',
                icon: '✨',
                fields: [
                    { label: 'Status Start Date *', name: 'o1Start', placeholder: 'dd-mm-yyyy' },
                    { label: 'Expiration Date', name: 'o1End', placeholder: 'dd-mm-yyyy' },
                ],
                infoBox: {
                    title: 'Extraordinary Ability',
                    desc: 'O-1 visa for extraordinary ability. No lottery, flexible renewals, work for multiple employers!',
                    type: 'purple'
                }
            },
            l1: {
                title: 'L-1 Details',
                subtitle: 'Your current immigration status',
                useCalendarIcon: true,
                fields: [
                    { label: 'Status Start Date *', name: 'l1Start', placeholder: 'dd-mm-yyyy' },
                    { label: 'Expiration Date', name: 'l1End', placeholder: 'dd-mm-yyyy' },
                ]
            },
            j1: {
                title: 'J-1 Details',
                subtitle: 'Your current immigration status',
                useCalendarIcon: true,
                fields: [
                    { label: 'Status Start Date *', name: 'j1Start', placeholder: 'dd-mm-yyyy' },
                    { label: 'Expiration Date', name: 'j1End', placeholder: 'dd-mm-yyyy' },
                ]
            },
            e2: {
                title: 'E-2 Details',
                subtitle: 'Your current immigration status',
                useCalendarIcon: true,
                fields: [
                    { label: 'Status Start Date *', name: 'e2Start', placeholder: 'dd-mm-yyyy' },
                    { label: 'Expiration Date', name: 'e2End', placeholder: 'dd-mm-yyyy' },
                ]
            },
            greencard: {
                title: 'Green-Card Details',
                subtitle: 'Your current immigration status',
                useCalendarIcon: true,
                fields: [
                    { label: 'Status Start Date *', name: 'gcStart', placeholder: 'dd-mm-yyyy' },
                ]
            }
        };

        const current = statusData[selectedStatus] || statusData.f1;

        const getBgColor = () => {
            if (!current.infoBox) return '#eff6ff'; // Default light blue
            const type = current.infoBox.type;
            if (type === 'blue') return '#f5f3ff';
            if (type === 'green') return '#ecfdf5';
            if (type === 'orange') return '#fff7ed';
            if (type === 'purple') return '#faf5ff';
            return '#f5f3ff';
        };

        return (
            <div className="step-2-content">
                <div className="step-2-header-row">
                    <div className="status-icon-circle" style={{ backgroundColor: getBgColor() }}>
                        {current.useCalendarIcon ? (
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                                <line x1="16" y1="2" x2="16" y2="6"></line>
                                <line x1="8" y1="2" x2="8" y2="6"></line>
                                <line x1="3" y1="10" x2="21" y2="10"></line>
                            </svg>
                        ) : (
                            <span style={{ fontSize: '20px' }}>{current.icon}</span>
                        )}
                    </div>
                    <div className="status-texts">
                        <h3>{current.title}</h3>
                        <p>{current.subtitle}</p>
                    </div>
                </div>

                <div className="form-fields-grid">
                    {current.fields.map((field, idx) => (
                        <div key={idx} className="form-group">
                            <label>
                                {field.label.replace('*', '')}
                                {field.label.includes('*') && <span style={{ color: '#ef4444', marginLeft: '2px' }}>*</span>}
                            </label>
                            <div className="input-with-icon">
                                <input type="text" placeholder={field.placeholder} />
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="calendar-input-icon">
                                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                                    <line x1="16" y1="2" x2="16" y2="6"></line>
                                    <line x1="8" y1="2" x2="8" y2="6"></line>
                                    <line x1="3" y1="10" x2="21" y2="10"></line>
                                </svg>
                            </div>
                            {field.helper && <span className="field-helper">{field.helper}</span>}
                        </div>
                    ))}
                </div>

                {current.infoBox && (
                    <div className={`info-alert-box ${current.infoBox.type}-alert`}>
                        <div className="alert-icon-box">
                            {current.infoBox.type === 'blue' ? (
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <circle cx="12" cy="12" r="10"></circle>
                                    <line x1="12" y1="8" x2="12" y2="12"></line>
                                    <line x1="12" y1="16" x2="12.01" y2="16"></line>
                                </svg>
                            ) : (
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M12 3l1.912 5.813 6.088.087-4.873 3.648 1.838 5.952L12 14.854l-5.025 3.646 1.838-5.952L3.94 8.9l6.088-.087L12 3z"></path>
                                </svg>
                            )}
                        </div>
                        <div className="alert-content">
                            <h4>{current.infoBox.title}</h4>
                            <p>{current.infoBox.desc}</p>
                        </div>
                    </div>
                )}
            </div>
        );
    };

    const renderStep3 = () => {
        const visaGoalCategories = [
            {
                category: 'WORK VISAS',
                options: [
                    { id: 'h1b', icon: '🏢', title: 'H-1B - Specialty Occupation', badge: 'Most Common', badgeType: 'blue', desc: "Requires bachelor's degree, employer sponsorship, annual lottery (March). 3-6 years validity." },
                    { id: 'o1', icon: '⭐', title: 'O-1 - Extraordinary Ability', badge: 'No Lottery', badgeType: 'purple', desc: "For individuals with extraordinary ability in sciences, arts, education, business, or athletics. No lottery required." },
                    { id: 'l1', icon: '🔄', title: 'L-1 - Intracompany Transfer', desc: "For employees transferring to US office of same company. Requires 1 year employment abroad. 5-7 years validity." },
                ]
            },
            {
                category: 'ENTREPRENEURSHIP',
                options: [
                    { id: 'e2', icon: '💡', title: 'E-2 - Treaty Investor Visa', desc: "For entrepreneurs investing in US business. Requires treaty country citizenship and substantial investment ($100k+)." },
                    { id: 'eb5', icon: '💰', title: 'EB-5 - Immigrant Investor', badge: 'Direct Green Card', badgeType: 'green', desc: "Direct path to Green Card through investment ($800k-$1.05M) creating 10+ jobs." },
                ]
            },
            {
                category: 'CONTINUE STUDIES',
                options: [
                    { id: 'f1_ext', icon: '🎓', title: 'F-1 Extension - Graduate Studies', desc: "Pursue Master's, PhD, or second degree to extend F-1 status and get new OPT period." },
                ]
            },
            {
                category: 'DIRECT GREEN CARD PATH',
                options: [
                    { id: 'eb1', icon: '🌟', title: 'EB-1 - Extraordinary Ability Green Card', badge: 'Fast Track', badgeType: 'green', desc: "For individuals with extraordinary ability. No labor certification needed, priority processing." },
                    { id: 'eb2_niw', icon: '🇺🇸', title: 'EB-2 NIW - National Interest Waiver', desc: "For advanced degree holders whose work benefits US national interest. Self-petition, no employer needed." },
                ]
            }
        ];

        return (
            <div className="v3-content-wrapper">
                <div className="v3-step-header">
                    <div className="v3-header-icon-circle">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ec4899" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 3l1.912 5.813 6.088.087-4.873 3.648 1.838 5.952L12 14.854l-5.025 3.646 1.838-5.952L3.94 8.9l6.088-.087L12 3z"></path>
                        </svg>
                    </div>
                    <div className="v3-header-text-group">
                        <h3>Future Plans</h3>
                        <p>What are your immigration goals?</p>
                    </div>
                </div>

                <div className="v3-plans-grid">
                    {selectedStatus === 'f1' && (
                        <div className={`v3-plan-selection-card ${isOptPlanning ? 'is-active' : ''}`} onClick={() => setIsOptPlanning(!isOptPlanning)}>
                            <div className="v3-selection-indicator">
                                {isOptPlanning && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4"><polyline points="20 6 9 17 4 12"></polyline></svg>}
                            </div>
                            <div className="v3-plan-details">
                                <h4>Planning to apply for OPT</h4>
                                <p>12-month Optional Practical Training after graduation</p>
                            </div>
                            <div className="v3-category-icon">💼</div>
                        </div>
                    )}

                    <div className={`v3-plan-selection-card ${isStemEligible ? 'is-active' : ''}`} onClick={() => setIsStemEligible(!isStemEligible)}>
                        <div className="v3-selection-indicator">
                            {isStemEligible && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4"><polyline points="20 6 9 17 4 12"></polyline></svg>}
                        </div>
                        <div className="v3-plan-details">
                            <h4>I'm STEM eligible</h4>
                            <p>I can apply for 24-month STEM OPT extension</p>
                        </div>
                        <div className="v3-category-icon">🔬</div>
                    </div>
                </div>

                <div className="v3-goal-header-row">
                    <h3>What's your next visa goal after OPT/STEM OPT?</h3>
                </div>

                {visaGoalCategories.map((cat, idx) => (
                    <div key={idx} className="v3-visa-cat-section">
                        <h4 className="v3-cat-label">{cat.category}</h4>
                        <div className="v3-options-list">
                            {cat.options.map((opt) => (
                                <div
                                    key={opt.id}
                                    className={`v3-option-item-card ${nextVisaGoal === opt.id ? 'is-selected' : ''}`}
                                    onClick={() => setNextVisaGoal(opt.id)}
                                >
                                    <div className="v3-radio-outer">
                                        <div className="v3-radio-inner-dot"></div>
                                    </div>
                                    <div className="v3-option-main-content">
                                        <div className="v3-option-top-row">
                                            <div className="v3-option-title-container">
                                                <span className="v3-option-emoji">{opt.icon}</span>
                                                <span className="v3-option-text-name">{opt.title}</span>
                                            </div>
                                            {opt.badge && <span className={`v3-status-badge v3-badge-${opt.badgeType}`}>{opt.badge}</span>}
                                        </div>
                                        <p className="v3-option-description">{opt.desc}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}

                <div className="v3-final-journey-card">
                    <h4>Your Complete Journey</h4>
                    <div className="v3-journey-steps">
                        <div className="v3-journey-step-item">
                            <span className="v3-step-dot v3-dot-current"></span>
                            <span className="v3-step-text-label">Current Status:</span>
                            <span className="v3-step-text-value">{(visaOptions.find(v => v.id === selectedStatus)?.title || 'F-1').split('-')[0].trim()}</span>
                        </div>
                        <div className="v3-journey-step-item">
                            <span className="v3-step-dot v3-dot-next"></span>
                            <span className="v3-step-text-label">Next Visa:</span>
                            <span className="v3-step-text-value">
                                {visaGoalCategories.flatMap(c => c.options).find(o => o.id === nextVisaGoal)?.title.split('-')[0].trim().toUpperCase() || 'H-1B'}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="timeline-setup-overlay" onClick={onClose}>
            <div className="timeline-setup-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header-gradient">
                    <button className="modal-close-btn" onClick={onClose}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                    </button>

                    <div className="header-info">
                        <div className="header-icon-box">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                                <line x1="16" y1="2" x2="16" y2="6"></line>
                                <line x1="8" y1="2" x2="8" y2="6"></line>
                                <line x1="3" y1="10" x2="21" y2="10"></line>
                            </svg>
                        </div>
                        <div className="header-texts">
                            <h2>Setup Your Timeline</h2>
                            <p>Let's build your immigration journey</p>
                        </div>
                    </div>

                    <div className="step-indicator-container">
                        <div className="step-progress-bars">
                            <div className={`progress-bar active`}></div>
                            <div className={`progress-bar ${currentStep >= 2 ? 'active' : ''}`}></div>
                            <div className={`progress-bar ${currentStep >= 3 ? 'active' : ''}`}></div>
                        </div>
                        <span className="step-label">Step {currentStep} of 3</span>
                    </div>
                </div>

                <div className="modal-body">
                    {currentStep === 1 ? renderStep1() : currentStep === 2 ? renderStep2() : renderStep3()}
                </div>

                <div className="modal-footer">
                    {currentStep > 1 && (
                        <button className="back-step-btn" onClick={handleBack}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="15 18 9 12 15 6"></polyline>
                            </svg>
                            Back
                        </button>
                    )}
                    <button
                        className={`next-step-btn ${currentStep === 3 ? 'finish-btn' : ''}`}
                        onClick={handleNext}
                    >
                        {currentStep === 3 ? (
                            <>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '8px' }}>
                                    <polyline points="20 6 9 17 4 12"></polyline>
                                </svg>
                                Complete Setup
                            </>
                        ) : (
                            <>
                                Next
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="9 18 15 12 9 6"></polyline>
                                </svg>
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default TimelineSetupModal;
