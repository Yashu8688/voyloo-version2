import React, { useEffect, useState } from 'react';
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import { Shield, Newspaper, Users, ArrowRight, ChevronRight, Lock, CheckCircle2, Zap, FileText, Twitter, Github, Linkedin, Mail, Search, Bell, Menu } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import './LandingPage.css';

const logo = "/voyloo-logo.jpeg";

const PointerGlow = () => {
    const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

    useEffect(() => {
        const handleMouseMove = (e) => {
            setMousePosition({ x: e.clientX, y: e.clientY });
        };
        window.addEventListener("mousemove", handleMouseMove);
        return () => window.removeEventListener("mousemove", handleMouseMove);
    }, []);

    return (
        <div
            className="pointer-glow"
            style={{
                transform: `translate3d(${mousePosition.x - 200}px, ${mousePosition.y - 200}px, 0)`
            }}
        />
    );
};

const LandingPage = () => {
    const navigate = useNavigate();
    const { scrollYProgress } = useScroll();
    const y = useTransform(scrollYProgress, [0, 1], ["0%", "30%"]); // Reduced parallax range
    const opacity = useTransform(scrollYProgress, [0, 0.2], [1, 0]);
    const scale = useTransform(scrollYProgress, [0, 0.2], [1, 0.98]); // Subtler scale

    const [scrolled, setScrolled] = useState(false);

    useEffect(() => {
        const handleScroll = () => setScrolled(window.scrollY > 50);
        window.addEventListener("scroll", handleScroll, { passive: true });
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    const handleGetStarted = () => navigate('/onboarding');
    const handleLogin = () => navigate('/login');

    const staggerContainer = {
        hidden: { opacity: 0 },
        show: {
            opacity: 1,
            transition: {
                staggerChildren: 0.12,
                delayChildren: 0.2
            }
        }
    };

    const fadeIn = {
        hidden: { opacity: 0, y: 60, scale: 0.9 },
        show: {
            opacity: 1,
            y: 0,
            scale: 1,
            transition: { duration: 0.8, ease: [0.22, 1, 0.36, 1] }
        }
    };

    const features = [
        { icon: <Shield />, title: "Secure Vault", desc: "Military-grade encryption for your most sensitive immigration documents.", color: "green" },
        { icon: <Newspaper />, title: "AI News Curator", desc: "Stay ahead of policy changes with real-time, personalized US immigration updates.", color: "blue" },
        { icon: <Users />, title: "Expert Advisors", desc: "Connect instantly with verified immigration lawyers and policy experts.", color: "orange" },
        { icon: <Zap />, title: "Instant Alerts", desc: "Automated notifications for priority dates, expiries, and USCIS status changes.", color: "purple" },
        { icon: <FileText />, title: "Smart Organization", desc: "AI-driven categorization makes finding the right form or notice instant.", color: "pink" },
        { icon: <CheckCircle2 />, title: "Compliance Ready", desc: "Our smart checklist ensures you're always prepared for RFE or interviews.", color: "cyan" }
    ];

    const partners = ["USCIS", "Department of State", "AILA", "VFS Global", "LexisNexis"];

    return (
        <div className="landing-container">
            <motion.div className="scroll-progress" style={{ scaleX: scrollYProgress }} />
            {/* Dynamic Background Elements */}
            <PointerGlow />
            <div className="bg-orbs">
                <div className="orb orb-1"></div>
                <div className="orb orb-2"></div>
                <div className="orb orb-3"></div>
                <div className="orb orb-4"></div>
            </div>

            {/* Premium Navigation */}
            <motion.nav
                className={`landing-nav ${scrolled ? 'nav-scrolled' : ''}`}
                initial={{ y: -100, opacity: 0, x: "-50%" }}
                animate={{ y: 0, opacity: 1, x: "-50%" }}
                transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
            >
                <div className="nav-logo">
                    <img src={logo} alt="Voyloo Logo" className="logo-img" />
                    <span>Voyloo</span>
                </div>
                <div className="nav-actions">
                    <button className="nav-login-btn" onClick={handleLogin}>Log In</button>
                    <motion.button
                        className="nav-cta-btn"
                        onClick={handleGetStarted}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                    >
                        Get Started <ArrowRight size={16} />
                    </motion.button>
                </div>
                <div className="mobile-menu-icon" style={{ display: 'none' }}><Menu /></div>
            </motion.nav>

            {/* Hero Section */}
            <section className="hero-section">
                <motion.div
                    className="hero-content"
                    initial="hidden"
                    animate="show"
                    variants={staggerContainer}
                    style={{ opacity, scale }}
                >
                    <motion.div className="badge" variants={fadeIn}>
                        <span className="badge-pulse"></span>
                        <span className="badge-text">✨ Trusted by 10,000+ Global Citizens</span>
                    </motion.div>

                    <motion.h1 variants={fadeIn} className="hero-title">
                        <motion.div
                            animate={{ y: [0, -10, 0] }}
                            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
                        >
                            The Smartest Way to <br />
                            <span className="gradient-text-animated">Manage Immigration</span>
                        </motion.div>
                    </motion.h1>

                    <motion.p variants={fadeIn} className="hero-subtitle">
                        Navigating US immigration shouldn't be stressful. Voyloo provides the tools, experts, and insights you need to succeed in your journey.
                    </motion.p>

                    <motion.div variants={fadeIn} className="hero-cta-group">
                        <motion.button
                            className="premium-btn"
                            onClick={handleGetStarted}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                        >
                            Start Free Trial <ArrowRight size={20} style={{ marginLeft: '8px' }} />
                        </motion.button>
                        <motion.button className="glass-btn" onClick={handleLogin}>Explore Dashboard</motion.button>
                    </motion.div>

                    <motion.div variants={fadeIn} className="hero-stats">
                        <div className="stat-item">
                            <span className="stat-number">256-bit</span>
                            <span className="stat-label">Security</span>
                        </div>
                        <div className="stat-divider"></div>
                        <div className="stat-item">
                            <span className="stat-number">Real-time</span>
                            <span className="stat-label">USCIS Feed</span>
                        </div>
                        <div className="stat-divider"></div>
                        <div className="stat-item">
                            <span className="stat-number">100%</span>
                            <span className="stat-label">Privacy</span>
                        </div>
                    </motion.div>
                </motion.div>
            </section>

            {/* Partner Ticker */}
            <motion.div
                className="partner-ticker"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1, duration: 1 }}
                style={{ textAlign: 'center', padding: '2rem 0', color: '#6366F1', opacity: 0.6, fontSize: '0.9rem', fontWeight: 700 }}
            >
                <p style={{ marginBottom: '1.5rem', textTransform: 'uppercase', letterSpacing: '3px' }}>Supporting your journey through</p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '4rem', filter: 'grayscale(1)', opacity: 0.7 }}>
                    {partners.map((p, i) => <span key={i} style={{ fontSize: '1.2rem' }}>{p}</span>)}
                </div>
            </motion.div>

            {/* Interactive Mockup */}
            <motion.section
                className="mockup-section"
                style={{ y }}
                initial={{ opacity: 0, y: 100 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
            >
                <div className="mockup-window">
                    <div className="mockup-header">
                        <div className="mockup-dots"><span></span><span></span><span></span></div>
                        <div className="mockup-url">voyloo.app/my-journey</div>
                    </div>
                    <div className="mockup-body" style={{ display: 'flex', height: '500px' }}>
                        <div className="mockup-sidebar" style={{ width: '220px', background: '#F8FAFC', padding: '2rem', borderRight: '1px solid #E2E8F0' }}>
                            <div style={{ height: '32px', width: '32px', background: 'var(--primary)', borderRadius: '8px', marginBottom: '3rem' }}></div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                                {[1, 2, 3, 4].map(i => <div key={i} style={{ height: '10px', width: (i === 1 ? '80%' : '60%'), background: i === 1 ? 'var(--primary)' : '#E2E8F0', borderRadius: '4px' }}></div>)}
                            </div>
                        </div>
                        <div className="mockup-main" style={{ flex: 1, padding: '3rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3rem' }}>
                                <div style={{ height: '30px', width: '200px', background: '#F1F5F9', borderRadius: '8px' }}></div>
                                <div style={{ display: 'flex', gap: '1rem' }}><Bell size={20} color="#CBD5E1" /><Search size={20} color="#CBD5E1" /></div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
                                <div style={{ height: '180px', background: 'linear-gradient(135deg, #FDF4FF, #F5F3FF)', borderRadius: '24px', border: '1px solid var(--glass-border)', padding: '2rem' }}>
                                    <div style={{ height: '12px', width: '40%', background: 'var(--primary)', borderRadius: '6px', marginBottom: '1rem' }}></div>
                                    <div style={{ height: '8px', width: '90%', background: 'rgba(0,0,0,0.05)', borderRadius: '4px' }}></div>
                                </div>
                                <div style={{ height: '180px', background: '#FFFFFF', borderRadius: '24px', border: '1px solid #E2E8F0', padding: '2rem', boxShadow: '0 10px 30px rgba(0,0,0,0.02)' }}>
                                    <div style={{ height: '12px', width: '30%', background: 'var(--secondary)', borderRadius: '6px', marginBottom: '1rem' }}></div>
                                    <div style={{ height: '8px', width: '80%', background: 'rgba(0,0,0,0.05)', borderRadius: '4px' }}></div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </motion.section>

            {/* Features Section */}
            <section className="features-section">
                <div style={{ textAlign: 'center', marginBottom: '6rem' }}>
                    <span className="section-tag">Powerful Ecosystem</span>
                    <h2 style={{ fontSize: '3.5rem', fontWeight: 800 }}>Everything you need to <span className="gradient-text-animated">Move Forward</span></h2>
                </div>

                <motion.div
                    className="features-grid"
                    initial="hidden"
                    whileInView="show"
                    viewport={{ once: true, margin: "-100px" }}
                    variants={staggerContainer}
                >
                    {features.map((feature, i) => (
                        <motion.div
                            key={i}
                            className={`feature-card ${feature.color}-card`}
                            variants={fadeIn}
                            whileHover={{ y: -15, scale: 1.02, boxShadow: "0 40px 80px -15px rgba(217, 70, 239, 0.1)" }}
                        >
                            <div className={`feature-icon-wrapper ${feature.color}-icon`} style={{
                                background: feature.color === 'green' ? '#ECFDF5' :
                                    feature.color === 'blue' ? '#EFF6FF' :
                                        feature.color === 'orange' ? '#FFF7ED' :
                                            feature.color === 'purple' ? '#F5F3FF' : '#FDF4FF',
                                color: feature.color === 'green' ? '#10B981' :
                                    feature.color === 'blue' ? '#3B82F6' :
                                        feature.color === 'orange' ? '#F97316' :
                                            feature.color === 'purple' ? '#8B5CF6' : '#D946EF'
                            }}>
                                {feature.icon}
                            </div>
                            <h3>{feature.title}</h3>
                            <p>{feature.desc}</p>
                            <motion.div
                                style={{ marginTop: '2rem', color: 'var(--primary)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}
                                whileHover={{ x: 5 }}
                            >
                                Learn More <ChevronRight size={16} />
                            </motion.div>
                        </motion.div>
                    ))}
                </motion.div>
            </section>

            {/* Trust & Security */}
            <section className="trust-section">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
                    className="premium-gradient-bg"
                >
                    <div className="trust-content">
                        <motion.div
                            className="premium-badge"
                            initial={{ x: -20, opacity: 0 }}
                            whileInView={{ x: 0, opacity: 1 }}
                            viewport={{ once: true }}
                            transition={{ delay: 0.3 }}
                        >
                            <Shield size={14} />
                            <span>Enterprise Security</span>
                        </motion.div>

                        <h2 className="trust-title">
                            Your Data, <br />
                            <span className="gradient-text-animated">Vault-Protected</span>
                        </h2>

                        <p className="trust-description">
                            We use zero-knowledge architecture. Not even our engineers can see your documents. Only you hold the keys.
                        </p>

                        <div className="trust-benefits-grid">
                            {[
                                "AES-256 Encryption",
                                "SOC2 Compliant",
                                "TLS 1.3 Audit",
                                "3-Factor Auth"
                            ].map((benefit, i) => (
                                <div key={i} className="benefit-item">
                                    <div className="benefit-check">
                                        <CheckCircle2 size={16} strokeWidth={3} />
                                    </div>
                                    <span>{benefit}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="trust-visual-container">
                        <motion.div
                            className="lock-card"
                            whileHover={{ scale: 1.02 }}
                            transition={{ type: "spring", stiffness: 300 }}
                        >
                            <div className="lock-card-glow" />
                            <motion.div
                                className="lock-icon-wrapper"
                                animate={{
                                    y: [0, -10, 0],
                                    rotateY: [0, 10, -10, 0]
                                }}
                                transition={{
                                    duration: 6,
                                    repeat: Infinity,
                                    ease: "easeInOut"
                                }}
                            >
                                <Lock size={70} strokeWidth={1.5} className="lock-icon-svg" />
                            </motion.div>
                            <div className="lock-card-badge">SECURED</div>
                        </motion.div>
                    </div>
                </motion.div>
            </section>

            {/* Premium Footer */}
            <footer className="landing-footer">
                <div className="footer-top">
                    <div className="footer-brand-col">
                        <div className="footer-logo">
                            <img src={logo} alt="Voyloo" style={{ height: '40px', borderRadius: '10px' }} />
                            <span>Voyloo</span>
                        </div>
                        <p className="footer-desc">Building the future of global mobility through smart tech and human expertise.</p>
                        <div style={{ display: 'flex', gap: '1.5rem', marginTop: '2.5rem' }}>
                            <Twitter size={20} className="social-icon" />
                            <Github size={20} className="social-icon" />
                            <Linkedin size={20} className="social-icon" />
                        </div>
                    </div>
                    <div className="footer-links-col">
                        <h4>Platform</h4>
                        <a href="#">Security Vault</a>
                        <a href="#">AI News Curator</a>
                        <a href="#">Legal Network</a>
                        <a href="#">Pricing</a>
                    </div>
                    <div className="footer-links-col">
                        <h4>Company</h4>
                        <a href="#">About Us</a>
                        <a href="#">Our Journey</a>
                        <a href="#">Privacy</a>
                        <a href="#">Terms</a>
                    </div>
                    <div className="footer-newsletter-col" style={{ background: 'rgba(255,255,255,0.03)', padding: '2rem', borderRadius: '24px', border: '1px solid rgba(255,255,255,0.05)' }}>
                        <h4 style={{ marginBottom: '1rem' }}>Get Policy Alerts</h4>
                        <p style={{ color: '#9CA3AF', marginBottom: '1.5rem', fontSize: '0.9rem' }}>The latest USCIS & H1B news delivered to your inbox.</p>
                        <div style={{ display: 'flex', background: 'rgba(255,255,255,0.05)', borderRadius: '12px', padding: '0.4rem', border: '1px solid rgba(255,255,255,0.1)' }}>
                            <input type="email" placeholder="Email address" style={{ background: 'transparent', border: 'none', outline: 'none', color: 'white', padding: '0.6rem', flex: 1 }} />
                            <button style={{ background: 'var(--primary)', color: 'white', border: 'none', padding: '0.6rem 1.2rem', borderRadius: '8px', cursor: 'pointer' }}><ArrowRight size={18} /></button>
                        </div>
                    </div>
                </div>
                <div className="footer-bottom">
                    <div>&copy; {new Date().getFullYear()} Voyloo Inc. All rights reserved.</div>
                    <div style={{ display: 'flex', gap: '2rem' }}> <a href="#">Security</a> <a href="#">Status</a> </div>
                </div>
            </footer>
        </div>
    );
};

export default LandingPage;
