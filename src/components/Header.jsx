import React from "react";
import { Link } from "react-router-dom";
import { auth } from "../firebase";
import { Shield, Settings, Bell, Star } from 'lucide-react';
import { motion } from 'framer-motion';
import "./Header.css";

const logo = "/voyloo-logo.jpeg";

function Header({ onSettingsClick, notificationCount = 0, onPremiumClick = () => { } }) {

  const handleLogout = () => {
    auth.signOut();
  };

  return (
    <motion.header
      className="main-header"
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="header-left">
        <Link to="/dashboard" className="header-logo" style={{ textDecoration: 'none' }}>
          <motion.img
            src={logo}
            alt="Voyloo Logo"
            className="header-logo-img"
            whileHover={{ scale: 1.1 }}
            transition={{ duration: 0.3 }}
            style={{ height: '32px', borderRadius: '8px', boxShadow: '0 4px 10px rgba(0,0,0,0.1)' }}
          />
          <span className="header-logo-text">Voyloo</span>
        </Link>
      </div>

      <div className="header-center">
        <motion.div
          className="secure-indicator"
          whileHover={{ scale: 1.05 }}
        >
          <Shield size={16} color="var(--primary)" />
          <span>Secure</span>
          <span className="dot">•</span>
          <span className="not-legal">Not Legal Advice</span>
        </motion.div>
      </div>

      <div className="header-right">
        <motion.button
          className="header-icon-btn settings-btn"
          onClick={onSettingsClick}
          whileHover={{ rotate: 90 }}
          whileTap={{ scale: 0.9 }}
        >
          <Settings size={20} />
        </motion.button>

        <Link to="/notifications" style={{ textDecoration: 'none' }}>
          <motion.div
            className="header-icon-btn notification-btn"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
          >
            <Bell size={20} />
            {notificationCount > 0 && <span className="notification-badge">{notificationCount > 99 ? '99+' : notificationCount}</span>}
          </motion.div>
        </Link>





      </div>
    </motion.header>
  );
}

export default Header;
